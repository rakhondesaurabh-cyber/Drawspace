import { NextResponse } from "next/server";
import { isValidUuid } from "@drawspace/shared";
import { AccessToken } from "livekit-server-sdk";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerProfile } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL;

  if (!apiKey || !apiSecret || !livekitUrl) {
    return NextResponse.json(
      {
        error:
          "LiveKit voice credentials are not configured. Set NEXT_PUBLIC_LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in apps/web/.env.local.",
      },
      { status: 503 }
    );
  }

  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const profile = await getServerProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`lk-token:${profile.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many voice connection requests. Please wait." },
      { status: 429 }
    );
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

  const [{ data: ban }, { data: member }] = await Promise.all([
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
  ]);

  if (ban) {
    return NextResponse.json({ error: "Banned from room" }, { status: 403 });
  }
  if (!member) {
    return NextResponse.json({ error: "Room membership required" }, { status: 403 });
  }

  const lkRoomName = `drawspace-${roomId}`;
  const at = new AccessToken(apiKey, apiSecret, {
    identity: profile.id,
    name: profile.username,
    metadata: JSON.stringify({
      avatarUrl: profile.avatarUrl,
      role: member.role,
    }),
    ttl: "2h",
  });

  at.addGrant({
    roomJoin: true,
    room: lkRoomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await at.toJwt();

  return NextResponse.json({
    token,
    serverUrl: livekitUrl,
    roomName: lkRoomName,
  });
}
