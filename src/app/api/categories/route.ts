import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth();
    const { searchParams } = new URL(request.url);
    const includeInactive =
      searchParams.get("includeInactive") === "true" &&
      user.role === "super_admin";

    const admin = createAdminSupabaseClient();
    let query = admin
      .from("categories")
      .select("id, slug, name, description, color, icon, sort_order, is_active")
      .is("deleted_at", null)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (!includeInactive) {
      query = query.eq("is_active", true);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError("CATEGORIES_FETCH_FAILED", error.message, 500);
    }

    const res = jsonOk({ categories: data ?? [] });
    res.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=60");
    return res;
  } catch (err) {
    return jsonError(err);
  }
}
