import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { changePasswordSchema } from "@/lib/validation/schemas";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/audit/logger";

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth({ allowForcePasswordChange: true });
    const body = await request.json();
    const { currentPassword, newPassword } = changePasswordSchema.parse(body);

    // Verify current password before changing
    const supabase = await createServerSupabaseClient();
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });

    if (verifyErr) {
      throw new AppError(
        "INVALID_CURRENT_PASSWORD",
        "รหัสผ่านปัจจุบันไม่ถูกต้อง",
        400,
      );
    }

    const admin = createAdminSupabaseClient();
    const { error: updateAuthErr } = await admin.auth.admin.updateUserById(
      user.id,
      { password: newPassword },
    );

    if (updateAuthErr) {
      throw new AppError(
        "PASSWORD_UPDATE_FAILED",
        `ไม่สามารถเปลี่ยนรหัสผ่านได้: ${updateAuthErr.message}`,
        500,
      );
    }

    await admin
      .from("users")
      .update({ must_change_password: false })
      .eq("id", user.id);

    // Re-sign in to ensure cookies carry a fresh session token
    await supabase.auth.signInWithPassword({
      email: user.email,
      password: newPassword,
    });

    await logActivity({
      actorId: user.id,
      action: "password_changed",
      targetType: "user",
      targetId: user.id,
      metadata: { wasForced: user.must_change_password },
      request,
    });

    return jsonOk({ ok: true, mustChangePassword: false });
  } catch (err) {
    return jsonError(err);
  }
}
