import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { loginSchema } from "@/lib/validation/schemas";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { mapUserProfile } from "@/lib/auth/session";
import { ensurePublicUserProfile } from "@/lib/auth/auto-provision";
import { logActivity } from "@/lib/audit/logger";

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const rate = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        "พยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่",
        429,
      );
    }

    const body = await request.json();
    const { email, password } = loginSchema.parse(body);

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase(),
      password,
    });

    if (error || !data.user) {
      throw new AppError(
        "INVALID_CREDENTIALS",
        "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
        401,
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: initialProfileRow, error: profileErr } = await admin
      .from("users")
      .select(
        "id, email, username, display_name, avatar_url, is_active, must_change_password, suspended_at, last_seen_at, created_at, deleted_at, roles(slug)",
      )
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileErr) {
      console.error("[Login] Profile lookup failed:", profileErr);
      await supabase.auth.signOut().catch(() => {});
      throw new AppError(
        "PROFILE_LOOKUP_FAILED",
        `ไม่สามารถอ่านข้อมูลบัญชีจากฐานข้อมูลได้ (${profileErr.code ?? "DB_ERROR"}: ${profileErr.message})`,
        500,
      );
    }

    let profileRow: Parameters<typeof mapUserProfile>[0] | null =
      (initialProfileRow as unknown as Parameters<typeof mapUserProfile>[0] | null) ??
      null;
    if (!profileRow) {
      profileRow = await ensurePublicUserProfile(admin, {
        id: data.user.id,
        email: data.user.email,
        user_metadata: data.user.user_metadata,
      });
    }

    if (!profileRow || !profileRow.is_active || profileRow.deleted_at) {
      await supabase.auth.signOut().catch(() => {});
      throw new AppError(
        "ACCOUNT_SUSPENDED",
        "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ Super Admin",
        403,
      );
    }

    await admin
      .from("users")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", data.user.id);

    const user = mapUserProfile(profileRow as Parameters<typeof mapUserProfile>[0]);

    await logActivity({
      actorId: user.id,
      action: "login",
      targetType: "user",
      targetId: user.id,
      metadata: { role: user.role },
      request,
    });

    return jsonOk({ user });
  } catch (err) {
    return jsonError(err);
  }
}
