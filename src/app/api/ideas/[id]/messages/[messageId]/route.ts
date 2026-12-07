import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { canDeleteMessage, canViewIdea } from "@/lib/security/rbac";
import { logActivity } from "@/lib/audit/logger";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; messageId: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id: ideaId, messageId } = await context.params;
    const settings = await getSystemSettings();
    const admin = createAdminSupabaseClient();

    const { data: idea } = await admin
      .from("ideas")
      .select("id, created_by")
      .eq("id", ideaId)
      .is("deleted_at", null)
      .maybeSingle();

    if (
      !idea ||
      !canViewIdea(
        user.role,
        user.id,
        idea.created_by,
        settings.admins_can_view_all_ideas,
      )
    ) {
      throw new AppError("FORBIDDEN", "คุณไม่มีสิทธิ์เข้าถึงห้องสนทนานี้", 403);
    }

    const { data: msg } = await admin
      .from("messages")
      .select("id, idea_id, sender_id, deleted_at")
      .eq("id", messageId)
      .eq("idea_id", ideaId)
      .maybeSingle();

    if (!msg || msg.deleted_at) {
      throw new AppError("MESSAGE_NOT_FOUND", "ไม่พบข้อความนี้", 404);
    }

    if (!canDeleteMessage(user.role, user.id, msg.sender_id)) {
      throw new AppError(
        "FORBIDDEN",
        "คุณสามารถลบได้เฉพาะข้อความของตนเองเท่านั้น",
        403,
      );
    }

    const now = new Date().toISOString();
    const { error: msgErr } = await admin
      .from("messages")
      .update({ deleted_at: now, content: "" })
      .eq("id", messageId);

    if (msgErr) {
      throw new AppError("MESSAGE_DELETE_FAILED", msgErr.message, 500);
    }

    const { error: attErr } = await admin
      .from("message_attachments")
      .update({ deleted_at: now })
      .eq("message_id", messageId);

    if (attErr) {
      throw new AppError("ATTACHMENT_DELETE_FAILED", attErr.message, 500);
    }

    await logActivity({
      actorId: user.id,
      action: "delete_message",
      targetType: "message",
      targetId: messageId,
      metadata: { ideaId, originalSenderId: msg.sender_id },
      request,
    });

    return jsonOk({ ok: true, deletedAt: now });
  } catch (err) {
    return jsonError(err);
  }
}
