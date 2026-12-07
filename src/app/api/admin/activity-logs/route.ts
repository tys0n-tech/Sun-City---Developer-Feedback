import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { RoleSlug } from "@/types/database";

export async function GET(request: Request) {
  try {
    await requireRole(["super_admin"]);
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action")?.trim() || "";
    const actorId = searchParams.get("actorId")?.trim() || "";
    const from = searchParams.get("from")?.trim() || "";
    const to = searchParams.get("to")?.trim() || "";
    const q = searchParams.get("q")?.trim().toLowerCase() || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 40)));

    const admin = createAdminSupabaseClient();
    let query = admin
      .from("activity_logs")
      .select(
        "id, action, target_type, target_id, metadata, ip_address, user_agent, created_at, actor:users!activity_logs_actor_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
      )
      .order("created_at", { ascending: false })
      .limit(500);

    if (action) query = query.eq("action", action);
    if (actorId) query = query.eq("actor_id", actorId);
    if (from) query = query.gte("created_at", from);
    if (to) query = query.lte("created_at", to);

    const { data, error } = await query;
    if (error) {
      throw new AppError("ACTIVITY_LOGS_FETCH_FAILED", error.message, 500);
    }

    const mapped = (data ?? [])
      .map((row) => {
        const actorRaw = Array.isArray(row.actor) ? row.actor[0] : row.actor;
        const roleObj = actorRaw
          ? Array.isArray(actorRaw.roles)
            ? actorRaw.roles[0]
            : actorRaw.roles
          : null;
        return {
          id: row.id,
          action: row.action,
          target_type: row.target_type,
          target_id: row.target_id,
          metadata: row.metadata ?? {},
          ip_address: row.ip_address,
          user_agent: row.user_agent,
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
      })
      .filter((item) => {
        if (!q) return true;
        const haystack = `${item.action} ${item.actor?.display_name ?? ""} ${item.actor?.username ?? ""} ${JSON.stringify(item.metadata)}`.toLowerCase();
        return haystack.includes(q);
      });

    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const logs = mapped.slice((page - 1) * limit, page * limit);

    return jsonOk({
      logs,
      pagination: { page, limit, total, totalPages },
    });
  } catch (err) {
    return jsonError(err);
  }
}
