import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { buildIdeasFilterSpec, sortIdeasBySpec } from "@/lib/ideas/query";
import { createIdeaSchema } from "@/lib/validation/schemas";
import { sanitizeIdeaHtml } from "@/lib/security/sanitize";
import { formatIdeaCode } from "@/lib/format";
import { logActivity } from "@/lib/audit/logger";
import { dispatchNotifications } from "@/lib/notifications/dispatcher";
import type { IdeaPriority, RoleSlug } from "@/types/database";

function mapUserStub(raw: unknown) {
  const u = Array.isArray(raw) ? raw[0] : raw;
  if (!u || typeof u !== "object") {
    return {
      id: "",
      username: "unknown",
      display_name: "สมาชิก",
      avatar_url: null,
      role: "admin" as RoleSlug,
      deleted_at: null,
    };
  }
  const obj = u as Record<string, unknown>;
  const roleRaw = Array.isArray(obj.roles) ? obj.roles[0] : obj.roles;
  const role =
    ((roleRaw as { slug?: RoleSlug } | null)?.slug as RoleSlug) ?? "admin";
  return {
    id: String(obj.id ?? ""),
    username: String(obj.username ?? "unknown"),
    display_name: String(obj.display_name ?? "สมาชิก"),
    avatar_url: (obj.avatar_url as string | null) ?? null,
    role,
    deleted_at: (obj.deleted_at as string | null) ?? null,
  };
}

export async function GET(request: Request) {
  try {
    const [{ user }, settings] = await Promise.all([
      requireAuth(),
      getSystemSettings(),
    ]);
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") || 20)));

    const spec = buildIdeasFilterSpec({
      q: searchParams.get("q"),
      categoryId: searchParams.get("categoryId"),
      status: searchParams.get("status"),
      priority: searchParams.get("priority"),
      developerId: searchParams.get("developerId"),
      unread: searchParams.get("unread"),
      sort: searchParams.get("sort"),
      scope: searchParams.get("scope"),
      userRole: user.role,
      userId: user.id,
      adminsCanViewAll: settings.admins_can_view_all_ideas,
    });

    const admin = createAdminSupabaseClient();

    let developerIdeaIds: string[] | null = null;
    if (spec.developerId) {
      const { data: assignedRows } = await admin
        .from("idea_assignments")
        .select("idea_id")
        .eq("developer_id", spec.developerId)
        .eq("is_active", true);
      developerIdeaIds = (assignedRows ?? []).map((r) => r.idea_id);
      if (developerIdeaIds.length === 0) {
        return jsonOk({
          ideas: [],
          pagination: { page, limit, total: 0, totalPages: 1 },
        });
      }
    }

    let unreadIdeaIds: string[] | null = null;
    if (spec.unreadOnly) {
      const [msgsRes, receiptsRes] = await Promise.all([
        admin
          .from("messages")
          .select("idea_id, sender_id, created_at")
          .is("deleted_at", null)
          .neq("sender_id", user.id)
          .order("created_at", { ascending: false })
          .limit(300),
        admin
          .from("read_receipts")
          .select("idea_id, last_read_at")
          .eq("user_id", user.id),
      ]);
      const receiptMap = new Map<string, number>();
      for (const r of receiptsRes.data ?? []) {
        receiptMap.set(r.idea_id, new Date(r.last_read_at).getTime());
      }
      const matched = new Set<string>();
      for (const m of msgsRes.data ?? []) {
        const lastRead = receiptMap.get(m.idea_id) ?? 0;
        if (new Date(m.created_at).getTime() > lastRead) {
          matched.add(m.idea_id);
        }
      }
      unreadIdeaIds = Array.from(matched);
      if (unreadIdeaIds.length === 0) {
        return jsonOk({
          ideas: [],
          pagination: { page, limit, total: 0, totalPages: 1 },
        });
      }
    }

    let query = admin
      .from("ideas")
      .select(
        "id, idea_number, title, description_text, priority, status, message_count, last_message_at, created_at, updated_at, created_by, category:categories(id, slug, name, color, icon), author:users!ideas_created_by_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)), assignments:idea_assignments(is_active, developer:users!idea_assignments_developer_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))), attachments:idea_attachments(id, deleted_at)",
      )
      .is("deleted_at", null);

    if (spec.createdByFilter) query = query.eq("created_by", spec.createdByFilter);
    if (spec.categoryId) query = query.eq("category_id", spec.categoryId);
    if (spec.statuses.length === 1) {
      query = query.eq("status", spec.statuses[0]);
    } else if (spec.statuses.length > 1) {
      query = query.in("status", spec.statuses);
    }
    if (spec.priority) query = query.eq("priority", spec.priority);
    if (unreadIdeaIds) query = query.in("id", unreadIdeaIds);
    if (spec.orSearchFilter) query = query.or(spec.orSearchFilter);
    if (developerIdeaIds) query = query.in("id", developerIdeaIds);

    const { data: rows, error } = await query;
    if (error) {
      throw new AppError("IDEAS_FETCH_FAILED", error.message, 500);
    }

    const mapped = (rows ?? []).map((row) => {
      const cat = Array.isArray(row.category) ? row.category[0] : row.category;
      const assignmentsRaw = Array.isArray(row.assignments)
        ? row.assignments
        : [];
      const assignees = assignmentsRaw
        .filter((a: { is_active?: boolean }) => a.is_active)
        .map((a: { developer?: unknown }) => mapUserStub(a.developer));

      const attachmentsRaw = Array.isArray(row.attachments)
        ? row.attachments
        : [];
      const activeAttachmentCount = attachmentsRaw.filter(
        (a: { deleted_at?: string | null }) => !a.deleted_at,
      ).length;

      return {
        id: row.id,
        idea_number: row.idea_number,
        idea_code: formatIdeaCode(row.idea_number),
        title: row.title,
        description_text: row.description_text,
        priority: row.priority as IdeaPriority,
        status: row.status,
        message_count: row.message_count,
        last_message_at: row.last_message_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
        category: cat,
        author: mapUserStub(row.author),
        assignees,
        attachment_count: activeAttachmentCount,
      };
    });

    const sorted = sortIdeasBySpec(mapped, spec.sort);
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const sliced = sorted.slice((page - 1) * limit, page * limit);

    return jsonOk({
      ideas: sliced,
      pagination: { page, limit, total, totalPages },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = createIdeaSchema.parse(body);

    const { html, text } = sanitizeIdeaHtml(input.descriptionHtml);
    if (!text || text.length < 5) {
      throw new AppError(
        "VALIDATION_ERROR",
        "รายละเอียดข้อเสนอต้องมีความยาวอย่างน้อย 5 ตัวอักษร",
        400,
      );
    }

    const admin = createAdminSupabaseClient();

    // Verify category exists and is active
    const { data: cat } = await admin
      .from("categories")
      .select("id")
      .eq("id", input.categoryId)
      .eq("is_active", true)
      .is("deleted_at", null)
      .maybeSingle();

    if (!cat) {
      throw new AppError("CATEGORY_NOT_FOUND", "ไม่พบหมวดหมู่ที่เลือก", 400);
    }

    const { data: created, error: createErr } = await admin
      .from("ideas")
      .insert({
        title: input.title,
        description_html: html,
        description_text: text,
        category_id: input.categoryId,
        priority: input.priority,
        status: "submitted",
        created_by: user.id,
      })
      .select("id, idea_number, title, status, priority, created_at")
      .single();

    if (createErr || !created) {
      throw new AppError(
        "IDEA_CREATE_FAILED",
        `ไม่สามารถสร้างข้อเสนอได้: ${createErr?.message ?? ""}`,
        500,
      );
    }

    // Link completed upload sessions into idea_attachments
    if (input.uploadSessionIds.length > 0) {
      const { data: sessions } = await admin
        .from("upload_sessions")
        .select("*")
        .in("id", input.uploadSessionIds)
        .eq("user_id", user.id)
        .eq("context", "idea")
        .eq("status", "completed");

      const validSessions = (sessions ?? []).filter((s) => Boolean(s.storage_key));
      if (validSessions.length > 0) {
        await admin.from("idea_attachments").insert(
          validSessions.map((s) => ({
            idea_id: created.id,
            uploaded_by: user.id,
            attachment_kind: "initial",
            storage_provider: s.storage_provider,
            storage_key: s.storage_key,
            file_name: s.file_name,
            mime_type: s.mime_type,
            file_size: s.total_size,
            width: s.width,
            height: s.height,
          })),
        );
        await admin
          .from("upload_sessions")
          .update({ status: "consumed", idea_id: created.id })
          .in(
            "id",
            validSessions.map((s) => s.id),
          );
      }
    }

    // Record initial status history entry
    await admin.from("idea_status_history").insert({
      idea_id: created.id,
      from_status: null,
      to_status: "submitted",
      changed_by: user.id,
      note: "สร้างข้อเสนอใหม่",
    });

    // Notify all active developers & super_admins
    const { data: staffRows } = await admin
      .from("users")
      .select("id, roles!inner(slug)")
      .eq("is_active", true)
      .is("deleted_at", null)
      .in("roles.slug", ["developer", "super_admin"]);

    const ideaCode = formatIdeaCode(created.idea_number);
    await dispatchNotifications({
      actorId: user.id,
      actorName: user.display_name,
      actorRole: user.role,
      ideaId: created.id,
      ideaCode,
      ideaTitle: created.title,
      ideaCreatorId: user.id,
      event: "new_idea",
      staffRecipientIds: (staffRows ?? []).map((r) => r.id),
    });

    await logActivity({
      actorId: user.id,
      action: "create_idea",
      targetType: "idea",
      targetId: created.id,
      metadata: { ideaCode, title: created.title, priority: created.priority },
      request,
    });

    return jsonOk(
      {
        id: created.id,
        idea_number: created.idea_number,
        idea_code: ideaCode,
      },
      201,
    );
  } catch (err) {
    return jsonError(err);
  }
}
