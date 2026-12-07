import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { adminResetPasswordSchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { generateTemporaryPassword } from "@/lib/admin/helpers";
import { logActivity } from "@/lib/audit/logger";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const input = adminResetPasswordSchema.parse(body);

    const admin = createAdminSupabaseClient();
    const { data: target } = await admin
      .from("users")
      .select("id, email, username")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!target) {
      throw new AppError("USER_NOT_FOUND", "ไม่พบสมาชิกนี้", 404);
    }

    const temporaryPassword =
      input.temporaryPassword || generateTemporaryPassword(16);

    const { error: authErr } = await admin.auth.admin.updateUserById(id, {
      password: temporaryPassword,
    });

    if (authErr) {
      throw new AppError(
        "PASSWORD_RESET_FAILED",
        `ไม่สามารถรีเซ็ตรหัสผ่านได้: ${authErr.message}`,
        500,
      );
    }

    await admin
      .from("users")
      .update({ must_change_password: true })
      .eq("id", id);

    await logActivity({
      actorId: actor.id,
      action: "password_reset",
      targetType: "user",
      targetId: id,
      metadata: { email: target.email, username: target.username },
      request,
    });

    return jsonOk({ temporaryPassword });
  } catch (err) {
    return jsonError(err);
  }
}
