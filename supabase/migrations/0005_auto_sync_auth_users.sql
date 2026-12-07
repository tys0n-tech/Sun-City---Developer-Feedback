-- ============================================================================
-- Sun City - Developer Feedback
-- Migration 0005: Auto-sync auth.users -> public.users when added via Dashboard
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role_id UUID;
  v_base_username TEXT;
  v_username TEXT;
  v_display_name TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.users WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_role_id
  FROM public.roles
  WHERE slug = CASE
    WHEN NOT EXISTS (
      SELECT 1 FROM public.users u
      JOIN public.roles r ON r.id = u.role_id
      WHERE r.slug = 'super_admin' AND u.is_active = true AND u.deleted_at IS NULL
    ) THEN 'super_admin'
    ELSE 'admin'
  END
  LIMIT 1;

  IF v_role_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_base_username := regexp_replace(
    lower(split_part(COALESCE(NEW.email, 'user'), '@', 1)),
    '[^a-z0-9_]',
    '_',
    'g'
  );
  v_base_username := trim(BOTH '_' FROM v_base_username);
  IF length(v_base_username) < 3 THEN
    v_base_username := 'user_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;
  v_username := left(v_base_username, 32);

  IF EXISTS (
    SELECT 1 FROM public.users
    WHERE lower(username) = lower(v_username) AND deleted_at IS NULL
  ) THEN
    v_username := left(v_base_username, 24) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;

  v_display_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'display_name'), ''),
    split_part(COALESCE(NEW.email, 'Team Member'), '@', 1)
  );

  INSERT INTO public.users (
    id, email, username, display_name, role_id, is_active, must_change_password
  )
  VALUES (
    NEW.id,
    lower(COALESCE(NEW.email, '')),
    v_username,
    v_display_name,
    v_role_id,
    true,
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();
