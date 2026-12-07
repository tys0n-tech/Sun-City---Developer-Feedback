import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { getStorageProvider } from "@/lib/storage/factory";
import { canViewIdea } from "@/lib/security/rbac";
import { sanitizeDownloadImageMime } from "@/lib/security/magic-bytes";
import type { StorageProviderType } from "@/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ kind: string; id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { kind, id } = await context.params;
    if (kind !== "idea" && kind !== "message") {
      throw new AppError("INVALID_ATTACHMENT_KIND", "ประเภทไฟล์แนบไม่ถูกต้อง", 400);
    }

    const admin = createAdminSupabaseClient();
    const table = kind === "idea" ? "idea_attachments" : "message_attachments";

    const { data: attachment } = await admin
      .from(table)
      .select(
        "id, idea_id, storage_provider, storage_key, file_name, mime_type, deleted_at",
      )
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!attachment) {
      throw new AppError("ATTACHMENT_NOT_FOUND", "ไม่พบไฟล์แนบ", 404);
    }

    const { data: idea } = await admin
      .from("ideas")
      .select("id, created_by, deleted_at")
      .eq("id", attachment.idea_id)
      .is("deleted_at", null)
      .maybeSingle();

    const settings = await getSystemSettings();
    if (
      !idea ||
      !canViewIdea(
        user.role,
        user.id,
        idea.created_by,
        settings.admins_can_view_all_ideas,
      )
    ) {
      throw new AppError("FORBIDDEN", "คุณไม่มีสิทธิ์เปิดดูไฟล์แนบนี้", 403);
    }

    const safeContentType = sanitizeDownloadImageMime(attachment.mime_type);
    const provider = getStorageProvider(
      attachment.storage_provider as StorageProviderType,
      settings,
    );
    const result = await provider.getReadStream(
      attachment.storage_key,
      safeContentType,
    );

    if (result.redirectUrl) {
      return NextResponse.redirect(result.redirectUrl, {
        status: 302,
        headers: { "Cache-Control": "private, max-age=50" },
      });
    }

    if (!result.stream) {
      throw new AppError("ATTACHMENT_STREAM_ERROR", "ไม่สามารถโหลดรูปภาพได้", 502);
    }

    const headers = new Headers({
      "Content-Type": safeContentType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(attachment.file_name)}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    });
    if (result.contentLength) {
      headers.set("Content-Length", String(result.contentLength));
    }

    return new Response(result.stream, { status: 200, headers });
  } catch (err) {
    return jsonError(err);
  }
}
