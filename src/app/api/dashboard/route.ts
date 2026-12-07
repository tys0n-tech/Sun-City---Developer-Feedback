import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { computeDashboardStats } from "@/lib/dashboard/stats";
import { formatIdeaCode } from "@/lib/format";
import type { IdeaStatus, RoleSlug } from "@/types/database";

export async function GET() {
  try {
    const [{ user }, settings] = await Promise.all([
      requireAuth(),
      getSystemSettings(),
    ]);
    const admin = createAdminSupabaseClient();
    const restrictToOwn =
      user.role === "admin" && !settings.admins_can_view_all_ideas;

    let ideasQuery = admin
      .from("ideas")
      .select(
        "id, idea_number, title, description_text, priority, status, message_count, last_message_at, created_at, updated_at, created_by, category:categories(id, slug, name, color, icon), author:users!ideas_created_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false });

    if (restrictToOwn) {
      ideasQuery = ideasQuery.eq("created_by", user.id);
    }

    const { data: allIdeas, error: ideasErr } = await ideasQuery;
    if (ideasErr) {
      throw new AppError("DASHBOARD_IDEAS_ERROR", ideasErr.message, 500);
    }

    const ideasList = allIdeas ?? [];
    const ideaIds = ideasList.map((i) => i.id);

    const [messagesRes, receiptsRes, statusHistoryRes] = await Promise.all([
      ideaIds.length > 0
        ? admin
            .from("messages")
            .select(
              "id, idea_id, sender_id, content, created_at, sender:users!messages_sender_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
            )
            .in("idea_id", ideaIds)
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(300)
        : Promise.resolve({ data: [] }),
      ideaIds.length > 0
        ? admin
            .from("read_receipts")
            .select("idea_id, last_read_at")
            .eq("user_id", user.id)
            .in("idea_id", ideaIds)
        : Promise.resolve({ data: [] }),
      ideaIds.length > 0
        ? admin
            .from("idea_status_history")
            .select(
              "id, idea_id, from_status, to_status, note, created_at, actor:users!idea_status_history_changed_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
            )
            .in("idea_id", ideaIds)
            .order("created_at", { ascending: false })
            .limit(12)
        : Promise.resolve({ data: [] }),
    ]);

    const messagesList = messagesRes.data ?? [];
    const receiptsList = receiptsRes.data ?? [];
    const stats = computeDashboardStats(
      ideasList.map((i) => ({ id: i.id, status: i.status as IdeaStatus })),
      messagesList.map((m) => ({
        idea_id: m.idea_id,
        sender_id: m.sender_id,
        created_at: m.created_at,
      })),
      receiptsList,
      user.id,
    );

    const receiptMap = new Map<string, number>();
    for (const r of receiptsList) {
      receiptMap.set(r.idea_id, new Date(r.last_read_at).getTime());
    }

    const unreadByIdea = new Map<string, number>();
    const latestMsgByIdea = new Map<string, (typeof messagesList)[number]>();
    for (const m of messagesList) {
      if (!latestMsgByIdea.has(m.idea_id)) {
        latestMsgByIdea.set(m.idea_id, m);
      }
      if (m.sender_id !== user.id) {
        const lastRead = receiptMap.get(m.idea_id) ?? 0;
        if (new Date(m.created_at).getTime() > lastRead) {
          unreadByIdea.set(m.idea_id, (unreadByIdea.get(m.idea_id) ?? 0) + 1);
        }
      }
    }

    const formatIdeaItem = (row: (typeof ideasList)[number]) => {
      const cat = Array.isArray(row.category) ? row.category[0] : row.category;
      const authorRaw = Array.isArray(row.author) ? row.author[0] : row.author;
      const roleObj = authorRaw
        ? Array.isArray(authorRaw.roles)
          ? authorRaw.roles[0]
          : authorRaw.roles
        : null;
      return {
        id: row.id,
        idea_number: row.idea_number,
        idea_code: formatIdeaCode(row.idea_number),
        title: row.title,
        priority: row.priority,
        status: row.status,
        message_count: row.message_count,
        last_message_at: row.last_message_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
        unread_count: unreadByIdea.get(row.id) ?? 0,
        category: cat,
        author: authorRaw
          ? {
              id: authorRaw.id,
              username: authorRaw.username,
              display_name: authorRaw.display_name,
              avatar_url: authorRaw.avatar_url,
              deleted_at: authorRaw.deleted_at,
              role: ((roleObj as { slug?: RoleSlug } | null)?.slug ?? "admin") as RoleSlug,
            }
          : null,
      };
    };

    const ideaLookup = new Map(ideasList.map((i) => [i.id, i]));
    const recentIdeas = ideasList.slice(0, 6).map(formatIdeaItem);
    const recentlyUpdated = [...ideasList]
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
      )
      .slice(0, 6)
      .map(formatIdeaItem);

    const latestConversations = [...ideasList]
      .filter((i) => i.last_message_at !== null)
      .sort(
        (a, b) =>
          new Date(b.last_message_at ?? 0).getTime() -
          new Date(a.last_message_at ?? 0).getTime(),
      )
      .slice(0, 6)
      .map((idea) => {
        const lastMsg = latestMsgByIdea.get(idea.id);
        const senderRaw = lastMsg
          ? Array.isArray(lastMsg.sender)
            ? lastMsg.sender[0]
            : lastMsg.sender
          : null;
        return {
          idea_id: idea.id,
          idea_code: formatIdeaCode(idea.idea_number),
          idea_title: idea.title,
          status: idea.status,
          unread_count: unreadByIdea.get(idea.id) ?? 0,
          last_message_at: idea.last_message_at,
          last_message_preview:
            lastMsg?.content?.trim() || "แนบรูปภาพประกอบ",
          last_sender_name: senderRaw?.display_name ?? "สมาชิก",
        };
      });

    const activityTimeline = (statusHistoryRes.data ?? []).map((entry) => {
      const idea = ideaLookup.get(entry.idea_id);
      const actorRaw = Array.isArray(entry.actor)
        ? entry.actor[0]
        : entry.actor;
      return {
        id: entry.id,
        idea_id: entry.idea_id,
        idea_code: idea ? formatIdeaCode(idea.idea_number) : "SC-0000",
        idea_title: idea?.title ?? "ข้อเสนอ",
        from_status: entry.from_status,
        to_status: entry.to_status,
        note: entry.note,
        created_at: entry.created_at,
        actor_name: actorRaw?.display_name ?? "ระบบ",
      };
    });

    return jsonOk({
      workspaceName: settings.workspace_name,
      stats,
      recentIdeas,
      recentlyUpdated,
      activityTimeline,
      latestConversations,
    });
  } catch (err) {
    return jsonError(err);
  }
}
