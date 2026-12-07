import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { IdeaStatus, NotificationType, RoleSlug } from "@/types/database";
import { IDEA_STATUS_META } from "@/types/domain";

export interface NotificationInsert {
  recipient_id: string;
  actor_id: string;
  idea_id: string;
  message_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
}

export interface DispatchInput {
  actorId: string;
  actorName: string;
  actorRole: RoleSlug;
  ideaId: string;
  ideaCode: string;
  ideaTitle: string;
  ideaCreatorId: string;
  event: "new_idea" | "message" | "status_changed" | "assigned";
  messageId?: string | null;
  messagePreview?: string;
  previousStatus?: IdeaStatus;
  newStatus?: IdeaStatus;
  statusNote?: string | null;
  assignedDeveloperIds?: string[];
  newlyAssignedIds?: string[];
  participantIds?: string[];
  mentionedUserIds?: string[];
  staffRecipientIds?: string[];
}

export function buildNotificationPayloads(
  input: DispatchInput,
): NotificationInsert[] {
  const byRecipient = new Map<string, NotificationInsert>();

  const add = (
    recipientId: string,
    type: NotificationType,
    title: string,
    body: string,
    priorityOverride = false,
  ) => {
    if (!recipientId || recipientId === input.actorId) return;
    if (!byRecipient.has(recipientId) || priorityOverride) {
      byRecipient.set(recipientId, {
        recipient_id: recipientId,
        actor_id: input.actorId,
        idea_id: input.ideaId,
        message_id: input.messageId ?? null,
        type,
        title,
        body: body.slice(0, 240),
      });
    }
  };

  if (input.event === "new_idea") {
    for (const staffId of input.staffRecipientIds ?? []) {
      add(
        staffId,
        "new_idea",
        `ข้อเสนอใหม่ ${input.ideaCode}`,
        `${input.actorName} ส่งข้อเสนอ "${input.ideaTitle}"`,
      );
    }
  }

  if (input.event === "status_changed" && input.newStatus) {
    const statusMeta = IDEA_STATUS_META[input.newStatus];
    const statusLabel = statusMeta?.thaiLabel ?? statusMeta?.label ?? input.newStatus;
    const targets = new Set<string>([
      input.ideaCreatorId,
      ...(input.assignedDeveloperIds ?? []),
    ]);

    if (input.newStatus === "testing") {
      // High-priority re-check request back to the Admin who created the report
      add(
        input.ideaCreatorId,
        "status_changed",
        `ส่งกลับให้รีเช็ค ${input.ideaCode}`,
        `${input.actorName} แก้ไข "${input.ideaTitle}" เสร็จแล้ว กรุณาตรวจสอบและกดปิดรีพอร์ต`,
        true,
      );
      for (const devId of input.assignedDeveloperIds ?? []) {
        add(
          devId,
          "status_changed",
          `อัปเดตสถานะ ${input.ideaCode}`,
          `${input.actorName} ส่ง "${input.ideaTitle}" กลับให้ผู้แจ้งรีเช็คแล้ว`,
        );
      }
    } else if (input.newStatus === "completed") {
      for (const targetId of targets) {
        add(
          targetId,
          "status_changed",
          `ปิดรีพอร์ตแล้ว ${input.ideaCode}`,
          `${input.actorName} ยืนยันการแก้ไขและปิดรีพอร์ต "${input.ideaTitle}" เรียบร้อยแล้ว`,
          true,
        );
      }
    } else if (
      input.previousStatus === "testing" &&
      input.newStatus === "in_progress"
    ) {
      const reason = input.statusNote?.trim()
        ? `: ${input.statusNote.trim()}`
        : "";
      for (const devId of input.assignedDeveloperIds ?? []) {
        add(
          devId,
          "status_changed",
          `ส่งกลับแก้ไขเพิ่มเติม ${input.ideaCode}`,
          `${input.actorName} รีเช็ค "${input.ideaTitle}" แล้วขอให้แก้ไขเพิ่มเติม${reason}`,
          true,
        );
      }
      add(
        input.ideaCreatorId,
        "status_changed",
        `ส่งกลับแก้ไขเพิ่มเติม ${input.ideaCode}`,
        `${input.actorName} ส่ง "${input.ideaTitle}" กลับให้ทีม Dev แก้ไขเพิ่มเติม${reason}`,
      );
    } else {
      for (const targetId of targets) {
        add(
          targetId,
          "status_changed",
          `อัปเดตสถานะ ${input.ideaCode}`,
          `${input.actorName} เปลี่ยนสถานะ "${input.ideaTitle}" เป็น ${statusLabel}`,
        );
      }
    }
  }

  if (input.event === "assigned") {
    for (const devId of input.newlyAssignedIds ?? []) {
      add(
        devId,
        "assigned",
        `มอบหมายงาน ${input.ideaCode}`,
        `${input.actorName} มอบหมายคุณให้ดูแล "${input.ideaTitle}"`,
        true,
      );
    }
    add(
      input.ideaCreatorId,
      "assigned",
      `อัปเดตผู้รับผิดชอบ ${input.ideaCode}`,
      `${input.actorName} มอบหมายผู้รับผิดชอบใน "${input.ideaTitle}"`,
    );
  }

  if (input.event === "message") {
    const snippet = input.messagePreview?.trim() || "แนบรูปภาพใหม่";

    // Lower priority first: general participants & assigned devs
    for (const uid of [
      ...(input.assignedDeveloperIds ?? []),
      ...(input.participantIds ?? []),
    ]) {
      add(
        uid,
        "new_message",
        `ข้อความใหม่ใน ${input.ideaCode}`,
        `${input.actorName}: ${snippet}`,
      );
    }

    // Medium priority: developer reply to idea creator
    if (input.actorRole === "developer" || input.actorRole === "super_admin") {
      add(
        input.ideaCreatorId,
        "developer_reply",
        `Developer ตอบกลับใน ${input.ideaCode}`,
        `${input.actorName}: ${snippet}`,
        true,
      );
    } else {
      add(
        input.ideaCreatorId,
        "new_message",
        `ข้อความใหม่ใน ${input.ideaCode}`,
        `${input.actorName}: ${snippet}`,
      );
    }

    // Highest priority: explicit @mention overrides generic message/reply for that recipient
    for (const mentionedId of input.mentionedUserIds ?? []) {
      add(
        mentionedId,
        "mention",
        `${input.actorName} กล่าวถึงคุณใน ${input.ideaCode}`,
        snippet,
        true,
      );
    }
  }

  return Array.from(byRecipient.values());
}

export async function dispatchNotifications(
  input: DispatchInput,
): Promise<void> {
  try {
    const payloads = buildNotificationPayloads(input);
    if (payloads.length === 0) return;
    const admin = createAdminSupabaseClient();
    await admin.from("notifications").insert(payloads);
  } catch (err) {
    console.error("[Notifications] Failed dispatching notifications:", err);
  }
}
