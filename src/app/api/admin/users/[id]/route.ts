import { invalidateUserProfileCache, mapUserProfile, requireRole } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { adminUpdateUserSchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { buildDeletedAuthEmail } from "@/lib/admin/helpers";
import { logActivity } from "@/lib/audit/logger";
import type { RoleSlug } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdateUserSchema.parse(body);

    const admin = createAdminSupabaseClient();
    const { data: target } = await admin
      .from("users")
      .select("id, roles(slug)")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!target) {
      throw new AppError("USER_NOT_FOUND", "ไม่พบสมาชิกนี้", 404);
    }

    const oldRoleObj = Array.isArray(target.roles) ? target.roles[0] : target.roles;
    const oldRole = ((oldRoleObj as { slug?: RoleSlug } | null)?.slug ?? "admin") as RoleSlug;

    if (id === actor.id && input.role && input.role !== "super_admin") {
      throw new AppError(
        "CANNOT_DEMOTE_SELF",
        "ไม่สามารถลดสิทธิ์ Super Admin ของบัญชีตนเองได้",
        400,
      );
    }

    const updates: Record<string, unknown> = {};
    if (input.displayName !== undefined) updates.display_name = input.displayName;
    if (input.username !== undefined) updates.username = input.username;
    if (input.role !== undefined) {
      const { data: roleRow } = await admin
        .from("roles")
        .select("id")
        .eq("slug", input.role)
        .single();
      if (!roleRow) {
        throw new AppError("INVALID_ROLE", "ไม่พบบทบาทที่ระบุ", 400);
      }
      updates.role_id = roleRow.id;
    }

    const { data: updated, error } = await admin
      .from("users")
      .update(updates)
      .eq("id", id)
      .select(
        "id, email, username, display_name, avatar_url, is_active, must_change_password, suspended_at, last_seen_at, created_at, deleted_at, roles(slug)",
      )
      .single();

    if (error || !updated) {
      if (error?.code === "23505") {
        throw new AppError("USERNAME_TAKEN", "Username นี้ถูกใช้งานแล้ว", 409);
      }
      throw new AppError("USER_UPDATE_FAILED", error?.message ?? "อัปเดตไม่สำเร็จ", 500);
    }

    if (input.role && input.role !== oldRole) {
      await logActivity({
        actorId: actor.id,
        action: "user_role_changed",
        targetType: "user",
        targetId: id,
        metadata: { fromRole: oldRole, toRole: input.role },
        request,
      });
    } else {
      await logActivity({
        actorId: actor.id,
        action: "user_updated",
        targetType: "user",
        targetId: id,
        metadata: { fields: Object.keys(updates) },
        request,
      });
    }

    return jsonOk({
      user: mapUserProfile(updated as Parameters<typeof mapUserProfile>[0]),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user: actor } = await requireRole(["super_admin"]);
    const { id } = await context.params;

    if (id === actor.id) {
      throw new AppError(
        "CANNOT_MODIFY_SELF",
        "ไม่สามารถลบบัญชีของตนเองได้",
        400,
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: target } = await admin
      .from("users")
      .select("id, email, username, display_name")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!target) {
      throw new AppError("USER_NOT_FOUND", "ไม่พบสมาชิกนี้", 404);
    }

    const now = new Date().toISOString();

    // Soft-delete public.users to preserve all historical ideas/messages/logs
    const { error: dbErr } = await admin
      .from("users")
      .update({
        is_active: false,
        suspended_at: now,
        deleted_at: now,
      })
      .eq("id", id);

    if (dbErr) {
      throw new AppError(
        "USER_DELETE_FAILED",
        `ไม่สามารถลบบัญชีสมาชิกได้: ${dbErr.message}`,
        500,
      );
    }

    // Ban & release original email in Supabase Auth so the email can be reused later
    const { error: authErr } = await admin.auth.admin.updateUserById(id, {
      email: buildDeletedAuthEmail(id),
      ban_duration: "876000h",
    });

    if (authErr) {
      throw new AppError(
        "USER_DELETE_AUTH_FAILED",
        `ไม่สามารถปิดบัญชีในระบบ Auth ได้: ${authErr.message}`,
        500,
      );
    }

    invalidateUserProfileCache(id);

    await logActivity({
      actorId: actor.id,
      action: "user_deleted",
      targetType: "user",
      targetId: id,
      metadata: {
        email: target.email,
        username: target.username,
        displayName: target.display_name,
      },
      request,
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
