import type Konva from "konva";

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [6, 182, 212, 255];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, 255];
}

/**
 * Isolated viewport-bounded scanline flood-fill for the Fill tool when clicking canvas areas.
 * Returns a transparent-background PNG data URL containing ONLY the newly filled region,
 * positioned at the viewport's world-space origin so it sits cleanly inside RasterLayer.
 */
export function computeViewportFloodFill(params: {
  stage: Konva.Stage;
  worldX: number;
  worldY: number;
  fillColor: string;
}): {
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  const { stage, worldX, worldY, fillColor } = params;
  const width = Math.min(1400, Math.max(200, Math.floor(stage.width())));
  const height = Math.min(1000, Math.max(200, Math.floor(stage.height())));

  const scale = stage.scaleX() || 1;
  const stagePos = stage.position();

  const screenX = Math.floor(worldX * scale + stagePos.x);
  const screenY = Math.floor(worldY * scale + stagePos.y);

  if (screenX < 0 || screenY < 0 || screenX >= width || screenY >= height) {
    return null;
  }

  // Snapshot the committed + raster layers (excluding grid & UI) onto an offscreen canvas
  const sourceCanvas = stage.toCanvas({
    pixelRatio: 1,
    x: 0,
    y: 0,
    width,
    height,
  });

  const ctx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  const startIdx = (screenY * width + screenX) * 4;
  const targetR = data[startIdx]!;
  const targetG = data[startIdx + 1]!;
  const targetB = data[startIdx + 2]!;
  const targetA = data[startIdx + 3]!;

  const [fillR, fillG, fillB, fillA] = hexToRgba(fillColor);
  if (
    Math.abs(targetR - fillR) < 8 &&
    Math.abs(targetG - fillG) < 8 &&
    Math.abs(targetB - fillB) < 8 &&
    Math.abs(targetA - fillA) < 8
  ) {
    return null;
  }

  const outCanvas = document.createElement("canvas");
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) return null;

  const outData = outCtx.createImageData(width, height);
  const outBuf = outData.data;
  const visited = new Uint8Array(width * height);
  const tolerance = 34;

  const matchesTarget = (pixelPos: number) => {
    const idx = pixelPos * 4;
    return (
      Math.abs(data[idx]! - targetR) <= tolerance &&
      Math.abs(data[idx + 1]! - targetG) <= tolerance &&
      Math.abs(data[idx + 2]! - targetB) <= tolerance &&
      Math.abs(data[idx + 3]! - targetA) <= tolerance
    );
  };

  const stack = new Int32Array(width * height);
  let sp = 0;
  stack[sp++] = screenY * width + screenX;

  let minPx = width;
  let minPy = height;
  let maxPx = 0;
  let maxPy = 0;

  while (sp > 0) {
    const p = stack[--sp]!;
    if (visited[p]) continue;
    if (!matchesTarget(p)) continue;

    visited[p] = 1;
    const py = Math.floor(p / width);
    const px = p - py * width;

    const outIdx = p * 4;
    outBuf[outIdx] = fillR;
    outBuf[outIdx + 1] = fillG;
    outBuf[outIdx + 2] = fillB;
    outBuf[outIdx + 3] = fillA;

    if (px < minPx) minPx = px;
    if (py < minPy) minPy = py;
    if (px > maxPx) maxPx = px;
    if (py > maxPy) maxPy = py;

    if (px > 0 && !visited[p - 1]) stack[sp++] = p - 1;
    if (px < width - 1 && !visited[p + 1]) stack[sp++] = p + 1;
    if (py > 0 && !visited[p - width]) stack[sp++] = p - width;
    if (py < height - 1 && !visited[p + width]) stack[sp++] = p + width;
  }

  if (maxPx < minPx || maxPy < minPy) return null;

  const cropW = maxPx - minPx + 1;
  const cropH = maxPy - minPy + 1;

  outCtx.putImageData(outData, 0, 0);

  const cropped = document.createElement("canvas");
  cropped.width = cropW;
  cropped.height = cropH;
  const croppedCtx = cropped.getContext("2d");
  if (!croppedCtx) return null;
  croppedCtx.drawImage(outCanvas, minPx, minPy, cropW, cropH, 0, 0, cropW, cropH);

  return {
    src: cropped.toDataURL("image/png"),
    x: (minPx - stagePos.x) / scale,
    y: (minPy - stagePos.y) / scale,
    width: cropW / scale,
    height: cropH / scale,
  };
}
