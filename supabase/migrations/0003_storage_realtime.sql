-- DRAWSPACE Storage Bucket & Realtime Publication Setup

-- Create public-read bucket for validated whiteboard uploaded images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'room-media',
  'room-media',
  true,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

-- Storage policies: uploads handled via authenticated server route or active room members
CREATE POLICY "Room media is readable"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'room-media');

CREATE POLICY "Authenticated users can upload to room-media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'room-media');

-- Configure Supabase Realtime ONLY for Chat, Reactions, and Room Moderation events
-- Whiteboard strokes and cursors use Yjs + Hocuspocus exclusively.
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_reactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_bans;
