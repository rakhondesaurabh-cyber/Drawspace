import { jsPDF } from "jspdf";
import type { BoardElement, FillStyle } from "@drawspace/shared";
import { computeBoardBounds } from "@/lib/board/geometry";
export { exportBoardToSvg } from "./svg-exporter";

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function applyKonvaFill(
  config: Record<string, unknown>,
  fill: FillStyle,
  width: number,
  height: number
) {
  if (fill.type === "transparent") {
    config.fill = "transparent";
  } else if (fill.type === "solid") {
    config.fill = fill.color;
  } else {
    const rad = ((fill.angle % 360) * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const dx = (Math.cos(rad) * width) / 2;
    const dy = (Math.sin(rad) * height) / 2;
    config.fillLinearGradientStartPoint = { x: cx - dx, y: cy - dy };
    config.fillLinearGradientEndPoint = { x: cx + dx, y: cy + dy };
    config.fillLinearGradientColorStops = [0, fill.from, 1, fill.to];
  }
}

/**
 * Renders pure canvas elements (no UI overlays, grid, or cursors) onto an offscreen Konva Stage
 * and exports a crisp PNG data URL.
 */
export async function exportBoardToPng(
  elements: BoardElement[],
  backgroundColor: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const Konva = (await import("konva")).default;
  const padding = 48;
  const bounds = computeBoardBounds(elements) ?? {
    minX: 0,
    minY: 0,
    maxX: 1200,
    maxY: 800,
    width: 1200,
    height: 800,
  };

  const width = Math.min(3600, Math.max(400, Math.ceil(bounds.width + padding * 2)));
  const height = Math.min(2800, Math.max(300, Math.ceil(bounds.height + padding * 2)));
  const offsetX = padding - bounds.minX;
  const offsetY = padding - bounds.minY;

  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-99999px";
  container.style.top = "-99999px";
  document.body.appendChild(container);

  const stage = new Konva.Stage({ container, width, height });
  const layer = new Konva.Layer();
  stage.add(layer);

  layer.add(
    new Konva.Rect({
      x: 0,
      y: 0,
      width,
      height,
      fill: backgroundColor,
    })
  );

  const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex);

  for (const el of sorted) {
    if (el.type === "stroke") {
      layer.add(
        new Konva.Line({
          x: el.x + offsetX,
          y: el.y + offsetY,
          points: el.points,
          stroke: el.stroke,
          strokeWidth: el.strokeWidth,
          tension: el.tension,
          lineCap: "round",
          lineJoin: "round",
          opacity: el.opacity,
          rotation: el.rotation,
          scaleX: el.scaleX,
          scaleY: el.scaleY,
        })
      );
    } else if (el.type === "connector") {
      if (el.connectorKind === "arrow") {
        layer.add(
          new Konva.Arrow({
            x: el.x + offsetX,
            y: el.y + offsetY,
            points: el.points,
            stroke: el.stroke,
            fill: el.stroke,
            strokeWidth: el.strokeWidth,
            pointerLength: Math.max(10, el.strokeWidth * 3),
            pointerWidth: Math.max(10, el.strokeWidth * 2.8),
            lineCap: "round",
            lineJoin: "round",
            opacity: el.opacity,
            rotation: el.rotation,
            scaleX: el.scaleX,
            scaleY: el.scaleY,
          })
        );
      } else {
        layer.add(
          new Konva.Line({
            x: el.x + offsetX,
            y: el.y + offsetY,
            points: el.points,
            stroke: el.stroke,
            strokeWidth: el.strokeWidth,
            lineCap: "round",
            opacity: el.opacity,
            rotation: el.rotation,
            scaleX: el.scaleX,
            scaleY: el.scaleY,
          })
        );
      }
    } else if (el.type === "shape") {
      const base: Record<string, unknown> = {
        stroke: el.stroke,
        strokeWidth: el.strokeWidth,
        opacity: el.opacity,
        rotation: el.rotation,
        scaleX: el.scaleX,
        scaleY: el.scaleY,
      };
      applyKonvaFill(base, el.fill, el.width, el.height);

      if (el.shapeKind === "rect" || el.shapeKind === "roundedRect") {
        layer.add(
          new Konva.Rect({
            ...base,
            x: el.x + offsetX,
            y: el.y + offsetY,
            width: el.width,
            height: el.height,
            cornerRadius: el.shapeKind === "roundedRect" ? el.cornerRadius ?? 18 : 0,
          })
        );
      } else if (el.shapeKind === "circle") {
        const r = Math.max(8, Math.min(el.width, el.height) / 2);
        layer.add(
          new Konva.Circle({
            ...base,
            x: el.x + offsetX + r,
            y: el.y + offsetY + r,
            radius: r,
          })
        );
      } else if (el.shapeKind === "ellipse") {
        const rx = Math.max(8, el.width / 2);
        const ry = Math.max(8, el.height / 2);
        layer.add(
          new Konva.Ellipse({
            ...base,
            x: el.x + offsetX + rx,
            y: el.y + offsetY + ry,
            radiusX: rx,
            radiusY: ry,
          })
        );
      } else {
        const r = Math.max(12, Math.min(el.width, el.height) / 2);
        layer.add(
          new Konva.RegularPolygon({
            ...base,
            x: el.x + offsetX + r,
            y: el.y + offsetY + r,
            sides: el.shapeKind === "triangle" ? 3 : el.sides ?? 6,
            radius: r,
          })
        );
      }
    } else if (el.type === "text") {
      layer.add(
        new Konva.Text({
          x: el.x + offsetX,
          y: el.y + offsetY,
          width: el.width,
          text: el.text,
          fontSize: el.fontSize,
          fontFamily: el.fontFamily,
          fontStyle: el.fontStyle,
          align: el.align,
          fill: el.fill,
          opacity: el.opacity,
          rotation: el.rotation,
          scaleX: el.scaleX,
          scaleY: el.scaleY,
        })
      );
    } else if (
      el.type === "image" ||
      el.type === "sticker" ||
      el.type === "gif" ||
      el.type === "rasterFill"
    ) {
      const img = await loadHtmlImage(el.src);
      if (img) {
        layer.add(
          new Konva.Image({
            image: img,
            x: el.x + offsetX,
            y: el.y + offsetY,
            width: el.width,
            height: el.height,
            opacity: el.opacity,
            rotation: el.rotation,
            scaleX: el.scaleX,
            scaleY: el.scaleY,
          })
        );
      }
    }
  }

  layer.draw();
  const dataUrl = stage.toDataURL({ pixelRatio: 2, mimeType: "image/png" });
  stage.destroy();
  container.remove();

  return { dataUrl, width, height };
}

export async function exportBoardToPdf(
  elements: BoardElement[],
  backgroundColor: string,
  filename: string
): Promise<void> {
  const { dataUrl, width, height } = await exportBoardToPng(elements, backgroundColor);
  const orientation = width >= height ? "landscape" : "portrait";
  const pdf = new jsPDF({
    orientation,
    unit: "px",
    format: [width, height],
  });
  pdf.addImage(dataUrl, "PNG", 0, 0, width, height);
  pdf.save(`${filename}.pdf`);
}

export function triggerTextDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
