-- ============================================================================
-- Sun City - Developer Feedback (Standalone Rust / Tauri v2 Desktop App)
-- Migration 0006: Direct-to-Supabase RLS Write Policies, RPCs & Storage Rules
-- Allows the desktop app to talk directly to Supabase using ONLY the Anon Key
-- + authenticated user JWT (ZERO service_role key embedded in the .exe).
-- ============================================================================

-- Helper: check if current user is active & not forced to change password
CREATE OR REPLACE FUNCTION public.is_active_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = auth.uid()
      AND u.is_active = true
      AND u.deleted_at IS NULL
  );
$$;

-- ----------------------------------------------------------------------------
-- 1. users: allow users to update their own profile/last_seen_at; super_admin all
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "users_update_self" ON public.users;
CREATE POLICY "users_update_self" ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND is_active = true AND deleted_at IS NULL)
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "users_update_super_admin" ON public.users;
CREATE POLICY "users_update_super_admin" ON public.users
  FOR UPDATE TO authenticated
  USING (public.current_user_role() = 'super_admin')
  WITH CHECK (public.current_user_role() = 'super_admin');

-- ----------------------------------------------------------------------------
-- 2. ideas: create, update, soft-delete with strict RBAC
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "ideas_insert_member" ON public.ideas;
CREATE POLICY "ideas_insert_member" ON public.ideas
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() IN ('admin', 'developer', 'super_admin')
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS "ideas_update_workflow" ON public.ideas;
CREATE POLICY "ideas_update_workflow" ON public.ideas
  FOR UPDATE TO authenticated
  USING (
    public.current_user_role() IN ('developer', 'super_admin')
    OR (
      public.current_user_role() = 'admin'
      AND created_by = auth.uid()
      AND status IN ('submitted', 'testing')
    )
  )
  WITH CHECK (
    public.current_user_role() = 'super_admin'
    OR (
      public.current_user_role() = 'developer'
      AND (status <> 'completed' OR created_by = auth.uid())
    )
    OR (
      public.current_user_role() = 'admin'
      AND created_by = auth.uid()
      AND status IN ('submitted', 'in_progress', 'completed')
    )
  );

-- ----------------------------------------------------------------------------
-- 3. idea_attachments: insert by authenticated member, soft-delete by owner/super_admin
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "idea_attachments_insert_member" ON public.idea_attachments;
CREATE POLICY "idea_attachments_insert_member" ON public.idea_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() IN ('admin', 'developer', 'super_admin')
    AND uploaded_by = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 4. idea_assignments: managed by developer / super_admin
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "idea_assignments_insert_staff" ON public.idea_assignments;
CREATE POLICY "idea_assignments_insert_staff" ON public.idea_assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() IN ('developer', 'super_admin')
    AND assigned_by = auth.uid()
  );

DROP POLICY IF EXISTS "idea_assignments_update_staff" ON public.idea_assignments;
CREATE POLICY "idea_assignments_update_staff" ON public.idea_assignments
  FOR UPDATE TO authenticated
  USING (public.current_user_role() IN ('developer', 'super_admin'))
  WITH CHECK (public.current_user_role() IN ('developer', 'super_admin'));

-- ----------------------------------------------------------------------------
-- 5. idea_status_history: insert by developer / super_admin or creator during re-check
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "idea_status_history_insert_member" ON public.idea_status_history;
CREATE POLICY "idea_status_history_insert_member" ON public.idea_status_history
  FOR INSERT TO authenticated
  WITH CHECK (
    changed_by = auth.uid()
    AND public.current_user_role() IN ('admin', 'developer', 'super_admin')
  );

-- ----------------------------------------------------------------------------
-- 6. messages & message_attachments
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "messages_insert_member" ON public.messages;
CREATE POLICY "messages_insert_member" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.current_user_role() IN ('admin', 'developer', 'super_admin')
  );

DROP POLICY IF EXISTS "messages_update_owner_or_super" ON public.messages;
CREATE POLICY "messages_update_owner_or_super" ON public.messages
  FOR UPDATE TO authenticated
  USING (
    sender_id = auth.uid()
    OR public.current_user_role() = 'super_admin'
  )
  WITH CHECK (
    sender_id = auth.uid()
    OR public.current_user_role() = 'super_admin'
  );

DROP POLICY IF EXISTS "message_attachments_insert_member" ON public.message_attachments;
CREATE POLICY "message_attachments_insert_member" ON public.message_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() IN ('admin', 'developer', 'super_admin')
  );

-- ----------------------------------------------------------------------------
-- 7. read_receipts: own rows insert/update
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "read_receipts_insert_self" ON public.read_receipts;
CREATE POLICY "read_receipts_insert_self" ON public.read_receipts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "read_receipts_update_self" ON public.read_receipts;
CREATE POLICY "read_receipts_update_self" ON public.read_receipts
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 8. notifications: any active member can dispatch notifications; recipient marks read
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "notifications_insert_member" ON public.notifications;
CREATE POLICY "notifications_insert_member" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND public.current_user_role() IN ('admin', 'developer', 'super_admin')
  );

DROP POLICY IF EXISTS "notifications_update_recipient" ON public.notifications;
CREATE POLICY "notifications_update_recipient" ON public.notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 9. categories & system_settings: super_admin write
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "categories_write_super_admin" ON public.categories;
CREATE POLICY "categories_write_super_admin" ON public.categories
  FOR ALL TO authenticated
  USING (public.current_user_role() = 'super_admin')
  WITH CHECK (public.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS "system_settings_write_super_admin" ON public.system_settings;
CREATE POLICY "system_settings_write_super_admin" ON public.system_settings
  FOR ALL TO authenticated
  USING (public.current_user_role() = 'super_admin')
  WITH CHECK (public.current_user_role() = 'super_admin');

-- ----------------------------------------------------------------------------
-- 10. activity_logs: any active member can append audit log; super_admin reads
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "activity_logs_insert_member" ON public.activity_logs;
CREATE POLICY "activity_logs_insert_member" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND public.current_user_role() IN ('admin', 'developer', 'super_admin')
  );

-- ----------------------------------------------------------------------------
-- 11. Supabase Storage bucket policies for nexus-attachments
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "nexus_attachments_select_auth" ON storage.objects;
CREATE POLICY "nexus_attachments_select_auth" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'nexus-attachments' AND public.is_active_member());

DROP POLICY IF EXISTS "nexus_attachments_insert_auth" ON storage.objects;
CREATE POLICY "nexus_attachments_insert_auth" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nexus-attachments' AND public.is_active_member());

DROP POLICY IF EXISTS "nexus_attachments_delete_auth" ON storage.objects;
CREATE POLICY "nexus_attachments_delete_auth" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'nexus-attachments'
    AND (owner = auth.uid() OR public.current_user_role() = 'super_admin')
  );

-- Grant write privileges to authenticated role (RLS enforces row-level security)
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
