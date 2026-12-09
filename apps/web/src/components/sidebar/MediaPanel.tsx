"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BUILTIN_STICKERS } from "@drawspace/shared";
import { AlertCircle, Loader2, MessageSquarePlus, PlusSquare, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface GiphyGifItem {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
  width: number;
  height: number;
}

const EMOJI_STICKERS = ["🔥", "✨", "🎯", "👑", "🚀", "💥", "🎨", "🏆", "💜", "⚡", "🎉", "😎"];

interface MediaPanelProps {
  mode: "stickers" | "gifs";
  roomId: string;
  readOnly: boolean;
  onPlaceMediaOnBoard: (
    type: "sticker" | "gif",
    src: string,
    width: number,
    height: number,
    label?: string
  ) => void;
  onPlaceTextStickerOnBoard: (emoji: string) => void;
  onSendMediaToChat: (type: "sticker" | "gif", mediaUrl: string, label?: string) => Promise<void>;
}

export function MediaPanel({
  mode,
  readOnly,
  onPlaceMediaOnBoard,
  onPlaceTextStickerOnBoard,
  onSendMediaToChat,
}: MediaPanelProps) {
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState<GiphyGifItem[]>([]);
  const [loadingGifs, setLoadingGifs] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);

  const fetchGifs = useCallback(async (searchQuery: string) => {
    setLoadingGifs(true);
    setGifError(null);
    try {
      const res = await fetch(
        `/api/media/giphy?q=${encodeURIComponent(searchQuery)}&limit=18`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as { gifs?: GiphyGifItem[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to load GIFs");
      }
      setGifs(data.gifs ?? []);
    } catch (err) {
      setGifError(err instanceof Error ? err.message : "Failed to load GIFs");
    } finally {
      setLoadingGifs(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== "gifs") return;
    const timer = window.setTimeout(() => {
      void fetchGifs(query.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [fetchGifs, mode, query]);

  if (mode === "stickers") {
    return (
      <div className="h-full space-y-4 overflow-y-auto p-3">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Vector Stickers (Click or Drag onto Board)
          </p>
          <div className="grid grid-cols-3 gap-2">
            {BUILTIN_STICKERS.map((sticker) => (
              <div
                key={sticker.id}
                draggable={!readOnly}
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    "application/drawspace-media",
                    JSON.stringify({
                      type: "sticker",
                      src: sticker.src,
                      width: 120,
                      height: 120,
                      label: sticker.label,
                    })
                  );
                }}
                className="group relative flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-2 transition-colors hover:border-cyan-400/50"
              >
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() =>
                    onPlaceMediaOnBoard("sticker", sticker.src, 120, 120, sticker.label)
                  }
                  className="flex h-14 w-full items-center justify-center cursor-pointer disabled:opacity-40"
                  title={`Place ${sticker.label}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sticker.src}
                    alt={sticker.label}
                    loading="lazy"
                    className="h-12 w-12 object-contain transition-transform group-hover:scale-110"
                  />
                </button>
                <div className="flex w-full items-center justify-between text-[10px] text-slate-400">
                  <span className="truncate">{sticker.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const absUrl = `${window.location.origin}${sticker.src}`;
                      void onSendMediaToChat("sticker", absUrl, sticker.label);
                    }}
                    title="Send in chat"
                    className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-cyan-300 cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Emoji Stamps
          </p>
          <div className="grid grid-cols-6 gap-1.5">
            {EMOJI_STICKERS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                disabled={readOnly}
                onClick={() => onPlaceTextStickerOnBoard(emoji)}
                className="flex h-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-xl transition-transform hover:scale-110 hover:border-violet-400/50 cursor-pointer disabled:opacity-40"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-white/10 p-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search GIPHY..."
            className="h-9 pl-9 text-xs"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {loadingGifs ? (
          <div className="flex h-36 items-center justify-center text-xs text-slate-400">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Searching GIPHY...
          </div>
        ) : gifError ? (
          <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <p>{gifError}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void fetchGifs(query.trim())}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : gifs.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            No GIFs matched your search.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {gifs.map((gif) => (
              <div
                key={gif.id}
                className="group relative overflow-hidden rounded-xl border border-white/10 bg-slate-950/60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={gif.previewUrl}
                  alt={gif.title}
                  loading="lazy"
                  className="h-24 w-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-slate-950/75 opacity-0 transition-opacity group-hover:opacity-100">
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="h-8 w-8"
                    title="Send in Chat"
                    onClick={() => {
                      void onSendMediaToChat("gif", gif.url, gif.title).then(() =>
                        toast.success("GIF posted in chat!")
                      );
                    }}
                  >
                    <MessageSquarePlus className="h-4 w-4 text-cyan-300" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="default"
                    className="h-8 w-8"
                    disabled={readOnly}
                    title="Place on Canvas"
                    onClick={() => {
                      const ratio = Math.min(1, 220 / Math.max(gif.width, gif.height));
                      onPlaceMediaOnBoard(
                        "gif",
                        gif.url,
                        Math.max(80, Math.round(gif.width * ratio)),
                        Math.max(80, Math.round(gif.height * ratio)),
                        gif.title
                      );
                      toast.success("GIF added to canvas!");
                    }}
                  >
                    <PlusSquare className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
