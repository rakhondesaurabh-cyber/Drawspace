import { redirect } from "next/navigation";
import type { RoomSummary } from "@drawspace/shared";
import { getServerProfile } from "@/lib/auth-server";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/rooms/DashboardClient";
import { SetupNotice } from "@/components/brand/SetupNotice";
import { getIntegrationStatus } from "@/lib/env";
import { DrawspaceLogo } from "@/components/brand/DrawspaceLogo";

interface DashboardPageProps {
  searchParams: Promise<{ create?: string; join?: string }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const params = await searchParams;
  const integrationStatus = getIntegrationStatus();

  if (!isSupabaseServerConfigured()) {
    return (
      <div className="min-h-screen bg-drawspace-grid">
        <header className="border-b border-white/10 bg-[#080C16]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center px-6">
            <DrawspaceLogo />
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-6 py-16">
          <SetupNotice status={integrationStatus} />
        </main>
      </div>
    );
  }

  const profile = await getServerProfile();
  if (!profile) {
    redirect("/auth?next=/dashboard");
  }

  const supabase = await createClient();
  let initialRooms: RoomSummary[] = [];

  if (supabase) {
    const { data: rooms } = await supabase
      .from("rooms")
      .select(
        "id, room_code, room_name, description, owner_id, is_public, is_locked, max_players, background_color, created_at, updated_at"
      )
      .order("updated_at", { ascending: false })
      .limit(40);

    const roomIds = (rooms ?? []).map((r) => r.id);
    const memberCounts = new Map<string, number>();
    const myRoles = new Map<string, RoomSummary["myRole"]>();

    if (roomIds.length > 0) {
      const { data: memberships } = await supabase
        .from("room_members")
        .select("room_id, user_id, role")
        .in("room_id", roomIds);

      for (const m of memberships ?? []) {
        memberCounts.set(m.room_id, (memberCounts.get(m.room_id) ?? 0) + 1);
        if (m.user_id === profile.id) {
          myRoles.set(m.room_id, m.role as RoomSummary["myRole"]);
        }
      }
    }

    initialRooms = (rooms ?? []).map((r) => ({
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
      myRole: myRoles.get(r.id) ?? (r.owner_id === profile.id ? "owner" : undefined),
    }));
  }

  return (
    <DashboardClient
      profile={profile}
      initialRooms={initialRooms}
      openCreateInitially={params.create === "1"}
      focusJoinInitially={params.join === "1"}
    />
  );
}
