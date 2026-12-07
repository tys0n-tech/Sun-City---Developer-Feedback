-- ============================================================================
-- Sun City - Developer Feedback
-- Migration 0002: Row Level Security (RLS) & Helper Functions
-- ============================================================================

-- Helper: returns active user's role slug, or NULL if unauthenticated/suspended/deleted
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.slug
  FROM public.users u
  JOIN public.roles r ON r.id = u.role_id
  WHERE u.id = auth.uid()
    AND u.is_active = true
    AND u.deleted_at IS NULL
  LIMIT 1;
$$;

-- Helper: checks whether current authenticated user can access a specific idea
CREATE OR REPLACE FUNCTION public.can_access_idea(target_idea_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ideas i
    WHERE i.id = target_idea_id
      AND i.deleted_at IS NULL
      AND (
        public.current_user_role() IN ('developer', 'super_admin')
        OR (
          public.current_user_role() = 'admin'
          AND (
            i.created_by = auth.uid()
            OR COALESCE(
              (
                SELECT (s.value)::boolean
                FROM public.system_settings s
                WHERE s.key = 'admins_can_view_all_ideas'
              ),
              true
            ) = true
          )
        )
      )
  );
$$;

-- Enable RLS on all 14 tables
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idea_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idea_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idea_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.read_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upload_sessions ENABLE ROW LEVEL SECURITY;

-- 1. roles
DROP POLICY IF EXISTS roles_select_policy ON public.roles;
CREATE POLICY roles_select_policy ON public.roles
  FOR SELECT USING (public.current_user_role() IS NOT NULL);

-- 2. users (allow reading stubs including soft-deleted authors so historical joins never break)
DROP POLICY IF EXISTS users_select_policy ON public.users;
CREATE POLICY users_select_policy ON public.users
  FOR SELECT USING (public.current_user_role() IS NOT NULL);

DROP POLICY IF EXISTS users_update_self_policy ON public.users;
CREATE POLICY users_update_self_policy ON public.users
  FOR UPDATE
  USING (id = auth.uid() AND public.current_user_role() IS NOT NULL)
  WITH CHECK (id = auth.uid() AND public.current_user_role() IS NOT NULL);

DROP POLICY IF EXISTS users_super_admin_all_policy ON public.users;
CREATE POLICY users_super_admin_all_policy ON public.users
  FOR ALL USING (public.current_user_role() = 'super_admin');

-- 3. categories
DROP POLICY IF EXISTS categories_select_policy ON public.categories;
CREATE POLICY categories_select_policy ON public.categories
  FOR SELECT USING (public.current_user_role() IS NOT NULL);

DROP POLICY IF EXISTS categories_super_admin_policy ON public.categories;
CREATE POLICY categories_super_admin_policy ON public.categories
  FOR ALL USING (public.current_user_role() = 'super_admin');

-- 4. ideas
DROP POLICY IF EXISTS ideas_select_policy ON public.ideas;
CREATE POLICY ideas_select_policy ON public.ideas
  FOR SELECT USING (public.can_access_idea(id));

DROP POLICY IF EXISTS ideas_insert_policy ON public.ideas;
CREATE POLICY ideas_insert_policy ON public.ideas
  FOR INSERT WITH CHECK (
    public.current_user_role() IS NOT NULL
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS ideas_update_policy ON public.ideas;
CREATE POLICY ideas_update_policy ON public.ideas
  FOR UPDATE USING (
    public.current_user_role() IN ('developer', 'super_admin')
    OR (
      public.current_user_role() = 'admin'
      AND created_by = auth.uid()
      AND status = 'submitted'
    )
  );

-- 5. idea_attachments
DROP POLICY IF EXISTS idea_attachments_select_policy ON public.idea_attachments;
CREATE POLICY idea_attachments_select_policy ON public.idea_attachments
  FOR SELECT USING (public.can_access_idea(idea_id));

DROP POLICY IF EXISTS idea_attachments_insert_policy ON public.idea_attachments;
CREATE POLICY idea_attachments_insert_policy ON public.idea_attachments
  FOR INSERT WITH CHECK (
    public.can_access_idea(idea_id)
    AND uploaded_by = auth.uid()
  );

-- 6. idea_assignments
DROP POLICY IF EXISTS idea_assignments_select_policy ON public.idea_assignments;
CREATE POLICY idea_assignments_select_policy ON public.idea_assignments
  FOR SELECT USING (public.can_access_idea(idea_id));

DROP POLICY IF EXISTS idea_assignments_manage_policy ON public.idea_assignments;
CREATE POLICY idea_assignments_manage_policy ON public.idea_assignments
  FOR ALL USING (public.current_user_role() IN ('developer', 'super_admin'));

-- 7. idea_status_history
DROP POLICY IF EXISTS idea_status_history_select_policy ON public.idea_status_history;
CREATE POLICY idea_status_history_select_policy ON public.idea_status_history
  FOR SELECT USING (public.can_access_idea(idea_id));

DROP POLICY IF EXISTS idea_status_history_insert_policy ON public.idea_status_history;
CREATE POLICY idea_status_history_insert_policy ON public.idea_status_history
  FOR INSERT WITH CHECK (
    public.current_user_role() IS NOT NULL
    AND changed_by = auth.uid()
  );

-- 8. messages
DROP POLICY IF EXISTS messages_select_policy ON public.messages;
CREATE POLICY messages_select_policy ON public.messages
  FOR SELECT USING (public.can_access_idea(idea_id));

DROP POLICY IF EXISTS messages_insert_policy ON public.messages;
CREATE POLICY messages_insert_policy ON public.messages
  FOR INSERT WITH CHECK (
    public.can_access_idea(idea_id)
    AND sender_id = auth.uid()
  );

DROP POLICY IF EXISTS messages_delete_policy ON public.messages;
CREATE POLICY messages_delete_policy ON public.messages
  FOR UPDATE
  USING (
    public.can_access_idea(idea_id)
    AND (sender_id = auth.uid() OR public.current_user_role() = 'super_admin')
  )
  WITH CHECK (
    public.can_access_idea(idea_id)
    AND (sender_id = auth.uid() OR public.current_user_role() = 'super_admin')
  );

-- 9. message_attachments
DROP POLICY IF EXISTS message_attachments_select_policy ON public.message_attachments;
CREATE POLICY message_attachments_select_policy ON public.message_attachments
  FOR SELECT USING (public.can_access_idea(idea_id));

DROP POLICY IF EXISTS message_attachments_insert_policy ON public.message_attachments;
CREATE POLICY message_attachments_insert_policy ON public.message_attachments
  FOR INSERT WITH CHECK (
    public.can_access_idea(idea_id)
    AND uploaded_by = auth.uid()
  );

-- 10. read_receipts
DROP POLICY IF EXISTS read_receipts_select_policy ON public.read_receipts;
CREATE POLICY read_receipts_select_policy ON public.read_receipts
  FOR SELECT USING (public.can_access_idea(idea_id));

DROP POLICY IF EXISTS read_receipts_upsert_policy ON public.read_receipts;
CREATE POLICY read_receipts_upsert_policy ON public.read_receipts
  FOR ALL USING (user_id = auth.uid() AND public.can_access_idea(idea_id))
  WITH CHECK (user_id = auth.uid() AND public.can_access_idea(idea_id));

-- 11. notifications
DROP POLICY IF EXISTS notifications_select_own_policy ON public.notifications;
CREATE POLICY notifications_select_own_policy ON public.notifications
  FOR SELECT USING (
    recipient_id = auth.uid() AND public.current_user_role() IS NOT NULL
  );

DROP POLICY IF EXISTS notifications_update_own_policy ON public.notifications;
CREATE POLICY notifications_update_own_policy ON public.notifications
  FOR UPDATE USING (
    recipient_id = auth.uid() AND public.current_user_role() IS NOT NULL
  );

-- 12. activity_logs (Super Admin read; inserts done via server service_role)
DROP POLICY IF EXISTS activity_logs_super_admin_select_policy ON public.activity_logs;
CREATE POLICY activity_logs_super_admin_select_policy ON public.activity_logs
  FOR SELECT USING (public.current_user_role() = 'super_admin');

-- 13. system_settings (non-secret readable by active users; secrets Super Admin / service_role only)
DROP POLICY IF EXISTS system_settings_public_read_policy ON public.system_settings;
CREATE POLICY system_settings_public_read_policy ON public.system_settings
  FOR SELECT USING (
    public.current_user_role() IS NOT NULL
    AND is_secret = false
  );

DROP POLICY IF EXISTS system_settings_super_admin_all_policy ON public.system_settings;
CREATE POLICY system_settings_super_admin_all_policy ON public.system_settings
  FOR ALL USING (public.current_user_role() = 'super_admin');

-- 14. upload_sessions
DROP POLICY IF EXISTS upload_sessions_own_policy ON public.upload_sessions;
CREATE POLICY upload_sessions_own_policy ON public.upload_sessions
  FOR ALL USING (user_id = auth.uid() AND public.current_user_role() IS NOT NULL)
  WITH CHECK (user_id = auth.uid() AND public.current_user_role() IS NOT NULL);
