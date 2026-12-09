import { getSupabase } from "./supabase";
import { evaluateStatusTransition } from "./rbac";
import { formatIdeaCode, resolveFileMimeType, sanitizeHtml, stripHtml } from "./format";
import {
  APP_BRAND_NAME,
  IDEA_PRIORITY_META,
  IDEA_STATUS_META,
  type CategoryRow,
  type ChatMessageView,
  type DashboardStats,
  type IdeaDetail,
  type IdeaPriority,
  type IdeaStatus,
  type IdeaSummary,
  type NotificationRow,
  type RoleSlug,
  type UserProfile,
  type UserStub,
} from "./types";

const BUCKET = "nexus-attachments";
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

function mapRoleSlug(rolesField: unknown): RoleSlug {
  const r = Array.isArray(rolesField) ? rolesField[0] : rolesField;
  const slug = (r as { slug?: string } | null)?.slug;
  if (slug === "super_admin" || slug === "developer" || slug === "admin") {
    return slug;
  }
  return "admin";
}

function mapUserStub(raw: unknown): UserStub {
  const u = Array.isArray(raw) ? raw[0] : raw;
  if (!u || typeof u !== "object") {
    return {
      id: "",
      username: "unknown",
      display_name: "สมาชิก",
      avatar_url: null,
      role: "admin",
      deleted_at: null,
    };
  }
  const obj = u as Record<string, unknown>;
  return {
    id: String(obj.id ?? ""),
    username: String(obj.username ?? "unknown"),
    display_name: String(obj.display_name ?? "สมาชิก"),
    avatar_url: (obj.avatar_url as string | null) ?? null,
    role: mapRoleSlug(obj.roles),
    deleted_at: (obj.deleted_at as string | null) ?? null,
  };
}

export function normalizeStorageKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const u = new URL(trimmed);
      const qKey = u.searchParams.get("key") || u.searchParams.get("path");
      if (qKey) return decodeURIComponent(qKey).replace(/^\/+/, "");
    } catch {
      // keep as-is
    }
    return trimmed;
  }
  if (trimmed.startsWith("/api/")) {
    try {
      const u = new URL(trimmed, "http://localhost");
      const qKey = u.searchParams.get("key") || u.searchParams.get("path");
      if (qKey) return decodeURIComponent(qKey).replace(/^\/+/, "");
      const m = u.pathname.match(/^\/api\/(?:files|attachments|storage)\/(.+)$/);
      if (m?.[1]) return decodeURIComponent(m[1]).replace(/^\/+/, "");
    } catch {
      // fall through
    }
  }
  return trimmed.replace(/^\/+/, "");
}

export async function resolveSignedUrlsBatch(
  rawKeys: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const missing: string[] = [];
  const now = Date.now();

  for (const raw of rawKeys) {
    if (!raw) continue;
    const key = normalizeStorageKey(raw);
    if (!key) continue;
    if (key.startsWith("http://") || key.startsWith("https://")) {
      result.set(raw, key);
      continue;
    }
    const cached = signedUrlCache.get(key);
    if (cached && cached.expiresAt > now) {
      result.set(raw, cached.url);
    } else if (!missing.includes(key)) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    const sb = getSupabase();
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(missing, 3600);
    const expiresAt = Date.now() + 50 * 60 * 1000;
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) {
        signedUrlCache.set(item.path, { url: item.signedUrl, expiresAt });
      }
    }
    for (const raw of rawKeys) {
      if (!raw || result.has(raw)) continue;
      const key = normalizeStorageKey(raw);
      const cached = signedUrlCache.get(key);
      if (cached?.url) {
        result.set(raw, cached.url);
      }
    }
  }

  return result;
}

export async function getSignedAttachmentUrl(storageKey: string): Promise<string> {
  if (!storageKey) return "";
  const key = normalizeStorageKey(storageKey);
  if (!key) return "";
  if (key.startsWith("http://") || key.startsWith("https://")) {
    return key;
  }
  const cached = signedUrlCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }
  const sb = getSupabase();
  const { data } = await sb.storage.from(BUCKET).createSignedUrl(key, 3600);
  const url = data?.signedUrl ?? "";
  if (url) {
    signedUrlCache.set(key, { url, expiresAt: Date.now() + 50 * 60 * 1000 });
  }
  return url;
}

export async function hydrateUserStubAvatars(stubs: UserStub[]): Promise<void> {
  const rawUrls = stubs.map((s) => s.avatar_url).filter(Boolean) as string[];
  if (rawUrls.length === 0) return;
  const resolved = await resolveSignedUrlsBatch(rawUrls);
  for (const s of stubs) {
    if (s.avatar_url) {
      s.avatar_url = resolved.get(s.avatar_url) ?? null;
    }
  }
}

export async function uploadImageToStorage(
  file: File,
  folder: "ideas" | "resolutions" | "messages" | "avatars",
  userId: string,
): Promise<{
  storage_key: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  url: string;
}> {
  const sb = getSupabase();
  const mime = resolveFileMimeType(file);
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const storageKey = `${folder}/${userId}/${safeName}`;

  const { error } = await sb.storage.from(BUCKET).upload(storageKey, file, {
    contentType: mime,
    upsert: false,
  });
  if (error) {
    throw new Error(`อัปโหลดรูปไม่สำเร็จ: ${error.message}`);
  }
  const url = await getSignedAttachmentUrl(storageKey);
  return {
    storage_key: storageKey,
    file_name: file.name,
    mime_type: mime,
    file_size: file.size,
    url,
  };
}

// ============================================================================
// Auth & Profile
// ============================================================================
export async function loginWithPassword(
  email: string,
  password: string,
): Promise<UserProfile> {
  const sb = getSupabase();
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.user) {
    throw new Error("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  }
  const profile = await fetchCurrentProfile();
  if (!profile) {
    await sb.auth.signOut();
    throw new Error("ไม่พบบัญชีผู้ใช้ในระบบ กรุณาติดต่อ Super Admin");
  }
  if (!profile.is_active || profile.deleted_at) {
    await sb.auth.signOut();
    throw new Error("บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ Super Admin");
  }
  return profile;
}

export async function fetchCurrentProfile(): Promise<UserProfile | null> {
  const sb = getSupabase();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return null;

  const { data, error } = await sb
    .from("users")
    .select(
      "id, email, username, display_name, avatar_url, is_active, must_change_password, last_seen_at, created_at, deleted_at, roles(slug)",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (error || !data) return null;

  let avatarUrl = (data.avatar_url as string | null) ?? null;
  if (avatarUrl && !avatarUrl.startsWith("http")) {
    avatarUrl = await getSignedAttachmentUrl(avatarUrl);
  }

  return {
    id: data.id,
    email: data.email,
    username: data.username,
    display_name: data.display_name,
    avatar_url: avatarUrl,
    role: mapRoleSlug(data.roles),
    is_active: data.is_active,
    must_change_password: data.must_change_password,
    last_seen_at: data.last_seen_at,
    created_at: data.created_at,
    deleted_at: data.deleted_at,
  };
}

export async function logoutUser(): Promise<void> {
  const sb = getSupabase();
  await sb.auth.signOut();
  signedUrlCache.clear();
}

export async function updateOwnProfile(
  userId: string,
  patch: { display_name?: string; username?: string; avatar_url?: string | null },
): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.from("users").update(patch).eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function changeOwnPassword(
  userId: string,
  newPassword: string,
): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
  await sb
    .from("users")
    .update({ must_change_password: false })
    .eq("id", userId);
}

// ============================================================================
// Categories & Directory
// ============================================================================
export async function fetchCategories(
  includeInactive = false,
): Promise<CategoryRow[]> {
  const sb = getSupabase();
  let q = sb
    .from("categories")
    .select("id, slug, name, description, color, icon, sort_order, is_active")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });
  if (!includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as CategoryRow[];
}

export async function fetchUserDirectory(): Promise<UserStub[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("users")
    .select("id, username, display_name, avatar_url, deleted_at, roles(slug)")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("display_name", { ascending: true });
  if (error) throw new Error(error.message);
  const stubs = (data ?? []).map(mapUserStub);
  await hydrateUserStubAvatars(stubs);
  return stubs;
}

// ============================================================================
// Dashboard
// ============================================================================
export interface DashboardData {
  workspaceName: string;
  stats: DashboardStats;
  recentIdeas: IdeaSummary[];
  activityTimeline: Array<{
    id: string;
    idea_id: string;
    idea_code: string;
    idea_title: string;
    from_status: IdeaStatus | null;
    to_status: IdeaStatus;
    note: string | null;
    created_at: string;
    actor_name: string;
  }>;
  latestConversations: Array<{
    idea_id: string;
    idea_code: string;
    idea_title: string;
    status: IdeaStatus;
    unread_count: number;
    last_message_at: string;
    last_message_preview: string;
    last_sender_name: string;
  }>;
}

export async function fetchDashboardData(user: UserProfile): Promise<DashboardData> {
  const sb = getSupabase();

  const [ideasRes, messagesRes, receiptsRes, historyRes, settingsRes] =
    await Promise.all([
      sb
        .from("ideas")
        .select(
          "id, idea_number, title, description_text, priority, status, message_count, last_message_at, created_at, updated_at, created_by, category:categories(id, name, color), author:users!ideas_created_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)), assignments:idea_assignments(is_active, developer:users!idea_assignments_developer_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))), attachments:idea_attachments(id, deleted_at)",
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false }),
      sb
        .from("messages")
        .select(
          "id, idea_id, sender_id, content, created_at, sender:users!messages_sender_id_fkey(display_name, deleted_at)",
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(150),
      sb
        .from("read_receipts")
        .select("idea_id, last_read_at")
        .eq("user_id", user.id),
      sb
        .from("idea_status_history")
        .select(
          "id, idea_id, from_status, to_status, note, created_at, actor:users!idea_status_history_changed_by_fkey(display_name, deleted_at)",
        )
        .order("created_at", { ascending: false })
        .limit(12),
      sb
        .from("system_settings")
        .select("value")
        .eq("key", "workspace_name")
        .maybeSingle(),
    ]);

  if (ideasRes.error) throw new Error(ideasRes.error.message);

  const rawIdeas = ideasRes.data ?? [];
  const ideaMap = new Map<string, (typeof rawIdeas)[number]>();
  const stats: DashboardStats = {
    totalIdeas: rawIdeas.length,
    pendingRequests: 0,
    inProgress: 0,
    pendingRecheck: 0,
    completed: 0,
    rejected: 0,
    newMessages: 0,
  };

  for (const row of rawIdeas) {
    ideaMap.set(row.id, row);
    const st = row.status as IdeaStatus;
    if (st === "submitted" || st === "under_review") stats.pendingRequests++;
    else if (st === "approved" || st === "in_progress") stats.inProgress++;
    else if (st === "testing") stats.pendingRecheck++;
    else if (st === "completed") stats.completed++;
    else if (st === "rejected") stats.rejected++;
  }

  const receiptMap = new Map<string, number>();
  for (const r of receiptsRes.data ?? []) {
    receiptMap.set(r.idea_id, new Date(r.last_read_at).getTime());
  }

  const unreadByIdea = new Map<string, number>();
  const latestMsgByIdea = new Map<string, (typeof messagesRes.data extends (infer U)[] | null ? U : never)>();
  for (const m of messagesRes.data ?? []) {
    if (!ideaMap.has(m.idea_id)) continue;
    if (!latestMsgByIdea.has(m.idea_id)) latestMsgByIdea.set(m.idea_id, m);
    if (m.sender_id !== user.id) {
      const lastRead = receiptMap.get(m.idea_id) ?? 0;
      if (new Date(m.created_at).getTime() > lastRead) {
        stats.newMessages++;
        unreadByIdea.set(m.idea_id, (unreadByIdea.get(m.idea_id) ?? 0) + 1);
      }
    }
  }

  const recentIdeas: IdeaSummary[] = rawIdeas.slice(0, 6).map(mapIdeaSummary);
  await hydrateUserStubAvatars(
    recentIdeas.flatMap((i) => [i.author, ...i.assignees]),
  );

  const activityTimeline = (historyRes.data ?? [])
    .filter((h) => ideaMap.has(h.idea_id))
    .slice(0, 10)
    .map((h) => {
      const idea = ideaMap.get(h.idea_id)!;
      const actor = Array.isArray(h.actor) ? h.actor[0] : h.actor;
      return {
        id: h.id,
        idea_id: h.idea_id,
        idea_code: formatIdeaCode(idea.idea_number),
        idea_title: idea.title,
        from_status: h.from_status as IdeaStatus | null,
        to_status: h.to_status as IdeaStatus,
        note: h.note,
        created_at: h.created_at,
        actor_name:
          (actor as { display_name?: string } | null)?.display_name || "สมาชิก",
      };
    });

  const latestConversations = Array.from(latestMsgByIdea.entries())
    .slice(0, 6)
    .map(([ideaId, msg]) => {
      const idea = ideaMap.get(ideaId)!;
      const sender = Array.isArray(msg.sender) ? msg.sender[0] : msg.sender;
      return {
        idea_id: ideaId,
        idea_code: formatIdeaCode(idea.idea_number),
        idea_title: idea.title,
        status: idea.status as IdeaStatus,
        unread_count: unreadByIdea.get(ideaId) ?? 0,
        last_message_at: msg.created_at,
        last_message_preview: msg.content?.trim() || "แนบรูปภาพใหม่",
        last_sender_name:
          (sender as { display_name?: string } | null)?.display_name || "สมาชิก",
      };
    });

  const workspaceVal = settingsRes.data?.value;
  const workspaceName =
    typeof workspaceVal === "string" && workspaceVal.trim()
      ? workspaceVal
      : APP_BRAND_NAME;

  return {
    workspaceName,
    stats,
    recentIdeas,
    activityTimeline,
    latestConversations,
  };
}

// ============================================================================
// Ideas CRUD & Workflow
// ============================================================================
function mapIdeaSummary(row: Record<string, unknown>): IdeaSummary {
  const catRaw = Array.isArray(row.category) ? row.category[0] : row.category;
  const assignmentsRaw = (row.assignments as Array<Record<string, unknown>> | null) ?? [];
  const attachmentsRaw = (row.attachments as Array<{ deleted_at?: string | null }> | null) ?? [];

  return {
    id: String(row.id),
    idea_number: Number(row.idea_number),
    idea_code: formatIdeaCode(Number(row.idea_number)),
    title: String(row.title),
    description_text: String(row.description_text ?? ""),
    priority: row.priority as IdeaPriority,
    status: row.status as IdeaStatus,
    message_count: Number(row.message_count ?? 0),
    last_message_at: (row.last_message_at as string | null) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    category: catRaw
      ? {
          id: String((catRaw as Record<string, unknown>).id),
          name: String((catRaw as Record<string, unknown>).name),
          color: String((catRaw as Record<string, unknown>).color ?? "#007AFF"),
        }
      : null,
    author: mapUserStub(row.author),
    assignees: assignmentsRaw
      .filter((a) => a.is_active)
      .map((a) => mapUserStub(a.developer)),
    attachment_count: attachmentsRaw.filter((a) => !a.deleted_at).length,
  };
}

export async function fetchIdeas(
  user: UserProfile,
  filters: {
    q?: string;
    categoryId?: string;
    status?: string;
    priority?: string;
    developerId?: string;
    unread?: boolean;
    scope?: "all" | "mine" | "assigned";
    sort?: "latest" | "oldest" | "priority";
  },
): Promise<IdeaSummary[]> {
  const sb = getSupabase();
  let query = sb
    .from("ideas")
    .select(
      "id, idea_number, title, description_text, priority, status, message_count, last_message_at, created_at, updated_at, created_by, category:categories(id, name, color), author:users!ideas_created_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)), assignments:idea_assignments(is_active, developer:users!idea_assignments_developer_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))), attachments:idea_attachments(id, deleted_at)",
    )
    .is("deleted_at", null);

  if (filters.scope === "mine") {
    query = query.eq("created_by", user.id);
  }
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.status) {
    const statuses = filters.status
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (statuses.length === 1) query = query.eq("status", statuses[0]);
    else if (statuses.length > 1) query = query.in("status", statuses);
  }

  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  let items = (data ?? []).map(mapIdeaSummary);
  await hydrateUserStubAvatars(
    items.flatMap((i) => [i.author, ...i.assignees]),
  );

  if (filters.q?.trim()) {
    const needle = filters.q.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.title.toLowerCase().includes(needle) ||
        i.description_text.toLowerCase().includes(needle) ||
        i.idea_code.toLowerCase().includes(needle),
    );
  }

  const targetAssignee =
    filters.scope === "assigned" ? user.id : filters.developerId;
  if (targetAssignee) {
    items = items.filter((i) =>
      i.assignees.some((a) => a.id === targetAssignee),
    );
  }

  if (filters.unread) {
    const [msgsRes, receiptsRes] = await Promise.all([
      sb
        .from("messages")
        .select("idea_id, sender_id, created_at")
        .is("deleted_at", null)
        .neq("sender_id", user.id)
        .order("created_at", { ascending: false })
        .limit(300),
      sb
        .from("read_receipts")
        .select("idea_id, last_read_at")
        .eq("user_id", user.id),
    ]);
    const receiptMap = new Map<string, number>();
    for (const r of receiptsRes.data ?? []) {
      receiptMap.set(r.idea_id, new Date(r.last_read_at).getTime());
    }
    const unreadIds = new Set<string>();
    for (const m of msgsRes.data ?? []) {
      const lastRead = receiptMap.get(m.idea_id) ?? 0;
      if (new Date(m.created_at).getTime() > lastRead) unreadIds.add(m.idea_id);
    }
    items = items.filter((i) => unreadIds.has(i.id));
  }

  if (filters.sort === "oldest") {
    items.sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  } else if (filters.sort === "priority") {
    items.sort((a, b) => {
      const diff =
        (IDEA_PRIORITY_META[b.priority]?.weight ?? 0) -
        (IDEA_PRIORITY_META[a.priority]?.weight ?? 0);
      if (diff !== 0) return diff;
      return (
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });
  }

  return items;
}

export async function fetchIdeaDetail(ideaId: string): Promise<IdeaDetail> {
  const sb = getSupabase();
  const [ideaRes, historyRes] = await Promise.all([
    sb
      .from("ideas")
      .select(
        "id, idea_number, title, description_html, description_text, resolution_notes, priority, status, message_count, last_message_at, created_at, updated_at, created_by, category:categories(id, name, color), author:users!ideas_created_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)), assignments:idea_assignments(is_active, developer:users!idea_assignments_developer_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))), attachments:idea_attachments(id, attachment_kind, storage_key, file_name, mime_type, file_size, created_at, deleted_at)",
      )
      .eq("id", ideaId)
      .is("deleted_at", null)
      .single(),
    sb
      .from("idea_status_history")
      .select(
        "id, from_status, to_status, note, created_at, actor:users!idea_status_history_changed_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
      )
      .eq("idea_id", ideaId)
      .order("created_at", { ascending: false }),
  ]);

  if (ideaRes.error || !ideaRes.data) {
    throw new Error("ไม่พบข้อเสนอนี้หรือคุณไม่มีสิทธิ์เข้าถึง");
  }

  const summary = mapIdeaSummary(ideaRes.data as Record<string, unknown>);
  const rawAtts = (
    (ideaRes.data.attachments as Array<Record<string, unknown>> | null) ?? []
  ).filter((a) => !a.deleted_at);

  const attSigned = await resolveSignedUrlsBatch(
    rawAtts.map((a) => String(a.storage_key)),
  );
  const attachments = rawAtts.map((a) => {
    const sk = String(a.storage_key);
    return {
      id: String(a.id),
      attachment_kind: (a.attachment_kind === "resolution"
        ? "resolution"
        : "initial") as "initial" | "resolution",
      file_name: String(a.file_name),
      mime_type: String(a.mime_type),
      file_size: Number(a.file_size),
      storage_key: sk,
      url: attSigned.get(sk) ?? "",
      created_at: String(a.created_at),
    };
  });

  const status_history = (historyRes.data ?? []).map((h) => ({
    id: h.id,
    from_status: h.from_status as IdeaStatus | null,
    to_status: h.to_status as IdeaStatus,
    note: h.note,
    created_at: h.created_at,
    actor: mapUserStub(h.actor),
  }));

  await hydrateUserStubAvatars([
    summary.author,
    ...summary.assignees,
    ...status_history.map((h) => h.actor),
  ]);

  return {
    ...summary,
    description_html: sanitizeHtml(String(ideaRes.data.description_html ?? "")),
    resolution_notes: (ideaRes.data.resolution_notes as string | null) ?? null,
    attachments,
    status_history,
  };
}

export async function createIdea(
  user: UserProfile,
  input: {
    title: string;
    descriptionHtml: string;
    categoryId: string;
    priority: IdeaPriority;
    uploadedFiles: Array<{
      storage_key: string;
      file_name: string;
      mime_type: string;
      file_size: number;
    }>;
  },
): Promise<{ id: string; idea_code: string }> {
  const sb = getSupabase();
  const cleanHtml = sanitizeHtml(input.descriptionHtml);
  const plainText = stripHtml(cleanHtml);

  const { data: created, error } = await sb
    .from("ideas")
    .insert({
      title: input.title.trim(),
      description_html: cleanHtml,
      description_text: plainText,
      category_id: input.categoryId,
      priority: input.priority,
      status: "submitted",
      created_by: user.id,
    })
    .select("id, idea_number")
    .single();

  if (error || !created) {
    throw new Error(error?.message || "ไม่สามารถสร้างข้อเสนอได้");
  }

  if (input.uploadedFiles.length > 0) {
    await sb.from("idea_attachments").insert(
      input.uploadedFiles.map((f) => ({
        idea_id: created.id,
        uploaded_by: user.id,
        attachment_kind: "initial",
        storage_provider: "supabase",
        storage_key: f.storage_key,
        file_name: f.file_name,
        mime_type: f.mime_type,
        file_size: f.file_size,
      })),
    );
  }

  const ideaCode = formatIdeaCode(created.idea_number);
  await sb.from("idea_status_history").insert({
    idea_id: created.id,
    from_status: null,
    to_status: "submitted",
    changed_by: user.id,
    note: "สร้างข้อเสนอใหม่",
  });

  // Notify developers & super_admins
  const dir = await fetchUserDirectory();
  const staffIds = dir
    .filter(
      (u) =>
        (u.role === "developer" || u.role === "super_admin") &&
        u.id !== user.id,
    )
    .map((u) => u.id);

  if (staffIds.length > 0) {
    await sb.from("notifications").insert(
      staffIds.map((rid) => ({
        recipient_id: rid,
        actor_id: user.id,
        idea_id: created.id,
        type: "new_idea",
        title: `ข้อเสนอใหม่ ${ideaCode}`,
        body: `${user.display_name} ส่งข้อเสนอ "${input.title.trim()}"`,
      })),
    );
  }

  return { id: created.id, idea_code: ideaCode };
}

export async function deleteIdea(ideaId: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from("ideas")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", ideaId);
  if (error) throw new Error(error.message);
}

export async function updateIdeaStatus(
  user: UserProfile,
  idea: IdeaDetail,
  toStatus: IdeaStatus,
  note?: string,
): Promise<void> {
  const check = evaluateStatusTransition({
    role: user.role,
    userId: user.id,
    ideaCreatedBy: idea.author.id,
    fromStatus: idea.status,
    toStatus,
    note,
  });
  if (!check.allowed) {
    throw new Error(check.message || "ไม่มีสิทธิ์เปลี่ยนสถานะ");
  }

  const sb = getSupabase();
  const { error } = await sb
    .from("ideas")
    .update({ status: toStatus })
    .eq("id", idea.id);
  if (error) throw new Error(error.message);

  await sb.from("idea_status_history").insert({
    idea_id: idea.id,
    from_status: idea.status,
    to_status: toStatus,
    changed_by: user.id,
    note: note?.trim() || null,
  });

  // Dispatch tailored notifications
  const recipients = new Set<string>(idea.assignees.map((a) => a.id));
  if (idea.author.id) recipients.add(idea.author.id);
  if (idea.status === "testing") {
    const lastDev = idea.status_history.find((h) => h.to_status === "testing");
    if (lastDev?.actor.id) recipients.add(lastDev.actor.id);
  }
  recipients.delete(user.id);

  if (recipients.size > 0) {
    const label = IDEA_STATUS_META[toStatus]?.thaiLabel ?? toStatus;
    const rows = Array.from(recipients).map((rid) => {
      let title = `อัปเดตสถานะ ${idea.idea_code}`;
      let body = `${user.display_name} เปลี่ยนสถานะ "${idea.title}" เป็น ${label}`;
      if (toStatus === "testing" && rid === idea.author.id) {
        title = `ส่งกลับให้รีเช็ค ${idea.idea_code}`;
        body = `${user.display_name} แก้ไข "${idea.title}" เสร็จแล้ว กรุณาตรวจสอบและกดปิดรีพอร์ต`;
      } else if (toStatus === "completed") {
        title = `ปิดรีพอร์ตแล้ว ${idea.idea_code}`;
        body = `${user.display_name} ยืนยันการแก้ไขและปิดรีพอร์ต "${idea.title}" เรียบร้อยแล้ว`;
      } else if (idea.status === "testing" && toStatus === "in_progress") {
        title = `ส่งกลับแก้ไขเพิ่มเติม ${idea.idea_code}`;
        body = `${user.display_name} รีเช็ค "${idea.title}" แล้วขอให้แก้ไขเพิ่มเติม: ${note?.trim() ?? ""}`;
      }
      return {
        recipient_id: rid,
        actor_id: user.id,
        idea_id: idea.id,
        type: "status_changed",
        title,
        body: body.slice(0, 240),
      };
    });
    await sb.from("notifications").insert(rows);
  }
}

export async function updateIdeaAssignments(
  user: UserProfile,
  idea: IdeaDetail,
  memberIds: string[],
): Promise<void> {
  const sb = getSupabase();
  const uniqueIds = Array.from(new Set(memberIds));
  const { data: currentRows } = await sb
    .from("idea_assignments")
    .select("id, developer_id")
    .eq("idea_id", idea.id)
    .eq("is_active", true);

  const currentIds = new Set((currentRows ?? []).map((r) => r.developer_id));
  const toRemove = (currentRows ?? [])
    .filter((r) => !uniqueIds.includes(r.developer_id))
    .map((r) => r.id);
  const toAdd = uniqueIds.filter((uid) => !currentIds.has(uid));

  if (toRemove.length > 0) {
    await sb
      .from("idea_assignments")
      .update({ is_active: false, unassigned_at: new Date().toISOString() })
      .in("id", toRemove);
  }
  if (toAdd.length > 0) {
    await sb.from("idea_assignments").insert(
      toAdd.map((uid) => ({
        idea_id: idea.id,
        developer_id: uid,
        assigned_by: user.id,
        is_active: true,
      })),
    );
    const notifTargets = toAdd.filter((uid) => uid !== user.id);
    if (notifTargets.length > 0) {
      await sb.from("notifications").insert(
        notifTargets.map((rid) => ({
          recipient_id: rid,
          actor_id: user.id,
          idea_id: idea.id,
          type: "assigned",
          title: `มอบหมายงาน ${idea.idea_code}`,
          body: `${user.display_name} มอบหมายคุณให้ดูแล "${idea.title}"`,
        })),
      );
    }
  }
}

export async function updateIdeaResolution(
  user: UserProfile,
  idea: IdeaDetail,
  input: {
    resolutionNotes: string;
    uploadedFiles: Array<{
      storage_key: string;
      file_name: string;
      mime_type: string;
      file_size: number;
    }>;
    submitForRecheck: boolean;
  },
): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from("ideas")
    .update({ resolution_notes: input.resolutionNotes.trim() || null })
    .eq("id", idea.id);
  if (error) throw new Error(error.message);

  if (input.uploadedFiles.length > 0) {
    await sb.from("idea_attachments").insert(
      input.uploadedFiles.map((f) => ({
        idea_id: idea.id,
        uploaded_by: user.id,
        attachment_kind: "resolution",
        storage_provider: "supabase",
        storage_key: f.storage_key,
        file_name: f.file_name,
        mime_type: f.mime_type,
        file_size: f.file_size,
      })),
    );
  }

  if (
    input.submitForRecheck &&
    idea.status !== "testing" &&
    idea.status !== "completed"
  ) {
    await updateIdeaStatus(
      user,
      idea,
      "testing",
      input.resolutionNotes.trim()
        ? `ส่งกลับให้ผู้แจ้งรีเช็ค: ${input.resolutionNotes.trim().slice(0, 400)}`
        : "ส่งกลับให้ผู้แจ้งรีเช็คผลการแก้ไข",
    );
  }
}

// ============================================================================
// Chat Messages & Read Receipts
// ============================================================================
export async function fetchIdeaMessages(ideaId: string): Promise<ChatMessageView[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("messages")
    .select(
      "id, idea_id, sender_id, content, created_at, deleted_at, sender:users!messages_sender_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)), attachments:message_attachments(id, storage_key, file_name, mime_type, file_size)",
    )
    .eq("idea_id", ideaId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const allAttKeys: string[] = [];
  const senders: UserStub[] = [];

  for (const m of rows) {
    senders.push(mapUserStub(m.sender));
    if (!m.deleted_at) {
      const atts = (m.attachments as Array<Record<string, unknown>> | null) ?? [];
      for (const a of atts) {
        if (a.storage_key) allAttKeys.push(String(a.storage_key));
      }
    }
  }

  const [signedAtts] = await Promise.all([
    resolveSignedUrlsBatch(allAttKeys),
    hydrateUserStubAvatars(senders),
  ]);

  return rows.map((m, idx) => {
    const atts = (m.attachments as Array<Record<string, unknown>> | null) ?? [];
    return {
      id: m.id,
      idea_id: m.idea_id,
      sender_id: m.sender_id,
      content: m.deleted_at ? "" : m.content,
      created_at: m.created_at,
      deleted_at: m.deleted_at,
      sender: senders[idx],
      attachments: m.deleted_at
        ? []
        : atts.map((a) => ({
            id: String(a.id),
            file_name: String(a.file_name),
            mime_type: String(a.mime_type),
            file_size: Number(a.file_size),
            url: signedAtts.get(String(a.storage_key)) ?? "",
          })),
    };
  });
}

export async function sendIdeaMessage(
  user: UserProfile,
  idea: IdeaDetail,
  content: string,
  uploadedFiles: Array<{
    storage_key: string;
    file_name: string;
    mime_type: string;
    file_size: number;
  }>,
): Promise<void> {
  const sb = getSupabase();
  const { data: msg, error } = await sb
    .from("messages")
    .insert({
      idea_id: idea.id,
      sender_id: user.id,
      content: content.trim(),
      client_message_id: crypto.randomUUID(),
    })
    .select("id")
    .single();
  if (error || !msg) throw new Error(error?.message || "ส่งข้อความไม่สำเร็จ");

  if (uploadedFiles.length > 0) {
    await sb.from("message_attachments").insert(
      uploadedFiles.map((f) => ({
        message_id: msg.id,
        storage_provider: "supabase",
        storage_key: f.storage_key,
        file_name: f.file_name,
        mime_type: f.mime_type,
        file_size: f.file_size,
      })),
    );
  }

  const targets = new Set<string>(idea.assignees.map((a) => a.id));
  if (idea.author.id) targets.add(idea.author.id);
  targets.delete(user.id);

  if (targets.size > 0) {
    const preview = content.trim() || "แนบรูปภาพใหม่";
    await sb.from("notifications").insert(
      Array.from(targets).map((rid) => ({
        recipient_id: rid,
        actor_id: user.id,
        idea_id: idea.id,
        message_id: msg.id,
        type:
          rid === idea.author.id &&
          (user.role === "developer" || user.role === "super_admin")
            ? "developer_reply"
            : "new_message",
        title: `ข้อความใหม่ใน ${idea.idea_code}`,
        body: `${user.display_name}: ${preview}`.slice(0, 240),
      })),
    );
  }
}

export async function deleteIdeaMessage(messageId: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from("messages")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", messageId);
  if (error) throw new Error(error.message);
}

export async function markIdeaRead(userId: string, ideaId: string): Promise<void> {
  const sb = getSupabase();
  await sb.from("read_receipts").upsert(
    {
      idea_id: ideaId,
      user_id: userId,
      last_read_at: new Date().toISOString(),
    },
    { onConflict: "idea_id,user_id" },
  );
}

// ============================================================================
// Notifications
// ============================================================================
export async function fetchNotifications(
  userId: string,
  filter: "all" | "unread" = "all",
): Promise<NotificationRow[]> {
  const sb = getSupabase();
  let q = sb
    .from("notifications")
    .select("id, recipient_id, actor_id, idea_id, type, title, body, is_read, created_at")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(80);
  if (filter === "unread") q = q.eq("is_read", false);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as NotificationRow[];
}

export async function markNotificationRead(id: string): Promise<void> {
  const sb = getSupabase();
  await sb
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("id", id);
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const sb = getSupabase();
  await sb
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("recipient_id", userId)
    .eq("is_read", false);
}

// ============================================================================
// Super Admin Management (Users via Edge Function + Categories / Settings / Logs)
// ============================================================================
export async function adminFetchUsers(): Promise<UserProfile[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("users")
    .select(
      "id, email, username, display_name, avatar_url, is_active, must_change_password, last_seen_at, created_at, deleted_at, roles(slug)",
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    username: u.username,
    display_name: u.display_name,
    avatar_url: u.avatar_url,
    role: mapRoleSlug(u.roles),
    is_active: u.is_active,
    must_change_password: u.must_change_password,
    last_seen_at: u.last_seen_at,
    created_at: u.created_at,
    deleted_at: u.deleted_at,
  }));
}

export async function adminInvokeUserAction(
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const sb = getSupabase();
  const { data, error } = await sb.functions.invoke("admin-users", {
    body: payload,
  });
  if (error) {
    throw new Error(
      error.message ||
        "ไม่สามารถเรียก Edge Function admin-users ได้ (กรุณา deploy supabase/functions/admin-users)",
    );
  }
  const parsed = data as { data?: Record<string, unknown>; error?: { message?: string } };
  if (parsed?.error) {
    throw new Error(parsed.error.message || "ดำเนินการไม่สำเร็จ");
  }
  return parsed?.data ?? {};
}

export async function adminUpdateUserProfile(
  userId: string,
  patch: { display_name?: string; username?: string; role?: RoleSlug },
): Promise<void> {
  const sb = getSupabase();
  const updateData: Record<string, unknown> = {};
  if (patch.display_name) updateData.display_name = patch.display_name;
  if (patch.username) updateData.username = patch.username;
  if (patch.role) {
    const { data: roleRow } = await sb
      .from("roles")
      .select("id")
      .eq("slug", patch.role)
      .single();
    if (roleRow) updateData.role_id = roleRow.id;
  }
  const { error } = await sb.from("users").update(updateData).eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function adminCreateCategory(input: {
  name: string;
  color: string;
  description?: string;
}): Promise<void> {
  const sb = getSupabase();
  const slug =
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9ก-๙]+/g, "-")
      .replace(/^-|-$/g, "") || `cat-${Date.now()}`;
  const { error } = await sb.from("categories").insert({
    name: input.name.trim(),
    slug: `${slug}-${Math.random().toString(36).slice(2, 5)}`,
    color: input.color,
    description: input.description?.trim() || null,
    is_active: true,
  });
  if (error) throw new Error(error.message);
}

export async function adminDeleteCategory(id: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from("categories")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function adminFetchActivityLogs(): Promise<
  Array<{
    id: string;
    action: string;
    target_type: string | null;
    target_id: string | null;
    metadata: Record<string, unknown> | null;
    created_at: string;
    actor: UserStub;
  }>
> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("activity_logs")
    .select(
      "id, action, target_type, target_id, metadata, created_at, actor:users!activity_logs_actor_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    action: row.action,
    target_type: row.target_type,
    target_id: row.target_id,
    metadata: row.metadata as Record<string, unknown> | null,
    created_at: row.created_at,
    actor: mapUserStub(row.actor),
  }));
}
