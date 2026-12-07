import type { IdeaStatus, RoleSlug } from "@/types/database";

export function canViewIdea(
  role: RoleSlug,
  userId: string,
  ideaCreatedBy: string,
  adminsCanViewAll: boolean,
): boolean {
  if (role === "developer" || role === "super_admin") return true;
  if (role === "admin") {
    return adminsCanViewAll || userId === ideaCreatedBy;
  }
  return false;
}

export function canEditIdea(
  role: RoleSlug,
  userId: string,
  ideaCreatedBy: string,
  currentStatus: IdeaStatus,
): boolean {
  if (role === "super_admin") return true;
  return userId === ideaCreatedBy && currentStatus === "submitted";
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

export function canManageWorkflow(role: RoleSlug): boolean {
  return role === "developer" || role === "super_admin";
}

export function canDeleteMessage(
  role: RoleSlug,
  userId: string,
  senderId: string,
): boolean {
  if (role === "super_admin") return true;
  return userId === senderId;
}

export function canManageAdmin(role: RoleSlug): boolean {
  return role === "super_admin";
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

export interface StatusTransitionCheck {
  allowed: boolean;
  code?: string;
  message?: string;
  httpStatus?: number;
}

export function evaluateStatusTransition(params: {
  role: RoleSlug;
  userId: string;
  ideaCreatedBy: string;
  fromStatus: IdeaStatus;
  toStatus: IdeaStatus;
  note?: string;
}): StatusTransitionCheck {
  const { role, userId, ideaCreatedBy, fromStatus, toStatus, note } = params;
  const isCreator = userId === ideaCreatedBy;

  if (role === "super_admin") {
    return { allowed: true };
  }

  if (role === "developer") {
    // Dev must send back to the report creator for re-check ("testing") instead of closing directly
    if (toStatus === "completed" && !isCreator) {
      return {
        allowed: false,
        code: "RECHECK_REQUIRED",
        message:
          "กรุณาส่งกลับให้ผู้แจ้งรีเช็ค (สถานะ 'รอแอดมินรีเช็ค') เพื่อให้ผู้แจ้งตรวจสอบและกดปิดรีพอร์ต",
        httpStatus: 403,
      };
    }
    return { allowed: true };
  }

  if (role === "admin") {
    if (!isCreator) {
      return {
        allowed: false,
        code: "FORBIDDEN",
        message: "เฉพาะผู้ที่แจ้งรีพอร์ตนี้เท่านั้นที่สามารถรีเช็คและกดปิดรีพอร์ตได้",
        httpStatus: 403,
      };
    }
    if (fromStatus !== "testing") {
      return {
        allowed: false,
        code: "NOT_READY_FOR_RECHECK",
        message: "รีพอร์ตนี้ยังไม่อยู่ในสถานะรอแอดมินรีเช็ค",
        httpStatus: 400,
      };
    }
    if (toStatus === "completed") {
      return { allowed: true };
    }
    if (toStatus === "in_progress") {
      if (!note || note.trim().length < 3) {
        return {
          allowed: false,
          code: "RECHECK_NOTE_REQUIRED",
          message: "กรุณาระบุสิ่งที่ยังต้องแก้ไขเพิ่มเติมอย่างน้อย 3 ตัวอักษร",
          httpStatus: 400,
        };
      }
      return { allowed: true };
    }
    return {
      allowed: false,
      code: "FORBIDDEN",
      message: "ผู้แจ้งสามารถกดปิดรีพอร์ตหรือส่งกลับให้ Dev แก้ไขเพิ่มเติมได้เท่านั้น",
      httpStatus: 403,
    };
  }

  return {
    allowed: false,
    code: "FORBIDDEN",
    message: "ไม่มีสิทธิ์เปลี่ยนสถานะข้อเสนอ",
    httpStatus: 403,
  };
}
