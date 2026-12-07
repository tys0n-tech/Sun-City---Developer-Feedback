import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const admin = createAdminSupabaseClient();

    const { error } = await admin
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("recipient_id", user.id);

    if (error) {
      throw new AppError("NOTIFICATION_UPDATE_FAILED", error.message, 500);
    }

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
