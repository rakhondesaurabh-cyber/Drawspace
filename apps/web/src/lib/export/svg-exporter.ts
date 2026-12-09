import type { BoardElement, FillStyle } from "@drawspace/shared";
import { computeBoardBounds } from "@/lib/board/geometry";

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
    const tx = el.x + ox;
    const ty = el.y + oy;
    const transform = `translate(${tx}, ${ty}) rotate(${el.rotation}) scale(${el.scaleX}, ${el.scaleY})`;

    if (el.type === "stroke") {
      if (el.points.length < 2) continue;
      let d = `M ${el.points[0]} ${el.points[1]}`;
      for (let i = 2; i < el.points.length; i += 2) {
        d += ` L ${el.points[i]} ${el.points[i + 1]}`;
      }
      body.push(
        `<path d="${d}" fill="none" stroke="${escapeXml(el.stroke)}" stroke-width="${el.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" opacity="${el.opacity}" transform="${transform}" />`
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
          `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${escapeXml(el.stroke)}" stroke-width="${el.strokeWidth}" stroke-linecap="round" marker-end="url(#${markerId})" opacity="${el.opacity}" transform="${transform}" />`
        );
      } else {
        body.push(
          `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${escapeXml(el.stroke)}" stroke-width="${el.strokeWidth}" stroke-linecap="round" opacity="${el.opacity}" transform="${transform}" />`
        );
      }
    } else if (el.type === "shape") {
      const fillAttr = resolveFillAttr(el.fill, el.id);
      if (el.shapeKind === "rect" || el.shapeKind === "roundedRect") {
        const rx = el.shapeKind === "roundedRect" ? el.cornerRadius ?? 18 : 0;
        body.push(
          `<rect x="0" y="0" width="${el.width}" height="${el.height}" rx="${rx}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${el.strokeWidth}" opacity="${el.opacity}" transform="${transform}" />`
        );
      } else if (el.shapeKind === "circle") {
        const r = Math.max(8, Math.min(el.width, el.height) / 2);
        body.push(
          `<circle cx="${r}" cy="${r}" r="${r}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${el.strokeWidth}" opacity="${el.opacity}" transform="${transform}" />`
        );
      } else if (el.shapeKind === "ellipse") {
        const rx = Math.max(8, el.width / 2);
        const ry = Math.max(8, el.height / 2);
        body.push(
          `<ellipse cx="${rx}" cy="${ry}" rx="${rx}" ry="${ry}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${el.strokeWidth}" opacity="${el.opacity}" transform="${transform}" />`
        );
      } else {
        const r = Math.max(12, Math.min(el.width, el.height) / 2);
        const sides = el.shapeKind === "triangle" ? 3 : el.sides ?? 6;
        const pts: string[] = [];
        for (let i = 0; i < sides; i += 1) {
          const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
          pts.push(
            `${(r + r * Math.cos(angle)).toFixed(2)},${(r + r * Math.sin(angle)).toFixed(2)}`
          );
        }
        body.push(
          `<polygon points="${pts.join(" ")}" fill="${fillAttr}" stroke="${escapeXml(el.stroke)}" stroke-width="${el.strokeWidth}" opacity="${el.opacity}" transform="${transform}" />`
        );
      }
    } else if (el.type === "text") {
      const weight = el.fontStyle.includes("bold") ? "bold" : "normal";
      const style = el.fontStyle.includes("italic") ? "italic" : "normal";
      const lines = el.text.split("\n");
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="0" dy="${idx === 0 ? el.fontSize : el.fontSize * 1.25}">${escapeXml(line)}</tspan>`
        )
        .join("");
      body.push(
        `<text x="0" y="0" font-family="${escapeXml(el.fontFamily)}" font-size="${el.fontSize}" font-weight="${weight}" font-style="${style}" fill="${escapeXml(el.fill)}" opacity="${el.opacity}" transform="${transform}">${tspans}</text>`
      );
    } else if (
      el.type === "image" ||
      el.type === "sticker" ||
      el.type === "gif" ||
      el.type === "rasterFill"
    ) {
      body.push(
        `<image href="${escapeXml(el.src)}" x="0" y="0" width="${el.width}" height="${el.height}" opacity="${el.opacity}" transform="${transform}" />`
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
