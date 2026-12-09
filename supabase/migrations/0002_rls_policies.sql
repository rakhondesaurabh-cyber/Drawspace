-- DRAWSPACE Row Level Security Policies & Membership Helpers

CREATE OR REPLACE FUNCTION public.is_room_banned(p_room_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_bans b
    WHERE b.room_id = p_room_id AND b.user_id = p_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_room_member(p_room_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_members m
    WHERE m.room_id = p_room_id AND m.user_id = p_user_id
  ) AND NOT public.is_room_banned(p_room_id, p_user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_room_moderator_or_owner(p_room_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_members m
    WHERE m.room_id = p_room_id
      AND m.user_id = p_user_id
      AND m.role IN ('owner', 'moderator')
  ) AND NOT public.is_room_banned(p_room_id, p_user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_room_owner(p_room_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = p_room_id AND r.owner_id = p_user_id
  );
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.board_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_bans ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "Profiles viewable by authenticated users"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users insert their own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND is_guest = COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false)
  );

CREATE POLICY "Users update their own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND is_guest = COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false)
  );

-- ROOMS
CREATE POLICY "Public or joined rooms viewable if not banned"
  ON public.rooms FOR SELECT
  TO authenticated
  USING (
    NOT public.is_room_banned(id, auth.uid())
    AND (
      is_public = true
      OR owner_id = auth.uid()
      OR public.is_room_member(id, auth.uid())
    )
  );

CREATE POLICY "Registered and guest users can create rooms as owner"
  ON public.rooms FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Only room owner can update room"
  ON public.rooms FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Only room owner can delete room"
  ON public.rooms FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

-- ROOM MEMBERS
CREATE POLICY "Room members viewable by non-banned room members"
  ON public.room_members FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id, auth.uid()) OR public.is_room_owner(room_id, auth.uid()));

CREATE POLICY "Owner can manage room members"
  ON public.room_members FOR ALL
  TO authenticated
  USING (public.is_room_owner(room_id, auth.uid()))
  WITH CHECK (public.is_room_owner(room_id, auth.uid()));

CREATE POLICY "Users can update their own last_seen"
  ON public.room_members FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND NOT public.is_room_banned(room_id, auth.uid()))
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can leave room"
  ON public.room_members FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- BOARD SNAPSHOTS
CREATE POLICY "Snapshots viewable by active room members"
  ON public.board_snapshots FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id, auth.uid()));

CREATE POLICY "Owners and moderators can create manual checkpoints"
  ON public.board_snapshots FOR INSERT
  TO authenticated
  WITH CHECK (public.is_room_moderator_or_owner(room_id, auth.uid()));

-- CHAT MESSAGES
CREATE POLICY "Chat messages viewable by non-banned room members"
  ON public.chat_messages FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id, auth.uid()));

CREATE POLICY "Active room members can send chat messages"
  ON public.chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_room_member(room_id, auth.uid())
  );

CREATE POLICY "Senders or moderators can soft-delete chat messages"
  ON public.chat_messages FOR UPDATE
  TO authenticated
  USING (
    sender_id = auth.uid()
    OR public.is_room_moderator_or_owner(room_id, auth.uid())
  );

-- CHAT REACTIONS
CREATE POLICY "Reactions viewable by room members"
  ON public.chat_reactions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_messages cm
      WHERE cm.id = message_id AND public.is_room_member(cm.room_id, auth.uid())
    )
  );

CREATE POLICY "Members manage their own reactions"
  ON public.chat_reactions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.chat_messages cm
      WHERE cm.id = message_id AND public.is_room_member(cm.room_id, auth.uid())
    )
  );

CREATE POLICY "Users remove their own reactions"
  ON public.chat_reactions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ROOM BANS
CREATE POLICY "Bans viewable by room moderators or affected user"
  ON public.room_bans FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_room_moderator_or_owner(room_id, auth.uid())
  );

CREATE POLICY "Owners and moderators can ban users"
  ON public.room_bans FOR INSERT
  TO authenticated
  WITH CHECK (
    banned_by = auth.uid()
    AND public.is_room_moderator_or_owner(room_id, auth.uid())
  );

CREATE POLICY "Owners and moderators can unban users"
  ON public.room_bans FOR DELETE
  TO authenticated
  USING (public.is_room_moderator_or_owner(room_id, auth.uid()));
