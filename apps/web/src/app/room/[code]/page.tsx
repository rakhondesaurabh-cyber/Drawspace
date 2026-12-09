import Link from "next/link";
import { redirect } from "next/navigation";
import { ROOM_CODE_REGEX, type RoomRole, type RoomSummary } from "@drawspace/shared";
import { ShieldAlert } from "lucide-react";
import { getServerProfile } from "@/lib/auth-server";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getHocuspocusUrl } from "@/lib/env";
import { signCollabToken } from "@/lib/collab-jwt";
import { RoomWorkspaceShell } from "@/components/rooms/RoomWorkspaceShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface RoomPageProps {
  params: Promise<{ code: string }>;
}

function RoomAccessError({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-drawspace-grid p-6">
      <Card className="max-w-md space-y-4 p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
        <p className="text-sm text-slate-400">{message}</p>
        <div className="flex justify-center gap-3 pt-2">
          <Button asChild>
            <Link href="/dashboard">Back to Lobby</Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { code } = await params;
  const normalizedCode = code.trim().toUpperCase();

  if (!ROOM_CODE_REGEX.test(normalizedCode)) {
    return (
      <RoomAccessError
        title="Invalid Room Code"
        message={`"${code}" is not a valid DRAWSPACE room code.`}
      />
    );
  }

  if (!isSupabaseServerConfigured()) {
    return (
      <RoomAccessError
        title="Supabase Not Configured"
        message="Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in apps/web/.env.local to join rooms."
      />
    );
  }

  const profile = await getServerProfile();
  if (!profile) {
    redirect(`/auth?mode=guest&next=${encodeURIComponent(`/room/${normalizedCode}`)}`);
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;

  if (!db) {
    return (
      <RoomAccessError
        title="Database Unavailable"
        message="Unable to connect to the database. Please try again."
      />
    );
  }

  const { data: room } = await db
    .from("rooms")
    .select(
      "id, room_code, room_name, description, owner_id, is_public, is_locked, max_players, background_color, created_at, updated_at"
    )
    .eq("room_code", normalizedCode)
    .maybeSingle();

  if (!room) {
    return (
      <RoomAccessError
        title="Room Not Found"
        message="This whiteboard room does not exist or has been closed by its owner."
      />
    );
  }

  const { data: ban } = await db
    .from("room_bans")
    .select("id")
    .eq("room_id", room.id)
    .eq("user_id", profile.id)
    .maybeSingle();

  if (ban) {
    return (
      <RoomAccessError
        title="Access Denied"
        message="You have been banned from this room by a moderator or the room owner."
      />
    );
  }

  const { data: existingMember } = await db
    .from("room_members")
    .select("id, role")
    .eq("room_id", room.id)
    .eq("user_id", profile.id)
    .maybeSingle();

  let myRole: RoomRole =
    (existingMember?.role as RoomRole | undefined) ??
    (room.owner_id === profile.id ? "owner" : "member");

  if (!existingMember) {
    const { count } = await db
      .from("room_members")
      .select("id", { count: "exact", head: true })
      .eq("room_id", room.id);

    if ((count ?? 0) >= room.max_players) {
      return (
        <RoomAccessError
          title="Room Is Full"
          message={`This room has reached its maximum capacity of ${room.max_players} participants.`}
        />
      );
    }

    await db.from("room_members").insert({
      room_id: room.id,
      user_id: profile.id,
      role: myRole,
    });
  } else {
    myRole = existingMember.role as RoomRole;
    await db
      .from("room_members")
      .update({ last_seen: new Date().toISOString() })
      .eq("id", existingMember.id);
  }

  const [{ data: members }, collabToken] = await Promise.all([
    db
      .from("room_members")
      .select("user_id, role, joined_at, last_seen, profiles(username, avatar_url, is_guest)")
      .eq("room_id", room.id)
      .order("joined_at", { ascending: true }),
    signCollabToken({
      userId: profile.id,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      roomId: room.id,
      roomCode: room.room_code,
      role: myRole,
      isGuest: profile.isGuest,
      isLocked: room.is_locked,
    }),
  ]);

  const roomSummary: RoomSummary = {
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
    myRole,
  };

  return (
    <RoomWorkspaceShell
      room={roomSummary}
      profile={profile}
      myRole={myRole}
      initialMembers={(members ?? []) as Array<{
        user_id: string;
        role: RoomRole;
        profiles?:
          | { username: string; avatar_url: string | null; is_guest: boolean }
          | Array<{ username: string; avatar_url: string | null; is_guest: boolean }>;
      }>}
      collabToken={collabToken}
      collabUrl={getHocuspocusUrl()}
    />
  );
}
