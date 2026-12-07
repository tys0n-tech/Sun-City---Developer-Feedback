import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { getStorageProvider } from "@/lib/storage/factory";
import { parseContentRangeHeader } from "@/lib/upload/chunk-math";
import { logActivity } from "@/lib/audit/logger";

export async function PUT(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { sessionId } = await context.params;
    const rangeHeader = request.headers.get("content-range") ?? "";
    const { start, end, total } = parseContentRangeHeader(rangeHeader);

    const admin = createAdminSupabaseClient();
    const { data: session, error: sessionErr } = await admin
      .from("upload_sessions")
      .select("*")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .single();

    if (sessionErr || !session) {
      throw new AppError("UPLOAD_SESSION_NOT_FOUND", "ไม่พบเซสชันอัปโหลด", 404);
    }

    if (session.status === "completed" || session.status === "consumed") {
      return jsonOk({
        completed: true,
        uploadedBytes: session.total_size,
        storageKey: session.storage_key,
      });
    }

    if (new Date(session.expires_at).getTime() < Date.now()) {
      await admin
        .from("upload_sessions")
        .update({ status: "expired" })
        .eq("id", sessionId);
      throw new AppError(
        "UPLOAD_SESSION_EXPIRED",
        "เซสชันอัปโหลดหมดอายุ กรุณาเริ่มใหม่",
        410,
      );
    }

    if (total !== Number(session.total_size)) {
      throw new AppError(
        "SIZE_MISMATCH",
        "ขนาดไฟล์ใน Content-Range ไม่ตรงกับเซสชันอัปโหลด",
        400,
      );
    }

    if (session.storage_provider !== "google_drive" || !session.external_session_uri) {
      throw new AppError(
        "INVALID_UPLOAD_MODE",
        "เซสชันนี้ไม่ได้ใช้โหมด Chunk Proxy",
        400,
      );
    }

    const chunkBytes = new Uint8Array(await request.arrayBuffer());
    const expectedLen = end - start + 1;
    if (chunkBytes.byteLength !== expectedLen) {
      throw new AppError(
        "CHUNK_SIZE_MISMATCH",
        `ขนาดชิ้นไฟล์ไม่ตรงกับช่วงไบต์ (${chunkBytes.byteLength} !== ${expectedLen})`,
        400,
      );
    }

    const settings = await getSystemSettings();
    const provider = getStorageProvider("google_drive", settings);
    if (!provider.uploadChunk) {
      throw new AppError("UNSUPPORTED_OPERATION", "Storage ไม่รองรับการส่ง Chunk", 500);
    }

    const result = await provider.uploadChunk({
      sessionUri: session.external_session_uri,
      chunk: chunkBytes,
      start,
      end,
      totalSize: total,
      declaredMime: session.mime_type,
      allowedMimes: settings.allowed_mime_types,
    });

    await admin
      .from("upload_sessions")
      .update({
        uploaded_bytes: result.uploadedBytes,
        storage_key: result.storageKey ?? session.storage_key,
        status: result.completed ? "completed" : "uploading",
      })
      .eq("id", sessionId);

    if (result.completed) {
      await logActivity({
        actorId: user.id,
        action: "upload_attachment",
        targetType: "upload_session",
        targetId: sessionId,
        metadata: {
          provider: "google_drive",
          fileName: session.file_name,
          fileSize: session.total_size,
        },
        request,
      });
    }

    return jsonOk({
      completed: result.completed,
      uploadedBytes: result.uploadedBytes,
      storageKey: result.storageKey ?? null,
    });
  } catch (err) {
    return jsonError(err);
  }
}
