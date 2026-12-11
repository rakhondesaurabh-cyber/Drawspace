import { NextResponse } from "next/server";
import {
  canManageRoomSettings,
  isValidUuid,
  updateRoomSchema,
  type RoomRole,
} from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyCollabRoomControl } from "@/lib/collab-admin";

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  if (!isValidUuid(roomId)) {
    return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
  }
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const db = admin ?? supabase;

  const [{ data: ban }, { data: member }] = await Promise.all([
    db
      .from("room_bans")
      .select("id")
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .maybeSingle(),
    db
      .from("room_members")
      .select("role")
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (ban || !member) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: room } = await db
    .from("rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const { data: members } = await db
    .from("room_members")
    .select("user_id, role, joined_at, last_seen, profiles(username, avatar_url, is_guest)")
    .eq("room_id", roomId)
    .order("joined_at", { ascending: true });

  return NextResponse.json({ room, members: members ?? [], myRole: member.role });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  if (!isValidUuid(roomId)) {
    return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
  }
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const db = admin ?? supabase;

  const { data: member } = await db
    .from("room_members")
    .select("role")
    .eq("room_id", roomId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member || !canManageRoomSettings(member.role as RoomRole)) {
    return NextResponse.json(
      { error: "Only the room owner can modify room settings." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = updateRoomSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.roomName !== undefined) updates.room_name = parsed.data.roomName;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;
  if (parsed.data.isPublic !== undefined) updates.is_public = parsed.data.isPublic;
  if (parsed.data.isLocked !== undefined) updates.is_locked = parsed.data.isLocked;
  if (parsed.data.maxPlayers !== undefined) updates.max_players = parsed.data.maxPlayers;
  if (parsed.data.backgroundColor !== undefined) {
    updates.background_color = parsed.data.backgroundColor;
  }

  const { data: room, error } = await db
    .from("rooms")
    .update(updates)
    .eq("id", roomId)
    .select("*")
    .single();

  if (error || !room) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update room" },
      { status: 500 }
    );
  }

  if (parsed.data.isLocked !== undefined) {
    await notifyCollabRoomControl({
      roomId,
      action: parsed.data.isLocked ? "lock" : "unlock",
    });
  }

  return NextResponse.json({ room });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  if (!isValidUuid(roomId)) {
    return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
  }
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const db = admin ?? supabase;

  const { data: room } = await db
    .from("rooms")
    .select("id, owner_id")
    .eq("id", roomId)
    .maybeSingle();

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  if (room.owner_id !== user.id) {
    return NextResponse.json(
      { error: "Only the room owner can delete this room." },
      { status: 403 }
    );
  }

  // Best-effort cleanup of uploaded room media in storage
  if (admin) {
    try {
      const { data: files } = await admin.storage.from("room-media").list(roomId, {
        limit: 100,
      });
      if (files && files.length > 0) {
        await admin.storage
          .from("room-media")
          .remove(files.map((file) => `${roomId}/${file.name}`));
      }
    } catch {
      // Non-fatal: continue deleting room record
    }
  }

  const { data: deletedRows, error } = await db
    .from("rooms")
    .delete()
    .eq("id", roomId)
    .eq("owner_id", user.id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  if (!deletedRows || deletedRows.length === 0) {
    return NextResponse.json(
      { error: "Unable to delete room or permission denied." },
      { status: 403 }
    );
  }

  await notifyCollabRoomControl({
    roomId,
    action: "delete",
  });

  return NextResponse.json({ deleted: true });
}
