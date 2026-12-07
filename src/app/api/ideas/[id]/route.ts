import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { canDeleteIdea, canEditIdea, canViewIdea } from "@/lib/security/rbac";
import { updateIdeaSchema } from "@/lib/validation/schemas";
import { sanitizeIdeaHtml } from "@/lib/security/sanitize";
import { formatIdeaCode } from "@/lib/format";
import { logActivity } from "@/lib/audit/logger";
import type { AttachmentKind, IdeaStatus, RoleSlug, StorageProviderType } from "@/types/database";

function mapStub(raw: unknown) {
  const u = Array.isArray(raw) ? raw[0] : raw;
  const obj = (u ?? {}) as Record<string, unknown>;
  const roleRaw = Array.isArray(obj.roles) ? obj.roles[0] : obj.roles;
  return {
    id: String(obj.id ?? ""),
    username: String(obj.username ?? "unknown"),
    display_name: String(obj.display_name ?? "สมาชิก"),
    avatar_url: (obj.avatar_url as string | null) ?? null,
    role: (((roleRaw as { slug?: RoleSlug } | null)?.slug) ?? "admin") as RoleSlug,
    deleted_at: (obj.deleted_at as string | null) ?? null,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const settings = await getSystemSettings();
    const admin = createAdminSupabaseClient();

    const { data: idea, error } = await admin
      .from("ideas")
      .select(
        "id, idea_number, title, description_html, description_text, priority, status, resolution_notes, message_count, last_message_at, created_by, created_at, updated_at, category:categories(id, slug, name, color, icon), author:users!ideas_created_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)), assignments:idea_assignments(is_active, developer:users!idea_assignments_developer_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))), attachments:idea_attachments(id, attachment_kind, storage_provider, file_name, mime_type, file_size, width, height, created_at, deleted_at), status_history:idea_status_history(id, from_status, to_status, note, created_at, changed_by:users!idea_status_history_changed_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)))",
      )
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (error) {
      throw new AppError("IDEA_FETCH_FAILED", error.message, 500);
    }

    if (
      !idea ||
      !canViewIdea(
        user.role,
        user.id,
        idea.created_by,
        settings.admins_can_view_all_ideas,
      )
    ) {
      throw new AppError("IDEA_NOT_FOUND", "ไม่พบข้อเสนอหรือคุณไม่มีสิทธิ์เข้าถึง", 404);
    }

    const cat = Array.isArray(idea.category) ? idea.category[0] : idea.category;
    const assignmentsRaw = Array.isArray(idea.assignments) ? idea.assignments : [];
    const attachmentsRaw = Array.isArray(idea.attachments) ? idea.attachments : [];
    const historyRaw = Array.isArray(idea.status_history) ? idea.status_history : [];

    const activeAttachments = attachmentsRaw
      .filter((a: { deleted_at?: string | null }) => !a.deleted_at)
      .map((a: Record<string, unknown>) => ({
        id: String(a.id),
        file_name: String(a.file_name),
        mime_type: String(a.mime_type),
        file_size: Number(a.file_size),
        width: (a.width as number | null) ?? null,
        height: (a.height as number | null) ?? null,
        storage_provider: a.storage_provider as StorageProviderType,
        attachment_kind: a.attachment_kind as AttachmentKind,
        url: `/api/attachments/idea/${a.id}`,
        created_at: String(a.created_at),
      }));

    const statusHistory = historyRaw
      .map((h: Record<string, unknown>) => ({
        id: String(h.id),
        from_status: (h.from_status as IdeaStatus | null) ?? null,
        to_status: h.to_status as IdeaStatus,
        note: (h.note as string | null) ?? null,
        created_at: String(h.created_at),
        changed_by: mapStub(h.changed_by),
      }))
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );

    return jsonOk({
      idea: {
        id: idea.id,
        idea_number: idea.idea_number,
        idea_code: formatIdeaCode(idea.idea_number),
        title: idea.title,
        description_html: idea.description_html,
        description_text: idea.description_text,
        priority: idea.priority,
        status: idea.status,
        resolution_notes: idea.resolution_notes,
        message_count: idea.message_count,
        last_message_at: idea.last_message_at,
        created_at: idea.created_at,
        updated_at: idea.updated_at,
        category: cat,
        author: mapStub(idea.author),
        assignees: assignmentsRaw
          .filter((a: { is_active?: boolean }) => a.is_active)
          .map((a: { developer?: unknown }) => mapStub(a.developer)),
        attachments: activeAttachments,
        attachment_count: activeAttachments.length,
        status_history: statusHistory,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const input = updateIdeaSchema.parse(body);

    const admin = createAdminSupabaseClient();
    const { data: existing } = await admin
      .from("ideas")
      .select("id, idea_number, created_by, status")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!existing) {
      throw new AppError("IDEA_NOT_FOUND", "ไม่พบข้อเสนอนี้", 404);
    }

    if (
      !canEditIdea(
        user.role,
        user.id,
        existing.created_by,
        existing.status as IdeaStatus,
      )
    ) {
      throw new AppError(
        "FORBIDDEN",
        "คุณสามารถแก้ไขได้เฉพาะข้อเสนอของตนเองที่ยังอยู่ในสถานะ Submitted เท่านั้น",
        403,
      );
    }

    const updates: Record<string, unknown> = {};
    if (input.title !== undefined) updates.title = input.title;
    if (input.categoryId !== undefined) updates.category_id = input.categoryId;
    if (input.priority !== undefined) updates.priority = input.priority;
    if (input.descriptionHtml !== undefined) {
      const sanitized = sanitizeIdeaHtml(input.descriptionHtml);
      if (!sanitized.text || sanitized.text.length < 5) {
        throw new AppError(
          "VALIDATION_ERROR",
          "รายละเอียดข้อเสนอต้องมีความยาวอย่างน้อย 5 ตัวอักษร",
          400,
        );
      }
      updates.description_html = sanitized.html;
      updates.description_text = sanitized.text;
    }

    const { error } = await admin.from("ideas").update(updates).eq("id", id);
    if (error) {
      throw new AppError("IDEA_UPDATE_FAILED", error.message, 500);
    }

    await logActivity({
      actorId: user.id,
      action: "edit_idea",
      targetType: "idea",
      targetId: id,
      metadata: {
        ideaCode: formatIdeaCode(existing.idea_number),
        fields: Object.keys(updates),
      },
      request,
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const admin = createAdminSupabaseClient();

    const { data: existing } = await admin
      .from("ideas")
      .select("id, idea_number, title, created_by, status")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!existing) {
      throw new AppError("IDEA_NOT_FOUND", "ไม่พบข้อเสนอนี้", 404);
    }

    if (
      !canDeleteIdea(
        user.role,
        user.id,
        existing.created_by,
        existing.status as IdeaStatus,
      )
    ) {
      throw new AppError(
        "FORBIDDEN",
        "คุณไม่มีสิทธิ์ลบข้อเสนอนี้",
        403,
      );
    }

    await admin
      .from("ideas")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);

    await logActivity({
      actorId: user.id,
      action: "delete_idea",
      targetType: "idea",
      targetId: id,
      metadata: {
        ideaCode: formatIdeaCode(existing.idea_number),
        title: existing.title,
      },
      request,
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
