-- DRAWSPACE Initial PostgreSQL Schema
-- Run via Supabase SQL Editor or `supabase db push`

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles (registered and anonymous guest users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL CHECK (char_length(username) BETWEEN 3 AND 24),
  avatar_url text,
  is_guest boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Registered usernames are globally unique (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS profiles_registered_username_uq
  ON public.profiles (lower(username))
  WHERE is_guest = false;

CREATE INDEX IF NOT EXISTS profiles_username_lower_idx
  ON public.profiles (lower(username));

-- Prevent guests from impersonating registered users and prevent registered users from colliding
CREATE OR REPLACE FUNCTION public.enforce_username_impersonation_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_guest = true THEN
    IF EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id <> NEW.id
        AND p.is_guest = false
        AND lower(p.username) = lower(NEW.username)
    ) THEN
      RAISE EXCEPTION 'Username "%" is already claimed by a registered player', NEW.username
        USING ERRCODE = '23505';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_impersonation_guard ON public.profiles;
CREATE TRIGGER trg_profiles_impersonation_guard
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_username_impersonation_guard();

-- 2. Rooms
CREATE TABLE IF NOT EXISTS public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL UNIQUE CHECK (room_code ~ '^[A-Z0-9]{6,12}$'),
  room_name text NOT NULL CHECK (char_length(room_name) BETWEEN 2 AND 60),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 240),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_public boolean NOT NULL DEFAULT true,
  is_locked boolean NOT NULL DEFAULT false,
  max_players integer NOT NULL DEFAULT 16 CHECK (max_players BETWEEN 2 AND 100),
  background_color text NOT NULL DEFAULT '#0B0F1A' CHECK (background_color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rooms_public_updated_idx
  ON public.rooms (is_public, updated_at DESC);

CREATE INDEX IF NOT EXISTS rooms_owner_idx
  ON public.rooms (owner_id);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rooms_updated_at ON public.rooms;
CREATE TRIGGER trg_rooms_updated_at
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 3. Room Members
CREATE TABLE IF NOT EXISTS public.room_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'moderator', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS room_members_room_idx ON public.room_members (room_id);
CREATE INDEX IF NOT EXISTS room_members_user_idx ON public.room_members (user_id);

-- 4. Board Snapshots (Yjs encoded binary state persisted periodically by Hocuspocus)
CREATE TABLE IF NOT EXISTS public.board_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  document_state bytea NOT NULL,
  version integer NOT NULL DEFAULT 1,
  is_manual boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS board_snapshots_room_version_idx
  ON public.board_snapshots (room_id, version DESC, created_at DESC);

-- 5. Chat Messages (independent of Yjs whiteboard sync)
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message_type text NOT NULL CHECK (message_type IN ('text', 'gif', 'sticker', 'system')),
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 1000),
  media_url text CHECK (media_url IS NULL OR char_length(media_url) <= 500),
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_messages_room_created_idx
  ON public.chat_messages (room_id, created_at DESC);

-- 6. Chat Reactions
CREATE TABLE IF NOT EXISTS public.chat_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS chat_reactions_message_idx
  ON public.chat_reactions (message_id);

-- 7. Room Bans
CREATE TABLE IF NOT EXISTS public.room_bans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  banned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS room_bans_room_user_idx
  ON public.room_bans (room_id, user_id);
