"use client";

import { create } from "zustand";
import {
  BUILTIN_STICKERS,
  DRAWSPACE_PALETTE,
  type DrawingTool,
  type FillStyle,
} from "@drawspace/shared";

export type SaveStatus =
  | "local"
  | "connecting"
  | "synced"
  | "saving"
  | "offline"
  | "reconnecting";

interface WhiteboardState {
  activeTool: DrawingTool;
  strokeColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  brushOpacity: number;
  fontFamily: string;
  fontSize: number;
  fontBold: boolean;
  fontItalic: boolean;
  textAlign: "left" | "center" | "right";
  recentColors: string[];
  selectedIds: string[];
  stageScale: number;
  stagePos: { x: number; y: number };
  showGrid: boolean;
  gridStyle: "dots" | "lines";
  backgroundColor: string;
  selectedStickerSrc: string;
  eraserMode: "object" | "segment";
  eraserRadius: number;
  saveStatus: SaveStatus;

  setActiveTool: (tool: DrawingTool) => void;
  setStrokeColor: (color: string) => void;
  setFillStyle: (fill: FillStyle) => void;
  setStrokeWidth: (width: number) => void;
  setBrushOpacity: (opacity: number) => void;
  setFontFamily: (family: string) => void;
  setFontSize: (size: number) => void;
  setFontBold: (bold: boolean) => void;
  setFontItalic: (italic: boolean) => void;
  setTextAlign: (align: "left" | "center" | "right") => void;
  pushRecentColor: (color: string) => void;
  setSelectedIds: (ids: string[]) => void;
  setViewport: (scale: number, pos: { x: number; y: number }) => void;
  setShowGrid: (show: boolean) => void;
  setGridStyle: (style: "dots" | "lines") => void;
  setBackgroundColor: (color: string) => void;
  setSelectedStickerSrc: (src: string) => void;
  setEraserMode: (mode: "object" | "segment") => void;
  setEraserRadius: (radius: number) => void;
  setSaveStatus: (status: SaveStatus) => void;
}

export const useWhiteboardStore = create<WhiteboardState>((set) => ({
  activeTool: "pencil",
  strokeColor: "#06B6D4",
  fillStyle: { type: "solid", color: "#7C3AED" },
  strokeWidth: 4,
  brushOpacity: 0.7,
  fontFamily: "Inter",
  fontSize: 24,
  fontBold: false,
  fontItalic: false,
  textAlign: "left",
  recentColors: [...DRAWSPACE_PALETTE.slice(0, 6)],
  selectedIds: [],
  stageScale: 1,
  stagePos: { x: 0, y: 0 },
  showGrid: true,
  gridStyle: "dots",
  backgroundColor: "#0B0F1A",
  selectedStickerSrc: BUILTIN_STICKERS[0]!.src,
  eraserMode: "segment",
  eraserRadius: 16,
  saveStatus: "local",

  setActiveTool: (activeTool) => set({ activeTool }),
  setStrokeColor: (strokeColor) =>
    set((state) => ({
      strokeColor,
      recentColors: [
        strokeColor,
        ...state.recentColors.filter((c) => c.toLowerCase() !== strokeColor.toLowerCase()),
      ].slice(0, 10),
    })),
  setFillStyle: (fillStyle) =>
    set((state) => {
      if (fillStyle.type === "solid") {
        return {
          fillStyle,
          recentColors: [
            fillStyle.color,
            ...state.recentColors.filter(
              (c) => c.toLowerCase() !== fillStyle.color.toLowerCase()
            ),
          ].slice(0, 10),
        };
      }
      return { fillStyle };
    }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  setBrushOpacity: (brushOpacity) => set({ brushOpacity }),
  setFontFamily: (fontFamily) => set({ fontFamily }),
  setFontSize: (fontSize) => set({ fontSize }),
  setFontBold: (fontBold) => set({ fontBold }),
  setFontItalic: (fontItalic) => set({ fontItalic }),
  setTextAlign: (textAlign) => set({ textAlign }),
  pushRecentColor: (color) =>
    set((state) => ({
      recentColors: [
        color,
        ...state.recentColors.filter((c) => c.toLowerCase() !== color.toLowerCase()),
      ].slice(0, 10),
    })),
  setSelectedIds: (selectedIds) => set({ selectedIds }),
  setViewport: (stageScale, stagePos) => set({ stageScale, stagePos }),
  setShowGrid: (showGrid) => set({ showGrid }),
  setGridStyle: (gridStyle) => set({ gridStyle }),
  setBackgroundColor: (backgroundColor) => set({ backgroundColor }),
  setSelectedStickerSrc: (selectedStickerSrc) => set({ selectedStickerSrc }),
  setEraserMode: (eraserMode) => set({ eraserMode }),
  setEraserRadius: (eraserRadius) => set({ eraserRadius }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),
}));
