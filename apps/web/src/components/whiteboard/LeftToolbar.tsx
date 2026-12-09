"use client";

import React, { useRef } from "react";
import { BUILTIN_STICKERS, type DrawingTool } from "@drawspace/shared";
import {
  ArrowUpRight,
  Circle,
  Eraser,
  Hand,
  Hexagon,
  ImagePlus,
  Minus,
  MousePointer2,
  Paintbrush,
  PaintBucket,
  PenTool,
  RectangleHorizontal,
  Shapes,
  Square,
  Sticker,
  Triangle,
  Type,
} from "lucide-react";
import { useWhiteboardStore } from "@/stores/whiteboard-store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface LeftToolbarProps {
  disabled: boolean;
  onImageFileSelected: (file: File) => void;
  onInsertSticker?: (src: string, label: string) => void;
}

const PRIMARY_TOOLS: Array<{
  id: DrawingTool;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "select", label: "Select & Transform", shortcut: "V", icon: MousePointer2 },
  { id: "pan", label: "Hand / Pan", shortcut: "H", icon: Hand },
  { id: "pencil", label: "Pencil", shortcut: "P", icon: PenTool },
  { id: "brush", label: "Brush", shortcut: "B", icon: Paintbrush },
  { id: "eraser", label: "Eraser", shortcut: "E", icon: Eraser },
  { id: "line", label: "Line", shortcut: "L", icon: Minus },
  { id: "arrow", label: "Arrow", shortcut: "A", icon: ArrowUpRight },
  { id: "rect", label: "Rectangle", shortcut: "R", icon: Square },
  { id: "circle", label: "Circle", shortcut: "C", icon: Circle },
  { id: "triangle", label: "Triangle", shortcut: "G", icon: Triangle },
  { id: "text", label: "Text", shortcut: "T", icon: Type },
  { id: "fill", label: "Fill Tool", shortcut: "F", icon: PaintBucket },
];

export function LeftToolbar({
  disabled,
  onImageFileSelected,
  onInsertSticker,
}: LeftToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { activeTool, setActiveTool, setSelectedStickerSrc } = useWhiteboardStore();

  const isExtraShapeActive =
    activeTool === "roundedRect" || activeTool === "ellipse" || activeTool === "polygon";

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onImageFileSelected(file);
          }
          e.target.value = "";
        }}
      />

      {/* Desktop Left Vertical Toolbar */}
      <aside className="glass-toolbar pointer-events-auto hidden max-h-[calc(100vh-8rem)] flex-col items-center gap-1 overflow-y-auto rounded-2xl p-1.5 md:flex">
        {PRIMARY_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          const toolDisabled = disabled && tool.id !== "select" && tool.id !== "pan";

          return (
            <Tooltip key={tool.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={toolDisabled}
                  onClick={() => setActiveTool(tool.id)}
                  aria-label={tool.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active
                      ? "bg-zinc-50 text-zinc-950 shadow-sm"
                      : "text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {tool.label} ({tool.shortcut})
              </TooltipContent>
            </Tooltip>
          );
        })}

        {/* More Shapes Dropdown: Rounded Rect, Ellipse, Polygon */}
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label="More Shapes"
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-40 ${
                    isExtraShapeActive
                      ? "bg-zinc-50 text-zinc-950 shadow-sm"
                      : "text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
                  }`}
                >
                  <Shapes className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">More Shapes</TooltipContent>
          </Tooltip>
          <DropdownMenuContent side="right">
            <DropdownMenuItem onClick={() => setActiveTool("roundedRect")}>
              <RectangleHorizontal className="h-4 w-4 text-cyan-400" />
              Rounded Rectangle
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setActiveTool("ellipse")}>
              <Circle className="h-4 w-4 text-violet-400" />
              Ellipse
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setActiveTool("polygon")}>
              <Hexagon className="h-4 w-4 text-blue-400" />
              Hexagon / Polygon
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="my-0.5 h-px w-6 bg-white/10" />

        {/* Upload Image */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload Image"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-300 transition-all hover:bg-white/10 hover:text-white cursor-pointer disabled:opacity-40"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Upload Image (PNG/JPG/GIF/WebP)</TooltipContent>
        </Tooltip>

        {/* Quick Sticker Picker */}
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label="Sticker Tool"
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-40 ${
                    activeTool === "sticker"
                      ? "bg-zinc-50 text-zinc-950 shadow-sm"
                      : "text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
                  }`}
                >
                  <Sticker className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">Stickers</TooltipContent>
          </Tooltip>
          <DropdownMenuContent side="right" className="w-60 p-2.5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Click to Place Sticker
            </p>
            <div className="grid grid-cols-4 gap-2">
              {BUILTIN_STICKERS.map((sticker) => (
                <button
                  key={sticker.id}
                  type="button"
                  onClick={() => {
                    setSelectedStickerSrc(sticker.src);
                    setActiveTool("sticker");
                    onInsertSticker?.(sticker.src, sticker.label);
                  }}
                  title={sticker.label}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-1.5 transition-transform hover:scale-110 hover:border-cyan-400/50 cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sticker.src}
                    alt={sticker.label}
                    className="h-full w-full object-contain"
                  />
                </button>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </aside>

      {/* Mobile Compact Floating Bottom Toolbar */}
      <div className="glass-toolbar pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-1 overflow-x-auto rounded-2xl p-1.5 md:hidden">
        {PRIMARY_TOOLS.slice(0, 9).map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          const toolDisabled = disabled && tool.id !== "select" && tool.id !== "pan";
          return (
            <button
              key={tool.id}
              type="button"
              disabled={toolDisabled}
              onClick={() => setActiveTool(tool.id)}
              aria-label={tool.label}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg cursor-pointer ${
                active
                  ? "bg-zinc-50 text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:bg-white/[0.08]"
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setActiveTool("text")}
          aria-label="Text"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg cursor-pointer ${
            activeTool === "text"
              ? "bg-zinc-50 text-zinc-950 shadow-sm"
              : "text-zinc-400"
          }`}
        >
          <Type className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
          aria-label="Upload Image"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-300 cursor-pointer"
        >
          <ImagePlus className="h-4 w-4" />
        </button>
      </div>
    </>
  );
}
