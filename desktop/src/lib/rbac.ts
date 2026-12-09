import type { IdeaStatus, RoleSlug } from "./types";

export function canManageWorkflow(role: RoleSlug): boolean {
  return role === "developer" || role === "super_admin";
}

export function canDeleteIdea(
  role: RoleSlug,
  userId: string,
  ideaCreatedBy: string,
  currentStatus: IdeaStatus,
): boolean {
  if (role === "super_admin") return true;
  return userId === ideaCreatedBy && currentStatus === "submitted";
}

export function canRecheckAndCloseIdea(
  role: RoleSlug,
  userId: string,
  ideaCreatedBy: string,
  currentStatus: IdeaStatus,
): boolean {
  if (currentStatus !== "testing") return false;
  return role === "super_admin" || userId === ideaCreatedBy;
}

export function evaluateStatusTransition(params: {
  role: RoleSlug;
  userId: string;
  ideaCreatedBy: string;
  fromStatus: IdeaStatus;
  toStatus: IdeaStatus;
  note?: string;
}): { allowed: boolean; message?: string } {
  const { role, userId, ideaCreatedBy, fromStatus, toStatus, note } = params;
  const isCreator = userId === ideaCreatedBy;

  if (role === "super_admin") return { allowed: true };

  if (role === "developer") {
    if (toStatus === "completed" && !isCreator) {
      return {
        allowed: false,
        message:
          "กรุณาส่งกลับให้ผู้แจ้งรีเช็ค (สถานะ 'รอแอดมินรีเช็ค') เพื่อให้ผู้แจ้งตรวจสอบและกดปิดรีพอร์ต",
      };
    }
    return { allowed: true };
  }

  if (role === "admin") {
    if (!isCreator) {
      return {
        allowed: false,
        message: "เฉพาะผู้ที่แจ้งรีพอร์ตนี้เท่านั้นที่สามารถรีเช็คและกดปิดรีพอร์ตได้",
      };
    }
    if (fromStatus !== "testing") {
      return {
        allowed: false,
        message: "รีพอร์ตนี้ยังไม่อยู่ในสถานะรอแอดมินรีเช็ค",
      };
    }
    if (toStatus === "completed") return { allowed: true };
    if (toStatus === "in_progress") {
      if (!note || note.trim().length < 3) {
        return {
          allowed: false,
          message: "กรุณาระบุสิ่งที่ยังต้องแก้ไขเพิ่มเติมอย่างน้อย 3 ตัวอักษร",
        };
      }
      return { allowed: true };
    }
    return {
      allowed: false,
      message: "ผู้แจ้งสามารถกดปิดรีพอร์ตหรือส่งกลับให้ Dev แก้ไขเพิ่มเติมได้เท่านั้น",
    };
  }

  return { allowed: false, message: "ไม่มีสิทธิ์เปลี่ยนสถานะข้อเสนอ" };
}
