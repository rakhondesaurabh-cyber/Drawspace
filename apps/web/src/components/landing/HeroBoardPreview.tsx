"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Eraser,
  Lock,
  Mic,
  MicOff,
  MousePointer2,
  PenTool,
  Shapes,
  Type,
  Users,
} from "lucide-react";

interface PreviewStroke {
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
}

const SCRIPTED_CURSORS = [
  { name: "Maya", tool: "Pen", color: "#38BDF8", baseX: 29, baseY: 42, rx: 10, ry: 7, speed: 0.9 },
  { name: "Arjun", tool: "Select", color: "#A78BFA", baseX: 66, baseY: 57, rx: 11, ry: 8, speed: 0.72 },
];

const INITIAL_STROKES: PreviewStroke[] = [
  {
    color: "#38BDF8",
    width: 2.5,
    points: [
      { x: 562, y: 92 },
      { x: 605, y: 82 },
      { x: 672, y: 84 },
      { x: 752, y: 95 },
      { x: 758, y: 146 },
      { x: 742, y: 194 },
      { x: 654, y: 198 },
      { x: 566, y: 190 },
      { x: 558, y: 132 },
      { x: 562, y: 92 },
    ],
  },
  {
    color: "#FBBF24",
    width: 2.25,
    points: [
      { x: 240, y: 282 },
      { x: 300, y: 285 },
      { x: 365, y: 281 },
      { x: 422, y: 284 },
    ],
  },
];

const WORLD_WIDTH = 860;
const WORLD_HEIGHT = 380;

const SWATCHES = [
  { label: "Chalk", hex: "#F4F4F5" },
  { label: "Sky", hex: "#38BDF8" },
  { label: "Indigo", hex: "#818CF8" },
  { label: "Emerald", hex: "#34D399" },
  { label: "Amber", hex: "#FBBF24" },
];

export function HeroBoardPreview() {
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasBoxSize, setCanvasBoxSize] = useState({ width: 860, height: 380 });
  const [brushColor, setBrushColor] = useState("#F4F4F5");
  const [micMuted, setMicMuted] = useState(false);
  const [strokes, setStrokes] = useState<PreviewStroke[]>(INITIAL_STROKES);
  const drawingRef = useRef(false);
  const cursorRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const el = stageBoxRef.current;
    if (!el) return;
    const syncSize = () => {
      const w = Math.max(300, Math.round(el.clientWidth));
      const h = Math.max(220, Math.round(el.clientHeight));
      setCanvasBoxSize({ width: w, height: h });
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const animate = (now: number) => {
      const t = (now - start) * 0.0011;
      SCRIPTED_CURSORS.forEach((cursor, idx) => {
        const el = cursorRefs.current[idx];
        if (!el) return;
        const left = cursor.baseX + Math.sin(t * cursor.speed + idx * 1.4) * cursor.rx;
        const top = cursor.baseY + Math.cos(t * cursor.speed * 0.85 + idx * 2.1) * cursor.ry;
        el.style.left = `${left}%`;
        el.style.top = `${top}%`;
      });
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(canvasBoxSize.width * dpr);
    const targetH = Math.round(canvasBoxSize.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Uniform scale-to-fit keeps typography and diagrams crisp across mobile and desktop
    const uniformScale = Math.min(
      canvasBoxSize.width / WORLD_WIDTH,
      canvasBoxSize.height / WORLD_HEIGHT
    );
    const offsetX = (canvasBoxSize.width - WORLD_WIDTH * uniformScale) / 2;
    const offsetY = (canvasBoxSize.height - WORLD_HEIGHT * uniformScale) / 2;
    ctx.setTransform(
      uniformScale * dpr,
      0,
      0,
      uniformScale * dpr,
      offsetX * dpr,
      offsetY * dpr
    );

    // Draw clean system diagram nodes directly onto the preview stage
    const drawNode = (
      x: number,
      y: number,
      w: number,
      h: number,
      tag: string,
      title: string,
      sub: string,
      accent: string
    ) => {
      ctx.save();
      ctx.fillStyle = "#12141A";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.stroke();

      // Accent top rule inside node
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(x + 12, y + 12, 24, 3, 2);
      ctx.fill();

      ctx.fillStyle = "#A1A1AA";
      ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(tag, x + 12, y + 32);

      ctx.fillStyle = "#F4F4F5";
      ctx.font = "600 14px system-ui, -apple-system, sans-serif";
      ctx.fillText(title, x + 12, y + 52);

      ctx.fillStyle = "#71717A";
      ctx.font = "400 11px system-ui, -apple-system, sans-serif";
      ctx.fillText(sub, x + 12, y + 70);
      ctx.restore();
    };

    const drawArrow = (x1: number, y1: number, x2: number, y2: number, dashed = false) => {
      ctx.save();
      ctx.strokeStyle = "rgba(161, 161, 170, 0.45)";
      ctx.lineWidth = 1.5;
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo((x1 + x2) / 2, y1, (x1 + x2) / 2, y2, x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Arrowhead
      ctx.fillStyle = "rgba(161, 161, 170, 0.65)";
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 7, y2 - 4);
      ctx.lineTo(x2 - 7, y2 + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawNode(120, 74, 172, 86, "CLIENT CANVAS", "Konva + Yjs Doc", "Local-first CRDT state", "#38BDF8");
    drawNode(346, 74, 178, 86, "SYNC SERVER", "Hocuspocus WS", "Awareness + snapshots", "#818CF8");
    drawNode(576, 102, 168, 86, "AUDIO SFU", "LiveKit Cloud", "Low-latency room voice", "#34D399");

    // Sticky note annotation card
    ctx.save();
    ctx.fillStyle = "#191712";
    ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(220, 212, 224, 88, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FBBF24";
    ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText("DESIGN NOTE", 236, 234);
    ctx.fillStyle = "#F4F4F5";
    ctx.font = "500 12px system-ui, -apple-system, sans-serif";
    ctx.fillText("Keep drawing deltas and voice", 236, 254);
    ctx.fillText("on independent WebSocket pipes.", 236, 271);
    ctx.restore();

    drawArrow(292, 117, 344, 117);
    drawArrow(524, 117, 574, 138, true);
    drawArrow(435, 160, 385, 210, true);

    // User + initial ink strokes
    for (const stroke of strokes) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(stroke.points[0]!.x, stroke.points[0]!.y);
      for (let i = 1; i < stroke.points.length; i += 1) {
        ctx.lineTo(stroke.points[i]!.x, stroke.points[i]!.y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [strokes, canvasBoxSize]);

  const toLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const uniformScale = Math.min(rect.width / WORLD_WIDTH, rect.height / WORLD_HEIGHT);
    const offsetX = (rect.width - WORLD_WIDTH * uniformScale) / 2;
    const offsetY = (rect.height - WORLD_HEIGHT * uniformScale) / 2;
    return {
      x: (e.clientX - rect.left - offsetX) / uniformScale,
      y: (e.clientY - rect.top - offsetY) / uniformScale,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toLocalPoint(e);
    if (!pt) return;
    drawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStrokes((prev) => [...prev, { color: brushColor, width: 3, points: [pt] }]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = toLocalPoint(e);
    if (!pt) return;
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const copy = [...prev];
      const last = copy[copy.length - 1]!;
      copy[copy.length - 1] = {
        ...last,
        points: [...last.points, pt],
      };
      return copy;
    });
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0D0E12] shadow-[0_32px_80px_-24px_rgba(0,0,0,0.9)]">
      {/* Studio Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#111217] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-zinc-200">
            Architecture Review
          </span>
          <span className="rounded border border-white/[0.08] bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            #8K4F9A2C
          </span>
          <span className="hidden items-center gap-1.5 text-[11px] text-emerald-400 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Synced
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Simulated collaborators */}
          <div className="hidden items-center gap-1.5 sm:flex">
            <div className="flex -space-x-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#111217] bg-sky-500 text-[10px] font-semibold text-slate-950">
                M
              </span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#111217] bg-violet-400 text-[10px] font-semibold text-slate-950">
                A
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300">
              <Users className="h-3 w-3 text-zinc-400" />2
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMicMuted((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-zinc-800 cursor-pointer"
          >
            {micMuted ? (
              <MicOff className="h-3 w-3 text-rose-400" />
            ) : (
              <Mic className="h-3 w-3 text-emerald-400" />
            )}
            {micMuted ? "Muted" : "Voice · Live"}
          </button>

          <span className="hidden items-center gap-1 rounded-md border border-white/[0.08] bg-zinc-900 px-2 py-1 text-[11px] text-zinc-400 md:inline-flex">
            <Lock className="h-3 w-3" />
            Owner
          </span>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={stageBoxRef}
        className="relative h-[260px] w-full overflow-hidden bg-[#090A0D] sm:h-[360px]"
      >
        {/* Crisp architectural dot grid */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        {/* Responsive Floating Tool Rail */}
        <div className="absolute bottom-3 left-3 z-20 flex flex-row items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#121318]/95 p-1.5 shadow-xl backdrop-blur-md sm:bottom-auto sm:top-3 sm:flex-col">
          <span className="hidden h-7 w-7 items-center justify-center rounded-lg text-zinc-500 sm:flex">
            <MousePointer2 className="h-3.5 w-3.5" />
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-50 text-zinc-950">
            <PenTool className="h-3.5 w-3.5" />
          </span>
          <span className="hidden h-7 w-7 items-center justify-center rounded-lg text-zinc-500 sm:flex">
            <Shapes className="h-3.5 w-3.5" />
          </span>
          <span className="hidden h-7 w-7 items-center justify-center rounded-lg text-zinc-500 sm:flex">
            <Type className="h-3.5 w-3.5" />
          </span>

          <div className="mx-0.5 h-5 w-px bg-white/[0.08] sm:mx-0 sm:my-0.5 sm:h-px sm:w-5" />

          {SWATCHES.map((swatch) => (
            <button
              key={swatch.hex}
              type="button"
              onClick={() => setBrushColor(swatch.hex)}
              aria-label={`Select preview ink ${swatch.label}`}
              title={swatch.label}
              className={`h-4 w-4 rounded-full transition-transform cursor-pointer ${
                brushColor === swatch.hex
                  ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#121318]"
                  : "opacity-75 hover:opacity-100"
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          ))}

          <div className="mx-0.5 h-5 w-px bg-white/[0.08] sm:mx-0 sm:my-0.5 sm:h-px sm:w-5" />

          <button
            type="button"
            onClick={() => setStrokes([])}
            aria-label="Clear preview canvas"
            title="Clear ink strokes"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100 cursor-pointer"
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Interactive Sketch Surface */}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="relative z-10 h-full w-full cursor-crosshair touch-none"
        />

        {/* Animated Remote Cursors */}
        {SCRIPTED_CURSORS.map((cursor, idx) => (
          <div
            key={cursor.name}
            ref={(el) => {
              cursorRefs.current[idx] = el;
            }}
            className="pointer-events-none absolute z-20 will-change-[left,top]"
            style={{ left: `${cursor.baseX}%`, top: `${cursor.baseY}%` }}
          >
            <svg width="15" height="20" viewBox="0 0 15 20" fill="none" className="drop-shadow">
              <path
                d="M1 1L1 15L5.2 11.4L8.8 18L11 16.9L7.4 10.4L13 10.4L1 1Z"
                fill={cursor.color}
                stroke="#09090B"
                strokeWidth="1.25"
                strokeLinejoin="round"
              />
            </svg>
            <div
              className="ml-3 -mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold text-zinc-950 shadow-md"
              style={{ backgroundColor: cursor.color }}
            >
              <span>{cursor.name}</span>
              <span className="opacity-65">· {cursor.tool}</span>
            </div>
          </div>
        ))}

        {/* Bottom Status Bar */}
        <div className="pointer-events-none absolute bottom-3 right-3 z-20 hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-[#121318]/90 px-2.5 py-1 text-[11px] text-zinc-400 backdrop-blur-md sm:flex">
          <span>Interactive Canvas</span>
          <span className="text-zinc-600">·</span>
          <span>Click and drag to draw</span>
        </div>
      </div>
    </div>
  );
}
