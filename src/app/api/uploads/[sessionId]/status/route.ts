import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { getStorageProvider } from "@/lib/storage/factory";

export async function GET(
  _request: Request,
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

    let uploadedBytes = Number(session.uploaded_bytes);
    let currentStatus = session.status;

    if (
      session.storage_provider === "google_drive" &&
      session.external_session_uri &&
      session.status !== "completed" &&
      session.status !== "consumed"
    ) {
      const settings = await getSystemSettings();
      const provider = getStorageProvider("google_drive", settings);
      if (provider.queryResumableOffset) {
        const probe = await provider.queryResumableOffset(
          session.external_session_uri,
          Number(session.total_size),
        );
        uploadedBytes = probe.uploadedBytes;
        const updates: Record<string, unknown> = {
          uploaded_bytes: uploadedBytes,
        };
        if (probe.completed && probe.storageKey) {
          updates.status = "completed";
          updates.storage_key = probe.storageKey;
          currentStatus = "completed";
        }
        await admin
          .from("upload_sessions")
          .update(updates)
          .eq("id", sessionId);
      }
    }

    return jsonOk({
      sessionId: session.id,
      status: currentStatus,
      provider: session.storage_provider,
      uploadedBytes,
      totalSize: Number(session.total_size),
      chunkSize: Number(session.chunk_size),
    });
  } catch (err) {
    return jsonError(err);
  }
}
