import { describe, expect, it } from "vitest";
import type { BoardElement } from "@drawspace/shared";
import {
  computeBoardBounds,
  createConnectorElement,
  createShapeElement,
  createStrokeElement,
  createTextElement,
  simplifyFlatPoints,
  splitStrokeByEraser,
} from "@/lib/board/geometry";
import { exportBoardToSvg } from "@/lib/export/svg-exporter";

describe("Vector geometry and eraser operations", () => {
  it("simplifies dense collinear stroke points cleanly", () => {
    const dense = [0, 0, 10, 0, 20, 0, 30, 0, 40, 25, 50, 25];
    const simplified = simplifyFlatPoints(dense, 1.5);
    expect(simplified.length).toBeLessThan(dense.length);
    expect(simplified[0]).toBe(0);
    expect(simplified[1]).toBe(0);
    expect(simplified[simplified.length - 2]).toBe(50);
    expect(simplified[simplified.length - 1]).toBe(25);
  });

  it("splits a freehand stroke into two segments when erased in the middle", () => {
    const stroke = createStrokeElement({
      id: "stroke-1",
      variant: "pencil",
      points: [0, 0, 10, 0, 20, 0, 50, 0, 60, 0, 90, 0, 100, 0],
      stroke: "#06B6D4",
      strokeWidth: 4,
      opacity: 1,
      zIndex: 1,
      createdBy: "user-a",
    });

    let seq = 0;
    const result = splitStrokeByEraser(stroke, 55, 0, 12, () => `split-${++seq}`);
    expect(result.changed).toBe(true);
    expect(result.replacements).toHaveLength(2);
    expect(result.replacements[0]!.points).toEqual([0, 0, 10, 0, 20, 0]);
    expect(result.replacements[1]!.points).toEqual([90, 0, 100, 0]);
  });

  it("computes bounding boxes across shapes, strokes, and text", () => {
    const elements: BoardElement[] = [
      createShapeElement({
        id: "r1",
        shapeKind: "rect",
        x: 100,
        y: 120,
        width: 200,
        height: 150,
        stroke: "#fff",
        strokeWidth: 2,
        fill: { type: "solid", color: "#7C3AED" },
        zIndex: 1,
        createdBy: "u1",
      }),
      createTextElement({
        id: "t1",
        x: 420,
        y: 300,
        text: "Hello DRAWSPACE",
        fontSize: 24,
        fontFamily: "Inter",
        fontStyle: "bold",
        align: "left",
        fill: "#06B6D4",
        zIndex: 2,
        createdBy: "u1",
      }),
    ];

    const bounds = computeBoardBounds(elements);
    expect(bounds).not.toBeNull();
    expect(bounds!.minX).toBe(100);
    expect(bounds!.minY).toBe(120);
    expect(bounds!.maxX).toBe(660);
  });
});

describe("SVG vector exporter", () => {
  it("serializes background, gradient shapes, arrows, strokes, and text into valid SVG", () => {
    const elements: BoardElement[] = [
      createShapeElement({
        id: "rect1",
        shapeKind: "roundedRect",
        x: 10,
        y: 20,
        width: 140,
        height: 80,
        stroke: "#22D3EE",
        strokeWidth: 3,
        fill: { type: "gradient", from: "#7C3AED", to: "#06B6D4", angle: 45 },
        zIndex: 1,
        createdBy: "u1",
      }),
      createConnectorElement({
        id: "arr1",
        connectorKind: "arrow",
        points: [20, 140, 220, 180],
        stroke: "#FACC15",
        strokeWidth: 3,
        zIndex: 2,
        createdBy: "u1",
      }),
      createTextElement({
        id: "txt1",
        x: 50,
        y: 50,
        text: "Team <Alpha>",
        fontSize: 20,
        fontFamily: "Inter",
        fontStyle: "bold",
        align: "left",
        fill: "#FFFFFF",
        zIndex: 3,
        createdBy: "u1",
      }),
    ];

    const svg = exportBoardToSvg(elements, "#0B0F1A");
    expect(svg).toContain("<svg");
    expect(svg).toContain('fill="#0B0F1A"');
    expect(svg).toContain("<linearGradient");
    expect(svg).toContain("<marker");
    expect(svg).toContain("Team &lt;Alpha&gt;");
    expect(svg).toContain("</svg>");
  });

  it("omits image elements with unsafe script or SVG data URLs during export", () => {
    const elements: BoardElement[] = [
      {
        id: "bad-img",
        type: "image",
        src: "javascript:alert(1)",
        x: 10,
        y: 10,
        width: 100,
        height: 100,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        zIndex: 1,
        groupId: null,
        createdBy: "u1",
        updatedAt: Date.now(),
      },
      {
        id: "safe-img",
        type: "sticker",
        src: "/stickers/rocket.svg",
        x: 20,
        y: 20,
        width: 80,
        height: 80,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        zIndex: 2,
        groupId: null,
        createdBy: "u1",
        updatedAt: Date.now(),
      },
    ];

    const svg = exportBoardToSvg(elements, "#09090b");
    expect(svg).not.toContain("javascript:");
    expect(svg).toContain('href="/stickers/rocket.svg"');
  });
});
