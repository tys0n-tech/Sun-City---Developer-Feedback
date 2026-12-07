import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { changeStatusSchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatIdeaCode } from "@/lib/format";
import { dispatchNotifications } from "@/lib/notifications/dispatcher";
import { logActivity } from "@/lib/audit/logger";
import type { IdeaStatus } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireRole(["developer", "super_admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const { status, note } = changeStatusSchema.parse(body);

    const admin = createAdminSupabaseClient();
    const { data: idea } = await admin
      .from("ideas")
      .select("id, idea_number, title, status, created_by")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!idea) {
      throw new AppError("IDEA_NOT_FOUND", "ไม่พบข้อเสนอนี้", 404);
    }

    const fromStatus = idea.status as IdeaStatus;
    if (fromStatus === status && !note) {
      return jsonOk({ status });
    }

    const { error: updateErr } = await admin
      .from("ideas")
      .update({ status })
      .eq("id", id);

    if (updateErr) {
      throw new AppError("STATUS_UPDATE_FAILED", updateErr.message, 500);
    }

    await admin.from("idea_status_history").insert({
      idea_id: id,
      from_status: fromStatus,
      to_status: status,
      changed_by: user.id,
      note: note?.trim() || null,
    });

    const { data: assignments } = await admin
      .from("idea_assignments")
      .select("developer_id")
      .eq("idea_id", id)
      .eq("is_active", true);

    const ideaCode = formatIdeaCode(idea.idea_number);
    await dispatchNotifications({
      actorId: user.id,
      actorName: user.display_name,
      actorRole: user.role,
      ideaId: id,
      ideaCode,
      ideaTitle: idea.title,
      ideaCreatorId: idea.created_by,
      event: "status_changed",
      newStatus: status,
      assignedDeveloperIds: (assignments ?? []).map((a) => a.developer_id),
    });

    await logActivity({
      actorId: user.id,
      action: "change_status",
      targetType: "idea",
      targetId: id,
      metadata: {
        ideaCode,
        fromStatus,
        toStatus: status,
        note: note?.trim() || null,
      },
      request,
    });

    return jsonOk({ status, fromStatus });
  } catch (err) {
    return jsonError(err);
  }
}
