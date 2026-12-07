import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function POST() {
  try {
    const { user } = await requireAuth();
    const admin = createAdminSupabaseClient();

    const { error } = await admin
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("recipient_id", user.id)
      .eq("is_read", false);

    if (error) {
      throw new AppError("NOTIFICATIONS_READ_ALL_FAILED", error.message, 500);
    }

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
