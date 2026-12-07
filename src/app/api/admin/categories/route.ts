import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { adminCategorySchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { slugifyCategory } from "@/lib/admin/helpers";
import { logActivity } from "@/lib/audit/logger";

export async function POST(request: Request) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const body = await request.json();
    const input = adminCategorySchema.parse(body);

    const slug = input.slug || slugifyCategory(input.name);
    const admin = createAdminSupabaseClient();

    const { data, error } = await admin
      .from("categories")
      .insert({
        name: input.name,
        slug,
        description: input.description ?? null,
        color: input.color,
        icon: input.icon,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        throw new AppError("CATEGORY_EXISTS", "หมวดหมู่หรือ Slug นี้มีอยู่แล้ว", 409);
      }
      throw new AppError("CATEGORY_CREATE_FAILED", error?.message ?? "", 500);
    }

    await logActivity({
      actorId: actor.id,
      action: "category_updated",
      targetType: "category",
      targetId: data.id,
      metadata: { operation: "create", name: data.name },
      request,
    });

    return jsonOk({ category: data }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
