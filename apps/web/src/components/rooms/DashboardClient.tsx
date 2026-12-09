"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BOARD_BACKGROUND_PRESETS,
  createRoomSchema,
  joinRoomSchema,
  type RoomSummary,
} from "@drawspace/shared";
import {
  ArrowRight,
  Globe,
  Hash,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { createClient, isSupabaseBrowserConfigured } from "@/lib/supabase/client";
import type { AuthenticatedProfile } from "@/lib/auth-server";
import { DrawspaceLogo } from "@/components/brand/DrawspaceLogo";
import { PlayerAvatar } from "@/components/brand/PlayerAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

interface DashboardClientProps {
  profile: AuthenticatedProfile;
  initialRooms: RoomSummary[];
  openCreateInitially?: boolean;
  focusJoinInitially?: boolean;
}

export function DashboardClient({
  profile,
  initialRooms,
  openCreateInitially = false,
}: DashboardClientProps) {
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomSummary[]>(initialRooms);
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  // Join form
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(openCreateInitially);
  const [creating, setCreating] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [backgroundColor, setBackgroundColor] = useState<string>(
    BOARD_BACKGROUND_PRESETS[0].value
  );

  // Delete confirmation modal (owner-only)
  const [deleteTarget, setDeleteTarget] = useState<RoomSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/rooms", { cache: "no-store" });
      const data = (await res.json()) as { rooms?: RoomSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to refresh rooms");
      setRooms(data.rooms ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load rooms");
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createRoomSchema.safeParse({
      roomName,
      description,
      isPublic,
      maxPlayers,
      backgroundColor,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check room settings");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as { room?: RoomSummary; error?: string };
      if (!res.ok || !data.room) {
        throw new Error(data.error || "Failed to create room");
      }

      toast.success(`Room "${data.room.roomName}" created!`);
      setCreateOpen(false);
      router.push(`/room/${data.room.roomCode}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Room creation failed");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    const parsed = joinRoomSchema.safeParse({ roomCode: cleaned });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid room code");
      return;
    }

    setJoining(true);
    try {
      const res = await fetch("/api/rooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode: parsed.data.roomCode }),
      });
      const data = (await res.json()) as { roomCode?: string; error?: string };
      if (!res.ok || !data.roomCode) {
        throw new Error(data.error || "Could not join room");
      }

      router.push(`/room/${data.roomCode}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to join room");
    } finally {
      setJoining(false);
    }
  };

  const handleSignOut = async () => {
    if (isSupabaseBrowserConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push("/");
    router.refresh();
  };

  const handleConfirmDeleteRoom = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/rooms/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to delete room");
      }
      setRooms((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      toast.success(`Room "${deleteTarget.roomName}" deleted.`);
      setDeleteTarget(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete room");
    } finally {
      setDeleting(false);
    }
  };

  const visibleRooms = rooms.filter((room) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      room.roomName.toLowerCase().includes(q) ||
      room.roomCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-drawspace-grid">
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <DrawspaceLogo />
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#111217] py-1 pl-1.5 pr-3">
              <PlayerAvatar
                username={profile.username}
                avatarUrl={profile.avatarUrl}
                className="h-6 w-6"
              />
              <span className="text-xs font-medium text-zinc-100">
                {profile.username}
              </span>
              {profile.isGuest && (
                <Badge variant="secondary" className="text-[10px] py-0">
                  Guest
                </Badge>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        {/* Top Action Bar */}
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7 border-white/[0.09] bg-[#0E0F14]">
            <CardHeader>
              <CardTitle className="text-2xl text-zinc-50">
                Workspace Lobby
              </CardTitle>
              <CardDescription>
                Create a shared whiteboard room or open an existing board below.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button size="lg">
                    <Plus className="h-4 w-4" />
                    Create Room
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create a DRAWSPACE Room</DialogTitle>
                    <DialogDescription>
                      Configure visibility, participant cap, and default canvas surface.
                    </DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleCreateRoom} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="room-name">Room Name</Label>
                      <Input
                        id="room-name"
                        placeholder="e.g. Squad Boss Raid Blueprint"
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                        required
                        minLength={2}
                        maxLength={60}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="room-desc">Description</Label>
                      <Textarea
                        id="room-desc"
                        placeholder="What are we sketching today?"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        maxLength={240}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="max-players">Max Participants</Label>
                        <Input
                          id="max-players"
                          type="number"
                          min={2}
                          max={100}
                          value={maxPlayers}
                          onChange={(e) =>
                            setMaxPlayers(Math.max(2, Math.min(100, Number(e.target.value) || 2)))
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Canvas Theme</Label>
                        <div className="flex items-center gap-2 pt-1.5">
                          {BOARD_BACKGROUND_PRESETS.map((preset) => (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => setBackgroundColor(preset.value)}
                              title={preset.label}
                              className={`h-7 w-7 rounded-lg border transition-transform cursor-pointer ${
                                backgroundColor === preset.value
                                  ? "scale-110 border-cyan-400 ring-2 ring-cyan-400/50"
                                  : "border-white/20"
                              }`}
                              style={{ backgroundColor: preset.value }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/50 px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-white">
                          Public Lobby Listing
                        </p>
                        <p className="text-xs text-slate-400">
                          Private rooms can only be joined via invite code or URL.
                        </p>
                      </div>
                      <Switch checked={isPublic} onCheckedChange={setIsPublic} />
                    </div>

                    <Button type="submit" className="w-full" disabled={creating}>
                      {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                      Launch Whiteboard Room
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>

              <Button
                variant="outline"
                onClick={handleRefresh}
                disabled={refreshing}
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                />
                Refresh Lobby
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 border-white/15">
            <CardHeader>
              <CardTitle className="text-xl text-white">
                Join with Room Code
              </CardTitle>
              <CardDescription>
                Paste an 8-character invite code shared by a teammate.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleJoinByCode} className="flex gap-2.5">
                <div className="relative flex-1">
                  <Hash className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                  <Input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="ABCD2345"
                    className="pl-9 font-mono uppercase tracking-widest"
                    maxLength={12}
                    required
                  />
                </div>
                <Button type="submit" variant="cyan" disabled={joining}>
                  {joining ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      Join
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Rooms List */}
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="font-display text-xl font-semibold text-zinc-50">
              Active Rooms ({visibleRooms.length})
            </h2>
            {rooms.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by name or code..."
                  className="h-9 bg-[#101115] pl-9 text-xs"
                />
              </div>
            )}
          </div>

          {visibleRooms.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="text-sm text-zinc-400">
                {rooms.length === 0
                  ? "No public or joined rooms found yet. Create the first room above."
                  : "No rooms match your filter."}
              </p>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleRooms.map((room) => (
                <Card
                  key={room.id}
                  className="flex flex-col justify-between border-white/[0.08] bg-[#0E0F14] p-5 transition-colors duration-150 hover:border-white/[0.18]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-white">
                          {room.roomName}
                        </h3>
                        <p className="font-mono text-xs text-cyan-400">
                          #{room.roomCode}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {room.isPublic ? (
                          <Badge variant="blue">
                            <Globe className="h-3 w-3" />
                            Public
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            <Lock className="h-3 w-3" />
                            Private
                          </Badge>
                        )}
                      </div>
                    </div>

                    {room.description && (
                      <p className="line-clamp-2 text-sm text-slate-400">
                        {room.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Users className="h-3.5 w-3.5 text-violet-400" />
                      <span>
                        {room.memberCount ?? 1} / {room.maxPlayers} joined
                      </span>
                      {room.myRole && (
                        <Badge variant="default" className="text-[10px]">
                          {room.myRole}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {room.ownerId === profile.id && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-slate-400 hover:bg-red-500/15 hover:text-red-400"
                          aria-label={`Delete room ${room.roomName}`}
                          title="Delete room"
                          onClick={() => setDeleteTarget(room)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                      <Button asChild size="sm">
                        <Link href={`/room/${room.roomCode}`}>
                          Enter
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <Dialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open && !deleting) setDeleteTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="text-white">Delete Room Permanently?</DialogTitle>
              <DialogDescription>
                {deleteTarget
                  ? `Are you sure you want to delete "${deleteTarget.roomName}" (#${deleteTarget.roomCode})? All drawings, snapshots, and chat history will be permanently deleted for everyone.`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteRoom()}
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete Room
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
