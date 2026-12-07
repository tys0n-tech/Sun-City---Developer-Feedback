import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { getStorageProvider } from "@/lib/storage/factory";
import { sanitizeDownloadImageMime } from "@/lib/security/magic-bytes";
import type { StorageProviderType } from "@/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    await requireAuth({ allowForcePasswordChange: true });
    const { userId } = await context.params;
    const admin = createAdminSupabaseClient();

    const { data: session } = await admin
      .from("upload_sessions")
      .select("storage_provider, storage_key, mime_type")
      .eq("user_id", userId)
      .eq("context", "avatar")
      .eq("status", "consumed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!session?.storage_key) {
      throw new AppError("AVATAR_NOT_FOUND", "ไม่พบรูปโปรไฟล์", 404);
    }

    const safeContentType = sanitizeDownloadImageMime(session.mime_type);
    const settings = await getSystemSettings();
    const provider = getStorageProvider(
      session.storage_provider as StorageProviderType,
      settings,
    );
    const result = await provider.getReadStream(
      session.storage_key,
      safeContentType,
    );

    if (result.redirectUrl) {
      return NextResponse.redirect(result.redirectUrl, {
        status: 302,
        headers: { "Cache-Control": "private, max-age=50" },
      });
    }

    if (!result.stream) {
      throw new AppError("AVATAR_STREAM_ERROR", "ไม่สามารถโหลดรูปโปรไฟล์ได้", 502);
    }

    return new Response(result.stream, {
      status: 200,
      headers: {
        "Content-Type": safeContentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
