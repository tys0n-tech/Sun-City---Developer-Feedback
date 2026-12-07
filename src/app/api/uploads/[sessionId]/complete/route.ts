import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { getStorageProvider } from "@/lib/storage/factory";
import { logActivity } from "@/lib/audit/logger";

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { sessionId } = await context.params;
    const admin = createAdminSupabaseClient();

    const { data: session } = await admin
      .from("upload_sessions")
      .select("*")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .single();

    if (!session) {
      throw new AppError("UPLOAD_SESSION_NOT_FOUND", "ไม่พบเซสชันอัปโหลด", 404);
    }

    if (session.status === "completed" || session.status === "consumed") {
      return jsonOk({
        sessionId: session.id,
        status: session.status,
        storageProvider: session.storage_provider,
      });
    }

    if (session.storage_provider === "supabase") {
      if (!session.storage_key) {
        throw new AppError("INVALID_SESSION", "ไม่พบตำแหน่งไฟล์ใน Storage", 400);
      }
      const settings = await getSystemSettings();
      const provider = getStorageProvider("supabase", settings);

      try {
        await provider.verifyUploadedObject?.({
          storageKey: session.storage_key,
          declaredMime: session.mime_type,
          allowedMimes: settings.allowed_mime_types,
          expectedSize: Number(session.total_size),
        });
      } catch (verifyErr) {
        await admin
          .from("upload_sessions")
          .update({ status: "failed" })
          .eq("id", sessionId);
        throw verifyErr;
      }

      await admin
        .from("upload_sessions")
        .update({
          uploaded_bytes: session.total_size,
          status: "completed",
        })
        .eq("id", sessionId);

      await logActivity({
        actorId: user.id,
        action: "upload_attachment",
        targetType: "upload_session",
        targetId: sessionId,
        metadata: {
          provider: "supabase",
          fileName: session.file_name,
          fileSize: session.total_size,
        },
        request,
      });

      return jsonOk({
        sessionId: session.id,
        status: "completed",
        storageProvider: session.storage_provider,
      });
    }

    throw new AppError(
      "UPLOAD_INCOMPLETE",
      "การอัปโหลดชิ้นไฟล์ยังไม่สมบูรณ์ กรุณาส่งชิ้นไฟล์ให้ครบก่อนยืนยัน",
      400,
    );
  } catch (err) {
    return jsonError(err);
  }
}
