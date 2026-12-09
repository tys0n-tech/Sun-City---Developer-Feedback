-- ============================================================================
-- Sun City - Developer Feedback
-- Migration 0007: Fix RLS "new row violates row-level security policy for table ideas"
-- 1. Remove must_change_password blocker from current_user_role() so active
--    desktop members are never treated as NULL role.
-- 2. Make ideas SELECT / INSERT / UPDATE (including soft-delete & recheck)
--    policies consistent and bulletproof for Admin, Developer, and Super Admin.
-- ============================================================================

-- 1. Fix current_user_role(): any active, non-deleted member gets their role slug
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

-- 2. Fix can_access_idea(): allow reading active ideas (and own/super_admin soft-deleted for RETURNING)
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
      AND (
        i.deleted_at IS NULL
        OR i.created_by = auth.uid()
        OR public.current_user_role() = 'super_admin'
      )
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

-- 3. Ideas policies: SELECT (direct column check — avoids STABLE snapshot bug on INSERT ... RETURNING), INSERT, UPDATE
DROP POLICY IF EXISTS ideas_select_policy ON public.ideas;
CREATE POLICY ideas_select_policy ON public.ideas
  FOR SELECT TO authenticated
  USING (
    (
      deleted_at IS NULL
      OR created_by = auth.uid()
      OR public.current_user_role() = 'super_admin'
    )
    AND (
      public.current_user_role() IN ('developer', 'super_admin')
      OR (
        public.current_user_role() = 'admin'
        AND (
          created_by = auth.uid()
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
    )
  )
  WITH CHECK (
    public.current_user_role() = 'super_admin'
    OR (
      public.current_user_role() = 'developer'
      AND (status <> 'completed' OR created_by = auth.uid() OR deleted_at IS NOT NULL)
    )
    OR (
      public.current_user_role() = 'admin'
      AND created_by = auth.uid()
    )
  );

-- 4. Ensure write & sequence privileges for authenticated role
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
