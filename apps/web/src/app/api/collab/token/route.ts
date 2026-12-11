import { NextResponse } from "next/server";
import { isValidUuid, type RoomRole } from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerProfile } from "@/lib/auth-server";
import { signCollabToken } from "@/lib/collab-jwt";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured." },
      { status: 503 }
    );
  }

  const profile = await getServerProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`collab-token:${profile.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many token requests" }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { roomId?: string } | null;
  const roomId = body?.roomId?.trim();
  if (!roomId || !isValidUuid(roomId)) {
    return NextResponse.json({ error: "Valid roomId is required" }, { status: 400 });
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const [{ data: ban }, { data: member }, { data: room }] = await Promise.all([
    db
      .from("room_bans")
      .select("id")
      .eq("room_id", roomId)
      .eq("user_id", profile.id)
      .maybeSingle(),
    db
      .from("room_members")
      .select("role")
      .eq("room_id", roomId)
      .eq("user_id", profile.id)
      .maybeSingle(),
    db
      .from("rooms")
      .select("id, room_code, is_locked")
      .eq("id", roomId)
      .maybeSingle(),
  ]);

  if (ban) {
    return NextResponse.json({ error: "Banned from room" }, { status: 403 });
  }
  if (!member || !room) {
    return NextResponse.json({ error: "Room membership required" }, { status: 403 });
  }

  const token = await signCollabToken({
    userId: profile.id,
    username: profile.username,
    avatarUrl: profile.avatarUrl,
    roomId: room.id,
    roomCode: room.room_code,
    role: member.role as RoomRole,
    isGuest: profile.isGuest,
    isLocked: Boolean(room.is_locked),
  });

  return NextResponse.json({ token });
}
