import { invalidateUserProfileCache, mapUserProfile, requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { updateProfileSchema } from "@/lib/validation/schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/audit/logger";

export async function PATCH(request: Request) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = updateProfileSchema.parse(body);
    const admin = createAdminSupabaseClient();

    const updates: Record<string, unknown> = {};
    if (input.displayName !== undefined) updates.display_name = input.displayName;
    if (input.username !== undefined) updates.username = input.username;

    if (input.avatarUploadSessionId !== undefined) {
      if (input.avatarUploadSessionId === null) {
        updates.avatar_url = null;
      } else {
        const { data: session } = await admin
          .from("upload_sessions")
          .select("id, user_id, context, status")
          .eq("id", input.avatarUploadSessionId)
          .eq("user_id", user.id)
          .eq("context", "avatar")
          .eq("status", "completed")
          .maybeSingle();

        if (!session) {
          throw new AppError(
            "INVALID_AVATAR_UPLOAD",
            "ไม่พบไฟล์รูปโปรไฟล์ที่อัปโหลดสำเร็จ",
            400,
          );
        }

        await admin
          .from("upload_sessions")
          .update({ status: "consumed" })
          .eq("id", session.id);

        updates.avatar_url = `/api/avatars/${user.id}?v=${Date.now()}`;
      }
    }

    const { data: updated, error } = await admin
      .from("users")
      .update(updates)
      .eq("id", user.id)
      .select(
        "id, email, username, display_name, avatar_url, is_active, must_change_password, suspended_at, last_seen_at, created_at, deleted_at, roles(slug)",
      )
      .single();

    if (error || !updated) {
      if (error?.code === "23505") {
        throw new AppError("USERNAME_TAKEN", "Username นี้ถูกใช้งานแล้ว", 409);
      }
      throw new AppError(
        "PROFILE_UPDATE_FAILED",
        `ไม่สามารถอัปเดตโปรไฟล์ได้: ${error?.message ?? ""}`,
        500,
      );
    }

    invalidateUserProfileCache(user.id);
    await logActivity({
      actorId: user.id,
      action: "user_updated",
      targetType: "user",
      targetId: user.id,
      metadata: { selfUpdate: true, fields: Object.keys(updates) },
      request,
    });

    return jsonOk({
      user: mapUserProfile(updated as Parameters<typeof mapUserProfile>[0]),
    });
  } catch (err) {
    return jsonError(err);
  }
}
