import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { updateResolutionSchema } from "@/lib/validation/schemas";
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
    const input = updateResolutionSchema.parse(body);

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
    const shouldMoveToRecheck =
      Boolean(input.submitForRecheck) &&
      fromStatus !== "testing" &&
      fromStatus !== "completed";

    const { error } = await admin
      .from("ideas")
      .update({
        resolution_notes: input.resolutionNotes || null,
        ...(shouldMoveToRecheck ? { status: "testing" } : {}),
      })
      .eq("id", id);

    if (error) {
      throw new AppError("RESOLUTION_UPDATE_FAILED", error.message, 500);
    }

    if (input.uploadSessionIds.length > 0) {
      const { data: sessions } = await admin
        .from("upload_sessions")
        .select("*")
        .in("id", input.uploadSessionIds)
        .eq("user_id", user.id)
        .eq("context", "idea_resolution")
        .eq("status", "completed");

      const validSessions = (sessions ?? []).filter((s) => Boolean(s.storage_key));
      if (validSessions.length > 0) {
        await admin.from("idea_attachments").insert(
          validSessions.map((s) => ({
            idea_id: id,
            uploaded_by: user.id,
            attachment_kind: "resolution",
            storage_provider: s.storage_provider,
            storage_key: s.storage_key,
            file_name: s.file_name,
            mime_type: s.mime_type,
            file_size: s.total_size,
            width: s.width,
            height: s.height,
          })),
        );
        await admin
          .from("upload_sessions")
          .update({ status: "consumed", idea_id: id })
          .in(
            "id",
            validSessions.map((s) => s.id),
          );
      }
    }

    const ideaCode = formatIdeaCode(idea.idea_number);

    if (shouldMoveToRecheck) {
      await admin.from("idea_status_history").insert({
        idea_id: id,
        from_status: fromStatus,
        to_status: "testing",
        changed_by: user.id,
        note: input.resolutionNotes?.trim()
          ? `ส่งกลับให้ผู้แจ้งรีเช็ค: ${input.resolutionNotes.trim().slice(0, 400)}`
          : "ส่งกลับให้ผู้แจ้งรีเช็คผลการแก้ไข",
      });

      const { data: assignments } = await admin
        .from("idea_assignments")
        .select("developer_id")
        .eq("idea_id", id)
        .eq("is_active", true);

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
        newStatus: "testing",
        assignedDeveloperIds: (assignments ?? []).map((a) => a.developer_id),
      });
    }

    await logActivity({
      actorId: user.id,
      action: "edit_idea",
      targetType: "idea",
      targetId: id,
      metadata: {
        ideaCode,
        resolutionUpdated: true,
        attachmentsAdded: input.uploadSessionIds.length,
        submittedForRecheck: shouldMoveToRecheck,
      },
      request,
    });

    return jsonOk({ ok: true, submittedForRecheck: shouldMoveToRecheck });
  } catch (err) {
    return jsonError(err);
  }
}
