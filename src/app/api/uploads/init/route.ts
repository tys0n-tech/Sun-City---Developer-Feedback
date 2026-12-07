import crypto from "node:crypto";
import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { initUploadSchema } from "@/lib/validation/schemas";
import { getSystemSettings } from "@/lib/settings/service";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { initUploadWithFallback } from "@/lib/storage/factory";
import { canManageWorkflow, canViewIdea } from "@/lib/security/rbac";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logActivity } from "@/lib/audit/logger";

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth();
    const limit = checkRateLimit(`upload-init:${user.id}`, 40, 60_000);
    if (!limit.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        "อัปโหลดไฟล์ถี่เกินไป กรุณารอสักครู่แล้วลองใหม่",
        429,
      );
    }

    const body = await request.json();
    const input = initUploadSchema.parse(body);
    const settings = await getSystemSettings();

    const maxBytes = settings.max_file_size_mb * 1024 * 1024;
    if (input.totalSize > maxBytes) {
      throw new AppError(
        "FILE_TOO_LARGE",
        `ขนาดไฟล์เกินกำหนด (สูงสุด ${settings.max_file_size_mb} MB)`,
        400,
      );
    }

    if (!settings.allowed_mime_types.includes(input.mimeType.toLowerCase())) {
      throw new AppError(
        "DISALLOWED_FILE_TYPE",
        `ไม่อนุญาตให้อัปโหลดไฟล์ประเภท ${input.mimeType}`,
        400,
      );
    }

    const admin = createAdminSupabaseClient();

    if (input.context === "idea_resolution" && !canManageWorkflow(user.role)) {
      throw new AppError(
        "FORBIDDEN",
        "เฉพาะ Developer หรือ Super Admin เท่านั้นที่แนบภาพผลลัพธ์การแก้ไขได้",
        403,
      );
    }

    if (input.ideaId) {
      const { data: idea } = await admin
        .from("ideas")
        .select("id, created_by, deleted_at")
        .eq("id", input.ideaId)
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
        throw new AppError("FORBIDDEN", "คุณไม่มีสิทธิ์เข้าถึงข้อเสนอนี้", 403);
      }
    }

    const sessionId = crypto.randomUUID();
    const initResult = await initUploadWithFallback(settings, {
      sessionId,
      userId: user.id,
      context: input.context,
      fileName: input.fileName,
      mimeType: input.mimeType.toLowerCase(),
      totalSize: input.totalSize,
    });

    const { error: insertErr } = await admin.from("upload_sessions").insert({
      id: sessionId,
      user_id: user.id,
      context: input.context,
      idea_id: input.ideaId ?? null,
      storage_provider: initResult.provider,
      file_name: input.fileName,
      mime_type: input.mimeType.toLowerCase(),
      total_size: input.totalSize,
      chunk_size: initResult.chunkSize,
      uploaded_bytes: 0,
      external_session_uri: initResult.externalSessionUri ?? null,
      storage_key: initResult.storageKey,
      width: input.width ?? null,
      height: input.height ?? null,
      status: "initiated",
    });

    if (insertErr) {
      throw new AppError(
        "UPLOAD_INIT_DB_ERROR",
        `ไม่สามารถสร้างเซสชันอัปโหลดได้: ${insertErr.message}`,
        500,
      );
    }

    if (initResult.fallbackUsed) {
      await logActivity({
        actorId: user.id,
        action: "upload_attachment",
        targetType: "upload_session",
        targetId: sessionId,
        metadata: {
          fallbackUsed: true,
          fallbackTo: initResult.provider,
          fallbackReason: initResult.fallbackReason,
        },
        request,
      });
    }

    return jsonOk(
      {
        sessionId,
        provider: initResult.provider,
        uploadMode: initResult.uploadMode,
        chunkSize: initResult.chunkSize,
        tusEndpoint: initResult.tusEndpoint,
        bucketName: initResult.bucketName,
        storageKey: initResult.storageKey,
        fallbackUsed: Boolean(initResult.fallbackUsed),
      },
      201,
    );
  } catch (err) {
    return jsonError(err);
  }
}
