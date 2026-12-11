-- Security Hardening Migration: Close RLS Privilege Escalation & Direct Storage Bypass

-- 1. Prevent room members from escalating their own role via direct Supabase REST UPDATE
DROP POLICY IF EXISTS "Users can update their own last_seen" ON public.room_members;

CREATE POLICY "Users can update their own last_seen"
  ON public.room_members FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND NOT public.is_room_banned(room_id, auth.uid()))
  WITH CHECK (
    user_id = auth.uid()
    AND NOT public.is_room_banned(room_id, auth.uid())
    AND role = (SELECT m.role FROM public.room_members m WHERE m.id = room_members.id)
  );

-- 2. Restrict chat message UPDATEs strictly to soft-deletion
DROP POLICY IF EXISTS "Senders or moderators can soft-delete chat messages" ON public.chat_messages;

CREATE POLICY "Senders or moderators can soft-delete chat messages"
  ON public.chat_messages FOR UPDATE
  TO authenticated
  USING (
    sender_id = auth.uid()
    OR public.is_room_moderator_or_owner(room_id, auth.uid())
  )
  WITH CHECK (
    is_deleted = true
    AND content = ''
    AND media_url IS NULL
  );

-- 3. Restrict direct room-media bucket uploads to the caller's own room folder
DROP POLICY IF EXISTS "Authenticated users can upload to room-media" ON storage.objects;

CREATE POLICY "Authenticated users can upload to room-media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'room-media'
    AND split_part(name, '/', 2) = auth.uid()::text
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.is_room_member(split_part(name, '/', 1)::uuid, auth.uid())
  );
