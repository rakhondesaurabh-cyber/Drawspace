"use client";

import React, { useState } from "react";
import {
  canKickOrBanTarget,
  canPromoteModerators,
  type RoomRole,
} from "@drawspace/shared";
import {
  Ban,
  Crown,
  Mic,
  MicOff,
  MoreVertical,
  Shield,
  UserMinus,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { PlayerAvatar } from "@/components/brand/PlayerAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface RoomPlayerItem {
  id: string;
  username: string;
  avatarUrl: string | null;
  role: RoomRole;
  isGuest: boolean;
  isOnline: boolean;
  color: string;
  isVoiceJoined?: boolean;
  isMicMuted?: boolean;
  isSpeaking?: boolean;
}

interface PlayersPanelProps {
  roomId: string;
  currentUserId: string;
  myRole: RoomRole;
  players: RoomPlayerItem[];
  onModerationSuccess?: () => void;
}

export function PlayersPanel({
  roomId,
  currentUserId,
  myRole,
  players,
  onModerationSuccess,
}: PlayersPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const runModeration = async (
    targetUserId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusyId(targetUserId);
    try {
      const res = await fetch(`/api/rooms/${roomId}/moderation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId, ...payload }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Action failed");
      toast.success(successMsg);
      onModerationSuccess?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Moderation error");
    } finally {
      setBusyId(null);
    }
  };

  const onlineCount = players.filter((p) => p.isOnline).length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5 text-xs">
        <span className="font-semibold text-slate-300">
          Connected Players ({onlineCount})
        </span>
        <span className="text-slate-500">{players.length} total members</span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {players.map((player) => {
          const canModerate = canKickOrBanTarget(
            myRole,
            player.role,
            currentUserId,
            player.id
          );
          const canToggleRole =
            canPromoteModerators(myRole) &&
            player.id !== currentUserId &&
            player.role !== "owner";

          return (
            <div
              key={player.id}
              className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2"
            >
              <div className="relative">
                <PlayerAvatar
                  username={player.username}
                  avatarUrl={player.avatarUrl}
                  ringColor={player.isOnline ? player.color : undefined}
                  isSpeaking={player.isSpeaking}
                  className="h-8 w-8"
                />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0B1020] ${
                    player.isOnline ? "bg-emerald-400" : "bg-slate-600"
                  }`}
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-white">
                    {player.username}
                    {player.id === currentUserId ? " (You)" : ""}
                  </span>
                  {player.role === "owner" && (
                    <Badge variant="warning" className="px-1.5 py-0 text-[9px]">
                      <Crown className="h-2.5 w-2.5" />
                      Owner
                    </Badge>
                  )}
                  {player.role === "moderator" && (
                    <Badge variant="cyan" className="px-1.5 py-0 text-[9px]">
                      <Shield className="h-2.5 w-2.5" />
                      Mod
                    </Badge>
                  )}
                  {player.isGuest && (
                    <Badge variant="secondary" className="px-1.5 py-0 text-[9px]">
                      Guest
                    </Badge>
                  )}
                </div>

                <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                  <span>{player.isOnline ? "Online" : "Offline"}</span>
                  {player.isVoiceJoined && (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      {player.isSpeaking ? (
                        <>
                          <Volume2 className="h-3 w-3 animate-pulse" />
                          Speaking
                        </>
                      ) : player.isMicMuted ? (
                        <>
                          <MicOff className="h-3 w-3 text-slate-400" />
                          Muted
                        </>
                      ) : (
                        <>
                          <Mic className="h-3 w-3 text-emerald-400" />
                          In Voice
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>

              {(canModerate || canToggleRole) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      disabled={busyId === player.id}
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {canToggleRole && (
                      <DropdownMenuItem
                        onClick={() =>
                          void runModeration(
                            player.id,
                            {
                              action: "setRole",
                              role:
                                player.role === "moderator"
                                  ? "member"
                                  : "moderator",
                            },
                            player.role === "moderator"
                              ? `${player.username} demoted to member`
                              : `${player.username} promoted to moderator`
                          )
                        }
                      >
                        <Shield className="h-3.5 w-3.5 text-cyan-400" />
                        {player.role === "moderator"
                          ? "Demote to Member"
                          : "Promote to Moderator"}
                      </DropdownMenuItem>
                    )}

                    {canModerate && (
                      <>
                        {canToggleRole && <DropdownMenuSeparator />}
                        <DropdownMenuItem
                          onClick={() =>
                            void runModeration(
                              player.id,
                              { action: "kick" },
                              `Kicked ${player.username}`
                            )
                          }
                        >
                          <UserMinus className="h-3.5 w-3.5 text-amber-400" />
                          Kick Player
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-red-400 focus:text-red-300"
                          onClick={() =>
                            void runModeration(
                              player.id,
                              { action: "ban", reason: "Banned by room moderator" },
                              `Banned ${player.username}`
                            )
                          }
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Ban Player
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
