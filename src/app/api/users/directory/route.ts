import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { RoleSlug } from "@/types/database";

export async function GET(request: Request) {
  try {
    await requireAuth();
    const { searchParams } = new URL(request.url);
    const roleFilter = searchParams.get("role");

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from("users")
      .select("id, username, display_name, avatar_url, deleted_at, roles(slug)")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("display_name", { ascending: true });

    if (error) {
      throw new AppError("DIRECTORY_FETCH_FAILED", error.message, 500);
    }

    const users = (data ?? [])
      .map((row) => {
        const roleObj = Array.isArray(row.roles) ? row.roles[0] : row.roles;
        const role = (roleObj as { slug?: RoleSlug } | null)?.slug ?? "admin";
        return {
          id: row.id,
          username: row.username,
          display_name: row.display_name,
          avatar_url: row.avatar_url,
          role,
          deleted_at: row.deleted_at,
        };
      })
      .filter((u) => {
        if (!roleFilter) return true;
        if (roleFilter === "developer") {
          return u.role === "developer" || u.role === "super_admin";
        }
        return u.role === roleFilter;
      });

    const res = jsonOk({ users });
    res.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=60");
    return res;
  } catch (err) {
    return jsonError(err);
  }
}
