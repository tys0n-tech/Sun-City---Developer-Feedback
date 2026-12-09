import { getSupabase } from "./supabase";
import { resolveSignedUrlsBatch } from "./api";
import type { IdeaStatus, RoleSlug, UserStub } from "./types";

export type LeaderboardTimeframe = "today" | "week" | "month" | "all";

export interface DevPerformanceRow {
  user: UserStub;
  resolvedCount: number;
  completedCount: number;
  inProgressCount: number;
}

export interface AdminActivityRow {
  user: UserStub;
  totalCases: number;
  reportedCount: number;
  handledCount: number;
}

export interface LeaderboardSnapshot {
  timeframe: LeaderboardTimeframe;
  summary: {
    totalDevResolved: number;
    totalDevCompleted: number;
    totalAdminCases: number;
    totalAdminReported: number;
    totalAdminHandled: number;
    topDev: DevPerformanceRow | null;
    topAdmin: AdminActivityRow | null;
  };
  devLeaderboard: DevPerformanceRow[];
  adminLeaderboard: AdminActivityRow[];
}

export interface LeaderboardRawData {
  users: UserStub[];
  ideas: Array<{
    id: string;
    status: IdeaStatus;
    created_by: string;
    created_at: string;
    updated_at: string;
    assignee_ids: string[];
  }>;
  history: Array<{
    idea_id: string;
    from_status: IdeaStatus | null;
    to_status: IdeaStatus;
    changed_by: string;
    created_at: string;
  }>;
}

function mapRoleSlug(rolesField: unknown): RoleSlug {
  const r = Array.isArray(rolesField) ? rolesField[0] : rolesField;
  const slug = (r as { slug?: string } | null)?.slug;
  if (slug === "super_admin" || slug === "developer" || slug === "admin") {
    return slug;
  }
  return "admin";
}

export async function fetchLeaderboardRawData(): Promise<LeaderboardRawData> {
  const sb = getSupabase();

  const [usersRes, ideasRes, historyRes] = await Promise.all([
    sb
      .from("users")
      .select("id, username, display_name, avatar_url, deleted_at, roles(slug)")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("display_name", { ascending: true }),
    sb
      .from("ideas")
      .select(
        "id, status, created_by, created_at, updated_at, assignments:idea_assignments(is_active, developer_id)",
      )
      .is("deleted_at", null),
    sb
      .from("idea_status_history")
      .select("idea_id, from_status, to_status, changed_by, created_at")
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);

  if (usersRes.error) throw new Error(usersRes.error.message);
  if (ideasRes.error) throw new Error(ideasRes.error.message);
  if (historyRes.error) throw new Error(historyRes.error.message);

  const rawUsers = usersRes.data ?? [];
  const signedAvatars = await resolveSignedUrlsBatch(
    rawUsers.map((u) => (u.avatar_url as string | null) ?? null),
  );

  const users: UserStub[] = rawUsers.map((u) => {
    const rawAvatar = (u.avatar_url as string | null) ?? null;
    return {
      id: String(u.id),
      username: String(u.username ?? "unknown"),
      display_name: String(u.display_name ?? "สมาชิก"),
      avatar_url: rawAvatar ? (signedAvatars.get(rawAvatar) ?? null) : null,
      role: mapRoleSlug(u.roles),
      deleted_at: (u.deleted_at as string | null) ?? null,
    };
  });

  const ideas = (ideasRes.data ?? []).map((row) => {
    const rawAssignments =
      (row.assignments as Array<{ is_active: boolean; developer_id: string }> | null) ??
      [];
    return {
      id: String(row.id),
      status: row.status as IdeaStatus,
      created_by: String(row.created_by),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      assignee_ids: rawAssignments
        .filter((a) => a.is_active)
        .map((a) => String(a.developer_id)),
    };
  });

  const history = (historyRes.data ?? []).map((h) => ({
    idea_id: String(h.idea_id),
    from_status: (h.from_status as IdeaStatus | null) ?? null,
    to_status: h.to_status as IdeaStatus,
    changed_by: String(h.changed_by),
    created_at: String(h.created_at),
  }));

  return { users, ideas, history };
}

function getCutoffTimestamp(timeframe: LeaderboardTimeframe): number | null {
  if (timeframe === "all") return null;
  const now = new Date();
  if (timeframe === "today") {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  if (timeframe === "week") {
    // Start of current week (Monday 00:00)
    const day = now.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const monday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - diffToMonday,
    );
    return monday.getTime();
  }
  // Start of current month
  return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
}

export function computeLeaderboard(
  raw: LeaderboardRawData,
  timeframe: LeaderboardTimeframe,
): LeaderboardSnapshot {
  const cutoff = getCutoffTimestamp(timeframe);
  const inRange = (iso: string) =>
    cutoff === null || new Date(iso).getTime() >= cutoff;

  const ideaById = new Map(raw.ideas.map((i) => [i.id, i]));
  const userById = new Map(raw.users.map((u) => [u.id, u]));

  // --- DEV Performance ---
  const devResolvedIdeas = new Map<string, Set<string>>();
  const devCompletedIdeas = new Map<string, Set<string>>();
  const devInProgressIdeas = new Map<string, Set<string>>();

  const ensureDevSets = (uid: string) => {
    if (!devResolvedIdeas.has(uid)) devResolvedIdeas.set(uid, new Set());
    if (!devCompletedIdeas.has(uid)) devCompletedIdeas.set(uid, new Set());
    if (!devInProgressIdeas.has(uid)) devInProgressIdeas.set(uid, new Set());
  };

  for (const u of raw.users) {
    if (u.role === "developer") {
      ensureDevSets(u.id);
    }
  }

  // 1) Count status transitions where a developer/super_admin moved an idea to testing (fixed) or completed
  for (const h of raw.history) {
    if (!inRange(h.created_at)) continue;
    const idea = ideaById.get(h.idea_id);
    if (!idea) continue;
    const actor = userById.get(h.changed_by);
    if (!actor) continue;

    if (h.to_status === "testing" || h.to_status === "completed") {
      if (actor.role === "developer") {
        ensureDevSets(actor.id);
        devResolvedIdeas.get(actor.id)!.add(idea.id);
        if (idea.status === "completed") {
          devCompletedIdeas.get(actor.id)!.add(idea.id);
        }
      }
    }
  }

  // 2) Also credit active developer assignees on ideas currently in testing/completed (updated in range)
  //    and track current in-progress count
  for (const idea of raw.ideas) {
    for (const assigneeId of idea.assignee_ids) {
      const member = userById.get(assigneeId);
      if (!member || member.role !== "developer") continue;
      ensureDevSets(assigneeId);

      if (
        (idea.status === "testing" || idea.status === "completed") &&
        inRange(idea.updated_at)
      ) {
        devResolvedIdeas.get(assigneeId)!.add(idea.id);
        if (idea.status === "completed") {
          devCompletedIdeas.get(assigneeId)!.add(idea.id);
        }
      }

      if (idea.status === "approved" || idea.status === "in_progress") {
        devInProgressIdeas.get(assigneeId)!.add(idea.id);
      }
    }
  }

  const devLeaderboard: DevPerformanceRow[] = Array.from(devResolvedIdeas.keys())
    .map((uid) => {
      const user = userById.get(uid)!;
      return {
        user,
        resolvedCount: devResolvedIdeas.get(uid)?.size ?? 0,
        completedCount: devCompletedIdeas.get(uid)?.size ?? 0,
        inProgressCount: devInProgressIdeas.get(uid)?.size ?? 0,
      };
    })
    .sort((a, b) => {
      if (b.resolvedCount !== a.resolvedCount) {
        return b.resolvedCount - a.resolvedCount;
      }
      if (b.completedCount !== a.completedCount) {
        return b.completedCount - a.completedCount;
      }
      return a.user.display_name.localeCompare(b.user.display_name, "th");
    });

  // --- Admin Report Activity ---
  const adminReportedIdeas = new Map<string, Set<string>>();
  const adminHandledIdeas = new Map<string, Set<string>>();
  const adminAllCases = new Map<string, Set<string>>();

  const ensureAdminSets = (uid: string) => {
    if (!adminReportedIdeas.has(uid)) adminReportedIdeas.set(uid, new Set());
    if (!adminHandledIdeas.has(uid)) adminHandledIdeas.set(uid, new Set());
    if (!adminAllCases.has(uid)) adminAllCases.set(uid, new Set());
  };

  for (const u of raw.users) {
    if (u.role === "admin" || u.role === "super_admin") {
      ensureAdminSets(u.id);
    }
  }

  // 1) Reported cases (ideas created in timeframe)
  for (const idea of raw.ideas) {
    if (!inRange(idea.created_at)) continue;
    const author = userById.get(idea.created_by);
    if (!author || (author.role !== "admin" && author.role !== "super_admin")) {
      continue;
    }
    ensureAdminSets(author.id);
    adminReportedIdeas.get(author.id)!.add(idea.id);
    adminAllCases.get(author.id)!.add(idea.id);
  }

  // 2) Handled / rechecked / closed cases in timeframe
  for (const h of raw.history) {
    if (!inRange(h.created_at)) continue;
    const idea = ideaById.get(h.idea_id);
    if (!idea) continue;
    const actor = userById.get(h.changed_by);
    if (!actor || (actor.role !== "admin" && actor.role !== "super_admin")) {
      continue;
    }
    // Count meaningful admin handling actions (excluding initial submission duplicate)
    if (h.to_status !== "submitted") {
      ensureAdminSets(actor.id);
      adminHandledIdeas.get(actor.id)!.add(idea.id);
      adminAllCases.get(actor.id)!.add(idea.id);
    }
  }

  const adminLeaderboard: AdminActivityRow[] = Array.from(adminAllCases.keys())
    .map((uid) => {
      const user = userById.get(uid)!;
      const reportedCount = adminReportedIdeas.get(uid)?.size ?? 0;
      const handledCount = adminHandledIdeas.get(uid)?.size ?? 0;
      const totalCases = adminAllCases.get(uid)?.size ?? 0;
      return {
        user,
        totalCases,
        reportedCount,
        handledCount,
      };
    })
    .sort((a, b) => {
      if (b.totalCases !== a.totalCases) return b.totalCases - a.totalCases;
      if (b.reportedCount !== a.reportedCount) {
        return b.reportedCount - a.reportedCount;
      }
      return a.user.display_name.localeCompare(b.user.display_name, "th");
    });

  // --- Summary Totals ---
  const totalDevResolved = devLeaderboard.reduce(
    (sum, r) => sum + r.resolvedCount,
    0,
  );
  const totalDevCompleted = devLeaderboard.reduce(
    (sum, r) => sum + r.completedCount,
    0,
  );
  const totalAdminCases = adminLeaderboard.reduce(
    (sum, r) => sum + r.totalCases,
    0,
  );
  const totalAdminReported = adminLeaderboard.reduce(
    (sum, r) => sum + r.reportedCount,
    0,
  );
  const totalAdminHandled = adminLeaderboard.reduce(
    (sum, r) => sum + r.handledCount,
    0,
  );

  const topDev =
    devLeaderboard.length > 0 && devLeaderboard[0].resolvedCount > 0
      ? devLeaderboard[0]
      : null;
  const topAdmin =
    adminLeaderboard.length > 0 && adminLeaderboard[0].totalCases > 0
      ? adminLeaderboard[0]
      : null;

  return {
    timeframe,
    summary: {
      totalDevResolved,
      totalDevCompleted,
      totalAdminCases,
      totalAdminReported,
      totalAdminHandled,
      topDev,
      topAdmin,
    },
    devLeaderboard,
    adminLeaderboard,
  };
}
