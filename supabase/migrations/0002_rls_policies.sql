-- ============================================================================
-- Sun City - Developer Feedback
-- Migration 0002: Row Level Security (RLS) & Helper Functions
-- Architecture: SELECT policies govern Realtime & client reads; ALL mutations
-- flow exclusively through validated Next.js API Route Handlers (service_role)
-- to guarantee Zod validation, HTML sanitization, magic-byte checks, RBAC, and
-- immutable activity logging.
-- ============================================================================

-- Helper: returns active, password-verified user's role slug, or NULL if
-- unauthenticated, suspended, soft-deleted, or pending forced password change.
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
    AND u.must_change_password = false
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

-- 1. roles (read-only for active users)
DROP POLICY IF EXISTS roles_select_policy ON public.roles;
CREATE POLICY roles_select_policy ON public.roles
  FOR SELECT USING (public.current_user_role() IS NOT NULL);

-- 2. users (read-only via client; all mutations via Next.js server APIs)
DROP POLICY IF EXISTS users_select_policy ON public.users;
CREATE POLICY users_select_policy ON public.users
  FOR SELECT USING (public.current_user_role() IS NOT NULL);

-- 3. categories (read-only via client; Super Admin mutations via API)
DROP POLICY IF EXISTS categories_select_policy ON public.categories;
CREATE POLICY categories_select_policy ON public.categories
  FOR SELECT USING (public.current_user_role() IS NOT NULL);

-- 4. ideas (SELECT scoped by can_access_idea for Realtime & reads)
DROP POLICY IF EXISTS ideas_select_policy ON public.ideas;
CREATE POLICY ideas_select_policy ON public.ideas
  FOR SELECT USING (public.can_access_idea(id));

-- 5. idea_attachments
DROP POLICY IF EXISTS idea_attachments_select_policy ON public.idea_attachments;
CREATE POLICY idea_attachments_select_policy ON public.idea_attachments
  FOR SELECT USING (public.can_access_idea(idea_id));

-- 6. idea_assignments
DROP POLICY IF EXISTS idea_assignments_select_policy ON public.idea_assignments;
CREATE POLICY idea_assignments_select_policy ON public.idea_assignments
  FOR SELECT USING (public.can_access_idea(idea_id));

-- 7. idea_status_history
DROP POLICY IF EXISTS idea_status_history_select_policy ON public.idea_status_history;
CREATE POLICY idea_status_history_select_policy ON public.idea_status_history
  FOR SELECT USING (public.can_access_idea(idea_id));

-- 8. messages (SELECT scoped for Realtime; inserts & soft-deletes via API enforcing sender/super_admin RBAC)
DROP POLICY IF EXISTS messages_select_policy ON public.messages;
CREATE POLICY messages_select_policy ON public.messages
  FOR SELECT USING (public.can_access_idea(idea_id));

-- 9. message_attachments (SELECT scoped for Realtime)
DROP POLICY IF EXISTS message_attachments_select_policy ON public.message_attachments;
CREATE POLICY message_attachments_select_policy ON public.message_attachments
  FOR SELECT USING (public.can_access_idea(idea_id));

-- 10. read_receipts (SELECT scoped for Realtime)
DROP POLICY IF EXISTS read_receipts_select_policy ON public.read_receipts;
CREATE POLICY read_receipts_select_policy ON public.read_receipts
  FOR SELECT USING (public.can_access_idea(idea_id));

-- 11. notifications (SELECT own only for Realtime)
DROP POLICY IF EXISTS notifications_select_own_policy ON public.notifications;
CREATE POLICY notifications_select_own_policy ON public.notifications
  FOR SELECT USING (
    recipient_id = auth.uid() AND public.current_user_role() IS NOT NULL
  );

-- 12. activity_logs (Super Admin SELECT only)
DROP POLICY IF EXISTS activity_logs_super_admin_select_policy ON public.activity_logs;
CREATE POLICY activity_logs_super_admin_select_policy ON public.activity_logs
  FOR SELECT USING (public.current_user_role() = 'super_admin');

-- 13. system_settings (non-secret SELECT only; secrets exclusively service_role)
DROP POLICY IF EXISTS system_settings_public_read_policy ON public.system_settings;
CREATE POLICY system_settings_public_read_policy ON public.system_settings
  FOR SELECT USING (
    public.current_user_role() IS NOT NULL
    AND is_secret = false
  );

-- 14. upload_sessions (SELECT own only; creation/completion strictly via server API)
DROP POLICY IF EXISTS upload_sessions_select_own_policy ON public.upload_sessions;
CREATE POLICY upload_sessions_select_own_policy ON public.upload_sessions
  FOR SELECT USING (
    user_id = auth.uid() AND public.current_user_role() IS NOT NULL
  );

-- Explicit schema & table grants for Supabase service_role (server APIs) and authenticated (RLS SELECT + Realtime)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO authenticated;
