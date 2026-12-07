import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { adminUpdateCategorySchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/audit/logger";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdateCategorySchema.parse(body);

    const admin = createAdminSupabaseClient();
    const updates: Record<string, unknown> = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.description !== undefined) updates.description = input.description;
    if (input.color !== undefined) updates.color = input.color;
    if (input.icon !== undefined) updates.icon = input.icon;
    if (input.sortOrder !== undefined) updates.sort_order = input.sortOrder;
    if (input.isActive !== undefined) updates.is_active = input.isActive;

    const { data, error } = await admin
      .from("categories")
      .update(updates)
      .eq("id", id)
      .is("deleted_at", null)
      .select("*")
      .single();

    if (error || !data) {
      throw new AppError("CATEGORY_UPDATE_FAILED", error?.message ?? "ไม่พบหมวดหมู่", 404);
    }

    await logActivity({
      actorId: actor.id,
      action: "category_updated",
      targetType: "category",
      targetId: id,
      metadata: { operation: "update", fields: Object.keys(updates) },
      request,
    });

    return jsonOk({ category: data });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const { id } = await context.params;
    const admin = createAdminSupabaseClient();

    await admin
      .from("categories")
      .update({ is_active: false, deleted_at: new Date().toISOString() })
      .eq("id", id);

    await logActivity({
      actorId: actor.id,
      action: "category_updated",
      targetType: "category",
      targetId: id,
      metadata: { operation: "delete" },
      request,
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
