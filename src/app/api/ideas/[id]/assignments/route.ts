import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { updateAssignmentsSchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatIdeaCode } from "@/lib/format";
import { dispatchNotifications } from "@/lib/notifications/dispatcher";
import { logActivity } from "@/lib/audit/logger";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireRole(["developer", "super_admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const { developerIds } = updateAssignmentsSchema.parse(body);
    const uniqueDevIds = Array.from(new Set(developerIds));

    const admin = createAdminSupabaseClient();
    const { data: idea } = await admin
      .from("ideas")
      .select("id, idea_number, title, created_by")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!idea) {
      throw new AppError("IDEA_NOT_FOUND", "ไม่พบข้อเสนอนี้", 404);
    }

    // Verify every target developer is active developer/super_admin
    if (uniqueDevIds.length > 0) {
      const { data: validDevs } = await admin
        .from("users")
        .select("id, roles!inner(slug)")
        .in("id", uniqueDevIds)
        .eq("is_active", true)
        .is("deleted_at", null)
        .in("roles.slug", ["developer", "super_admin"]);

      if ((validDevs ?? []).length !== uniqueDevIds.length) {
        throw new AppError(
          "INVALID_DEVELOPER",
          "ผู้รับผิดชอบต้องเป็น Developer หรือ Super Admin ที่เปิดใช้งานอยู่เท่านั้น",
          400,
        );
      }
    }

    const { data: currentRows } = await admin
      .from("idea_assignments")
      .select("id, developer_id")
      .eq("idea_id", id)
      .eq("is_active", true);

    const currentIds = new Set((currentRows ?? []).map((r) => r.developer_id));
    const toRemove = (currentRows ?? [])
      .filter((r) => !uniqueDevIds.includes(r.developer_id))
      .map((r) => r.id);
    const toAdd = uniqueDevIds.filter((devId) => !currentIds.has(devId));

    if (toRemove.length > 0) {
      await admin
        .from("idea_assignments")
        .update({ is_active: false, unassigned_at: new Date().toISOString() })
        .in("id", toRemove);
    }

    if (toAdd.length > 0) {
      await admin.from("idea_assignments").insert(
        toAdd.map((devId) => ({
          idea_id: id,
          developer_id: devId,
          assigned_by: user.id,
          is_active: true,
        })),
      );
    }

    await admin
      .from("ideas")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", id);

    const ideaCode = formatIdeaCode(idea.idea_number);
    if (toAdd.length > 0 || toRemove.length > 0) {
      await dispatchNotifications({
        actorId: user.id,
        actorName: user.display_name,
        actorRole: user.role,
        ideaId: id,
        ideaCode,
        ideaTitle: idea.title,
        ideaCreatorId: idea.created_by,
        event: "assigned",
        newlyAssignedIds: toAdd,
      });

      await logActivity({
        actorId: user.id,
        action: "assign_developer",
        targetType: "idea",
        targetId: id,
        metadata: {
          ideaCode,
          developerIds: uniqueDevIds,
          added: toAdd,
          removedCount: toRemove.length,
        },
        request,
      });
    }

    return jsonOk({ developerIds: uniqueDevIds });
  } catch (err) {
    return jsonError(err);
  }
}
