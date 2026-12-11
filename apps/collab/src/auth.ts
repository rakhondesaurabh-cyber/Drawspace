import { jwtVerify } from "jose";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { canDrawOnBoard, isValidUuid, type RoomRole } from "@drawspace/shared";

export interface VerifiedCollabUser {
  id: string;
  username: string;
  avatarUrl: string | null;
  roomId: string;
  roomCode: string;
  role: RoomRole;
  isGuest: boolean;
  isLocked: boolean;
}

const roomCheckCache = new Map<
  string,
  { role: RoomRole; isLocked: boolean; expiresAt: number }
>();

export function invalidateCollabRoomCache(roomId: string, userId?: string) {
  if (userId) {
    roomCheckCache.delete(`${roomId}:${userId}`);
    return;
  }
  for (const key of roomCheckCache.keys()) {
    if (key.startsWith(`${roomId}:`)) {
      roomCheckCache.delete(key);
    }
  }
}

function getTokenSecret(): Uint8Array {
  const secret = process.env.COLLAB_TOKEN_SECRET;
  if (secret && secret.length >= 16) {
    return new TextEncoder().encode(secret);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("COLLAB_TOKEN_SECRET must be configured in production");
  }
  return new TextEncoder().encode("drawspace-local-dev-collab-secret-change-me");
}

export function createServiceSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function authenticateCollabConnection(
  token: string,
  documentName: string,
  supabase: SupabaseClient | null
): Promise<VerifiedCollabUser> {
  if (!token) {
    throw new Error("Unauthorized: missing collaboration token");
  }

  let payload: Record<string, unknown>;
  let sub: string;
  try {
    const verified = await jwtVerify(token, getTokenSecret());
    payload = verified.payload as Record<string, unknown>;
    if (!verified.payload.sub) throw new Error("Missing subject");
    sub = verified.payload.sub;
  } catch {
    throw new Error("Unauthorized: invalid or expired collaboration token");
  }

  const roomId = String(payload.roomId ?? "");
  const expectedDocName = `room:${roomId}`;
  if (!roomId || documentName !== expectedDocName || (supabase && !isValidUuid(roomId))) {
    throw new Error("Forbidden: token does not match target room");
  }

  let role = (payload.role as RoomRole) || "member";
  let isLocked = Boolean(payload.isLocked);

  // Authoritative real-time check against Supabase when configured (with short 10s reconnect cache)
  if (supabase) {
    const cacheKey = `${roomId}:${sub}`;
    const cached = roomCheckCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      role = cached.role;
      isLocked = cached.isLocked;
    } else {
      const [{ data: ban }, { data: member }, { data: room }] = await Promise.all([
        supabase
          .from("room_bans")
          .select("id")
          .eq("room_id", roomId)
          .eq("user_id", sub)
          .maybeSingle(),
        supabase
          .from("room_members")
          .select("role")
          .eq("room_id", roomId)
          .eq("user_id", sub)
          .maybeSingle(),
        supabase
          .from("rooms")
          .select("is_locked")
          .eq("id", roomId)
          .maybeSingle(),
      ]);

      if (ban) {
        roomCheckCache.delete(cacheKey);
        throw new Error("Forbidden: you are banned from this room");
      }
      if (!member || !room) {
        roomCheckCache.delete(cacheKey);
        throw new Error("Forbidden: room membership required");
      }
      role = member.role as RoomRole;
      isLocked = Boolean(room.is_locked);
      roomCheckCache.set(cacheKey, {
        role,
        isLocked,
        expiresAt: Date.now() + 10_000,
      });
    }
  }

  return {
    id: sub,
    username: String(payload.username ?? "Player"),
    avatarUrl: typeof payload.avatarUrl === "string" ? payload.avatarUrl : null,
    roomId,
    roomCode: String(payload.roomCode ?? ""),
    role,
    isGuest: Boolean(payload.isGuest),
    isLocked,
  };
}

export function isReadOnlyConnection(user: VerifiedCollabUser): boolean {
  return !canDrawOnBoard(user.role, user.isLocked);
}
