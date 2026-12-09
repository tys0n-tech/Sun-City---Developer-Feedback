export type RoleSlug = "admin" | "developer" | "super_admin";

export type IdeaPriority = "low" | "normal" | "high" | "critical";

export type IdeaStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "in_progress"
  | "testing"
  | "completed"
  | "rejected"
  | "on_hold";

export type NotificationType =
  | "new_idea"
  | "new_message"
  | "developer_reply"
  | "status_changed"
  | "assigned"
  | "mention";

export const APP_BRAND_NAME = "Sun City - Developer Feedback";
export const IDEA_CODE_PREFIX = "SC";

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: RoleSlug;
  is_active: boolean;
  must_change_password: boolean;
  last_seen_at: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface UserStub {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: RoleSlug;
  deleted_at: string | null;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
}

export interface IdeaSummary {
  id: string;
  idea_number: number;
  idea_code: string;
  title: string;
  description_text: string;
  priority: IdeaPriority;
  status: IdeaStatus;
  message_count: number;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  category: { id: string; name: string; color: string } | null;
  author: UserStub;
  assignees: UserStub[];
  attachment_count: number;
}

export interface IdeaAttachmentView {
  id: string;
  attachment_kind: "initial" | "resolution";
  file_name: string;
  mime_type: string;
  file_size: number;
  storage_key: string;
  url: string;
  created_at: string;
}

export interface StatusHistoryItem {
  id: string;
  from_status: IdeaStatus | null;
  to_status: IdeaStatus;
  note: string | null;
  created_at: string;
  actor: UserStub;
}

export interface IdeaDetail extends IdeaSummary {
  description_html: string;
  resolution_notes: string | null;
  attachments: IdeaAttachmentView[];
  status_history: StatusHistoryItem[];
}

export interface ChatMessageView {
  id: string;
  idea_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  deleted_at: string | null;
  sender: UserStub;
  attachments: Array<{
    id: string;
    file_name: string;
    mime_type: string;
    file_size: number;
    url: string;
  }>;
}

export interface NotificationRow {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  idea_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface DashboardStats {
  totalIdeas: number;
  pendingRequests: number;
  inProgress: number;
  pendingRecheck: number;
  completed: number;
  rejected: number;
  newMessages: number;
}

export const IDEA_STATUS_META: Record<
  IdeaStatus,
  {
    label: string;
    thaiLabel: string;
    bgClass: string;
    textClass: string;
    dotColor: string;
  }
> = {
  submitted: {
    label: "Submitted",
    thaiLabel: "ส่งข้อเสนอแล้ว",
    bgClass: "bg-[#E5E5EA]/70",
    textClass: "text-[#48484A]",
    dotColor: "#8E8E93",
  },
  under_review: {
    label: "Under Review",
    thaiLabel: "กำลังตรวจสอบ",
    bgClass: "bg-[#5856D6]/10",
    textClass: "text-[#5856D6]",
    dotColor: "#5856D6",
  },
  approved: {
    label: "Approved",
    thaiLabel: "อนุมัติแล้ว",
    bgClass: "bg-[#30B0C7]/12",
    textClass: "text-[#0F7688]",
    dotColor: "#30B0C7",
  },
  in_progress: {
    label: "In Progress",
    thaiLabel: "กำลังดำเนินการ",
    bgClass: "bg-[#007AFF]/10",
    textClass: "text-[#007AFF]",
    dotColor: "#007AFF",
  },
  testing: {
    label: "Pending Re-check",
    thaiLabel: "รอแอดมินรีเช็ค",
    bgClass: "bg-[#AF52DE]/10",
    textClass: "text-[#8944AB]",
    dotColor: "#AF52DE",
  },
  completed: {
    label: "Closed",
    thaiLabel: "ปิดรีพอร์ตแล้ว",
    bgClass: "bg-[#34C759]/12",
    textClass: "text-[#1E8E3E]",
    dotColor: "#34C759",
  },
  rejected: {
    label: "Rejected",
    thaiLabel: "ไม่อนุมัติ",
    bgClass: "bg-[#FF3B30]/10",
    textClass: "text-[#D70015]",
    dotColor: "#FF3B30",
  },
  on_hold: {
    label: "On Hold",
    thaiLabel: "พักการดำเนินการ",
    bgClass: "bg-[#FF9500]/12",
    textClass: "text-[#B25000]",
    dotColor: "#FF9500",
  },
};

export const IDEA_PRIORITY_META: Record<
  IdeaPriority,
  {
    label: string;
    thaiLabel: string;
    weight: number;
    bgClass: string;
    textClass: string;
    dotColor: string;
  }
> = {
  low: {
    label: "Low",
    thaiLabel: "ต่ำ",
    weight: 1,
    bgClass: "bg-[#8E8E93]/12",
    textClass: "text-[#636366]",
    dotColor: "#8E8E93",
  },
  normal: {
    label: "Normal",
    thaiLabel: "ปกติ",
    weight: 2,
    bgClass: "bg-[#007AFF]/10",
    textClass: "text-[#007AFF]",
    dotColor: "#007AFF",
  },
  high: {
    label: "High",
    thaiLabel: "สูง",
    weight: 3,
    bgClass: "bg-[#FF9500]/14",
    textClass: "text-[#B25000]",
    dotColor: "#FF9500",
  },
  critical: {
    label: "Critical",
    thaiLabel: "เร่งด่วนมาก",
    weight: 4,
    bgClass: "bg-[#FF3B30]/12",
    textClass: "text-[#D70015]",
    dotColor: "#FF3B30",
  },
};

export const ROLE_META: Record<
  RoleSlug,
  { label: string; bgClass: string; textClass: string; dotColor: string }
> = {
  admin: {
    label: "Admin",
    bgClass: "bg-[#007AFF]/10",
    textClass: "text-[#007AFF]",
    dotColor: "#007AFF",
  },
  developer: {
    label: "Developer",
    bgClass: "bg-[#AF52DE]/12",
    textClass: "text-[#8944AB]",
    dotColor: "#AF52DE",
  },
  super_admin: {
    label: "Super Admin",
    bgClass: "bg-[#1D1D1F]",
    textClass: "text-white",
    dotColor: "#1D1D1F",
  },
};
