import { NextResponse } from "next/server";
import { createRoomCode, createRoomSchema } from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { ensureProfileRow } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET() {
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

  const { data: rooms, error } = await supabase
    .from("rooms")
    .select(
      "id, room_code, room_name, description, owner_id, is_public, is_locked, max_players, background_color, created_at, updated_at"
    )
    .order("updated_at", { ascending: false })
    .limit(40);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const roomIds = (rooms ?? []).map((r) => r.id);
  const memberCounts = new Map<string, number>();
  const myRoles = new Map<string, string>();

  if (roomIds.length > 0) {
    const { data: memberships } = await supabase
      .from("room_members")
      .select("room_id, user_id, role")
      .in("room_id", roomIds);

    for (const m of memberships ?? []) {
      memberCounts.set(m.room_id, (memberCounts.get(m.room_id) ?? 0) + 1);
      if (m.user_id === user.id) {
        myRoles.set(m.room_id, m.role);
      }
    }
  }

  const formatted = (rooms ?? []).map((r) => ({
    id: r.id,
    roomCode: r.room_code,
    roomName: r.room_name,
    description: r.description,
    ownerId: r.owner_id,
    isPublic: r.is_public,
    isLocked: r.is_locked,
    maxPlayers: r.max_players,
    backgroundColor: r.background_color,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    memberCount: memberCounts.get(r.id) ?? 1,
    myRole: myRoles.get(r.id) ?? (r.owner_id === user.id ? "owner" : undefined),
  }));

  return NextResponse.json({ rooms: formatted });
}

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

  const rl = await checkRateLimit(`create-room:${user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before creating another room." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createRoomSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid room payload" },
      { status: 400 }
    );
  }

  await ensureProfileRow(supabase, user);

  const roomCode = createRoomCode();
  const { data: room, error: createError } = await supabase
    .from("rooms")
    .insert({
      room_code: roomCode,
      room_name: parsed.data.roomName,
      description: parsed.data.description,
      owner_id: user.id,
      is_public: parsed.data.isPublic,
      max_players: parsed.data.maxPlayers,
      background_color: parsed.data.backgroundColor,
    })
    .select(
      "id, room_code, room_name, description, owner_id, is_public, is_locked, max_players, background_color, created_at, updated_at"
    )
    .single();

  if (createError || !room) {
    return NextResponse.json(
      { error: createError?.message ?? "Failed to create room" },
      { status: 500 }
    );
  }

  const { error: memberError } = await supabase.from("room_members").insert({
    room_id: room.id,
    user_id: user.id,
    role: "owner",
  });

  if (memberError) {
    return NextResponse.json({ error: memberError.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      room: {
        id: room.id,
        roomCode: room.room_code,
        roomName: room.room_name,
        description: room.description,
        ownerId: room.owner_id,
        isPublic: room.is_public,
        isLocked: room.is_locked,
        maxPlayers: room.max_players,
        backgroundColor: room.background_color,
        createdAt: room.created_at,
        updatedAt: room.updated_at,
        myRole: "owner",
      },
    },
    { status: 201 }
  );
}
