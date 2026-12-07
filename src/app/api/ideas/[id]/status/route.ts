import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { changeStatusSchema } from "@/lib/validation/schemas";
import { evaluateStatusTransition } from "@/lib/security/rbac";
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
    const { user } = await requireAuth();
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
    const check = evaluateStatusTransition({
      role: user.role,
      userId: user.id,
      ideaCreatedBy: idea.created_by,
      fromStatus,
      toStatus: status,
      note,
    });
    if (!check.allowed) {
      throw new AppError(
        check.code ?? "FORBIDDEN",
        check.message ?? "ไม่มีสิทธิ์เปลี่ยนสถานะข้อเสนอนี้",
        check.httpStatus ?? 403,
      );
    }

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

    const assignedIds = new Set<string>(
      (assignments ?? []).map((a) => a.developer_id),
    );

    // When creator sends back from "testing" -> "in_progress" or closes "testing" -> "completed",
    // also notify whoever moved it to "testing" in case they weren't explicitly assigned.
    if (fromStatus === "testing" && (status === "in_progress" || status === "completed")) {
      const { data: lastTesting } = await admin
        .from("idea_status_history")
        .select("changed_by")
        .eq("idea_id", id)
        .eq("to_status", "testing")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastTesting?.changed_by) {
        assignedIds.add(lastTesting.changed_by);
      }
    }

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
      previousStatus: fromStatus,
      newStatus: status,
      statusNote: note?.trim() || null,
      assignedDeveloperIds: Array.from(assignedIds),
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
