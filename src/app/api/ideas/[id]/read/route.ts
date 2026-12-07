import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { canViewIdea } from "@/lib/security/rbac";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id: ideaId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      lastReadMessageId?: string | null;
    };

    const settings = await getSystemSettings();
    const admin = createAdminSupabaseClient();
    const { data: idea } = await admin
      .from("ideas")
      .select("id, created_by")
      .eq("id", ideaId)
      .is("deleted_at", null)
      .maybeSingle();

    if (
      !idea ||
      !canViewIdea(
        user.role,
        user.id,
        idea.created_by,
        settings.admins_can_view_all_ideas,
      )
    ) {
      throw new AppError("FORBIDDEN", "คุณไม่มีสิทธิ์เข้าถึงข้อเสนอนี้", 403);
    }

    const now = new Date().toISOString();
    await admin.from("read_receipts").upsert(
      {
        idea_id: ideaId,
        user_id: user.id,
        last_read_message_id: body.lastReadMessageId ?? null,
        last_read_at: now,
      },
      { onConflict: "idea_id,user_id" },
    );

    return jsonOk({ ok: true, lastReadAt: now });
  } catch (err) {
    return jsonError(err);
  }
}
