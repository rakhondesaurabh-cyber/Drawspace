import type {
  BoardElement,
  ConnectorElement,
  FillStyle,
  MediaElement,
  ShapeElement,
  StrokeElement,
  TextElement,
} from "@drawspace/shared";

export function getNextZIndex(elements: BoardElement[]): number {
  if (elements.length === 0) return 1;
  let max = 0;
  for (const el of elements) {
    if (el.zIndex > max) max = el.zIndex;
  }
  return max + 1;
}

export function simplifyFlatPoints(points: number[], tolerance = 1.2): number[] {
  if (points.length <= 6) return points;

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < points.length; i += 2) {
    pts.push({ x: points[i]!, y: points[i + 1]! });
  }

  const sqTolerance = tolerance * tolerance;

  function getSqSegDist(
    p: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number }
  ) {
    let x = p1.x;
    let y = p1.y;
    let dx = p2.x - x;
    let dy = p2.y - y;

    if (dx !== 0 || dy !== 0) {
      const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = p2.x;
        y = p2.y;
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }

    dx = p.x - x;
    dy = p.y - y;
    return dx * dx + dy * dy;
  }

  function simplifyDPStep(
    input: Array<{ x: number; y: number }>,
    first: number,
    last: number,
    out: Array<{ x: number; y: number }>
  ) {
    let maxSqDist = sqTolerance;
    let index = -1;

    for (let i = first + 1; i < last; i += 1) {
      const sqDist = getSqSegDist(input[i]!, input[first]!, input[last]!);
      if (sqDist > maxSqDist) {
        index = i;
        maxSqDist = sqDist;
      }
    }

    if (maxSqDist > sqTolerance && index !== -1) {
      if (index - first > 1) simplifyDPStep(input, first, index, out);
      out.push(input[index]!);
      if (last - index > 1) simplifyDPStep(input, index, last, out);
    }
  }

  const result = [pts[0]!];
  simplifyDPStep(pts, 0, pts.length - 1, result);
  result.push(pts[pts.length - 1]!);

  const flat: number[] = [];
  for (const pt of result) {
    flat.push(Math.round(pt.x * 10) / 10, Math.round(pt.y * 10) / 10);
  }
  return flat;
}

/**
 * Splits a freehand stroke into remaining sub-strokes where points fall outside eraser radius.
 * Supports erasing segments of a stroke cleanly with undo/redo!
 */
export function splitStrokeByEraser(
  stroke: StrokeElement,
  eraserX: number,
  eraserY: number,
  radius: number,
  createId: () => string
): { changed: boolean; replacements: StrokeElement[] } {
  const effectiveRadius = radius + stroke.strokeWidth * 0.5;
  const rSq = effectiveRadius * effectiveRadius;

  const chunks: number[][] = [];
  let current: number[] = [];
  let hitAny = false;

  for (let i = 0; i < stroke.points.length; i += 2) {
    const px = stroke.x + stroke.points[i]! * stroke.scaleX;
    const py = stroke.y + stroke.points[i + 1]! * stroke.scaleY;
    const dx = px - eraserX;
    const dy = py - eraserY;

    if (dx * dx + dy * dy <= rSq) {
      hitAny = true;
      if (current.length >= 4) {
        chunks.push(current);
      }
      current = [];
    } else {
      current.push(stroke.points[i]!, stroke.points[i + 1]!);
    }
  }

  if (current.length >= 4) {
    chunks.push(current);
  }

  if (!hitAny) {
    return { changed: false, replacements: [stroke] };
  }

  const replacements: StrokeElement[] = chunks.map((pts, index) => ({
    ...stroke,
    id: index === 0 ? stroke.id : createId(),
    points: pts,
    updatedAt: Date.now(),
  }));

  return { changed: true, replacements };
}

export function pointNearSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  threshold: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return (px - x1) ** 2 + (py - y1) ** 2 <= threshold ** 2;
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2 <= threshold ** 2;
}

export function isPointInsideElement(
  el: BoardElement,
  x: number,
  y: number,
  tolerance = 12
): boolean {
  if (el.type === "stroke") {
    for (let i = 0; i < el.points.length - 2; i += 2) {
      const x1 = el.x + el.points[i]! * el.scaleX;
      const y1 = el.y + el.points[i + 1]! * el.scaleY;
      const x2 = el.x + el.points[i + 2]! * el.scaleX;
      const y2 = el.y + el.points[i + 3]! * el.scaleY;
      if (pointNearSegment(x, y, x1, y1, x2, y2, tolerance + el.strokeWidth / 2)) {
        return true;
      }
    }
    return false;
  }

  if (el.type === "connector") {
    const x1 = el.x + el.points[0]! * el.scaleX;
    const y1 = el.y + el.points[1]! * el.scaleY;
    const x2 = el.x + el.points[2]! * el.scaleX;
    const y2 = el.y + el.points[3]! * el.scaleY;
    return pointNearSegment(x, y, x1, y1, x2, y2, tolerance + el.strokeWidth / 2);
  }

  const w =
    el.type === "text"
      ? el.width * el.scaleX
      : el.width * el.scaleX;
  const h =
    el.type === "text"
      ? Math.max(el.fontSize * 1.4, 32) * el.scaleY
      : el.height * el.scaleY;

  return (
    x >= el.x - tolerance &&
    x <= el.x + w + tolerance &&
    y >= el.y - tolerance &&
    y <= el.y + h + tolerance
  );
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function getElementBounds(el: BoardElement): BoundingBox {
  if (el.type === "stroke" || el.type === "connector") {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < el.points.length; i += 2) {
      const px = el.x + el.points[i]! * el.scaleX;
      const py = el.y + el.points[i + 1]! * el.scaleY;
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const pad = el.strokeWidth;
    if (!Number.isFinite(minX)) {
      return { minX: el.x, minY: el.y, maxX: el.x + 1, maxY: el.y + 1, width: 1, height: 1 };
    }
    return {
      minX: minX - pad,
      minY: minY - pad,
      maxX: maxX + pad,
      maxY: maxY + pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
    };
  }

  if (el.type === "text") {
    const lines = Math.max(1, el.text.split("\n").length);
    const w = Math.max(40, el.width * el.scaleX);
    const h = Math.max(el.fontSize * 1.4 * lines, el.fontSize * 1.4) * el.scaleY;
    return {
      minX: el.x,
      minY: el.y,
      maxX: el.x + w,
      maxY: el.y + h,
      width: w,
      height: h,
    };
  }

  const w = Math.abs(el.width * el.scaleX);
  const h = Math.abs(el.height * el.scaleY);
  return {
    minX: el.x,
    minY: el.y,
    maxX: el.x + w,
    maxY: el.y + h,
    width: w,
    height: h,
  };
}

export function computeBoardBounds(elements: BoardElement[]): BoundingBox | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    const b = getElementBounds(el);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function createStrokeElement(params: {
  id: string;
  variant: "pencil" | "brush";
  points: number[];
  stroke: string;
  strokeWidth: number;
  opacity: number;
  zIndex: number;
  createdBy: string;
}): StrokeElement {
  return {
    id: params.id,
    type: "stroke",
    variant: params.variant,
    x: 0,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: params.opacity,
    zIndex: params.zIndex,
    groupId: null,
    createdBy: params.createdBy,
    updatedAt: Date.now(),
    points: params.points,
    stroke: params.stroke,
    strokeWidth: params.strokeWidth,
    tension: 0.45,
  };
}

export function createShapeElement(params: {
  id: string;
  shapeKind: ShapeElement["shapeKind"];
  x: number;
  y: number;
  width: number;
  height: number;
  stroke: string;
  strokeWidth: number;
  fill: FillStyle;
  zIndex: number;
  createdBy: string;
}): ShapeElement {
  return {
    id: params.id,
    type: "shape",
    shapeKind: params.shapeKind,
    x: params.x,
    y: params.y,
    width: params.width,
    height: params.height,
    cornerRadius: params.shapeKind === "roundedRect" ? 18 : 0,
    sides: params.shapeKind === "polygon" ? 6 : 3,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    zIndex: params.zIndex,
    groupId: null,
    createdBy: params.createdBy,
    updatedAt: Date.now(),
    stroke: params.stroke,
    strokeWidth: params.strokeWidth,
    fill: params.fill,
  };
}

export function createConnectorElement(params: {
  id: string;
  connectorKind: "line" | "arrow";
  points: number[];
  stroke: string;
  strokeWidth: number;
  zIndex: number;
  createdBy: string;
}): ConnectorElement {
  return {
    id: params.id,
    type: "connector",
    connectorKind: params.connectorKind,
    x: 0,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    zIndex: params.zIndex,
    groupId: null,
    createdBy: params.createdBy,
    updatedAt: Date.now(),
    points: params.points,
    stroke: params.stroke,
    strokeWidth: params.strokeWidth,
  };
}

export function createTextElement(params: {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  fontFamily: string;
  fontStyle: TextElement["fontStyle"];
  align: TextElement["align"];
  fill: string;
  zIndex: number;
  createdBy: string;
}): TextElement {
  return {
    id: params.id,
    type: "text",
    x: params.x,
    y: params.y,
    width: 240,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    zIndex: params.zIndex,
    groupId: null,
    createdBy: params.createdBy,
    updatedAt: Date.now(),
    text: params.text,
    fontSize: params.fontSize,
    fontFamily: params.fontFamily,
    fontStyle: params.fontStyle,
    align: params.align,
    fill: params.fill,
  };
}

export function createMediaElement(params: {
  id: string;
  type: "image" | "sticker" | "gif";
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  createdBy: string;
  label?: string;
}): MediaElement {
  return {
    id: params.id,
    type: params.type,
    src: params.src,
    x: params.x,
    y: params.y,
    width: params.width,
    height: params.height,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    zIndex: params.zIndex,
    groupId: null,
    createdBy: params.createdBy,
    updatedAt: Date.now(),
    label: params.label,
  };
}
