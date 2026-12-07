import { requireAuth } from "@/lib/auth/session";
import { AppError, jsonError, jsonOk } from "@/lib/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSystemSettings } from "@/lib/settings/service";
import { canViewIdea } from "@/lib/security/rbac";
import { createMessageSchema } from "@/lib/validation/schemas";
import { extractMentionUsernames } from "@/lib/chat/mentions";
import { formatIdeaCode } from "@/lib/format";
import { dispatchNotifications } from "@/lib/notifications/dispatcher";
import { logActivity } from "@/lib/audit/logger";
import { checkRateLimit } from "@/lib/security/rate-limit";
import type { RoleSlug, StorageProviderType } from "@/types/database";
import type { ChatMessageDTO, ReadReceiptDTO } from "@/types/domain";

function mapSender(raw: unknown) {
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

function mapMessageRow(row: Record<string, unknown>): ChatMessageDTO {
  const attachmentsRaw = Array.isArray(row.attachments) ? row.attachments : [];
  const deletedAt = (row.deleted_at as string | null) ?? null;

  return {
    id: String(row.id),
    idea_id: String(row.idea_id),
    sender_id: String(row.sender_id),
    client_message_id: String(row.client_message_id),
    content: deletedAt ? "" : String(row.content ?? ""),
    mentioned_user_ids: Array.isArray(row.mentioned_user_ids)
      ? (row.mentioned_user_ids as string[])
      : [],
    edited_at: (row.edited_at as string | null) ?? null,
    created_at: String(row.created_at),
    deleted_at: deletedAt,
    sender: mapSender(row.sender),
    attachments: deletedAt
      ? []
      : attachmentsRaw
          .filter((a: { deleted_at?: string | null }) => !a.deleted_at)
          .map((a: Record<string, unknown>) => ({
            id: String(a.id),
            file_name: String(a.file_name),
            mime_type: String(a.mime_type),
            file_size: Number(a.file_size),
            width: (a.width as number | null) ?? null,
            height: (a.height as number | null) ?? null,
            storage_provider: a.storage_provider as StorageProviderType,
            url: `/api/attachments/message/${a.id}`,
            created_at: String(a.created_at),
          })),
  };
}

const MESSAGE_SELECT =
  "id, idea_id, sender_id, client_message_id, content, mentioned_user_ids, edited_at, created_at, deleted_at, sender:users!messages_sender_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug)), attachments:message_attachments(id, storage_provider, file_name, mime_type, file_size, width, height, created_at, deleted_at)";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id: ideaId } = await context.params;
    const { searchParams } = new URL(request.url);
    const before = searchParams.get("before");
    const after = searchParams.get("after");
    const limit = Math.min(80, Math.max(1, Number(searchParams.get("limit") || 40)));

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
      throw new AppError("FORBIDDEN", "คุณไม่มีสิทธิ์เข้าถึงห้องสนทนานี้", 403);
    }

    let query = admin
      .from("messages")
      .select(MESSAGE_SELECT)
      .eq("idea_id", ideaId);

    if (after) {
      query = query
        .gt("created_at", after)
        .order("created_at", { ascending: true })
        .limit(100);
    } else {
      if (before) {
        query = query.lt("created_at", before);
      }
      query = query.order("created_at", { ascending: false }).limit(limit + 1);
    }

    const [{ data: rows, error }, { data: receiptRows }] = await Promise.all([
      query,
      admin
        .from("read_receipts")
        .select(
          "user_id, last_read_message_id, last_read_at, user:users!read_receipts_user_id_fkey(id, username, display_name, avatar_url, deleted_at, roles(slug))",
        )
        .eq("idea_id", ideaId),
    ]);

    if (error) {
      throw new AppError("MESSAGES_FETCH_FAILED", error.message, 500);
    }

    const rawList = rows ?? [];
    const hasMore = !after && rawList.length > limit;
    const trimmed = hasMore ? rawList.slice(0, limit) : rawList;
    const chronological = after ? trimmed : [...trimmed].reverse();

    const messages = chronological.map((r) =>
      mapMessageRow(r as unknown as Record<string, unknown>),
    );

    const readReceipts: ReadReceiptDTO[] = (receiptRows ?? []).map((r) => ({
      user_id: r.user_id,
      last_read_message_id: r.last_read_message_id,
      last_read_at: r.last_read_at,
      user: mapSender(r.user),
    }));

    return jsonOk({
      messages,
      hasMore,
      readReceipts,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const limit = checkRateLimit(`chat-send:${user.id}`, 45, 60_000);
    if (!limit.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        "ส่งข้อความเร็วเกินไป กรุณารอสักครู่",
        429,
      );
    }

    const { id: ideaId } = await context.params;
    const body = await request.json();
    const input = createMessageSchema.parse(body);

    const settings = await getSystemSettings();
    const admin = createAdminSupabaseClient();

    const { data: idea } = await admin
      .from("ideas")
      .select("id, idea_number, title, created_by")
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
      throw new AppError("FORBIDDEN", "คุณไม่มีสิทธิ์ส่งข้อความในข้อเสนอนี้", 403);
    }

    // Idempotent check by (sender_id, client_message_id) — Review Focus #2
    const { data: existingMsg } = await admin
      .from("messages")
      .select(MESSAGE_SELECT)
      .eq("sender_id", user.id)
      .eq("client_message_id", input.clientMessageId)
      .maybeSingle();

    if (existingMsg) {
      return jsonOk({
        message: mapMessageRow(existingMsg as unknown as Record<string, unknown>),
        deduplicated: true,
      });
    }

    // Resolve @mentions to active accessible users
    const mentionedUsernames = extractMentionUsernames(input.content);
    let mentionedUserIds: string[] = [];
    if (mentionedUsernames.length > 0) {
      const { data: matchedUsers } = await admin
        .from("users")
        .select("id, username, roles(slug)")
        .in("username", mentionedUsernames)
        .eq("is_active", true)
        .is("deleted_at", null);

      mentionedUserIds = (matchedUsers ?? [])
        .filter((u) => {
          const roleObj = Array.isArray(u.roles) ? u.roles[0] : u.roles;
          const r = ((roleObj as { slug?: RoleSlug } | null)?.slug ?? "admin") as RoleSlug;
          return canViewIdea(
            r,
            u.id,
            idea.created_by,
            settings.admins_can_view_all_ideas,
          );
        })
        .map((u) => u.id);
    }

    const { data: inserted, error: insertErr } = await admin
      .from("messages")
      .insert({
        idea_id: ideaId,
        sender_id: user.id,
        client_message_id: input.clientMessageId,
        content: input.content.trim(),
        mentioned_user_ids: mentionedUserIds,
      })
      .select("id")
      .single();

    if (insertErr) {
      // Handle race condition on unique(sender_id, client_message_id)
      if (insertErr.code === "23505") {
        const { data: raceMsg } = await admin
          .from("messages")
          .select(MESSAGE_SELECT)
          .eq("sender_id", user.id)
          .eq("client_message_id", input.clientMessageId)
          .single();
        if (raceMsg) {
          return jsonOk({
            message: mapMessageRow(raceMsg as unknown as Record<string, unknown>),
            deduplicated: true,
          });
        }
      }
      throw new AppError("MESSAGE_SEND_FAILED", insertErr.message, 500);
    }

    // Link completed upload sessions into message_attachments
    if (input.uploadSessionIds.length > 0) {
      const { data: sessions } = await admin
        .from("upload_sessions")
        .select("*")
        .in("id", input.uploadSessionIds)
        .eq("user_id", user.id)
        .eq("context", "message")
        .eq("status", "completed");

      const validSessions = (sessions ?? []).filter((s) => Boolean(s.storage_key));
      if (validSessions.length > 0) {
        await admin.from("message_attachments").insert(
          validSessions.map((s) => ({
            message_id: inserted.id,
            idea_id: ideaId,
            uploaded_by: user.id,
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
          .update({ status: "consumed", idea_id: ideaId })
          .in(
            "id",
            validSessions.map((s) => s.id),
          );
      }
    }

    // Update sender's own read receipt automatically
    await admin.from("read_receipts").upsert(
      {
        idea_id: ideaId,
        user_id: user.id,
        last_read_message_id: inserted.id,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: "idea_id,user_id" },
    );

    const { data: hydrated } = await admin
      .from("messages")
      .select(MESSAGE_SELECT)
      .eq("id", inserted.id)
      .single();

    // Gather participants & assigned devs for notifications
    const [{ data: assignRows }, { data: recentSenders }] = await Promise.all([
      admin
        .from("idea_assignments")
        .select("developer_id")
        .eq("idea_id", ideaId)
        .eq("is_active", true),
      admin
        .from("messages")
        .select("sender_id")
        .eq("idea_id", ideaId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    const ideaCode = formatIdeaCode(idea.idea_number);
    await dispatchNotifications({
      actorId: user.id,
      actorName: user.display_name,
      actorRole: user.role,
      ideaId,
      ideaCode,
      ideaTitle: idea.title,
      ideaCreatorId: idea.created_by,
      event: "message",
      messageId: inserted.id,
      messagePreview: input.content.trim(),
      assignedDeveloperIds: (assignRows ?? []).map((a) => a.developer_id),
      participantIds: Array.from(
        new Set((recentSenders ?? []).map((s) => s.sender_id)),
      ),
      mentionedUserIds,
    });

    await logActivity({
      actorId: user.id,
      action: "send_message",
      targetType: "message",
      targetId: inserted.id,
      metadata: {
        ideaId,
        ideaCode,
        attachmentCount: input.uploadSessionIds.length,
        mentionCount: mentionedUserIds.length,
      },
      request,
    });

    return jsonOk(
      {
        message: mapMessageRow(hydrated as unknown as Record<string, unknown>),
      },
      201,
    );
  } catch (err) {
    return jsonError(err);
  }
}
