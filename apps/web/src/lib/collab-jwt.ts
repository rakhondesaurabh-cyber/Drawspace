import { SignJWT, jwtVerify } from "jose";
import type { RoomRole } from "@drawspace/shared";
import { getCollabSecret } from "./env";

export interface CollabTokenPayload {
  userId: string;
  username: string;
  avatarUrl: string | null;
  roomId: string;
  roomCode: string;
  role: RoomRole;
  isGuest: boolean;
  isLocked: boolean;
}

export async function signCollabToken(payload: CollabTokenPayload): Promise<string> {
  const secret = new TextEncoder().encode(getCollabSecret());

  return new SignJWT({
    username: payload.username,
    avatarUrl: payload.avatarUrl,
    roomId: payload.roomId,
    roomCode: payload.roomCode,
    role: payload.role,
    isGuest: payload.isGuest,
    isLocked: payload.isLocked,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(secret);
}

export async function verifyCollabToken(token: string): Promise<CollabTokenPayload | null> {
  try {
    const secret = new TextEncoder().encode(getCollabSecret());
    const { payload } = await jwtVerify(token, secret);
    if (!payload.sub || typeof payload.roomId !== "string") return null;

    return {
      userId: payload.sub,
      username: String(payload.username ?? "Player"),
      avatarUrl: typeof payload.avatarUrl === "string" ? payload.avatarUrl : null,
      roomId: payload.roomId,
      roomCode: String(payload.roomCode ?? ""),
      role: (payload.role as RoomRole) ?? "member",
      isGuest: Boolean(payload.isGuest),
      isLocked: Boolean(payload.isLocked),
    };
  } catch {
    return null;
  }
}
