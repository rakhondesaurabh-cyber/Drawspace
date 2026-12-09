"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import {
  Group as KonvaGroup,
  Layer,
  Rect,
  Shape,
  Stage,
  Text as KonvaText,
  Transformer,
} from "react-konva";
import { nanoid } from "nanoid";
import type {
  AwarenessState,
  BoardElement,
  EphemeralPreviewElement,
  TextElement,
} from "@drawspace/shared";
import { useWhiteboardStore } from "@/stores/whiteboard-store";
import {
  computeBoardBounds,
  createConnectorElement,
  createMediaElement,
  createShapeElement,
  createStrokeElement,
  createTextElement,
  getElementBounds,
  getNextZIndex,
  isPointInsideElement,
  simplifyFlatPoints,
  splitStrokeByEraser,
} from "@/lib/board/geometry";
import { computeViewportFloodFill } from "@/lib/board/flood-fill";
import { ElementRenderer } from "./ElementRenderer";

export interface BoardBatchChange {
  upsert?: BoardElement[];
  removeIds?: string[];
}

interface WhiteboardCanvasProps {
  elements: BoardElement[];
  readOnly: boolean;
  currentUserId: string;
  awarenessPeers?: Array<{ clientId: number; state: AwarenessState }>;
  onStageReady?: (stage: Konva.Stage | null) => void;
  onUpsertElement: (element: BoardElement) => void;
  onUpdateElement: (id: string, updates: Partial<BoardElement>) => void;
  onApplyBatch: (change: BoardBatchChange) => void;
  onCursorMove?: (worldPos: { x: number; y: number } | null) => void;
  onPreviewChange?: (preview: EphemeralPreviewElement | null) => void;
}

interface TextEditorOverlay {
  openKey: number;
  id: string | null;
  worldX: number;
  worldY: number;
  width: number;
  value: string;
  fontSize: number;
  fontFamily: string;
  fontBold: boolean;
  fontItalic: boolean;
  align: "left" | "center" | "right";
  color: string;
}

function getTouchDistance(t1: Touch, t2: Touch) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function getTouchCenter(t1: Touch, t2: Touch) {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

const NOOP = () => {};

interface CommittedBoardLayerProps {
  layerRef: React.RefObject<Konva.Layer | null>;
  elements: BoardElement[];
  isSelectable: boolean;
  editingTextId: string | null;
  onSelect: (id: string, additive: boolean, isClick?: boolean) => void;
  onCommitTransform: (id: string, updates: Partial<BoardElement>) => void;
  onDoubleClickText: (id: string) => void;
  onFillElement?: (id: string) => void;
}

const CommittedBoardLayer = React.memo(function CommittedBoardLayer({
  layerRef,
  elements,
  isSelectable,
  editingTextId,
  onSelect,
  onCommitTransform,
  onDoubleClickText,
  onFillElement,
}: CommittedBoardLayerProps) {
  return (
    <Layer ref={layerRef} name="committed-layer">
      {elements.map((el) => (
        <ElementRenderer
          key={el.id}
          element={el}
          isSelectable={isSelectable}
          isHidden={editingTextId === el.id}
          onSelect={onSelect}
          onCommitTransform={onCommitTransform}
          onDoubleClickText={onDoubleClickText}
          onFillElement={onFillElement}
        />
      ))}
    </Layer>
  );
});

interface PresenceOverlayLayerProps {
  awarenessPeers: Array<{ clientId: number; state: AwarenessState }>;
  stageScale: number;
}

const PresenceOverlayLayer = React.memo(function PresenceOverlayLayer({
  awarenessPeers,
  stageScale,
}: PresenceOverlayLayerProps) {
  const invScale = 1 / Math.max(0.25, stageScale);
  return (
    <Layer name="presence-layer" listening={false}>
      {awarenessPeers.map(({ clientId, state }) => (
        <React.Fragment key={clientId}>
          {state.previewElement && (
            <ElementRenderer
              element={{
                ...state.previewElement,
                zIndex: 999999,
                updatedAt: state.lastActiveAt,
              } as BoardElement}
              isSelectable={false}
              isListening={false}
              onSelect={NOOP}
              onCommitTransform={NOOP}
            />
          )}
          {state.cursor && (
            <KonvaGroup
              x={state.cursor.x}
              y={state.cursor.y}
              scaleX={invScale}
              scaleY={invScale}
            >
              <Shape
                sceneFunc={(ctx, shape) => {
                  ctx.beginPath();
                  ctx.moveTo(0, 0);
                  ctx.lineTo(0, 17);
                  ctx.lineTo(4.5, 13);
                  ctx.lineTo(9, 20);
                  ctx.lineTo(11.5, 18.8);
                  ctx.lineTo(7.2, 12);
                  ctx.lineTo(13, 12);
                  ctx.closePath();
                  ctx.fillStrokeShape(shape);
                }}
                fill={state.user.color}
                stroke="#0B0F1A"
                strokeWidth={1.5}
              />
              <Rect
                x={14}
                y={12}
                width={Math.max(
                  64,
                  (state.user.username.length + state.activeTool.length + 3) * 6.8 + 18
                )}
                height={22}
                cornerRadius={11}
                fill={state.user.color}
                shadowColor="rgba(0,0,0,0.45)"
                shadowBlur={8}
              />
              <KonvaText
                x={21}
                y={17}
                text={`${state.user.username} · ${
                  state.activeTool === "pencil" || state.activeTool === "brush"
                    ? "✎"
                    : state.activeTool === "eraser"
                      ? "⌫"
                      : state.activeTool === "text"
                        ? "T"
                        : state.activeTool === "pan"
                          ? "✋"
                          : "◆"
                }`}
                fontSize={11}
                fontStyle="bold"
                fill="#041016"
              />
            </KonvaGroup>
          )}
        </React.Fragment>
      ))}
    </Layer>
  );
});

export function WhiteboardCanvas({
  elements,
  readOnly,
  currentUserId,
  awarenessPeers = [],
  onStageReady,
  onUpsertElement,
  onUpdateElement,
  onApplyBatch,
  onCursorMove,
  onPreviewChange,
}: WhiteboardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const committedLayerRef = useRef<Konva.Layer | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const textOpenSeqRef = useRef(0);
  const committedOpenKeyRef = useRef<number | null>(null);
  const elementsRef = useRef(elements);
  useEffect(() => {
    elementsRef.current = elements;
  }, [elements]);
  const viewportRafRef = useRef<number | null>(null);
  const pendingViewportRef = useRef<{ scale: number; pos: { x: number; y: number } } | null>(null);
  const pendingTextOpenRef = useRef<{
    worldX: number;
    worldY: number;
    existingId: string | null;
  } | null>(null);
  const [size, setSize] = useState({ width: 1200, height: 800 });

  const {
    activeTool,
    strokeColor,
    fillStyle,
    strokeWidth,
    brushOpacity,
    fontFamily,
    fontSize,
    fontBold,
    fontItalic,
    textAlign,
    selectedIds,
    stageScale,
    stagePos,
    showGrid,
    gridStyle,
    backgroundColor,
    selectedStickerSrc,
    eraserMode,
    eraserRadius,
    setActiveTool,
    setSelectedIds,
    setViewport,
  } = useWhiteboardStore();

  const [draftElement, setDraftElement] = useState<BoardElement | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [textEditor, setTextEditor] = useState<TextEditorOverlay | null>(null);

  const interactionRef = useRef<{
    mode: "idle" | "drawing" | "erasing" | "panning" | "marquee" | "pinching";
    startWorld: { x: number; y: number };
    lastClient: { x: number; y: number };
    draft: BoardElement | null;
    lastPinchDist: number;
    lastPinchCenter: { x: number; y: number } | null;
  }>({
    mode: "idle",
    startWorld: { x: 0, y: 0 },
    lastClient: { x: 0, y: 0 },
    draft: null,
    lastPinchDist: 0,
    lastPinchCenter: null,
  });

  // Track container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setSize({
        width: Math.max(300, el.clientWidth),
        height: Math.max(300, el.clientHeight),
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    onStageReady?.(stageRef.current);
    return () => onStageReady?.(null);
  }, [onStageReady]);

  // Spacebar temporary pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  // Sort elements deterministically by zIndex
  const { rasterElements, vectorElements } = useMemo(() => {
    const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex);
    return {
      rasterElements: sorted.filter((e) => e.type === "rasterFill"),
      vectorElements: sorted.filter((e) => e.type !== "rasterFill"),
    };
  }, [elements]);

  // Attach Konva.Transformer to selected nodes
  useEffect(() => {
    const tr = transformerRef.current;
    const layer = committedLayerRef.current;
    if (!tr || !layer) return;

    if (readOnly || activeTool !== "select" || selectedIds.length === 0) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }

    const selectedSet = new Set(selectedIds);
    const nodes = layer.find((node: Konva.Node) => selectedSet.has(node.id()));
    tr.nodes(nodes);
    tr.forceUpdate();
    tr.getLayer()?.batchDraw();
  }, [selectedIds, vectorElements, activeTool, readOnly]);

  const getWorldPointer = useCallback((): { x: number; y: number } | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    const scale = stage.scaleX() || 1;
    const pos = stage.position();
    return {
      x: (pointer.x - pos.x) / scale,
      y: (pointer.y - pos.y) / scale,
    };
  }, []);

  const scheduleViewport = useCallback(
    (scale: number, pos: { x: number; y: number }) => {
      pendingViewportRef.current = { scale, pos };
      if (viewportRafRef.current) return;
      viewportRafRef.current = window.requestAnimationFrame(() => {
        viewportRafRef.current = null;
        if (pendingViewportRef.current) {
          setViewport(pendingViewportRef.current.scale, pendingViewportRef.current.pos);
          pendingViewportRef.current = null;
        }
      });
    },
    [setViewport]
  );

  useEffect(() => {
    return () => {
      if (viewportRafRef.current) {
        window.cancelAnimationFrame(viewportRafRef.current);
        viewportRafRef.current = null;
      }
    };
  }, []);

  const handleSelectElement = useCallback(
    (id: string, additive: boolean, isClick = false) => {
      const currentElements = elementsRef.current;
      const currentSelectedIds = useWhiteboardStore.getState().selectedIds;
      const clicked = currentElements.find((e) => e.id === id);
      const groupMembers =
        clicked?.groupId
          ? currentElements
              .filter((e) => e.groupId === clicked.groupId)
              .map((e) => e.id)
          : [id];

      if (additive) {
        if (isClick) return;
        const next = new Set(currentSelectedIds);
        const allPresent = groupMembers.every((gid) => next.has(gid));
        if (allPresent) {
          groupMembers.forEach((gid) => next.delete(gid));
        } else {
          groupMembers.forEach((gid) => next.add(gid));
        }
        setSelectedIds(Array.from(next));
      } else {
        if (!isClick && currentSelectedIds.length > 1 && currentSelectedIds.includes(id)) {
          return;
        }
        setSelectedIds(groupMembers);
      }
    },
    [setSelectedIds]
  );

  const handleEraseAtPoint = useCallback(
    (wx: number, wy: number) => {
      if (readOnly) return;
      const upsert: BoardElement[] = [];
      const removeIds: string[] = [];

      for (const el of elements) {
        if (el.type === "stroke" && eraserMode === "segment") {
          const split = splitStrokeByEraser(el, wx, wy, eraserRadius, () => nanoid(12));
          if (split.changed) {
            if (split.replacements.length === 0) {
              removeIds.push(el.id);
            } else {
              upsert.push(...split.replacements);
            }
          }
        } else if (isPointInsideElement(el, wx, wy, eraserRadius)) {
          removeIds.push(el.id);
        }
      }

      if (upsert.length > 0 || removeIds.length > 0) {
        onApplyBatch({ upsert, removeIds });
      }
    },
    [elements, eraserMode, eraserRadius, onApplyBatch, readOnly]
  );

  const handleFillElement = useCallback(
    (id: string) => {
      if (readOnly) return;
      const target = elements.find((e) => e.id === id);
      if (!target) return;
      if (target.type === "shape") {
        onUpdateElement(id, { fill: fillStyle, updatedAt: Date.now() });
      } else if (target.type === "text" && fillStyle.type === "solid") {
        onUpdateElement(id, { fill: fillStyle.color, updatedAt: Date.now() });
      } else if (
        (target.type === "stroke" || target.type === "connector") &&
        fillStyle.type === "solid"
      ) {
        onUpdateElement(id, { stroke: fillStyle.color, updatedAt: Date.now() });
      }
    },
    [elements, fillStyle, onUpdateElement, readOnly]
  );

  const openTextEditorAt = useCallback(
    (worldX: number, worldY: number, existingId: string | null) => {
      if (readOnly) return;
      if (existingId) {
        const el = elements.find(
          (e): e is TextElement => e.id === existingId && e.type === "text"
        );
        if (el) {
          textOpenSeqRef.current += 1;
          setTextEditor({
            openKey: textOpenSeqRef.current,
            id: el.id,
            worldX: el.x,
            worldY: el.y,
            width: Math.max(180, el.width),
            value: el.text,
            fontSize: el.fontSize,
            fontFamily: el.fontFamily,
            fontBold: el.fontStyle.includes("bold"),
            fontItalic: el.fontStyle.includes("italic"),
            align: el.align,
            color: el.fill,
          });
          return;
        }
      }

      textOpenSeqRef.current += 1;
      setTextEditor({
        openKey: textOpenSeqRef.current,
        id: null,
        worldX,
        worldY,
        width: 240,
        value: "",
        fontSize,
        fontFamily,
        fontBold,
        fontItalic,
        align: textAlign,
        color: strokeColor,
      });
    },
    [elements, fontBold, fontFamily, fontItalic, fontSize, readOnly, strokeColor, textAlign]
  );

  const handleDoubleClickText = useCallback(
    (id: string) => {
      openTextEditorAt(0, 0, id);
    },
    [openTextEditorAt]
  );

  // Focus textarea cleanly after pointer-up completes so canvas click does not steal focus
  const activeTextOpenKey = textEditor?.openKey ?? null;
  useEffect(() => {
    if (activeTextOpenKey === null) return;
    const raf = window.requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      const len = ta.value.length;
      ta.setSelectionRange(len, len);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTextOpenKey]);

  const commitTextOverlay = useCallback(() => {
    if (!textEditor || committedOpenKeyRef.current === textEditor.openKey) return;
    committedOpenKeyRef.current = textEditor.openKey;
    const trimmed = textEditor.value.trim();
    const measuredWorldWidth = textareaRef.current
      ? Math.max(140, Math.round(textareaRef.current.offsetWidth / Math.max(0.15, stageScale)))
      : textEditor.width;

    const fontStyle: TextElement["fontStyle"] =
      textEditor.fontBold && textEditor.fontItalic
        ? "bold italic"
        : textEditor.fontBold
          ? "bold"
          : textEditor.fontItalic
            ? "italic"
            : "normal";

    if (textEditor.id) {
      if (trimmed.length === 0) {
        onApplyBatch({ removeIds: [textEditor.id] });
      } else {
        onUpdateElement(textEditor.id, {
          text: trimmed,
          width: measuredWorldWidth,
          fontSize: textEditor.fontSize,
          fontFamily: textEditor.fontFamily,
          fontStyle,
          align: textEditor.align,
          fill: textEditor.color,
          updatedAt: Date.now(),
        });
      }
    } else if (trimmed.length > 0) {
      const next = {
        ...createTextElement({
          id: nanoid(12),
          x: textEditor.worldX,
          y: textEditor.worldY,
          text: trimmed,
          fontSize: textEditor.fontSize,
          fontFamily: textEditor.fontFamily,
          fontStyle,
          align: textEditor.align,
          fill: textEditor.color,
          zIndex: getNextZIndex(elements),
          createdBy: currentUserId,
        }),
        width: measuredWorldWidth,
      };
      onUpsertElement(next);
    }
    setTextEditor(null);
  }, [
    currentUserId,
    elements,
    onApplyBatch,
    onUpdateElement,
    onUpsertElement,
    stageScale,
    textEditor,
  ]);

  const handlePointerDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const stage = stageRef.current;
    if (!stage) return;

    // Two-finger touch pinch detection
    if ("touches" in e.evt && e.evt.touches.length === 2) {
      const t1 = e.evt.touches[0]!;
      const t2 = e.evt.touches[1]!;
      interactionRef.current = {
        ...interactionRef.current,
        mode: "pinching",
        draft: null,
        lastPinchDist: getTouchDistance(t1, t2),
        lastPinchCenter: getTouchCenter(t1, t2),
      };
      setDraftElement(null);
      return;
    }

    const isMiddleClick = "button" in e.evt && e.evt.button === 1;
    if (activeTool === "pan" || spacePressed || isMiddleClick) {
      const client =
        "touches" in e.evt && e.evt.touches[0]
          ? { x: e.evt.touches[0].clientX, y: e.evt.touches[0].clientY }
          : {
              x: (e.evt as MouseEvent).clientX,
              y: (e.evt as MouseEvent).clientY,
            };
      interactionRef.current.mode = "panning";
      interactionRef.current.lastClient = client;
      return;
    }

    const world = getWorldPointer();
    if (!world) return;
    onCursorMove?.(world);

    if (activeTool === "select") {
      if (e.target === stage) {
        setSelectedIds([]);
        interactionRef.current.mode = "marquee";
        interactionRef.current.startWorld = world;
        setMarquee({ x: world.x, y: world.y, width: 0, height: 0 });
      }
      return;
    }

    if (readOnly) return;

    if (activeTool === "text") {
      if (textEditor) commitTextOverlay();
      const targetId = e.target !== stage ? e.target.id() : null;
      const clickedText = targetId
        ? elements.find((el) => el.id === targetId && el.type === "text")
        : null;
      pendingTextOpenRef.current = {
        worldX: world.x,
        worldY: world.y,
        existingId: clickedText ? clickedText.id : null,
      };
      return;
    }

    if (activeTool === "sticker") {
      const stickerEl = createMediaElement({
        id: nanoid(12),
        type: "sticker",
        src: selectedStickerSrc,
        x: world.x - 56,
        y: world.y - 56,
        width: 112,
        height: 112,
        zIndex: getNextZIndex(elements),
        createdBy: currentUserId,
      });
      onUpsertElement(stickerEl);
      setActiveTool("select");
      setSelectedIds([stickerEl.id]);
      return;
    }

    if (activeTool === "fill") {
      if (e.target === stage) {
        const fillColor =
          fillStyle.type === "solid"
            ? fillStyle.color
            : fillStyle.type === "gradient"
              ? fillStyle.from
              : strokeColor;
        const patch = computeViewportFloodFill({
          stage,
          worldX: world.x,
          worldY: world.y,
          fillColor,
        });
        if (patch) {
          onUpsertElement({
            id: nanoid(12),
            type: "rasterFill",
            src: patch.src,
            x: patch.x,
            y: patch.y,
            width: patch.width,
            height: patch.height,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            zIndex: getNextZIndex(rasterElements) - 1000,
            groupId: null,
            createdBy: currentUserId,
            updatedAt: Date.now(),
          });
        }
      }
      return;
    }

    if (activeTool === "eraser") {
      interactionRef.current.mode = "erasing";
      handleEraseAtPoint(world.x, world.y);
      return;
    }

    // Drawing tools: pencil, brush, line, arrow, rect, roundedRect, circle, ellipse, triangle, polygon
    const id = nanoid(12);
    const zIndex = getNextZIndex(elements);
    let draft: BoardElement | null = null;

    if (activeTool === "pencil" || activeTool === "brush") {
      draft = createStrokeElement({
        id,
        variant: activeTool,
        points: [world.x, world.y, world.x + 0.1, world.y + 0.1],
        stroke: strokeColor,
        strokeWidth: activeTool === "brush" ? Math.max(8, strokeWidth * 2) : strokeWidth,
        opacity: activeTool === "brush" ? brushOpacity : 1,
        zIndex,
        createdBy: currentUserId,
      });
    } else if (activeTool === "line" || activeTool === "arrow") {
      draft = createConnectorElement({
        id,
        connectorKind: activeTool,
        points: [world.x, world.y, world.x, world.y],
        stroke: strokeColor,
        strokeWidth,
        zIndex,
        createdBy: currentUserId,
      });
    } else if (
      activeTool === "rect" ||
      activeTool === "roundedRect" ||
      activeTool === "circle" ||
      activeTool === "ellipse" ||
      activeTool === "triangle" ||
      activeTool === "polygon"
    ) {
      draft = createShapeElement({
        id,
        shapeKind: activeTool,
        x: world.x,
        y: world.y,
        width: 2,
        height: 2,
        stroke: strokeColor,
        strokeWidth,
        fill: fillStyle,
        zIndex,
        createdBy: currentUserId,
      });
    }

    if (draft) {
      interactionRef.current.mode = "drawing";
      interactionRef.current.startWorld = world;
      interactionRef.current.draft = draft;
      setDraftElement(draft);
      onPreviewChange?.(draft);
    }
  };

  const handlePointerMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const stage = stageRef.current;
    if (!stage) return;

    if ("touches" in e.evt && e.evt.touches.length === 2) {
      e.evt.preventDefault();
      const t1 = e.evt.touches[0]!;
      const t2 = e.evt.touches[1]!;
      const dist = getTouchDistance(t1, t2);
      const center = getTouchCenter(t1, t2);
      const prevCenter = interactionRef.current.lastPinchCenter;
      const prevDist = interactionRef.current.lastPinchDist;

      if (prevCenter && prevDist > 0) {
        const rect = stage.container().getBoundingClientRect();
        const localCenter = { x: center.x - rect.left, y: center.y - rect.top };
        const scaleBy = dist / prevDist;
        const oldScale = stageScale;
        const nextScale = Math.max(0.15, Math.min(4, oldScale * scaleBy));

        const mousePointTo = {
          x: (localCenter.x - stagePos.x) / oldScale,
          y: (localCenter.y - stagePos.y) / oldScale,
        };

        const dx = center.x - prevCenter.x;
        const dy = center.y - prevCenter.y;

        setViewport(nextScale, {
          x: localCenter.x - mousePointTo.x * nextScale + dx,
          y: localCenter.y - mousePointTo.y * nextScale + dy,
        });
      }

      interactionRef.current.lastPinchDist = dist;
      interactionRef.current.lastPinchCenter = center;
      return;
    }

    const world = getWorldPointer();
    if (world) {
      onCursorMove?.(world);
    }

    const state = interactionRef.current;
    if (state.mode === "panning") {
      const client =
        "touches" in e.evt && e.evt.touches[0]
          ? { x: e.evt.touches[0].clientX, y: e.evt.touches[0].clientY }
          : {
              x: (e.evt as MouseEvent).clientX,
              y: (e.evt as MouseEvent).clientY,
            };
      const dx = client.x - state.lastClient.x;
      const dy = client.y - state.lastClient.y;
      state.lastClient = client;
      scheduleViewport(stageScale, { x: stagePos.x + dx, y: stagePos.y + dy });
      return;
    }

    if (!world) return;

    if (state.mode === "marquee") {
      const sx = state.startWorld.x;
      const sy = state.startWorld.y;
      setMarquee({
        x: Math.min(sx, world.x),
        y: Math.min(sy, world.y),
        width: Math.abs(world.x - sx),
        height: Math.abs(world.y - sy),
      });
      return;
    }

    if (state.mode === "erasing") {
      handleEraseAtPoint(world.x, world.y);
      return;
    }

    if (state.mode === "drawing" && state.draft) {
      const current = state.draft;
      let updated: BoardElement = current;

      if (current.type === "stroke") {
        const lastX = current.points[current.points.length - 2]!;
        const lastY = current.points[current.points.length - 1]!;
        if (Math.hypot(world.x - lastX, world.y - lastY) < 1.5) return;
        updated = {
          ...current,
          points: [...current.points, world.x, world.y],
        };
      } else if (current.type === "connector") {
        updated = {
          ...current,
          points: [
            state.startWorld.x,
            state.startWorld.y,
            world.x,
            world.y,
          ],
        };
      } else if (current.type === "shape") {
        const sx = state.startWorld.x;
        const sy = state.startWorld.y;
        updated = {
          ...current,
          x: Math.min(sx, world.x),
          y: Math.min(sy, world.y),
          width: Math.max(4, Math.abs(world.x - sx)),
          height: Math.max(4, Math.abs(world.y - sy)),
        };
      }

      state.draft = updated;
      setDraftElement(updated);
      onPreviewChange?.(updated);
    }
  };

  const handlePointerUp = () => {
    const state = interactionRef.current;

    if (pendingTextOpenRef.current) {
      const pending = pendingTextOpenRef.current;
      pendingTextOpenRef.current = null;
      openTextEditorAt(pending.worldX, pending.worldY, pending.existingId);
      state.mode = "idle";
      return;
    }

    if (state.mode === "marquee" && marquee) {
      const hitIds = vectorElements
        .filter((el) => {
          const b = getElementBounds(el);
          return (
            b.maxX >= marquee.x &&
            b.minX <= marquee.x + marquee.width &&
            b.maxY >= marquee.y &&
            b.minY <= marquee.y + marquee.height
          );
        })
        .map((e) => e.id);
      setSelectedIds(hitIds);
      setMarquee(null);
    }

    if (state.mode === "drawing" && state.draft) {
      let finalEl = state.draft;
      if (finalEl.type === "stroke") {
        finalEl = {
          ...finalEl,
          points: simplifyFlatPoints(finalEl.points, 1.1),
          updatedAt: Date.now(),
        };
      } else if (finalEl.type === "shape") {
        // Ensure quick click creates a clean visible default shape
        if (finalEl.width < 12 && finalEl.height < 12) {
          finalEl = { ...finalEl, width: 120, height: 90, updatedAt: Date.now() };
        }
      } else if (finalEl.type === "connector") {
        const len = Math.hypot(
          finalEl.points[2]! - finalEl.points[0]!,
          finalEl.points[3]! - finalEl.points[1]!
        );
        if (len < 6) {
          finalEl = {
            ...finalEl,
            points: [
              finalEl.points[0]!,
              finalEl.points[1]!,
              finalEl.points[0]! + 120,
              finalEl.points[1]!,
            ],
          };
        }
      }
      onUpsertElement(finalEl);
      onPreviewChange?.(null);
    }

    state.mode = "idle";
    state.draft = null;
    state.lastPinchCenter = null;
    setDraftElement(null);
  };

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    if (e.evt.ctrlKey || e.evt.metaKey || Math.abs(e.evt.deltaY) > 0) {
      const scaleBy = 1.07;
      const oldScale = stageScale;
      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const nextScale = Math.max(
        0.15,
        Math.min(4, direction > 0 ? oldScale * scaleBy : oldScale / scaleBy)
      );
      const mousePointTo = {
        x: (pointer.x - stagePos.x) / oldScale,
        y: (pointer.y - stagePos.y) / oldScale,
      };
      scheduleViewport(nextScale, {
        x: pointer.x - mousePointTo.x * nextScale,
        y: pointer.y - mousePointTo.y * nextScale,
      });
    }
  };

  const cursorClass = useMemo(() => {
    if (spacePressed || activeTool === "pan") return "cursor-grab active:cursor-grabbing";
    if (activeTool === "select") return "cursor-default";
    if (activeTool === "text") return "cursor-text";
    return "cursor-crosshair";
  }, [activeTool, spacePressed]);

  const activeCursorNames = awarenessPeers
    .filter((p) => p.state.cursor !== null)
    .map((p) => p.state.user.username)
    .join(",");

  const gridStep = Math.max(8, 32 * stageScale);
  const isLightSurface = backgroundColor.toLowerCase() === "#f8fafc";
  const gridColor = isLightSurface
    ? "rgba(15, 23, 42, 0.14)"
    : "rgba(148, 163, 184, 0.18)";
  const gridStyleProps: React.CSSProperties = showGrid
    ? gridStyle === "dots"
      ? {
          backgroundColor,
          backgroundImage: `radial-gradient(${gridColor} 1.25px, transparent 1.25px)`,
          backgroundSize: `${gridStep}px ${gridStep}px`,
          backgroundPosition: `${stagePos.x}px ${stagePos.y}px`,
        }
      : {
          backgroundColor,
          backgroundImage: `linear-gradient(to right, ${gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridColor} 1px, transparent 1px)`,
          backgroundSize: `${gridStep}px ${gridStep}px`,
          backgroundPosition: `${stagePos.x}px ${stagePos.y}px`,
        }
    : { backgroundColor };

  return (
    <div
      ref={containerRef}
      data-testid="whiteboard-stage-container"
      data-active-cursors={activeCursorNames}
      className={`relative h-full w-full overflow-hidden select-none touch-none ${cursorClass}`}
      style={gridStyleProps}
      onMouseLeave={() => onCursorMove?.(null)}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        scaleX={stageScale}
        scaleY={stageScale}
        x={stagePos.x}
        y={stagePos.y}
        onMouseDown={handlePointerDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onTouchStart={handlePointerDown}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
        onWheel={handleWheel}
      >
        {/* 1. Isolated Raster Layer for Flood Fill Patches */}
        {rasterElements.length > 0 && (
          <Layer name="raster-layer" listening={false}>
            {rasterElements.map((el) => (
              <ElementRenderer
                key={el.id}
                element={el}
                isSelectable={false}
                isListening={false}
                onSelect={NOOP}
                onCommitTransform={NOOP}
              />
            ))}
          </Layer>
        )}

        {/* 2. Memoized Committed Vector, Text, Sticker, Image, GIF Layer */}
        <CommittedBoardLayer
          layerRef={committedLayerRef}
          elements={vectorElements}
          isSelectable={!readOnly && activeTool === "select"}
          editingTextId={textEditor?.id ?? null}
          onSelect={handleSelectElement}
          onCommitTransform={onUpdateElement}
          onDoubleClickText={handleDoubleClickText}
          onFillElement={activeTool === "fill" ? handleFillElement : undefined}
        />

        {/* 3. Interactive Layer (Active Drawing Draft, Marquee, Transformer) */}
        <Layer name="interactive-layer">
          {draftElement && (
            <ElementRenderer
              element={draftElement}
              isSelectable={false}
              isListening={false}
              onSelect={NOOP}
              onCommitTransform={NOOP}
            />
          )}

          {marquee && (
            <Rect
              x={marquee.x}
              y={marquee.y}
              width={marquee.width}
              height={marquee.height}
              fill="rgba(6, 182, 212, 0.12)"
              stroke="#06B6D4"
              strokeWidth={1.5 / stageScale}
              dash={[6 / stageScale, 4 / stageScale]}
            />
          )}

          <Transformer
            ref={transformerRef}
            borderStroke="#06B6D4"
            borderStrokeWidth={1.5}
            padding={5}
            ignoreStroke={true}
            keepRatio={false}
            flipEnabled={false}
            shouldOverdrawWholeArea={true}
            anchorFill="#0B0F1A"
            anchorStroke="#06B6D4"
            anchorSize={10}
            anchorCornerRadius={3}
            rotateAnchorOffset={26}
            onDblClick={() => {
              if (selectedIds.length === 1) {
                handleDoubleClickText(selectedIds[0]!);
              }
            }}
            onDblTap={() => {
              if (selectedIds.length === 1) {
                handleDoubleClickText(selectedIds[0]!);
              }
            }}
            boundBoxFunc={(oldBox, newBox) => {
              if (Math.abs(newBox.width) < 8 || Math.abs(newBox.height) < 8) {
                return oldBox;
              }
              return newBox;
            }}
          />
        </Layer>

        {/* 4. Memoized Remote Presence Layer (Live Preview Strokes & Player Cursors) */}
        <PresenceOverlayLayer
          awarenessPeers={awarenessPeers}
          stageScale={stageScale}
        />
      </Stage>

      {/* Inline Floating Text Editor Overlay */}
      {textEditor && (
        <div
          style={{
            position: "absolute",
            left: stagePos.x + textEditor.worldX * stageScale,
            top: stagePos.y + textEditor.worldY * stageScale,
          }}
          className="z-30 flex flex-col items-start gap-1"
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <textarea
            ref={textareaRef}
            key={textEditor.openKey}
            value={textEditor.value}
            placeholder="Type text..."
            rows={Math.max(1, textEditor.value.split("\n").length)}
            onChange={(e) =>
              setTextEditor((prev) =>
                prev ? { ...prev, value: e.target.value } : null
              )
            }
            onBlur={commitTextOverlay}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                commitTextOverlay();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setTextEditor(null);
              }
            }}
            style={{
              width: Math.max(180, textEditor.width * stageScale),
              minWidth: 160,
              minHeight: Math.max(40, textEditor.fontSize * stageScale * 1.5),
              fontSize: textEditor.fontSize * stageScale,
              lineHeight: 1.25,
              fontFamily: textEditor.fontFamily,
              fontWeight: textEditor.fontBold ? 700 : 400,
              fontStyle: textEditor.fontItalic ? "italic" : "normal",
              textAlign: textEditor.align,
              color: textEditor.color,
            }}
            className="resize rounded-xl border border-cyan-400/80 bg-slate-950/90 px-2.5 py-1.5 shadow-xl backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
          />
          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/95 px-2 py-1 text-[10px] text-slate-300 shadow-lg">
            <span>Enter save · Shift+Enter newline · Esc cancel</span>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                commitTextOverlay();
              }}
              className="rounded bg-cyan-500 px-1.5 py-0.5 font-semibold text-slate-950 hover:brightness-110 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function fitViewportToElements(
  elements: BoardElement[],
  viewportWidth: number,
  viewportHeight: number
): { scale: number; pos: { x: number; y: number } } {
  const bounds = computeBoardBounds(elements);
  if (!bounds) {
    return { scale: 1, pos: { x: 0, y: 0 } };
  }
  const padding = 80;
  const availW = Math.max(200, viewportWidth - padding * 2);
  const availH = Math.max(200, viewportHeight - padding * 2);
  const scale = Math.max(
    0.2,
    Math.min(2, Math.min(availW / bounds.width, availH / bounds.height))
  );
  const pos = {
    x: viewportWidth / 2 - (bounds.minX + bounds.width / 2) * scale,
    y: viewportHeight / 2 - (bounds.minY + bounds.height / 2) * scale,
  };
  return { scale, pos };
}
