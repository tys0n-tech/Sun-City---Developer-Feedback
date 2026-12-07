import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { updateResolutionSchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatIdeaCode } from "@/lib/format";
import { logActivity } from "@/lib/audit/logger";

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
      .select("id, idea_number")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!idea) {
      throw new AppError("IDEA_NOT_FOUND", "ไม่พบข้อเสนอนี้", 404);
    }

    const { error } = await admin
      .from("ideas")
      .update({ resolution_notes: input.resolutionNotes || null })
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

    await logActivity({
      actorId: user.id,
      action: "edit_idea",
      targetType: "idea",
      targetId: id,
      metadata: {
        ideaCode: formatIdeaCode(idea.idea_number),
        resolutionUpdated: true,
        attachmentsAdded: input.uploadSessionIds.length,
      },
      request,
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
