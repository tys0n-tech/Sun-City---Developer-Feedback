import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { RoleSlug } from "@/types/database";

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth();
    const { searchParams } = new URL(request.url);
    const filter = searchParams.get("filter") === "unread" ? "unread" : "all";
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 40)));

    const admin = createAdminSupabaseClient();
    let query = admin
      .from("notifications")
      .select(
        "id, type, title, body, idea_id, message_id, is_read, read_at, created_at, actor:users!notifications_actor_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
      )
      .eq("recipient_id", user.id)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (filter === "unread") {
      query = query.eq("is_read", false);
    }

    const [{ data, error }, { count: unreadCount }] = await Promise.all([
      query,
      admin
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", user.id)
        .eq("is_read", false),
    ]);

    if (error) {
      throw new AppError("NOTIFICATIONS_FETCH_FAILED", error.message, 500);
    }

    const notifications = (data ?? []).map((row) => {
      const actorRaw = Array.isArray(row.actor) ? row.actor[0] : row.actor;
      const roleObj = actorRaw
        ? Array.isArray(actorRaw.roles)
          ? actorRaw.roles[0]
          : actorRaw.roles
        : null;
      return {
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        idea_id: row.idea_id,
        message_id: row.message_id,
        is_read: row.is_read,
        read_at: row.read_at,
        created_at: row.created_at,
        actor: actorRaw
          ? {
              id: actorRaw.id,
              username: actorRaw.username,
              display_name: actorRaw.display_name,
              avatar_url: actorRaw.avatar_url,
              deleted_at: actorRaw.deleted_at,
              role: ((roleObj as { slug?: RoleSlug } | null)?.slug ?? "admin") as RoleSlug,
            }
          : null,
      };
    });

    return jsonOk({
      notifications,
      unreadCount: unreadCount ?? 0,
    });
  } catch (err) {
    return jsonError(err);
  }
}
