-- ============================================================================
-- Sun City - Developer Feedback
-- Migration 0001: Initial Schema, Enums, Indexes & Triggers
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Enums
DO $$ BEGIN
  CREATE TYPE public.idea_priority AS ENUM ('low', 'normal', 'high', 'critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.idea_status AS ENUM (
    'submitted',
    'under_review',
    'approved',
    'in_progress',
    'testing',
    'completed',
    'rejected',
    'on_hold'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.storage_provider_type AS ENUM ('supabase', 'google_drive');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.attachment_kind AS ENUM ('initial', 'resolution');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.upload_context AS ENUM ('idea', 'idea_resolution', 'message', 'avatar');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.upload_session_status AS ENUM (
    'initiated',
    'uploading',
    'completed',
    'consumed',
    'failed',
    'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.notification_type AS ENUM (
    'new_idea',
    'developer_reply',
    'new_message',
    'status_changed',
    'assigned',
    'mention'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. roles
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug IN ('admin', 'developer', 'super_admin')),
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. users (extends auth.users; ON DELETE RESTRICT preserves historical integrity)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  email TEXT NOT NULL,
  username TEXT NOT NULL CHECK (username ~ '^[a-z0-9_]{3,32}$'),
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  suspended_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS users_active_email_uidx
  ON public.users (lower(email)) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_active_username_uidx
  ON public.users (lower(username)) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS users_role_active_idx
  ON public.users (role_id, is_active) WHERE deleted_at IS NULL;

-- 3. categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT NOT NULL DEFAULT '#007AFF',
  icon TEXT NOT NULL DEFAULT 'Folder',
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- 4. ideas
CREATE TABLE IF NOT EXISTS public.ideas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_number BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 200),
  description_html TEXT NOT NULL,
  description_text TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  priority public.idea_priority NOT NULL DEFAULT 'normal',
  status public.idea_status NOT NULL DEFAULT 'submitted',
  resolution_notes TEXT,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  message_count INT NOT NULL DEFAULT 0,
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ideas_status_priority_created_idx
  ON public.ideas (status, priority, created_at DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS ideas_created_by_idx
  ON public.ideas (created_by, created_at DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS ideas_category_idx
  ON public.ideas (category_id) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS ideas_search_tsv_idx
  ON public.ideas USING GIN (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description_text, ''))
  );

CREATE INDEX IF NOT EXISTS ideas_title_trgm_idx
  ON public.ideas USING GIN (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS ideas_desc_trgm_idx
  ON public.ideas USING GIN (description_text gin_trgm_ops);

-- 5. idea_attachments
CREATE TABLE IF NOT EXISTS public.idea_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  attachment_kind public.attachment_kind NOT NULL DEFAULT 'initial',
  storage_provider public.storage_provider_type NOT NULL,
  storage_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0),
  width INT,
  height INT,
  checksum_sha256 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idea_attachments_idea_idx
  ON public.idea_attachments (idea_id, created_at ASC) WHERE deleted_at IS NULL;

-- 6. idea_assignments
CREATE TABLE IF NOT EXISTS public.idea_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  developer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  assigned_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unassigned_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idea_assignments_active_uidx
  ON public.idea_assignments (idea_id, developer_id) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idea_assignments_dev_idx
  ON public.idea_assignments (developer_id, is_active);

-- 7. idea_status_history
CREATE TABLE IF NOT EXISTS public.idea_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  from_status public.idea_status,
  to_status public.idea_status NOT NULL,
  changed_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idea_status_history_idea_idx
  ON public.idea_status_history (idea_id, created_at DESC);

-- 8. messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  client_message_id UUID NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  mentioned_user_ids UUID[] NOT NULL DEFAULT '{}',
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (sender_id, client_message_id)
);

CREATE INDEX IF NOT EXISTS messages_idea_created_idx
  ON public.messages (idea_id, created_at DESC) WHERE deleted_at IS NULL;

-- 9. message_attachments
CREATE TABLE IF NOT EXISTS public.message_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  storage_provider public.storage_provider_type NOT NULL,
  storage_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0),
  width INT,
  height INT,
  checksum_sha256 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS message_attachments_message_idx
  ON public.message_attachments (message_id) WHERE deleted_at IS NULL;

-- 10. read_receipts
CREATE TABLE IF NOT EXISTS public.read_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_read_message_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (idea_id, user_id)
);

CREATE INDEX IF NOT EXISTS read_receipts_user_idx
  ON public.read_receipts (user_id, idea_id);

-- 11. notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  idea_id UUID REFERENCES public.ideas(id) ON DELETE CASCADE,
  message_id UUID REFERENCES public.messages(id) ON DELETE CASCADE,
  type public.notification_type NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_recipient_unread_idx
  ON public.notifications (recipient_id, is_read, created_at DESC);

-- 12. activity_logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_logs_created_idx
  ON public.activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS activity_logs_actor_idx
  ON public.activity_logs (actor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS activity_logs_action_idx
  ON public.activity_logs (action);

-- 13. system_settings
CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  is_secret BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. upload_sessions
CREATE TABLE IF NOT EXISTS public.upload_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  context public.upload_context NOT NULL,
  idea_id UUID REFERENCES public.ideas(id) ON DELETE CASCADE,
  storage_provider public.storage_provider_type NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  total_size BIGINT NOT NULL CHECK (total_size > 0),
  chunk_size INT NOT NULL CHECK (chunk_size > 0),
  uploaded_bytes BIGINT NOT NULL DEFAULT 0 CHECK (uploaded_bytes >= 0),
  external_session_uri TEXT,
  storage_key TEXT,
  width INT,
  height INT,
  status public.upload_session_status NOT NULL DEFAULT 'initiated',
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '2 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS upload_sessions_user_status_idx
  ON public.upload_sessions (user_id, status, expires_at);

-- Shared trigger functions
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_message_insert_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ideas
  SET
    message_count = message_count + 1,
    last_message_at = NEW.created_at,
    updated_at = now()
  WHERE id = NEW.idea_id;
  RETURN NEW;
END;
$$;

-- Attach updated_at triggers
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'categories',
    'ideas',
    'messages',
    'read_receipts',
    'upload_sessions'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_updated_at_%I ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_updated_at_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS trg_messages_counter ON public.messages;
CREATE TRIGGER trg_messages_counter
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_message_insert_stats();
