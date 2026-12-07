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

export type StorageProviderType = "supabase" | "google_drive";

export type GoogleDriveAuthMode = "oauth" | "service_account";

export type UploadContext = "idea" | "idea_resolution" | "message" | "avatar";

export type UploadSessionStatus =
  | "initiated"
  | "uploading"
  | "completed"
  | "consumed"
  | "failed"
  | "expired";

export type AttachmentKind = "initial" | "resolution";

export type NotificationType =
  | "new_idea"
  | "developer_reply"
  | "new_message"
  | "status_changed"
  | "assigned"
  | "mention";

export type ActivityAction =
  | "login"
  | "logout"
  | "create_idea"
  | "edit_idea"
  | "delete_idea"
  | "send_message"
  | "delete_message"
  | "upload_attachment"
  | "change_status"
  | "assign_developer"
  | "user_created"
  | "user_updated"
  | "user_role_changed"
  | "user_suspended"
  | "user_reactivated"
  | "user_deleted"
  | "password_reset"
  | "password_changed"
  | "category_updated"
  | "settings_updated";

export interface RoleRow {
  id: string;
  slug: RoleSlug;
  name: string;
  description: string | null;
  created_at: string;
}

export interface UserRow {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role_id: string;
  is_active: boolean;
  must_change_password: boolean;
  suspended_at: string | null;
  last_seen_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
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
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface IdeaRow {
  id: string;
  idea_number: number;
  title: string;
  description_html: string;
  description_text: string;
  category_id: string;
  priority: IdeaPriority;
  status: IdeaStatus;
  resolution_notes: string | null;
  created_by: string;
  message_count: number;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface IdeaAttachmentRow {
  id: string;
  idea_id: string;
  uploaded_by: string;
  attachment_kind: AttachmentKind;
  storage_provider: StorageProviderType;
  storage_key: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  checksum_sha256: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface IdeaAssignmentRow {
  id: string;
  idea_id: string;
  developer_id: string;
  assigned_by: string;
  is_active: boolean;
  assigned_at: string;
  unassigned_at: string | null;
}

export interface IdeaStatusHistoryRow {
  id: string;
  idea_id: string;
  from_status: IdeaStatus | null;
  to_status: IdeaStatus;
  changed_by: string;
  note: string | null;
  created_at: string;
}

export interface MessageRow {
  id: string;
  idea_id: string;
  sender_id: string;
  client_message_id: string;
  content: string;
  mentioned_user_ids: string[];
  edited_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface MessageAttachmentRow {
  id: string;
  message_id: string;
  idea_id: string;
  uploaded_by: string;
  storage_provider: StorageProviderType;
  storage_key: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  checksum_sha256: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface ReadReceiptRow {
  id: string;
  idea_id: string;
  user_id: string;
  last_read_message_id: string | null;
  last_read_at: string;
  updated_at: string;
}

export interface NotificationRow {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  idea_id: string | null;
  message_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface ActivityLogRow {
  id: string;
  actor_id: string | null;
  action: ActivityAction;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface SystemSettingRow {
  key: string;
  value: unknown;
  is_secret: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface UploadSessionRow {
  id: string;
  user_id: string;
  context: UploadContext;
  idea_id: string | null;
  storage_provider: StorageProviderType;
  file_name: string;
  mime_type: string;
  total_size: number;
  chunk_size: number;
  uploaded_bytes: number;
  external_session_uri: string | null;
  storage_key: string | null;
  width: number | null;
  height: number | null;
  status: UploadSessionStatus;
  expires_at: string;
  created_at: string;
  updated_at: string;
}
