import { invalidateUserProfileCache, requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { changePasswordSchema } from "@/lib/validation/schemas";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/audit/logger";

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth({ allowForcePasswordChange: true });

    const rate = checkRateLimit(`change-pw:${user.id}`, 8, 60_000);
    if (!rate.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        "พยายามเปลี่ยนรหัสผ่านบ่อยเกินไป กรุณารอสักครู่",
        429,
      );
    }

    const body = await request.json();
    const { currentPassword, newPassword } = changePasswordSchema.parse(body);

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

    const { error: dbErr } = await admin
      .from("users")
      .update({ must_change_password: false })
      .eq("id", user.id);

    if (dbErr) {
      throw new AppError(
        "PASSWORD_FLAG_UPDATE_FAILED",
        `เปลี่ยนรหัสผ่านแล้วแต่ไม่สามารถอัปเดตสถานะบัญชีได้: ${dbErr.message}`,
        500,
      );
    }

    const { error: resignErr } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: newPassword,
    });

    if (resignErr) {
      throw new AppError(
        "SESSION_REFRESH_FAILED",
        "เปลี่ยนรหัสผ่านสำเร็จแล้ว กรุณาเข้าสู่ระบบใหม่ด้วยรหัสผ่านใหม่",
        401,
      );
    }

    invalidateUserProfileCache(user.id);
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
