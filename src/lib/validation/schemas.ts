import { z } from "zod";

export const roleSlugSchema = z.enum(["admin", "developer", "super_admin"]);
export const ideaPrioritySchema = z.enum(["low", "normal", "high", "critical"]);
export const ideaStatusSchema = z.enum([
  "submitted",
  "under_review",
  "approved",
  "in_progress",
  "testing",
  "completed",
  "rejected",
  "on_hold",
]);
export const storageProviderSchema = z.enum(["supabase", "google_drive"]);
export const googleDriveAuthModeSchema = z.enum(["oauth", "service_account"]);
export const uploadContextSchema = z.enum([
  "idea",
  "idea_resolution",
  "message",
  "avatar",
]);

export const loginSchema = z.object({
  email: z.string().trim().email("รูปแบบอีเมลไม่ถูกต้อง"),
  password: z.string().min(1, "กรุณากรอกรหัสผ่าน"),
});

export const createIdeaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "หัวข้อต้องมีความยาวอย่างน้อย 3 ตัวอักษร")
    .max(200, "หัวข้อต้องไม่เกิน 200 ตัวอักษร"),
  descriptionHtml: z
    .string()
    .min(1, "กรุณากรอกรายละเอียดข้อเสนอ")
    .max(50_000, "รายละเอียดมีความยาวเกินกำหนด"),
  categoryId: z.string().uuid("กรุณาเลือกหมวดหมู่ที่ถูกต้อง"),
  priority: ideaPrioritySchema.default("normal"),
  uploadSessionIds: z.array(z.string().uuid()).max(10).default([]),
});

export const updateIdeaSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  descriptionHtml: z.string().min(1).max(50_000).optional(),
  categoryId: z.string().uuid().optional(),
  priority: ideaPrioritySchema.optional(),
});

export const changeStatusSchema = z
  .object({
    status: ideaStatusSchema,
    note: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "rejected" && (!data.note || data.note.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษรเมื่อเปลี่ยนสถานะเป็น Rejected",
      });
    }
  });

export const updateAssignmentsSchema = z.object({
  developerIds: z.array(z.string().uuid()).max(10),
});

export const updateResolutionSchema = z.object({
  resolutionNotes: z.string().trim().max(10_000).default(""),
  uploadSessionIds: z.array(z.string().uuid()).max(10).default([]),
  submitForRecheck: z.boolean().optional().default(false),
});

export const createMessageSchema = z
  .object({
    clientMessageId: z.string().uuid("clientMessageId ต้องเป็น UUID"),
    content: z.string().max(5000).default(""),
    uploadSessionIds: z.array(z.string().uuid()).max(5).default([]),
  })
  .refine(
    (d) => d.content.trim().length > 0 || d.uploadSessionIds.length > 0,
    { message: "กรุณากรอกข้อความหรือแนบรูปภาพอย่างน้อย 1 รูป" },
  );

export const initUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(100),
  totalSize: z.number().int().positive("ขนาดไฟล์ต้องมากกว่า 0"),
  context: uploadContextSchema,
  ideaId: z.string().uuid().nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,32}$/, "Username ต้องใช้ตัวอักษร a-z, ตัวเลข หรือ _ (3-32 ตัว)")
    .optional(),
  avatarUploadSessionId: z.string().uuid().nullable().optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "กรุณากรอกรหัสผ่านปัจจุบัน"),
    newPassword: z
      .string()
      .min(10, "รหัสผ่านใหม่ต้องมีอย่างน้อย 10 ตัวอักษร")
      .max(128),
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    path: ["newPassword"],
    message: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม",
  });

export const adminCreateUserSchema = z.object({
  email: z.string().trim().toLowerCase().email("อีเมลไม่ถูกต้อง"),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,32}$/, "Username ต้องใช้ a-z, 0-9 หรือ _ (3-32 ตัว)"),
  displayName: z.string().trim().min(2).max(80),
  role: roleSlugSchema,
  temporaryPassword: z.string().min(10).max(128).optional(),
});

export const adminUpdateUserSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,32}$/)
    .optional(),
  role: roleSlugSchema.optional(),
});

export const adminResetPasswordSchema = z.object({
  temporaryPassword: z.string().min(10).max(128).optional(),
});

export const adminCategorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,60}$/)
    .optional(),
  description: z.string().trim().max(300).nullable().optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "สีต้องอยู่ในรูปแบบ Hex เช่น #007AFF")
    .default("#007AFF"),
  icon: z.string().trim().min(1).max(40).default("Folder"),
  sortOrder: z.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

export const adminUpdateCategorySchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "สีต้องอยู่ในรูปแบบ Hex เช่น #007AFF")
    .optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export const adminSettingsSchema = z.object({
  workspace_name: z.string().trim().min(2).max(100).optional(),
  admins_can_view_all_ideas: z.boolean().optional(),
  storage_provider: storageProviderSchema.optional(),
  storage_fallback_enabled: z.boolean().optional(),
  google_drive_auth_mode: googleDriveAuthModeSchema.optional(),
  google_drive_folder_id: z.string().trim().max(200).optional(),
  google_drive_oauth_client_id: z.string().trim().max(200).optional(),
  google_drive_oauth_client_secret: z.string().trim().max(500).optional(),
  google_drive_service_account_json: z.string().trim().max(20_000).optional(),
  google_drive_chunk_size_bytes: z
    .number()
    .int()
    .min(1024 * 1024)
    .max(4 * 1024 * 1024)
    .optional(),
  max_file_size_mb: z.number().int().min(1).max(50).optional(),
  allowed_mime_types: z
    .array(z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]))
    .min(1)
    .optional(),
});
