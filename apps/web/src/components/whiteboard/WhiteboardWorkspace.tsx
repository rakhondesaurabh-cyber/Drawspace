"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type Konva from "konva";
import { nanoid } from "nanoid";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  type AwarenessState,
  type BoardElement,
  type EphemeralPreviewElement,
  type FillStyle,
} from "@drawspace/shared";
import { Palette, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useWhiteboardStore } from "@/stores/whiteboard-store";
import { createMediaElement, getNextZIndex } from "@/lib/board/geometry";
import { LeftToolbar } from "./LeftToolbar";
import { BottomBar } from "./BottomBar";
import { ColorPropertiesPanel } from "./ColorPropertiesPopover";
import { fitViewportToElements, type BoardBatchChange } from "./WhiteboardCanvas";
import { Button } from "@/components/ui/button";

const DynamicWhiteboardCanvas = dynamic(
  () => import("./WhiteboardCanvas").then((mod) => mod.WhiteboardCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#0B0F1A] text-sm text-slate-400">
        Initializing infinite canvas...
      </div>
    ),
  }
);

interface WhiteboardWorkspaceProps {
  roomId: string;
  currentUserId: string;
  readOnly: boolean;
  elements: BoardElement[];
  canUndo: boolean;
  canRedo: boolean;
  awarenessPeers?: Array<{ clientId: number; state: AwarenessState }>;
  onUpsertElement: (el: BoardElement) => void;
  onUpdateElement: (id: string, updates: Partial<BoardElement>) => void;
  onApplyBatch: (change: BoardBatchChange) => void;
  onUndo: () => void;
  onRedo: () => void;
  onCursorMove?: (worldPos: { x: number; y: number } | null) => void;
  onPreviewChange?: (preview: EphemeralPreviewElement | null) => void;
  onOpenExport: (stage: Konva.Stage | null) => void;
  onStageRefChange?: (stage: Konva.Stage | null) => void;
}

export function WhiteboardWorkspace({
  roomId,
  currentUserId,
  readOnly,
  elements,
  canUndo,
  canRedo,
  awarenessPeers = [],
  onUpsertElement,
  onUpdateElement,
  onApplyBatch,
  onUndo,
  onRedo,
  onCursorMove,
  onPreviewChange,
  onOpenExport,
  onStageRefChange,
}: WhiteboardWorkspaceProps) {
  const stageRef = useRef<Konva.Stage | null>(null);
  const [propertiesOpen, setPropertiesOpen] = useState(false);

  const {
    selectedIds,
    stageScale,
    stagePos,
    setActiveTool,
    setSelectedIds,
    setViewport,
  } = useWhiteboardStore();

  const handleStageReady = useCallback(
    (stage: Konva.Stage | null) => {
      stageRef.current = stage;
      onStageRefChange?.(stage);
    },
    [onStageRefChange]
  );

  const selectedElements = elements.filter((e) => selectedIds.includes(e.id));
  const hasGroupSelected = selectedElements.some((e) => Boolean(e.groupId));
  const hasTextSelected = selectedElements.some((e) => e.type === "text");

  const handleDuplicateSelected = useCallback(() => {
    if (readOnly || selectedElements.length === 0) return;
    let z = getNextZIndex(elements);
    const clones: BoardElement[] = selectedElements.map((el) => ({
      ...el,
      id: nanoid(12),
      x: el.x + 24,
      y: el.y + 24,
      zIndex: z++,
      groupId: null,
      createdBy: currentUserId,
      updatedAt: Date.now(),
    }));
    onApplyBatch({ upsert: clones });
    setSelectedIds(clones.map((c) => c.id));
  }, [currentUserId, elements, onApplyBatch, readOnly, selectedElements, setSelectedIds]);

  const handleDeleteSelected = useCallback(() => {
    if (readOnly || selectedIds.length === 0) return;
    onApplyBatch({ removeIds: selectedIds });
    setSelectedIds([]);
  }, [onApplyBatch, readOnly, selectedIds, setSelectedIds]);

  const handleBringForward = useCallback(() => {
    if (readOnly || selectedElements.length === 0) return;
    let maxZ = getNextZIndex(elements);
    const upsert = selectedElements.map((el) => ({
      ...el,
      zIndex: maxZ++,
      updatedAt: Date.now(),
    }));
    onApplyBatch({ upsert });
  }, [elements, onApplyBatch, readOnly, selectedElements]);

  const handleSendBackward = useCallback(() => {
    if (readOnly || selectedElements.length === 0) return;
    let minZ = elements.reduce((acc, e) => Math.min(acc, e.zIndex), 1) - selectedElements.length;
    const upsert = selectedElements.map((el) => ({
      ...el,
      zIndex: minZ++,
      updatedAt: Date.now(),
    }));
    onApplyBatch({ upsert });
  }, [elements, onApplyBatch, readOnly, selectedElements]);

  const handleGroupSelected = useCallback(() => {
    if (readOnly || selectedElements.length < 2) return;
    const groupId = nanoid(10);
    onApplyBatch({
      upsert: selectedElements.map((el) => ({ ...el, groupId, updatedAt: Date.now() })),
    });
    toast.success("Grouped selected objects");
  }, [onApplyBatch, readOnly, selectedElements]);

  const handleUngroupSelected = useCallback(() => {
    if (readOnly || selectedElements.length === 0) return;
    onApplyBatch({
      upsert: selectedElements.map((el) => ({ ...el, groupId: null, updatedAt: Date.now() })),
    });
    toast.success("Ungrouped objects");
  }, [onApplyBatch, readOnly, selectedElements]);

  const handleApplyStyleToSelected = useCallback(
    (updates: {
      strokeColor?: string;
      fillStyle?: FillStyle;
      strokeWidth?: number;
      fontFamily?: string;
      fontSize?: number;
      fontStyle?: "normal" | "bold" | "italic" | "bold italic";
      textAlign?: "left" | "center" | "right";
    }) => {
      if (readOnly || selectedElements.length === 0) return;
      const upsert: BoardElement[] = selectedElements.map((el) => {
        if (el.type === "shape") {
          return {
            ...el,
            stroke: updates.strokeColor ?? el.stroke,
            strokeWidth: updates.strokeWidth ?? el.strokeWidth,
            fill: updates.fillStyle ?? el.fill,
            updatedAt: Date.now(),
          };
        }
        if (el.type === "stroke" || el.type === "connector") {
          return {
            ...el,
            stroke: updates.strokeColor ?? el.stroke,
            strokeWidth: updates.strokeWidth ?? el.strokeWidth,
            updatedAt: Date.now(),
          };
        }
        if (el.type === "text") {
          return {
            ...el,
            fill: updates.strokeColor ?? el.fill,
            fontFamily: updates.fontFamily ?? el.fontFamily,
            fontSize: updates.fontSize ?? el.fontSize,
            fontStyle: updates.fontStyle ?? el.fontStyle,
            align: updates.textAlign ?? el.align,
            updatedAt: Date.now(),
          };
        }
        return el;
      });
      onApplyBatch({ upsert });
    },
    [onApplyBatch, readOnly, selectedElements]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        onUndo();
        return;
      }
      if ((mod && e.key.toLowerCase() === "y") || (mod && e.shiftKey && e.key.toLowerCase() === "z")) {
        e.preventDefault();
        onRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      if (mod) return;
      switch (e.key.toLowerCase()) {
        case "v": setActiveTool("select"); break;
        case "h": setActiveTool("pan"); break;
        case "p": setActiveTool("pencil"); break;
        case "b": setActiveTool("brush"); break;
        case "e": setActiveTool("eraser"); break;
        case "l": setActiveTool("line"); break;
        case "a": setActiveTool("arrow"); break;
        case "r": setActiveTool("rect"); break;
        case "c": setActiveTool("circle"); break;
        case "g": setActiveTool("triangle"); break;
        case "t": setActiveTool("text"); break;
        case "f": setActiveTool("fill"); break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleDeleteSelected,
    handleDuplicateSelected,
    onRedo,
    onUndo,
    selectedIds.length,
    setActiveTool,
  ]);

  const placeMediaCentered = useCallback(
    (type: "image" | "sticker" | "gif", src: string, width: number, height: number, label?: string) => {
      if (readOnly) {
        toast.error("Board is locked by the room owner.");
        return;
      }
      const stage = stageRef.current;
      const vw = stage ? stage.width() : 1000;
      const vh = stage ? stage.height() : 700;
      const worldX = (vw / 2 - stagePos.x) / stageScale - width / 2;
      const worldY = (vh / 2 - stagePos.y) / stageScale - height / 2;

      const mediaEl = createMediaElement({
        id: nanoid(12),
        type,
        src,
        x: worldX,
        y: worldY,
        width,
        height,
        zIndex: getNextZIndex(elements),
        createdBy: currentUserId,
        label,
      });
      onUpsertElement(mediaEl);
      setActiveTool("select");
      setSelectedIds([mediaEl.id]);
    },
    [
      currentUserId,
      elements,
      onUpsertElement,
      readOnly,
      setActiveTool,
      setSelectedIds,
      stagePos.x,
      stagePos.y,
      stageScale,
    ]
  );

  const handleImageFileSelected = async (file: File) => {
    if (readOnly) {
      toast.error("Board is locked.");
      return;
    }
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
      toast.error("Only PNG, JPEG, WebP, and GIF images are supported.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("Image exceeds the 5MB maximum upload limit.");
      return;
    }

    const readImageDims = (src: string): Promise<{ width: number; height: number }> =>
      new Promise((resolve) => {
        const img = new window.Image();
        img.onload = () => {
          const maxDim = 340;
          const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
          resolve({
            width: Math.max(64, Math.round(img.width * ratio)),
            height: Math.max(64, Math.round(img.height * ratio)),
          });
        };
        img.onerror = () => resolve({ width: 240, height: 180 });
        img.src = src;
      });

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("roomId", roomId);

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const json = (await res.json()) as { url?: string };
        if (json.url) {
          const dims = await readImageDims(json.url);
          placeMediaCentered(
            file.type === "image/gif" ? "gif" : "image",
            json.url,
            dims.width,
            dims.height,
            file.name
          );
          toast.success("Image placed onto board!");
          return;
        }
      }

      // If upload API returned 503 (storage not configured), explain clearly; do not fake persistence.
      if (res.status === 503 || res.status === 404) {
        const localReader = new FileReader();
        localReader.onload = async () => {
          const dataUrl = localReader.result as string;
          const dims = await readImageDims(dataUrl);
          placeMediaCentered("image", dataUrl, dims.width, dims.height, file.name);
          toast.info("Placed image locally (configure Supabase Storage for cloud media URLs).");
        };
        localReader.readAsDataURL(file);
        return;
      }

      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || "Upload failed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload image");
    }
  };

  const handleZoomStep = (factor: number) => {
    const stage = stageRef.current;
    const vw = stage ? stage.width() : 1000;
    const vh = stage ? stage.height() : 700;
    const nextScale = Math.max(0.15, Math.min(4, stageScale * factor));
    const centerWorldX = (vw / 2 - stagePos.x) / stageScale;
    const centerWorldY = (vh / 2 - stagePos.y) / stageScale;
    setViewport(nextScale, {
      x: vw / 2 - centerWorldX * nextScale,
      y: vh / 2 - centerWorldY * nextScale,
    });
  };

  const handleFitToScreen = () => {
    const stage = stageRef.current;
    const vw = stage ? stage.width() : 1000;
    const vh = stage ? stage.height() : 700;
    const fitted = fitViewportToElements(elements, vw, vh);
    setViewport(fitted.scale, fitted.pos);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const raw = e.dataTransfer.getData("application/drawspace-media");
    if (!raw || readOnly) return;
    e.preventDefault();
    try {
      const payload = JSON.parse(raw) as {
        type: "sticker" | "gif";
        src: string;
        width: number;
        height: number;
        label?: string;
      };
      const stage = stageRef.current;
      const rect = e.currentTarget.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const scale = stage?.scaleX() || stageScale;
      const pos = stage?.position() || stagePos;
      const worldX = (screenX - pos.x) / scale - payload.width / 2;
      const worldY = (screenY - pos.y) / scale - payload.height / 2;

      const mediaEl = createMediaElement({
        id: nanoid(12),
        type: payload.type,
        src: payload.src,
        x: worldX,
        y: worldY,
        width: payload.width,
        height: payload.height,
        zIndex: getNextZIndex(elements),
        createdBy: currentUserId,
        label: payload.label,
      });
      onUpsertElement(mediaEl);
      setActiveTool("select");
      setSelectedIds([mediaEl.id]);
    } catch {
      // Ignore unrelated drop payloads
    }
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/drawspace-media")) {
          e.preventDefault();
        }
      }}
      onDrop={handleDrop}
    >
      <DynamicWhiteboardCanvas
        elements={elements}
        readOnly={readOnly}
        currentUserId={currentUserId}
        awarenessPeers={awarenessPeers}
        onStageReady={handleStageReady}
        onUpsertElement={onUpsertElement}
        onUpdateElement={onUpdateElement}
        onApplyBatch={onApplyBatch}
        onCursorMove={onCursorMove}
        onPreviewChange={onPreviewChange}
      />

      {/* Left Toolbar Overlay */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 hidden md:block">
        <LeftToolbar
          disabled={readOnly}
          onImageFileSelected={handleImageFileSelected}
          onInsertSticker={(src, label) => placeMediaCentered("sticker", src, 120, 120, label)}
        />
      </div>

      {/* Style & Color Picker Toggle + Floating Panel */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col items-start gap-2 md:left-[4.25rem]">
        <Button
          type="button"
          variant={propertiesOpen ? "default" : "secondary"}
          size="sm"
          className="pointer-events-auto h-9 rounded-xl border border-white/15 shadow-lg"
          onClick={() => setPropertiesOpen((v) => !v)}
        >
          <Palette className="h-4 w-4 text-cyan-300" />
          <span className="hidden sm:inline">Style</span>
          <SlidersHorizontal className="h-3.5 w-3.5 opacity-75" />
        </Button>

        {propertiesOpen && (
          <ColorPropertiesPanel
            selectedCount={selectedElements.length}
            hasGroupSelected={hasGroupSelected}
            hasTextSelected={hasTextSelected}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={handleDeleteSelected}
            onBringForward={handleBringForward}
            onSendBackward={handleSendBackward}
            onGroupSelected={handleGroupSelected}
            onUngroupSelected={handleUngroupSelected}
            onApplyStyleToSelected={handleApplyStyleToSelected}
          />
        )}
      </div>

      {/* Mobile Compact Toolbar */}
      <div className="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2 md:hidden">
        <LeftToolbar
          disabled={readOnly}
          onImageFileSelected={handleImageFileSelected}
          onInsertSticker={(src, label) => placeMediaCentered("sticker", src, 120, 120, label)}
        />
      </div>

      {/* Bottom Controls */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
        <BottomBar
          canUndo={!readOnly && canUndo}
          canRedo={!readOnly && canRedo}
          onUndo={onUndo}
          onRedo={onRedo}
          onZoomIn={() => handleZoomStep(1.2)}
          onZoomOut={() => handleZoomStep(1 / 1.2)}
          onFitToScreen={handleFitToScreen}
          onOpenExport={() => onOpenExport(stageRef.current)}
        />
      </div>
    </div>
  );
}
