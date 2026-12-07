import { invalidateUserProfileCache, requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/audit/logger";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const { id } = await context.params;

    if (id === actor.id) {
      throw new AppError(
        "CANNOT_MODIFY_SELF",
        "ไม่สามารถระงับบัญชีของตนเองได้",
        400,
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      suspend?: boolean;
    };

    const admin = createAdminSupabaseClient();
    const { data: target } = await admin
      .from("users")
      .select("id, email, is_active")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!target) {
      throw new AppError("USER_NOT_FOUND", "ไม่พบสมาชิกนี้", 404);
    }

    const shouldSuspend =
      typeof body.suspend === "boolean" ? body.suspend : target.is_active;

    const { error: dbErr } = await admin
      .from("users")
      .update({
        is_active: !shouldSuspend,
        suspended_at: shouldSuspend ? new Date().toISOString() : null,
      })
      .eq("id", id);

    if (dbErr) {
      throw new AppError("USER_SUSPEND_FAILED", dbErr.message, 500);
    }

    const { error: authErr } = await admin.auth.admin.updateUserById(id, {
      ban_duration: shouldSuspend ? "876000h" : "none",
    });

    if (authErr) {
      throw new AppError("USER_SUSPEND_AUTH_FAILED", authErr.message, 500);
    }

    invalidateUserProfileCache(id);

    await logActivity({
      actorId: actor.id,
      action: shouldSuspend ? "user_suspended" : "user_reactivated",
      targetType: "user",
      targetId: id,
      metadata: { email: target.email },
      request,
    });

    return jsonOk({ isActive: !shouldSuspend });
  } catch (err) {
    return jsonError(err);
  }
}
