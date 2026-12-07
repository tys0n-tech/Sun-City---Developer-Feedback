-- ============================================================================
-- Sun City - Developer Feedback
-- Migration 0004: Default Roles, Categories & System Settings
-- ============================================================================

INSERT INTO public.roles (slug, name, description)
VALUES
  ('admin', 'Admin', 'ส่งไอเดีย ข้อเสนอแนะ แจ้งบั๊ก และสนทนากับทีม Developer'),
  ('developer', 'Developer', 'ตรวจสอบ เปลี่ยนสถานะ มอบหมายงาน แนบผลลัพธ์ และตอบกลับ'),
  ('super_admin', 'Super Admin', 'จัดการสมาชิก สิทธิ์ หมวดหมู่ การตั้งค่าระบบ และ Activity Logs')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.categories (slug, name, description, color, icon, sort_order)
VALUES
  ('feature-request', 'Feature Request', 'ข้อเสนอฟีเจอร์หรือระบบใหม่สำหรับเซิร์ฟเวอร์', '#007AFF', 'Sparkles', 1),
  ('bug-report', 'Bug Report', 'รายงานบั๊ก ข้อผิดพลาด หรือปัญหาการทำงาน', '#FF3B30', 'Bug', 2),
  ('ui-ux-improvement', 'UI/UX Improvement', 'ปรับปรุงหน้าตา UI/NUI และประสบการณ์ผู้เล่น', '#AF52DE', 'Palette', 3),
  ('gameplay-system', 'Gameplay System', 'ระบบการเล่น สมดุล และกิจกรรมหลัก', '#34C759', 'Gamepad2', 4),
  ('job-system', 'Job System', 'ระบบอาชีพ หน่วยงาน และกิจกรรมหาเงิน', '#FF9500', 'Briefcase', 5),
  ('vehicle-system', 'Vehicle System', 'ระบบยานพาหนะ การแต่งรถ และสมรรถนะ', '#30B0C7', 'Car', 6),
  ('economy-system', 'Economy System', 'ระบบเศรษฐกิจ ร้านค้า ตลาด และราคาไอเทม', '#32ADE6', 'Coins', 7),
  ('security', 'Security', 'ความปลอดภัย Anti-Cheat และป้องกันช่องโหว่', '#5856D6', 'Shield', 8),
  ('other', 'Other', 'ข้อเสนอแนะหรือประเด็นอื่นๆ', '#8E8E93', 'Layers', 9)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.system_settings (key, value, is_secret)
VALUES
  ('workspace_name', '"Sun City - Developer Feedback"'::jsonb, false),
  ('admins_can_view_all_ideas', 'true'::jsonb, false),
  ('storage_provider', '"supabase"'::jsonb, false),
  ('storage_fallback_enabled', 'true'::jsonb, false),
  ('google_drive_auth_mode', '"oauth"'::jsonb, false),
  ('google_drive_folder_id', '""'::jsonb, false),
  ('google_drive_oauth_client_id', '""'::jsonb, false),
  ('google_drive_oauth_client_secret_enc', 'null'::jsonb, true),
  ('google_drive_oauth_refresh_token_enc', 'null'::jsonb, true),
  ('google_drive_oauth_account_email', '""'::jsonb, false),
  ('google_drive_service_account_enc', 'null'::jsonb, true),
  ('google_drive_service_account_email', '""'::jsonb, false),
  ('google_drive_chunk_size_bytes', '2097152'::jsonb, false),
  ('max_file_size_mb', '25'::jsonb, false),
  ('allowed_mime_types', '["image/jpeg", "image/png", "image/webp", "image/gif"]'::jsonb, false)
ON CONFLICT (key) DO NOTHING;
