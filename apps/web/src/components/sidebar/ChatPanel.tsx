"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  canModerateChat,
  isSafeMediaUrl,
  type ChatMessageDTO,
  type RoomRole,
} from "@drawspace/shared";
import { Loader2, Send, SmilePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient, isSupabaseBrowserConfigured } from "@/lib/supabase/client";
import { PlayerAvatar } from "@/components/brand/PlayerAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { RoomPlayerItem } from "./PlayersPanel";

const QUICK_EMOJIS = ["🔥", "❤️", "😂", "🎉", "👏", "👀", "🚀", "🎨"];

interface ChatPanelProps {
  roomId: string;
  currentUserId: string;
  myRole: RoomRole;
  players: RoomPlayerItem[];
  onMessageActivity?: () => void;
}

export function ChatPanel({
  roomId,
  currentUserId,
  myRole,
  players,
  onMessageActivity,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactionTargetId, setReactionTargetId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const reactionRefreshTimerRef = useRef<number | null>(null);

  const playersById = useMemo(() => {
    const map = new Map<string, RoomPlayerItem>();
    for (const p of players) map.set(p.id, p);
    return map;
  }, [players]);

  const playersByIdRef = useRef(playersById);
  const messageIds = useMemo(
    () => new Set(messages.map((m) => m.id)),
    [messages]
  );
  const messageIdsRef = useRef<Set<string>>(messageIds);

  useEffect(() => {
    playersByIdRef.current = playersById;
  }, [playersById]);

  useEffect(() => {
    messageIdsRef.current = messageIds;
  }, [messageIds]);

  const loadMessages = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${roomId}/chat`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { messages?: ChatMessageDTO[] };
      if (data.messages) {
        setMessages(data.messages);
      }
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  // Subscribe to Supabase Realtime ONLY for persisted chat messages & reactions
  useEffect(() => {
    if (!isSupabaseBrowserConfigured()) return;
    const supabase = createClient();

    const scheduleRefresh = () => {
      if (reactionRefreshTimerRef.current) {
        window.clearTimeout(reactionRefreshTimerRef.current);
      }
      reactionRefreshTimerRef.current = window.setTimeout(() => {
        reactionRefreshTimerRef.current = null;
        void loadMessages();
      }, 450);
    };

    const channel = supabase
      .channel(`room-chat:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            room_id: string;
            sender_id: string;
            message_type: ChatMessageDTO["messageType"];
            content: string;
            media_url: string | null;
            is_deleted: boolean;
            created_at: string;
          };

          const sender = playersByIdRef.current.get(row.sender_id);
          if (!sender) {
            scheduleRefresh();
            onMessageActivity?.();
            return;
          }

          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            const nextMsg: ChatMessageDTO = {
              id: row.id,
              roomId: row.room_id,
              senderId: row.sender_id,
              senderUsername: sender.username,
              senderAvatarUrl: sender.avatarUrl,
              senderIsGuest: sender.isGuest,
              messageType: row.message_type,
              content: row.is_deleted ? "[message deleted]" : row.content,
              mediaUrl: row.is_deleted ? null : row.media_url,
              isDeleted: row.is_deleted,
              createdAt: row.created_at,
              reactions: [],
            };
            return [...prev.slice(-79), nextMsg];
          });
          onMessageActivity?.();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            is_deleted: boolean;
            content: string;
            media_url: string | null;
          };
          setMessages((prev) =>
            prev.map((m) =>
              m.id === row.id
                ? {
                    ...m,
                    isDeleted: row.is_deleted,
                    content: row.is_deleted ? "[message deleted]" : row.content,
                    mediaUrl: row.is_deleted ? null : row.media_url,
                  }
                : m
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_reactions",
        },
        (payload) => {
          const rec = (payload.new || payload.old) as { message_id?: string } | undefined;
          // Ignore reactions belonging to other rooms without fetching anything
          if (rec?.message_id && !messageIdsRef.current.has(rec.message_id)) {
            return;
          }
          scheduleRefresh();
        }
      )
      .subscribe();

    return () => {
      if (reactionRefreshTimerRef.current) {
        window.clearTimeout(reactionRefreshTimerRef.current);
      }
      void supabase.removeChannel(channel);
    };
  }, [loadMessages, onMessageActivity, roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const sendMessage = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    try {
      const res = await fetch(`/api/rooms/${roomId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageType: "text",
          content: trimmed,
        }),
      });
      const json = (await res.json()) as { message?: ChatMessageDTO; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to send message");
      }
      setDraft("");
      setShowEmojiPicker(false);
      if (json.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === json.message!.id)
            ? prev
            : [...prev.slice(-79), json.message!]
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    setReactionTargetId(null);
    // Optimistic UI update
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const existing = m.reactions.find((r) => r.emoji === emoji);
        if (!existing) {
          return {
            ...m,
            reactions: [...m.reactions, { emoji, count: 1, reactedByMe: true }],
          };
        }
        const nextReactions = existing.reactedByMe
          ? m.reactions
              .map((r) =>
                r.emoji === emoji
                  ? { ...r, count: r.count - 1, reactedByMe: false }
                  : r
              )
              .filter((r) => r.count > 0)
          : m.reactions.map((r) =>
              r.emoji === emoji
                ? { ...r, count: r.count + 1, reactedByMe: true }
                : r
            );
        return { ...m, reactions: nextReactions };
      })
    );

    await fetch(`/api/rooms/${roomId}/chat/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId, emoji }),
    }).catch(() => null);
  };

  const handleDeleteMessage = async (messageId: string) => {
    const res = await fetch(
      `/api/rooms/${roomId}/chat?messageId=${encodeURIComponent(messageId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, isDeleted: true, content: "[message deleted]", mediaUrl: null }
            : m
        )
      );
    } else {
      toast.error("Failed to remove message");
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {loading ? (
          <div className="flex h-32 items-center justify-center text-xs text-slate-400">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading chat history...
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-slate-400">
            No messages yet. Say hello to your squad!
          </div>
        ) : (
          messages.map((msg) => {
            const canDelete =
              !msg.isDeleted &&
              (msg.senderId === currentUserId || canModerateChat(myRole));
            const timeLabel = new Date(msg.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={msg.id}
                className="group rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 transition-colors hover:border-white/15"
              >
                <div className="flex items-start gap-2.5">
                  <PlayerAvatar
                    username={msg.senderUsername}
                    avatarUrl={msg.senderAvatarUrl}
                    className="h-7 w-7 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-white">
                        {msg.senderUsername}
                      </span>
                      {msg.senderIsGuest && (
                        <Badge variant="secondary" className="px-1.5 py-0 text-[9px]">
                          Guest
                        </Badge>
                      )}
                      <span className="ml-auto font-mono text-[10px] text-slate-500">
                        {timeLabel}
                      </span>
                    </div>

                    {msg.isDeleted ? (
                      <p className="text-xs italic text-slate-500">[message deleted]</p>
                    ) : (
                      <>
                        {msg.content && (
                          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-200">
                            {msg.content}
                          </p>
                        )}
                        {msg.mediaUrl && isSafeMediaUrl(msg.mediaUrl) && (
                          <div className="mt-1.5 overflow-hidden rounded-lg border border-white/10 bg-slate-950/60">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={msg.mediaUrl}
                              alt={msg.messageType}
                              loading="lazy"
                              className="max-h-40 w-full object-contain"
                            />
                          </div>
                        )}
                      </>
                    )}

                    {/* Reactions & Actions */}
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      {msg.reactions.map((rx) => (
                        <button
                          key={rx.emoji}
                          type="button"
                          onClick={() => handleToggleReaction(msg.id, rx.emoji)}
                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] cursor-pointer ${
                            rx.reactedByMe
                              ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                              : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                          }`}
                        >
                          <span>{rx.emoji}</span>
                          <span>{rx.count}</span>
                        </button>
                      ))}

                      {!msg.isDeleted && (
                        <button
                          type="button"
                          onClick={() =>
                            setReactionTargetId(
                              reactionTargetId === msg.id ? null : msg.id
                            )
                          }
                          className="rounded-md p-1 text-slate-500 opacity-0 transition-opacity hover:bg-white/10 hover:text-white group-hover:opacity-100 cursor-pointer"
                          title="React"
                        >
                          <SmilePlus className="h-3 w-3" />
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="rounded-md p-1 text-slate-500 opacity-0 transition-opacity hover:bg-red-500/20 hover:text-red-300 group-hover:opacity-100 cursor-pointer"
                          title="Delete message"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {reactionTargetId === msg.id && (
                      <div className="flex flex-wrap gap-1 rounded-lg border border-white/15 bg-slate-900 p-1.5">
                        {QUICK_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, em)}
                            className="rounded px-1.5 py-0.5 text-sm hover:bg-white/10 cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-white/10 p-3 space-y-2">
        {showEmojiPicker && (
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 p-2">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setDraft((d) => `${d}${em}`)}
                className="rounded-lg px-1.5 py-1 text-base hover:bg-white/10 cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={() => setShowEmojiPicker((v) => !v)}
            aria-label="Emoji picker"
          >
            <SmilePlus className="h-4 w-4 text-cyan-400" />
          </Button>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder="Message squad... (Enter to send)"
            rows={1}
            className="min-h-[38px] max-h-24 resize-none py-2 text-xs"
          />
          <Button
            type="button"
            size="icon"
            className="h-9 w-9 shrink-0"
            disabled={sending || !draft.trim()}
            onClick={() => void sendMessage()}
            aria-label="Send message"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
