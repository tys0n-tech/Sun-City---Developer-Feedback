import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { canDeleteMessage } from "@/lib/security/rbac";
import { logActivity } from "@/lib/audit/logger";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; messageId: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id: ideaId, messageId } = await context.params;
    const admin = createAdminSupabaseClient();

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
    await admin
      .from("messages")
      .update({ deleted_at: now, content: "" })
      .eq("id", messageId);

    await admin
      .from("message_attachments")
      .update({ deleted_at: now })
      .eq("message_id", messageId);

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
