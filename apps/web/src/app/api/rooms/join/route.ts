import { NextResponse } from "next/server";
import { joinRoomSchema } from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfileRow } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`join-room:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many join attempts" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = joinRoomSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid room code" },
      { status: 400 }
    );
  }

  await ensureProfileRow(supabase, user);

  // Use admin client when available to look up private rooms by invite code cleanly
  const admin = createAdminClient();
  const db = admin ?? supabase;

  const { data: room, error: roomError } = await db
    .from("rooms")
    .select("id, room_code, room_name, owner_id, max_players, is_public")
    .eq("room_code", parsed.data.roomCode)
    .maybeSingle();

  if (roomError || !room) {
    return NextResponse.json(
      { error: "Room not found. Check the room code and try again." },
      { status: 404 }
    );
  }

  const { data: ban } = await db
    .from("room_bans")
    .select("id")
    .eq("room_id", room.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (ban) {
    return NextResponse.json(
      { error: "You have been banned from this room." },
      { status: 403 }
    );
  }

  const { data: existingMember } = await db
    .from("room_members")
    .select("id, role")
    .eq("room_id", room.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existingMember) {
    const { count } = await db
      .from("room_members")
      .select("id", { count: "exact", head: true })
      .eq("room_id", room.id);

    if ((count ?? 0) >= room.max_players) {
      return NextResponse.json(
        { error: `Room is full (${room.max_players} players maximum).` },
        { status: 403 }
      );
    }

    const role = room.owner_id === user.id ? "owner" : "member";
    const { error: insertError } = await db.from("room_members").insert({
      room_id: room.id,
      user_id: user.id,
      role,
    });

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }
  } else {
    await db
      .from("room_members")
      .update({ last_seen: new Date().toISOString() })
      .eq("id", existingMember.id);
  }

  return NextResponse.json({
    roomCode: room.room_code,
    roomId: room.id,
    roomName: room.room_name,
  });
}
