-- ============================================================================
-- Sun City - Developer Feedback
-- Migration 0003: Private Storage Bucket & Realtime Publications
-- ============================================================================

-- Create private attachment bucket (public = false)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'nexus-attachments',
  'nexus-attachments',
  false,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS policies for direct TUS uploads scoped to authenticated active user's own prefix:
-- Object path format: {context}/{userId}/{sessionId}-{sanitizedFileName}
DROP POLICY IF EXISTS nexus_attachments_user_insert ON storage.objects;
CREATE POLICY nexus_attachments_user_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'nexus-attachments'
    AND public.current_user_role() IS NOT NULL
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

DROP POLICY IF EXISTS nexus_attachments_user_update ON storage.objects;
CREATE POLICY nexus_attachments_user_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'nexus-attachments'
    AND public.current_user_role() IS NOT NULL
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

DROP POLICY IF EXISTS nexus_attachments_user_select ON storage.objects;
CREATE POLICY nexus_attachments_user_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'nexus-attachments'
    AND public.current_user_role() IS NOT NULL
    AND (
      (storage.foldername(name))[2] = auth.uid()::text
      OR public.current_user_role() IN ('developer', 'super_admin')
    )
  );

-- Enable Supabase Realtime Postgres Changes for live collaboration tables
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'message_attachments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_attachments;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'ideas'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ideas;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'read_receipts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.read_receipts;
  END IF;
END $$;
