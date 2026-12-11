"use client";

import React, { useEffect, useState } from "react";
import type Konva from "konva";
import {
  Arrow,
  Circle,
  Ellipse,
  Image as KonvaImage,
  Line,
  Rect,
  RegularPolygon,
  Text,
} from "react-konva";
import {
  isSafeMediaUrl,
  type BoardElement,
  type FillStyle,
  type MediaElement,
  type RasterPatchElement,
} from "@drawspace/shared";

const loadedImageCache = new Map<string, HTMLImageElement>();

function useCanvasImage(src: string): HTMLImageElement | null {
  const safe = isSafeMediaUrl(src);
  const cached = safe ? (loadedImageCache.get(src) ?? null) : null;
  const [loaded, setLoaded] = useState<{ src: string; img: HTMLImageElement } | null>(
    null
  );

  useEffect(() => {
    if (!safe || loadedImageCache.has(src)) return;

    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      loadedImageCache.set(src, img);
      if (!cancelled) setLoaded({ src, img });
    };
    img.onerror = () => {
      // Retry without crossOrigin for remote GIFs/images lacking CORS headers
      const fallbackImg = new window.Image();
      fallbackImg.onload = () => {
        loadedImageCache.set(src, fallbackImg);
        if (!cancelled) setLoaded({ src, img: fallbackImg });
      };
      fallbackImg.src = src;
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, safe]);

  if (!safe) return null;
  if (cached) return cached;
  if (loaded?.src === src) return loaded.img;
  return null;
}

function getKonvaFillProps(fill: FillStyle, width: number, height: number) {
  if (fill.type === "transparent") {
    return {
      fill: "transparent",
      fillLinearGradientStartPoint: undefined,
      fillLinearGradientEndPoint: undefined,
      fillLinearGradientColorStops: undefined,
    };
  }
  if (fill.type === "solid") {
    return {
      fill: fill.color,
      fillLinearGradientStartPoint: undefined,
      fillLinearGradientEndPoint: undefined,
      fillLinearGradientColorStops: undefined,
    };
  }
  const rad = ((fill.angle % 360) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const dx = (Math.cos(rad) * width) / 2;
  const dy = (Math.sin(rad) * height) / 2;

  return {
    fill: undefined,
    fillLinearGradientStartPoint: { x: cx - dx, y: cy - dy },
    fillLinearGradientEndPoint: { x: cx + dx, y: cy + dy },
    fillLinearGradientColorStops: [0, fill.from, 1, fill.to],
  };
}

interface MediaNodeProps {
  element: MediaElement | RasterPatchElement;
  draggable: boolean;
  listening: boolean;
  onPressSelect: (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;
  onClickSelect: (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onTransformEnd: (e: Konva.KonvaEventObject<Event>) => void;
}

const MediaNode = React.memo(function MediaNode({
  element,
  draggable,
  listening,
  onPressSelect,
  onClickSelect,
  onDragEnd,
  onTransformEnd,
}: MediaNodeProps) {
  const img = useCanvasImage(element.src);

  return (
    <KonvaImage
      id={element.id}
      name="board-element"
      image={img ?? undefined}
      x={element.x}
      y={element.y}
      width={element.width}
      height={element.height}
      rotation={element.rotation}
      scaleX={element.scaleX}
      scaleY={element.scaleY}
      opacity={element.opacity}
      draggable={draggable}
      listening={listening}
      hitFunc={(ctx, shape) => {
        ctx.beginPath();
        ctx.rect(0, 0, shape.width(), shape.height());
        ctx.closePath();
        ctx.fillStrokeShape(shape);
      }}
      onMouseDown={onPressSelect}
      onTouchStart={onPressSelect}
      onClick={onClickSelect}
      onTap={onClickSelect}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
    />
  );
});

interface ElementRendererProps {
  element: BoardElement;
  isSelectable: boolean;
  isListening?: boolean;
  isHidden?: boolean;
  onSelect: (id: string, additive: boolean, isClick?: boolean) => void;
  onCommitTransform: (id: string, updates: Partial<BoardElement>) => void;
  onDoubleClickText?: (id: string) => void;
  onFillElement?: (id: string) => void;
}

export const ElementRenderer = React.memo(function ElementRenderer({
  element,
  isSelectable,
  isListening = true,
  isHidden = false,
  onSelect,
  onCommitTransform,
  onDoubleClickText,
  onFillElement,
}: ElementRendererProps) {
  const handlePressSelect = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (onFillElement) {
      e.cancelBubble = true;
      onFillElement(element.id);
      return;
    }
    if (!isSelectable) return;
    e.cancelBubble = true;
    const additive = "shiftKey" in e.evt ? Boolean(e.evt.shiftKey) : false;
    onSelect(element.id, additive, false);
  };

  const handleClickSelect = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!isSelectable) return;
    e.cancelBubble = true;
    const additive = "shiftKey" in e.evt ? Boolean(e.evt.shiftKey) : false;
    onSelect(element.id, additive, true);
  };

  const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    onCommitTransform(element.id, {
      x: e.target.x(),
      y: e.target.y(),
      updatedAt: Date.now(),
    });
  };

  const handleTransformEnd = (e: Konva.KonvaEventObject<Event>) => {
    const node = e.target;
    onCommitTransform(element.id, {
      x: node.x(),
      y: node.y(),
      rotation: node.rotation(),
      scaleX: node.scaleX(),
      scaleY: node.scaleY(),
      updatedAt: Date.now(),
    });
  };

  if (element.type === "stroke") {
    return (
      <Line
        id={element.id}
        name="board-element"
        x={element.x}
        y={element.y}
        points={element.points}
        stroke={element.stroke}
        strokeWidth={element.strokeWidth}
        tension={element.tension}
        lineCap="round"
        lineJoin="round"
        opacity={element.opacity}
        rotation={element.rotation}
        scaleX={element.scaleX}
        scaleY={element.scaleY}
        hitStrokeWidth={Math.max(14, element.strokeWidth + 8)}
        draggable={isSelectable}
        listening={isListening}
        onMouseDown={handlePressSelect}
        onTouchStart={handlePressSelect}
        onClick={handleClickSelect}
        onTap={handleClickSelect}
        onDragEnd={handleDragEnd}
        onTransformEnd={handleTransformEnd}
      />
    );
  }

  if (element.type === "connector") {
    if (element.connectorKind === "arrow") {
      return (
        <Arrow
          id={element.id}
          name="board-element"
          x={element.x}
          y={element.y}
          points={element.points}
          stroke={element.stroke}
          fill={element.stroke}
          strokeWidth={element.strokeWidth}
          pointerLength={Math.max(10, element.strokeWidth * 3)}
          pointerWidth={Math.max(10, element.strokeWidth * 2.8)}
          lineCap="round"
          lineJoin="round"
          opacity={element.opacity}
          rotation={element.rotation}
          scaleX={element.scaleX}
          scaleY={element.scaleY}
          hitStrokeWidth={18}
          draggable={isSelectable}
          listening={isListening}
          onMouseDown={handlePressSelect}
          onTouchStart={handlePressSelect}
          onClick={handleClickSelect}
          onTap={handleClickSelect}
          onDragEnd={handleDragEnd}
          onTransformEnd={handleTransformEnd}
        />
      );
    }

    return (
      <Line
        id={element.id}
        name="board-element"
        x={element.x}
        y={element.y}
        points={element.points}
        stroke={element.stroke}
        strokeWidth={element.strokeWidth}
        lineCap="round"
        opacity={element.opacity}
        rotation={element.rotation}
        scaleX={element.scaleX}
        scaleY={element.scaleY}
        hitStrokeWidth={18}
        draggable={isSelectable}
        listening={isListening}
        onMouseDown={handlePressSelect}
        onTouchStart={handlePressSelect}
        onClick={handleClickSelect}
        onTap={handleClickSelect}
        onDragEnd={handleDragEnd}
        onTransformEnd={handleTransformEnd}
      />
    );
  }

  if (element.type === "shape") {
    const fillProps = getKonvaFillProps(element.fill, element.width, element.height);
    const hitStroke = Math.max(16, element.strokeWidth + 10);

    if (element.shapeKind === "rect" || element.shapeKind === "roundedRect") {
      return (
        <Rect
          id={element.id}
          name="board-element"
          x={element.x}
          y={element.y}
          width={element.width}
          height={element.height}
          cornerRadius={element.shapeKind === "roundedRect" ? element.cornerRadius ?? 18 : 0}
          stroke={element.stroke}
          strokeWidth={element.strokeWidth}
          hitStrokeWidth={hitStroke}
          {...fillProps}
          opacity={element.opacity}
          rotation={element.rotation}
          scaleX={element.scaleX}
          scaleY={element.scaleY}
          draggable={isSelectable}
          listening={isListening}
          onMouseDown={handlePressSelect}
          onTouchStart={handlePressSelect}
          onClick={handleClickSelect}
          onTap={handleClickSelect}
          onDragEnd={handleDragEnd}
          onTransformEnd={handleTransformEnd}
        />
      );
    }

    if (element.shapeKind === "circle") {
      const r = Math.max(8, Math.min(element.width, element.height) / 2);
      return (
        <Circle
          id={element.id}
          name="board-element"
          x={element.x + r}
          y={element.y + r}
          radius={r}
          stroke={element.stroke}
          strokeWidth={element.strokeWidth}
          hitStrokeWidth={hitStroke}
          {...fillProps}
          opacity={element.opacity}
          rotation={element.rotation}
          scaleX={element.scaleX}
          scaleY={element.scaleY}
          draggable={isSelectable}
          listening={isListening}
          onMouseDown={handlePressSelect}
          onTouchStart={handlePressSelect}
          onClick={handleClickSelect}
          onTap={handleClickSelect}
          onDragEnd={(e) => {
            onCommitTransform(element.id, {
              x: e.target.x() - r,
              y: e.target.y() - r,
              updatedAt: Date.now(),
            });
          }}
          onTransformEnd={(e) => {
            const node = e.target;
            onCommitTransform(element.id, {
              x: node.x() - r,
              y: node.y() - r,
              rotation: node.rotation(),
              scaleX: node.scaleX(),
              scaleY: node.scaleY(),
              updatedAt: Date.now(),
            });
          }}
        />
      );
    }

    if (element.shapeKind === "ellipse") {
      const rx = Math.max(8, element.width / 2);
      const ry = Math.max(8, element.height / 2);
      return (
        <Ellipse
          id={element.id}
          name="board-element"
          x={element.x + rx}
          y={element.y + ry}
          radiusX={rx}
          radiusY={ry}
          stroke={element.stroke}
          strokeWidth={element.strokeWidth}
          hitStrokeWidth={hitStroke}
          {...fillProps}
          opacity={element.opacity}
          rotation={element.rotation}
          scaleX={element.scaleX}
          scaleY={element.scaleY}
          draggable={isSelectable}
          listening={isListening}
          onMouseDown={handlePressSelect}
          onTouchStart={handlePressSelect}
          onClick={handleClickSelect}
          onTap={handleClickSelect}
          onDragEnd={(e) => {
            onCommitTransform(element.id, {
              x: e.target.x() - rx,
              y: e.target.y() - ry,
              updatedAt: Date.now(),
            });
          }}
          onTransformEnd={(e) => {
            const node = e.target;
            onCommitTransform(element.id, {
              x: node.x() - rx,
              y: node.y() - ry,
              rotation: node.rotation(),
              scaleX: node.scaleX(),
              scaleY: node.scaleY(),
              updatedAt: Date.now(),
            });
          }}
        />
      );
    }

    const r = Math.max(12, Math.min(element.width, element.height) / 2);
    const sides = element.shapeKind === "triangle" ? 3 : element.sides ?? 6;
    return (
      <RegularPolygon
        id={element.id}
        name="board-element"
        x={element.x + r}
        y={element.y + r}
        sides={sides}
        radius={r}
        stroke={element.stroke}
        strokeWidth={element.strokeWidth}
        hitStrokeWidth={hitStroke}
        {...fillProps}
        opacity={element.opacity}
        rotation={element.rotation}
        scaleX={element.scaleX}
        scaleY={element.scaleY}
        draggable={isSelectable}
        listening={isListening}
        onMouseDown={handlePressSelect}
        onTouchStart={handlePressSelect}
        onClick={handleClickSelect}
        onTap={handleClickSelect}
        onDragEnd={(e) => {
          onCommitTransform(element.id, {
            x: e.target.x() - r,
            y: e.target.y() - r,
            updatedAt: Date.now(),
          });
        }}
        onTransformEnd={(e) => {
          const node = e.target;
          onCommitTransform(element.id, {
            x: node.x() - r,
            y: node.y() - r,
            rotation: node.rotation(),
            scaleX: node.scaleX(),
            scaleY: node.scaleY(),
            updatedAt: Date.now(),
          });
        }}
      />
    );
  }

  if (element.type === "text") {
    return (
      <Text
        id={element.id}
        name="board-element"
        visible={!isHidden}
        x={element.x}
        y={element.y}
        width={element.width}
        text={element.text}
        fontSize={element.fontSize}
        fontFamily={element.fontFamily}
        fontStyle={element.fontStyle}
        align={element.align}
        fill={element.fill}
        opacity={element.opacity}
        rotation={element.rotation}
        scaleX={element.scaleX}
        scaleY={element.scaleY}
        draggable={isSelectable}
        listening={isListening}
        onMouseDown={handlePressSelect}
        onTouchStart={handlePressSelect}
        onClick={handleClickSelect}
        onTap={handleClickSelect}
        onDblClick={(e) => {
          e.cancelBubble = true;
          onDoubleClickText?.(element.id);
        }}
        onDblTap={(e) => {
          e.cancelBubble = true;
          onDoubleClickText?.(element.id);
        }}
        onDragEnd={handleDragEnd}
        onTransformEnd={handleTransformEnd}
      />
    );
  }

  if (
    element.type === "image" ||
    element.type === "sticker" ||
    element.type === "gif" ||
    element.type === "rasterFill"
  ) {
    return (
      <MediaNode
        element={element}
        draggable={isSelectable && element.type !== "rasterFill"}
        listening={isListening}
        onPressSelect={handlePressSelect}
        onClickSelect={handleClickSelect}
        onDragEnd={handleDragEnd}
        onTransformEnd={handleTransformEnd}
      />
    );
  }

  return null;
});
