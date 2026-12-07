import { mapUserProfile, requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { adminCreateUserSchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { generateTemporaryPassword } from "@/lib/admin/helpers";
import { logActivity } from "@/lib/audit/logger";

export async function GET(request: Request) {
  try {
    await requireRole(["super_admin"]);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const roleFilter = searchParams.get("role")?.trim() ?? "";
    const statusFilter = searchParams.get("status")?.trim() ?? "";

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from("users")
      .select(
        "id, email, username, display_name, avatar_url, is_active, must_change_password, suspended_at, last_seen_at, created_at, deleted_at, roles(slug)",
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError("ADMIN_USERS_FETCH_FAILED", error.message, 500);
    }

    const users = (data ?? [])
      .map((row) => mapUserProfile(row as Parameters<typeof mapUserProfile>[0]))
      .filter((u) => {
        if (roleFilter && u.role !== roleFilter) return false;
        if (statusFilter === "active" && !u.is_active) return false;
        if (statusFilter === "suspended" && u.is_active) return false;
        if (
          q &&
          !u.display_name.toLowerCase().includes(q) &&
          !u.username.toLowerCase().includes(q) &&
          !u.email.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });

    return jsonOk({ users });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const body = await request.json();
    const input = adminCreateUserSchema.parse(body);

    const admin = createAdminSupabaseClient();

    const { data: roleRow } = await admin
      .from("roles")
      .select("id")
      .eq("slug", input.role)
      .single();

    if (!roleRow) {
      throw new AppError("INVALID_ROLE", "ไม่พบบทบาทที่ระบุ", 400);
    }

    const temporaryPassword =
      input.temporaryPassword || generateTemporaryPassword(16);

    const { data: authCreated, error: authErr } =
      await admin.auth.admin.createUser({
        email: input.email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: {
          display_name: input.displayName,
          username: input.username,
        },
      });

    if (authErr || !authCreated.user) {
      throw new AppError(
        "USER_CREATE_AUTH_FAILED",
        authErr?.message.includes("already")
          ? "อีเมลนี้ถูกใช้งานแล้ว"
          : `ไม่สามารถสร้างบัญชีได้: ${authErr?.message ?? ""}`,
        409,
      );
    }

    const { data: profile, error: insertErr } = await admin
      .from("users")
      .insert({
        id: authCreated.user.id,
        email: input.email,
        username: input.username,
        display_name: input.displayName,
        role_id: roleRow.id,
        is_active: true,
        must_change_password: true,
        created_by: actor.id,
      })
      .select(
        "id, email, username, display_name, avatar_url, is_active, must_change_password, suspended_at, last_seen_at, created_at, deleted_at, roles(slug)",
      )
      .single();

    if (insertErr || !profile) {
      await admin.auth.admin.deleteUser(authCreated.user.id).catch(() => {});
      if (insertErr?.code === "23505") {
        throw new AppError(
          "DUPLICATE_USER",
          "อีเมลหรือ Username นี้ถูกใช้งานแล้ว",
          409,
        );
      }
      throw new AppError(
        "USER_CREATE_DB_FAILED",
        `ไม่สามารถบันทึกข้อมูลสมาชิกได้: ${insertErr?.message ?? ""}`,
        500,
      );
    }

    await logActivity({
      actorId: actor.id,
      action: "user_created",
      targetType: "user",
      targetId: profile.id,
      metadata: {
        email: input.email,
        username: input.username,
        role: input.role,
      },
      request,
    });

    return jsonOk(
      {
        user: mapUserProfile(profile as Parameters<typeof mapUserProfile>[0]),
        temporaryPassword,
      },
      201,
    );
  } catch (err) {
    return jsonError(err);
  }
}
