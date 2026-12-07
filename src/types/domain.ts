import type {
  AttachmentKind,
  CategoryRow,
  GoogleDriveAuthMode,
  IdeaPriority,
  IdeaStatus,
  NotificationType,
  RoleSlug,
  StorageProviderType,
} from "./database";

export const APP_BRAND_NAME = "Sun City - Developer Feedback";
export const IDEA_CODE_PREFIX = "SC";

export interface ApiSuccess<T> {
  data: T;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export const IDEA_STATUS_META: Record<
  IdeaStatus,
  {
    label: string;
    thaiLabel: string;
    color: string;
    bgClass: string;
    textClass: string;
    dotColor: string;
  }
> = {
  submitted: {
    label: "Submitted",
    thaiLabel: "ส่งข้อเสนอแล้ว",
    color: "#6E6E73",
    bgClass: "bg-[#E5E5EA]/70",
    textClass: "text-[#48484A]",
    dotColor: "#8E8E93",
  },
  under_review: {
    label: "Under Review",
    thaiLabel: "กำลังตรวจสอบ",
    color: "#5856D6",
    bgClass: "bg-[#5856D6]/10",
    textClass: "text-[#5856D6]",
    dotColor: "#5856D6",
  },
  approved: {
    label: "Approved",
    thaiLabel: "อนุมัติแล้ว",
    color: "#30B0C7",
    bgClass: "bg-[#30B0C7]/12",
    textClass: "text-[#0F7688]",
    dotColor: "#30B0C7",
  },
  in_progress: {
    label: "In Progress",
    thaiLabel: "กำลังดำเนินการ",
    color: "#007AFF",
    bgClass: "bg-[#007AFF]/10",
    textClass: "text-[#007AFF]",
    dotColor: "#007AFF",
  },
  testing: {
    label: "Pending Re-check",
    thaiLabel: "รอแอดมินรีเช็ค",
    color: "#AF52DE",
    bgClass: "bg-[#AF52DE]/10",
    textClass: "text-[#8944AB]",
    dotColor: "#AF52DE",
  },
  completed: {
    label: "Closed",
    thaiLabel: "ปิดรีพอร์ตแล้ว",
    color: "#34C759",
    bgClass: "bg-[#34C759]/12",
    textClass: "text-[#1E8E3E]",
    dotColor: "#34C759",
  },
  rejected: {
    label: "Rejected",
    thaiLabel: "ไม่อนุมัติ",
    color: "#FF3B30",
    bgClass: "bg-[#FF3B30]/10",
    textClass: "text-[#D70015]",
    dotColor: "#FF3B30",
  },
  on_hold: {
    label: "On Hold",
    thaiLabel: "พักการดำเนินการ",
    color: "#FF9500",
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
    bgClass: "bg-[#FF9500]/12",
    textClass: "text-[#C96900]",
    dotColor: "#FF9500",
  },
  critical: {
    label: "Critical",
    thaiLabel: "วิกฤต",
    weight: 4,
    bgClass: "bg-[#FF3B30]/12",
    textClass: "text-[#D70015]",
    dotColor: "#FF3B30",
  },
};

export const ROLE_META: Record<
  RoleSlug,
  {
    label: string;
    thaiLabel: string;
    bgClass: string;
    textClass: string;
  }
> = {
  admin: {
    label: "Admin",
    thaiLabel: "แอดมิน",
    bgClass: "bg-[#5856D6]/10",
    textClass: "text-[#5856D6]",
  },
  developer: {
    label: "Developer",
    thaiLabel: "นักพัฒนา",
    bgClass: "bg-[#007AFF]/10",
    textClass: "text-[#007AFF]",
  },
  super_admin: {
    label: "Super Admin",
    thaiLabel: "ผู้ดูแลระบบสูงสุด",
    bgClass: "bg-[#1D1D1F]/10",
    textClass: "text-[#1D1D1F]",
  },
};

export const DEFAULT_CATEGORIES = [
  { slug: "feature-request", name: "Feature Request", color: "#007AFF", icon: "Sparkles" },
  { slug: "bug-report", name: "Bug Report", color: "#FF3B30", icon: "Bug" },
  { slug: "ui-ux-improvement", name: "UI/UX Improvement", color: "#AF52DE", icon: "Palette" },
  { slug: "gameplay-system", name: "Gameplay System", color: "#34C759", icon: "Gamepad2" },
  { slug: "job-system", name: "Job System", color: "#FF9500", icon: "Briefcase" },
  { slug: "vehicle-system", name: "Vehicle System", color: "#30B0C7", icon: "Car" },
  { slug: "economy-system", name: "Economy System", color: "#32ADE6", icon: "Coins" },
  { slug: "security", name: "Security", color: "#5856D6", icon: "Shield" },
  { slug: "other", name: "Other", color: "#8E8E93", icon: "Layers" },
] as const;

export interface UserStub {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: RoleSlug;
  deleted_at: string | null;
}

export interface UserProfile extends UserStub {
  email: string;
  is_active: boolean;
  must_change_password: boolean;
  suspended_at: string | null;
  last_seen_at: string | null;
  created_at: string;
}

export interface AttachmentDTO {
  id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  storage_provider: StorageProviderType;
  attachment_kind?: AttachmentKind;
  url: string;
  created_at: string;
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
  category: Pick<CategoryRow, "id" | "slug" | "name" | "color" | "icon">;
  author: UserStub;
  assignees: UserStub[];
  attachment_count: number;
  unread_count?: number;
}

export interface IdeaStatusHistoryDTO {
  id: string;
  from_status: IdeaStatus | null;
  to_status: IdeaStatus;
  note: string | null;
  created_at: string;
  changed_by: UserStub;
}

export interface IdeaDetail extends IdeaSummary {
  description_html: string;
  resolution_notes: string | null;
  attachments: AttachmentDTO[];
  status_history: IdeaStatusHistoryDTO[];
}

export interface ChatMessageDTO {
  id: string;
  idea_id: string;
  sender_id: string;
  client_message_id: string;
  content: string;
  mentioned_user_ids: string[];
  edited_at: string | null;
  created_at: string;
  deleted_at: string | null;
  sender: UserStub;
  attachments: AttachmentDTO[];
}

export interface ReadReceiptDTO {
  user_id: string;
  last_read_message_id: string | null;
  last_read_at: string;
  user: UserStub;
}

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  idea_id: string | null;
  message_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  actor: UserStub | null;
}

export interface PublicSystemSettings {
  workspace_name: string;
  admins_can_view_all_ideas: boolean;
  storage_provider: StorageProviderType;
  storage_fallback_enabled: boolean;
  google_drive_auth_mode: GoogleDriveAuthMode;
  google_drive_folder_id: string;
  google_drive_oauth_client_id: string;
  google_drive_oauth_configured: boolean;
  google_drive_oauth_connected: boolean;
  google_drive_oauth_account_email: string;
  google_drive_service_account_configured: boolean;
  google_drive_service_account_email: string;
  google_drive_chunk_size_bytes: number;
  max_file_size_mb: number;
  allowed_mime_types: string[];
}
