"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type Konva from "konva";
import { nanoid } from "nanoid";
import {
  canDrawOnBoard,
  pickCursorColor,
  type RoomRole,
  type RoomSummary,
} from "@drawspace/shared";
import {
  Check,
  Copy,
  Lock,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { AuthenticatedProfile } from "@/lib/auth-server";
import { createClient, isSupabaseBrowserConfigured } from "@/lib/supabase/client";
import { useWhiteboardStore } from "@/stores/whiteboard-store";
import { useYjsBoardController } from "@/lib/yjs/useYjsBoardController";
import {
  createMediaElement,
  createTextElement,
  getNextZIndex,
} from "@/lib/board/geometry";
import { DrawspaceLogo } from "@/components/brand/DrawspaceLogo";
import { PlayerAvatar } from "@/components/brand/PlayerAvatar";
import { WhiteboardWorkspace } from "@/components/whiteboard/WhiteboardWorkspace";
import { RoomSidebar } from "@/components/sidebar/RoomSidebar";
import type { RoomPlayerItem } from "@/components/sidebar/PlayersPanel";
import {
  VoiceControlPanel,
  type VoiceParticipantState,
} from "@/components/voice/VoiceControlPanel";
import { ExportModal } from "@/components/modals/ExportModal";
import { RoomSettingsModal } from "@/components/modals/RoomSettingsModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface MemberRow {
  user_id: string;
  role: RoomRole;
  profiles?:
    | { username: string; avatar_url: string | null; is_guest: boolean }
    | Array<{ username: string; avatar_url: string | null; is_guest: boolean }>;
}

interface RoomWorkspaceShellProps {
  room: RoomSummary;
  profile: AuthenticatedProfile;
  myRole: RoomRole;
  initialMembers?: MemberRow[];
  collabToken: string;
  collabUrl: string;
}

export function RoomWorkspaceShell({
  room,
  profile,
  myRole: initialRole,
  initialMembers = [],
  collabToken,
  collabUrl,
}: RoomWorkspaceShellProps) {
  const router = useRouter();
  const stageRef = useRef<Konva.Stage | null>(null);
  const [copied, setCopied] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [roomState, setRoomState] = useState(room);
  const [isLocked, setIsLocked] = useState(room.isLocked);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [myRole, setMyRole] = useState<RoomRole>(initialRole);
  const [dbMembers, setDbMembers] = useState<MemberRow[]>(initialMembers);
  const [voiceParticipants, setVoiceParticipants] = useState<
    Record<string, VoiceParticipantState>
  >({});
  const membersRefreshTimerRef = useRef<number | null>(null);

  const {
    stagePos,
    stageScale,
    backgroundColor,
    setBackgroundColor,
    setActiveTool,
    setSelectedIds,
  } = useWhiteboardStore();

  const board = useYjsBoardController({
    roomId: room.id,
    initialToken: collabToken,
    collabUrl,
    user: {
      id: profile.id,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      role: myRole,
      isGuest: profile.isGuest,
    },
    onRemoteLockChanged: setIsLocked,
    onKickedOrBanned: () => {
      router.push("/dashboard");
    },
  });

  const readOnly = !canDrawOnBoard(myRole, isLocked);

  useEffect(() => {
    setBackgroundColor(room.backgroundColor);
  }, [room.backgroundColor, setBackgroundColor]);

  const fetchMembers = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${room.id}`, { cache: "no-store" });
      if (res.status === 403 || res.status === 404) {
        toast.error(
          res.status === 404
            ? "This room was deleted by its owner."
            : "Your access to this room was revoked."
        );
        router.push("/dashboard");
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        members?: MemberRow[];
        myRole?: RoomRole;
        room?: { is_locked?: boolean; background_color?: string };
      };
      if (data.members) setDbMembers(data.members);
      if (data.myRole) setMyRole(data.myRole);
      if (typeof data.room?.is_locked === "boolean") setIsLocked(data.room.is_locked);
    } catch {
      // Ignore transient refresh failure
    }
  }, [room.id, router]);

  const scheduleFetchMembers = useCallback(() => {
    if (membersRefreshTimerRef.current) {
      window.clearTimeout(membersRefreshTimerRef.current);
    }
    membersRefreshTimerRef.current = window.setTimeout(() => {
      membersRefreshTimerRef.current = null;
      void fetchMembers();
    }, 350);
  }, [fetchMembers]);

  // Listen to Supabase Realtime for room membership/moderation/lock updates (NOT drawing events)
  useEffect(() => {
    if (!isSupabaseBrowserConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`room-meta:${room.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${room.id}` },
        () => {
          scheduleFetchMembers();
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${room.id}` },
        (payload) => {
          const nextRow = payload.new as { is_locked?: boolean; background_color?: string };
          if (typeof nextRow.is_locked === "boolean") setIsLocked(nextRow.is_locked);
          if (typeof nextRow.background_color === "string") {
            setBackgroundColor(nextRow.background_color);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "rooms", filter: `id=eq.${room.id}` },
        () => {
          toast.info("This room was deleted by its owner.");
          router.push("/dashboard");
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "room_bans", filter: `room_id=eq.${room.id}` },
        (payload) => {
          const bannedRow = payload.new as { user_id?: string };
          if (bannedRow.user_id === profile.id) {
            toast.error("You were banned from this room.");
            router.push("/dashboard");
          }
        }
      )
      .subscribe();

    return () => {
      if (membersRefreshTimerRef.current) {
        window.clearTimeout(membersRefreshTimerRef.current);
      }
      void supabase.removeChannel(channel);
    };
  }, [profile.id, room.id, router, scheduleFetchMembers, setBackgroundColor]);

  // Merge Yjs Awareness (live online presence) + DB room_members (authoritative roles)
  const mergedPlayers: RoomPlayerItem[] = useMemo(() => {
    const map = new Map<string, RoomPlayerItem>();

    // Seed from DB members
    for (const m of dbMembers) {
      const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      map.set(m.user_id, {
        id: m.user_id,
        username: p?.username ?? "Player",
        avatarUrl: p?.avatar_url ?? null,
        role: m.role,
        isGuest: Boolean(p?.is_guest),
        isOnline: m.user_id === profile.id,
        color: pickCursorColor(m.user_id),
      });
    }

    // Ensure self is present immediately
    map.set(profile.id, {
      id: profile.id,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      role: myRole,
      isGuest: profile.isGuest,
      isOnline: true,
      color: pickCursorColor(profile.id),
    });

    // Mark live Awareness peers online
    for (const peer of board.awarenessPeers) {
      const u = peer.state.user;
      const existing = map.get(u.id);
      map.set(u.id, {
        id: u.id,
        username: u.username,
        avatarUrl: u.avatarUrl,
        role: existing?.role ?? u.role,
        isGuest: u.isGuest,
        isOnline: true,
        color: u.color,
      });
    }

    return Array.from(map.values())
      .map((p) => {
        const vp = voiceParticipants[p.id];
        return {
          ...p,
          isVoiceJoined: Boolean(vp),
          isMicMuted: vp?.isMuted,
          isSpeaking: vp?.isSpeaking,
        };
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.username.localeCompare(b.username);
      });
  }, [
    board.awarenessPeers,
    dbMembers,
    myRole,
    profile.avatarUrl,
    profile.id,
    profile.isGuest,
    profile.username,
    voiceParticipants,
  ]);

  const onlinePlayers = mergedPlayers.filter((p) => p.isOnline);

  const handlePlaceMediaOnBoard = useCallback(
    (
      type: "sticker" | "gif",
      src: string,
      width: number,
      height: number,
      label?: string
    ) => {
      if (readOnly) {
        toast.error("Board is locked.");
        return;
      }
      const stage = stageRef.current;
      const vw = stage ? stage.width() : 1000;
      const vh = stage ? stage.height() : 700;
      const worldX = (vw / 2 - stagePos.x) / stageScale - width / 2;
      const worldY = (vh / 2 - stagePos.y) / stageScale - height / 2;

      const el = createMediaElement({
        id: nanoid(12),
        type,
        src,
        x: worldX,
        y: worldY,
        width,
        height,
        zIndex: getNextZIndex(board.elements),
        createdBy: profile.id,
        label,
      });
      board.upsertElement(el);
      setActiveTool("select");
      setSelectedIds([el.id]);
    },
    [
      board,
      profile.id,
      readOnly,
      setActiveTool,
      setSelectedIds,
      stagePos.x,
      stagePos.y,
      stageScale,
    ]
  );

  const handlePlaceTextStickerOnBoard = useCallback(
    (emoji: string) => {
      if (readOnly) {
        toast.error("Board is locked.");
        return;
      }
      const stage = stageRef.current;
      const vw = stage ? stage.width() : 1000;
      const vh = stage ? stage.height() : 700;
      const worldX = (vw / 2 - stagePos.x) / stageScale - 32;
      const worldY = (vh / 2 - stagePos.y) / stageScale - 32;

      const el = {
        ...createTextElement({
          id: nanoid(12),
          x: worldX,
          y: worldY,
          text: emoji,
          fontSize: 64,
          fontFamily: "Inter",
          fontStyle: "normal",
          align: "center",
          fill: "#FFFFFF",
          zIndex: getNextZIndex(board.elements),
          createdBy: profile.id,
        }),
        width: 84,
      };
      board.upsertElement(el);
      setActiveTool("select");
      setSelectedIds([el.id]);
    },
    [
      board,
      profile.id,
      readOnly,
      setActiveTool,
      setSelectedIds,
      stagePos.x,
      stagePos.y,
      stageScale,
    ]
  );

  const handleCopyInvite = async () => {
    const inviteUrl = `${window.location.origin}/room/${room.roomCode}`;
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    toast.success("Invitation link copied!");
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleLeaveRoom = async () => {
    await fetch(`/api/rooms/${room.id}/leave`, { method: "POST" }).catch(() => null);
    router.push("/dashboard");
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#09090b]">
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0D0E12]/95 px-3 backdrop-blur-md sm:px-4">
        <div className="flex items-center gap-3">
          <DrawspaceLogo href="/dashboard" size="sm" />
          <div className="hidden h-5 w-px bg-white/10 sm:block" />
          <div className="flex items-center gap-2">
            <h1 className="font-display max-w-[130px] truncate text-sm font-semibold text-white sm:max-w-[220px]">
              {roomState.roomName}
            </h1>
            <Badge variant="cyan" className="font-mono text-[11px]">
              {roomState.roomCode}
            </Badge>
            {isLocked && (
              <Badge variant="warning" className="text-[11px]">
                <Lock className="h-3 w-3" />
                Locked
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 lg:flex">
            <div className="flex -space-x-2">
              {onlinePlayers.slice(0, 5).map((player) => (
                <Tooltip key={player.id}>
                  <TooltipTrigger asChild>
                    <div>
                      <PlayerAvatar
                        username={player.username}
                        avatarUrl={player.avatarUrl}
                        ringColor={player.color}
                        isSpeaking={player.isSpeaking}
                        className="h-7 w-7"
                      />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    {player.username} ({player.role})
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
            <Badge variant="secondary" className="text-[11px]">
              <Users className="h-3 w-3 text-cyan-400" />
              {onlinePlayers.length} online
            </Badge>
          </div>

          <Button variant="outline" size="sm" onClick={handleCopyInvite}>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">Invite Link</span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen((v) => !v)}
            title="Toggle Sidebar"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            title="Room Settings & Snapshots"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="h-4 w-4" />
          </Button>

          <Button variant="destructive" size="sm" onClick={handleLeaveRoom}>
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </Button>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="relative flex flex-1 overflow-hidden">
        <main className="relative flex-1 overflow-hidden bg-[#0B0F1A]">
          <WhiteboardWorkspace
            roomId={room.id}
            currentUserId={profile.id}
            readOnly={readOnly}
            elements={board.elements}
            canUndo={board.canUndo}
            canRedo={board.canRedo}
            awarenessPeers={board.awarenessPeers}
            onUpsertElement={board.upsertElement}
            onUpdateElement={board.updateElement}
            onApplyBatch={board.applyBatch}
            onUndo={board.undo}
            onRedo={board.redo}
            onCursorMove={board.setCursorPosition}
            onPreviewChange={board.setPreviewElement}
            onStageRefChange={(stage) => {
              stageRef.current = stage;
            }}
            onOpenExport={() => setExportOpen(true)}
          />

          {/* Floating LiveKit Voice Control Panel */}
          <div className="pointer-events-none absolute right-3 top-3 z-20">
            <VoiceControlPanel
              roomId={room.id}
              onVoiceParticipantsChange={setVoiceParticipants}
            />
          </div>
        </main>

        {sidebarOpen && (
          <div className="fixed inset-y-14 right-0 z-30 w-80 sm:w-80 lg:static lg:z-auto lg:w-auto">
            <RoomSidebar
              roomId={room.id}
              currentUserId={profile.id}
              myRole={myRole}
              readOnly={readOnly}
              players={mergedPlayers}
              onPlaceMediaOnBoard={handlePlaceMediaOnBoard}
              onPlaceTextStickerOnBoard={handlePlaceTextStickerOnBoard}
              onRefreshMembers={() => void fetchMembers()}
            />
          </div>
        )}
      </div>

      <ExportModal
        open={exportOpen}
        onOpenChange={setExportOpen}
        roomName={roomState.roomName}
        roomCode={roomState.roomCode}
        elements={board.elements}
        backgroundColor={backgroundColor}
      />

      <RoomSettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        room={roomState}
        myRole={myRole}
        isLocked={isLocked}
        onRoomUpdated={(updates) => {
          setRoomState((prev) => ({ ...prev, ...updates }));
          setIsLocked(updates.isLocked);
          setBackgroundColor(updates.backgroundColor);
          board.setSharedBackgroundColor(updates.backgroundColor);
        }}
        onClearBoard={board.clearBoard}
        onDeleteRoom={
          myRole === "owner"
            ? async () => {
                const res = await fetch(`/api/rooms/${room.id}`, {
                  method: "DELETE",
                });
                const json = (await res.json().catch(() => ({}))) as {
                  error?: string;
                };
                if (!res.ok) {
                  toast.error(json.error || "Failed to delete room");
                  return;
                }
                setSettingsOpen(false);
                toast.success(`Room "${roomState.roomName}" deleted.`);
                router.push("/dashboard");
                router.refresh();
              }
            : undefined
        }
        encodeCurrentDocState={board.encodeCurrentDocState}
        onRestoreDocStateBase64={board.restoreDocStateBase64}
      />
    </div>
  );
}
