import { isSafeMediaUrl, type BoardElement, type FillStyle } from "@drawspace/shared";
import { computeBoardBounds } from "@/lib/board/geometry";

function num(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Deterministic vector SVG serializer for DRAWSPACE board elements.
 */
export function exportBoardToSvg(
  elements: BoardElement[],
  backgroundColor: string
): string {
  const padding = 48;
  const bounds = computeBoardBounds(elements) ?? {
    minX: 0,
    minY: 0,
    maxX: 1200,
    maxY: 800,
    width: 1200,
    height: 800,
  };

  const width = Math.max(400, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(300, Math.ceil(bounds.height + padding * 2));
  const ox = padding - bounds.minX;
  const oy = padding - bounds.minY;

  const defs: string[] = [];
  const body: string[] = [];

  const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex);

  const resolveFillAttr = (fill: FillStyle, id: string): string => {
    if (fill.type === "transparent") return "none";
    if (fill.type === "solid") return escapeXml(fill.color);
    const gradId = `grad-${escapeXml(id)}`;
    defs.push(
      `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">` +
        `<stop offset="0%" stop-color="${escapeXml(fill.from)}" />` +
        `<stop offset="100%" stop-color="${escapeXml(fill.to)}" />` +
      `</linearGradient>`
    );
    return `url(#${gradId})`;
  };

  for (const el of sorted) {
    const tx = num(el.x) + ox;
    const ty = num(el.y) + oy;
    const rot = num(el.rotation);
    const sx = num(el.scaleX, 1);
    const sy = num(el.scaleY, 1);
    const opacity = Math.max(0, Math.min(1, num(el.opacity, 1)));
    const transform = `translate(${tx}, ${ty}) rotate(${rot}) scale(${sx}, ${sy})`;

    if (el.type === "stroke") {
      if (el.points.length < 2) continue;
      let d = `M ${num(el.points[0]!)} ${num(el.points[1]!)}`;
      for (let i = 2; i < el.points.length; i += 2) {
        d += ` L ${num(el.points[i]!)} ${num(el.points[i + 1]!)}`;
      }
      body.push(
        `<path d="${d}" fill="none" stroke="${escapeXml(el.stroke)}" stroke-width="${num(el.strokeWidth, 2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}" transform="${transform}" />`
      );
    } else if (el.type === "connector") {
      const [x1, y1, x2, y2] = el.points;
      if (el.connectorKind === "arrow") {
        const markerId = `arrow-${escapeXml(el.id)}`;
        defs.push(
          `<marker id="${markerId}" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">` +
            `<path d="M0,0 L0,6 L9,3 z" fill="${escapeXml(el.stroke)}" />` +
          `</marker>`
        );
        body.push(
          `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${escapeXml(el.stroke)}" stroke-width="${num(el.strokeWidth, 2)}" stroke-linecap="round" marker-end="url(#${markerId})" opacity="${opacity}" transform="${transform}" />`
        );
      } else {
        body.push(
          `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${escapeXml(el.stroke)}" stroke-width="${num(el.strokeWidth, 2)}" stroke-linecap="round" opacity="${opacity}" transform="${transform}" />`
        );
      }
    } else if (el.type === "shape") {
      const fillAttr = resolveFillAttr(el.fill, el.id);
      const w = Math.max(1, num(el.width, 1));
      const h = Math.max(1, num(el.height, 1));
      const sw = num(el.strokeWidth, 2);
      if (el.shapeKind === "rect" || el.shapeKind === "roundedRect") {
        const rx = el.shapeKind === "roundedRect" ? num(el.cornerRadius ?? 18, 18) : 0;
        body.push(
          `<rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${sw}" opacity="${opacity}" transform="${transform}" />`
        );
      } else if (el.shapeKind === "circle") {
        const r = Math.max(8, Math.min(w, h) / 2);
        body.push(
          `<circle cx="${r}" cy="${r}" r="${r}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${sw}" opacity="${opacity}" transform="${transform}" />`
        );
      } else if (el.shapeKind === "ellipse") {
        const rx = Math.max(8, w / 2);
        const ry = Math.max(8, h / 2);
        body.push(
          `<ellipse cx="${rx}" cy="${ry}" rx="${rx}" ry="${ry}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${sw}" opacity="${opacity}" transform="${transform}" />`
        );
      } else {
        const r = Math.max(12, Math.min(w, h) / 2);
        const sides = el.shapeKind === "triangle" ? 3 : Math.max(3, Math.min(16, num(el.sides ?? 6, 6)));
        const pts: string[] = [];
        for (let i = 0; i < sides; i += 1) {
          const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
          pts.push(
            `${(r + r * Math.cos(angle)).toFixed(2)},${(r + r * Math.sin(angle)).toFixed(2)}`
          );
        }
        body.push(
          `<polygon points="${pts.join(" ")}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${sw}" opacity="${opacity}" transform="${transform}" />`
        );
      }
    } else if (el.type === "text") {
      const weight = el.fontStyle.includes("bold") ? "bold" : "normal";
      const style = el.fontStyle.includes("italic") ? "italic" : "normal";
      const fs = Math.max(6, num(el.fontSize, 20));
      const lines = el.text.split("\n");
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="0" dy="${idx === 0 ? fs : fs * 1.25}">${escapeXml(line)}</tspan>`
        )
        .join("");
      body.push(
        `<text x="0" y="0" font-family="${escapeXml(el.fontFamily)}" font-size="${fs}" font-weight="${weight}" font-style="${style}" fill="${escapeXml(el.fill)}" opacity="${opacity}" transform="${transform}">${tspans}</text>`
      );
    } else if (
      el.type === "image" ||
      el.type === "sticker" ||
      el.type === "gif" ||
      el.type === "rasterFill"
    ) {
      if (!isSafeMediaUrl(el.src)) continue;
      body.push(
        `<image href="${escapeXml(el.src)}" x="0" y="0" width="${Math.max(1, num(el.width, 1))}" height="${Math.max(1, num(el.height, 1))}" opacity="${opacity}" transform="${transform}" />`
      );
    }
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "",
    `<rect width="100%" height="100%" fill="${escapeXml(backgroundColor)}" />`,
    body.join("\n"),
    `</svg>`,
  ]
    .filter(Boolean)
    .join("\n");
}
