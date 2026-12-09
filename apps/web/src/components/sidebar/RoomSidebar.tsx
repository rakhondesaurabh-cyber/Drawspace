"use client";

import React, { useState } from "react";
import type { RoomRole } from "@drawspace/shared";
import { Image as ImageIcon, MessageSquare, Sticker, Users } from "lucide-react";
import { ChatPanel } from "./ChatPanel";
import { MediaPanel } from "./MediaPanel";
import { PlayersPanel, type RoomPlayerItem } from "./PlayersPanel";

interface RoomSidebarProps {
  roomId: string;
  currentUserId: string;
  myRole: RoomRole;
  readOnly: boolean;
  players: RoomPlayerItem[];
  onPlaceMediaOnBoard: (
    type: "sticker" | "gif",
    src: string,
    width: number,
    height: number,
    label?: string
  ) => void;
  onPlaceTextStickerOnBoard: (emoji: string) => void;
  onRefreshMembers?: () => void;
}

export function RoomSidebar({
  roomId,
  currentUserId,
  myRole,
  readOnly,
  players,
  onPlaceMediaOnBoard,
  onPlaceTextStickerOnBoard,
  onRefreshMembers,
}: RoomSidebarProps) {
  const [activeTab, setActiveTab] = useState<"chat" | "stickers" | "gifs" | "players">("chat");
  const [unreadCount, setUnreadCount] = useState(0);

  const handleSendMediaToChat = async (
    type: "sticker" | "gif",
    mediaUrl: string,
    label?: string
  ) => {
    await fetch(`/api/rooms/${roomId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messageType: type,
        content: label ?? "",
        mediaUrl,
      }),
    });
  };

  const tabs: Array<{
    id: "chat" | "stickers" | "gifs" | "players";
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: "chat",
      label: "Chat",
      icon: MessageSquare,
      badge: activeTab !== "chat" && unreadCount > 0 ? unreadCount : undefined,
    },
    { id: "stickers", label: "Stickers", icon: Sticker },
    { id: "gifs", label: "GIFs", icon: ImageIcon },
    {
      id: "players",
      label: "Players",
      icon: Users,
      badge: players.filter((p) => p.isOnline).length,
    },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-l border-white/[0.08] bg-[#0D0E12] sm:w-80 lg:w-[340px]">
      {/* Tab Header */}
      <div className="grid grid-cols-4 gap-1 border-b border-white/[0.08] bg-[#090A0D] p-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === "chat") setUnreadCount(0);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-zinc-100 text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="absolute right-1.5 top-1 rounded-full bg-cyan-500 px-1 text-[9px] font-bold text-slate-950">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === "chat" && (
          <ChatPanel
            roomId={roomId}
            currentUserId={currentUserId}
            myRole={myRole}
            players={players}
            onMessageActivity={() => {
              if (activeTab !== "chat") setUnreadCount((c) => c + 1);
            }}
          />
        )}
        {(activeTab === "stickers" || activeTab === "gifs") && (
          <MediaPanel
            mode={activeTab}
            roomId={roomId}
            readOnly={readOnly}
            onPlaceMediaOnBoard={onPlaceMediaOnBoard}
            onPlaceTextStickerOnBoard={onPlaceTextStickerOnBoard}
            onSendMediaToChat={handleSendMediaToChat}
          />
        )}
        {activeTab === "players" && (
          <PlayersPanel
            roomId={roomId}
            currentUserId={currentUserId}
            myRole={myRole}
            players={players}
            onModerationSuccess={onRefreshMembers}
          />
        )}
      </div>
    </aside>
  );
}
