import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { getStorageProvider } from "@/lib/storage/factory";

export async function DELETE(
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

    if (session.status === "consumed") {
      throw new AppError(
        "SESSION_ALREADY_CONSUMED",
        "ไม่สามารถลบไฟล์ที่ถูกแนบไปแล้วได้",
        409,
      );
    }

    if (session.storage_key) {
      const settings = await getSystemSettings();
      const provider = getStorageProvider(session.storage_provider, settings);
      await provider.deleteObject(session.storage_key).catch(() => {});
    }

    await admin
      .from("upload_sessions")
      .update({ status: "expired" })
      .eq("id", sessionId);

    return jsonOk({ deleted: true });
  } catch (err) {
    return jsonError(err);
  }
}
