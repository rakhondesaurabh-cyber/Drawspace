"use client";

import React, { useState } from "react";
import {
  BOARD_BACKGROUND_PRESETS,
  DRAWSPACE_PALETTE,
  HEX_COLOR_REGEX,
  type FillStyle,
} from "@drawspace/shared";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Group,
  Italic,
  Layers,
  PaintBucket,
  Trash2,
  Ungroup,
} from "lucide-react";
import { useWhiteboardStore } from "@/stores/whiteboard-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

interface ColorPropertiesPanelProps {
  selectedCount: number;
  hasGroupSelected: boolean;
  hasTextSelected?: boolean;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onGroupSelected: () => void;
  onUngroupSelected: () => void;
  onApplyStyleToSelected?: (updates: {
    strokeColor?: string;
    fillStyle?: FillStyle;
    strokeWidth?: number;
    fontFamily?: string;
    fontSize?: number;
    fontStyle?: "normal" | "bold" | "italic" | "bold italic";
    textAlign?: "left" | "center" | "right";
  }) => void;
}

export function ColorPropertiesPanel({
  selectedCount,
  hasGroupSelected,
  hasTextSelected = false,
  onDuplicateSelected,
  onDeleteSelected,
  onBringForward,
  onSendBackward,
  onGroupSelected,
  onUngroupSelected,
  onApplyStyleToSelected,
}: ColorPropertiesPanelProps) {
  const {
    activeTool,
    strokeColor,
    fillStyle,
    strokeWidth,
    brushOpacity,
    recentColors,
    fontFamily,
    fontSize,
    fontBold,
    fontItalic,
    textAlign,
    eraserMode,
    eraserRadius,
    backgroundColor,
    setStrokeColor,
    setFillStyle,
    setStrokeWidth,
    setBrushOpacity,
    setFontFamily,
    setFontSize,
    setFontBold,
    setFontItalic,
    setTextAlign,
    setEraserMode,
    setEraserRadius,
    setBackgroundColor,
  } = useWhiteboardStore();

  const [colorTarget, setColorTarget] = useState<"stroke" | "fill">("stroke");
  const [hexInput, setHexInput] = useState(strokeColor);
  const [gradFrom, setGradFrom] = useState("#7C3AED");
  const [gradTo, setGradTo] = useState("#06B6D4");

  const applyColor = (color: string) => {
    setHexInput(color);
    if (colorTarget === "stroke") {
      setStrokeColor(color);
      onApplyStyleToSelected?.({ strokeColor: color });
    } else {
      const nextFill: FillStyle = { type: "solid", color };
      setFillStyle(nextFill);
      onApplyStyleToSelected?.({ fillStyle: nextFill });
    }
  };

  const handleHexSubmit = (val: string) => {
    setHexInput(val);
    const normalized = val.startsWith("#") ? val : `#${val}`;
    if (HEX_COLOR_REGEX.test(normalized)) {
      applyColor(normalized.toUpperCase());
    }
  };

  return (
    <div className="glass-toolbar pointer-events-auto flex w-64 flex-col gap-3 rounded-2xl p-3.5 text-xs text-slate-200 shadow-2xl">
      {/* Stroke vs Fill Switcher */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-slate-950/60 p-1">
        <button
          type="button"
          onClick={() => {
            setColorTarget("stroke");
            setHexInput(strokeColor);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition-colors cursor-pointer ${
            colorTarget === "stroke"
              ? "bg-violet-600 text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <span
            className="h-2.5 w-2.5 rounded-full border border-white/40"
            style={{ backgroundColor: strokeColor }}
          />
          Stroke
        </button>
        <button
          type="button"
          onClick={() => {
            setColorTarget("fill");
            if (fillStyle.type === "solid") setHexInput(fillStyle.color);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition-colors cursor-pointer ${
            colorTarget === "fill"
              ? "bg-cyan-500 text-slate-950"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <PaintBucket className="h-3 w-3" />
          Fill
        </button>
      </div>

      {/* Fill Mode options when Fill tab is active */}
      {colorTarget === "fill" && (
        <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/40 p-2">
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                const f: FillStyle = { type: "solid", color: hexInput || "#7C3AED" };
                setFillStyle(f);
                onApplyStyleToSelected?.({ fillStyle: f });
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer ${
                fillStyle.type === "solid"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Solid
            </button>
            <button
              type="button"
              onClick={() => {
                const f: FillStyle = { type: "transparent" };
                setFillStyle(f);
                onApplyStyleToSelected?.({ fillStyle: f });
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer ${
                fillStyle.type === "transparent"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              None
            </button>
            <button
              type="button"
              onClick={() => {
                const f: FillStyle = {
                  type: "gradient",
                  from: gradFrom,
                  to: gradTo,
                  angle: 45,
                };
                setFillStyle(f);
                onApplyStyleToSelected?.({ fillStyle: f });
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer ${
                fillStyle.type === "gradient"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Gradient
            </button>
          </div>
          {fillStyle.type === "gradient" && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="color"
                value={gradFrom}
                onChange={(e) => {
                  setGradFrom(e.target.value);
                  const f: FillStyle = {
                    type: "gradient",
                    from: e.target.value,
                    to: gradTo,
                    angle: 45,
                  };
                  setFillStyle(f);
                  onApplyStyleToSelected?.({ fillStyle: f });
                }}
                className="h-7 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
              />
              <span className="text-slate-400">to</span>
              <input
                type="color"
                value={gradTo}
                onChange={(e) => {
                  setGradTo(e.target.value);
                  const f: FillStyle = {
                    type: "gradient",
                    from: gradFrom,
                    to: e.target.value,
                    angle: 45,
                  };
                  setFillStyle(f);
                  onApplyStyleToSelected?.({ fillStyle: f });
                }}
                className="h-7 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
              />
            </div>
          )}
        </div>
      )}

      {/* Color Swatches */}
      <div className="grid grid-cols-6 gap-1.5">
        {DRAWSPACE_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => applyColor(c)}
            aria-label={`Color ${c}`}
            className="h-6 w-full rounded-lg border border-white/20 transition-transform hover:scale-110 cursor-pointer"
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      {/* Custom HEX + native color picker */}
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={HEX_COLOR_REGEX.test(hexInput) ? hexInput : "#06B6D4"}
          onChange={(e) => applyColor(e.target.value.toUpperCase())}
          className="h-8 w-10 shrink-0 cursor-pointer rounded-lg border border-white/15 bg-transparent"
        />
        <Input
          value={hexInput}
          onChange={(e) => handleHexSubmit(e.target.value)}
          placeholder="#06B6D4"
          className="h-8 font-mono text-xs uppercase"
          maxLength={7}
        />
      </div>

      {/* Recent Colors */}
      {recentColors.length > 0 && (
        <div className="space-y-1">
          <Label className="text-[10px]">Recent</Label>
          <div className="flex flex-wrap gap-1.5">
            {recentColors.slice(0, 8).map((rc) => (
              <button
                key={rc}
                type="button"
                onClick={() => applyColor(rc)}
                className="h-5 w-5 rounded-md border border-white/20 cursor-pointer hover:scale-110 transition-transform"
                style={{ backgroundColor: rc }}
                title={rc}
              />
            ))}
          </div>
        </div>
      )}

      {/* Stroke Width & Brush Opacity */}
      {activeTool !== "eraser" && activeTool !== "text" && (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <div className="flex items-center justify-between">
            <Label className="text-[10px]">Stroke Width</Label>
            <span className="font-mono text-[11px] text-cyan-300">
              {strokeWidth}px
            </span>
          </div>
          <Slider
            value={[strokeWidth]}
            min={1}
            max={36}
            step={1}
            onValueChange={([v]) => {
              if (v !== undefined) {
                setStrokeWidth(v);
                onApplyStyleToSelected?.({ strokeWidth: v });
              }
            }}
          />

          {activeTool === "brush" && (
            <>
              <div className="flex items-center justify-between pt-1">
                <Label className="text-[10px]">Brush Opacity</Label>
                <span className="font-mono text-[11px] text-cyan-300">
                  {Math.round(brushOpacity * 100)}%
                </span>
              </div>
              <Slider
                value={[Math.round(brushOpacity * 100)]}
                min={10}
                max={100}
                step={5}
                onValueChange={([v]) => {
                  if (v !== undefined) setBrushOpacity(v / 100);
                }}
              />
            </>
          )}
        </div>
      )}

      {/* Eraser Controls */}
      {activeTool === "eraser" && (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <Label className="text-[10px]">Eraser Mode</Label>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setEraserMode("segment")}
              className={`rounded-lg py-1 text-[11px] font-medium cursor-pointer ${
                eraserMode === "segment"
                  ? "bg-violet-600 text-white"
                  : "bg-white/5 text-slate-400"
              }`}
            >
              Segment
            </button>
            <button
              type="button"
              onClick={() => setEraserMode("object")}
              className={`rounded-lg py-1 text-[11px] font-medium cursor-pointer ${
                eraserMode === "object"
                  ? "bg-violet-600 text-white"
                  : "bg-white/5 text-slate-400"
              }`}
            >
              Whole Object
            </button>
          </div>
          <div className="flex items-center justify-between pt-1">
            <Label className="text-[10px]">Eraser Size</Label>
            <span className="font-mono text-[11px] text-cyan-300">
              {eraserRadius}px
            </span>
          </div>
          <Slider
            value={[eraserRadius]}
            min={6}
            max={48}
            step={2}
            onValueChange={([v]) => {
              if (v !== undefined) setEraserRadius(v);
            }}
          />
        </div>
      )}

      {/* Text Styling */}
      {(activeTool === "text" || hasTextSelected) && (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <Label className="text-[10px]">Typography</Label>
          <select
            value={fontFamily}
            onChange={(e) => {
              setFontFamily(e.target.value);
              onApplyStyleToSelected?.({ fontFamily: e.target.value });
            }}
            className="h-8 w-full rounded-lg border border-white/15 bg-slate-950/70 px-2 text-xs text-white"
          >
            <option value="Inter">Inter (Clean Sans)</option>
            <option value="Space Grotesk">Space Grotesk (Gaming)</option>
            <option value="JetBrains Mono">JetBrains Mono</option>
            <option value="Georgia">Georgia (Serif)</option>
          </select>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400">Size: {fontSize}px</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant={fontBold ? "default" : "ghost"}
                size="icon"
                className="h-7 w-7"
                onClick={() => {
                  const nextBold = !fontBold;
                  setFontBold(nextBold);
                  const style =
                    nextBold && fontItalic
                      ? "bold italic"
                      : nextBold
                        ? "bold"
                        : fontItalic
                          ? "italic"
                          : "normal";
                  onApplyStyleToSelected?.({ fontStyle: style });
                }}
              >
                <Bold className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant={fontItalic ? "default" : "ghost"}
                size="icon"
                className="h-7 w-7"
                onClick={() => {
                  const nextItalic = !fontItalic;
                  setFontItalic(nextItalic);
                  const style =
                    fontBold && nextItalic
                      ? "bold italic"
                      : fontBold
                        ? "bold"
                        : nextItalic
                          ? "italic"
                          : "normal";
                  onApplyStyleToSelected?.({ fontStyle: style });
                }}
              >
                <Italic className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <Slider
            value={[fontSize]}
            min={12}
            max={72}
            step={2}
            onValueChange={([v]) => {
              if (v !== undefined) {
                setFontSize(v);
                onApplyStyleToSelected?.({ fontSize: v });
              }
            }}
          />
          <div className="grid grid-cols-3 gap-1">
            {(["left", "center", "right"] as const).map((align) => (
              <Button
                key={align}
                type="button"
                variant={textAlign === align ? "default" : "ghost"}
                size="sm"
                className="h-7"
                onClick={() => {
                  setTextAlign(align);
                  onApplyStyleToSelected?.({ textAlign: align });
                }}
              >
                {align === "left" && <AlignLeft className="h-3.5 w-3.5" />}
                {align === "center" && <AlignCenter className="h-3.5 w-3.5" />}
                {align === "right" && <AlignRight className="h-3.5 w-3.5" />}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Selected Object Actions */}
      {selectedCount > 0 && (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <Label className="text-[10px]">
            Selection ({selectedCount} item{selectedCount > 1 ? "s" : ""})
          </Label>
          <div className="grid grid-cols-4 gap-1">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="h-8 w-full"
              onClick={onDuplicateSelected}
              title="Duplicate"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="h-8 w-full"
              onClick={onBringForward}
              title="Bring Forward"
            >
              <Layers className="h-3.5 w-3.5 text-cyan-300" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="h-8 w-full"
              onClick={onSendBackward}
              title="Send Backward"
            >
              <Layers className="h-3.5 w-3.5 opacity-60" />
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="h-8 w-full"
              onClick={onDeleteSelected}
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>

          {(selectedCount > 1 || hasGroupSelected) && (
            <div className="grid grid-cols-2 gap-1.5">
              {selectedCount > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onGroupSelected}
                >
                  <Group className="h-3.5 w-3.5" />
                  Group
                </Button>
              )}
              {hasGroupSelected && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onUngroupSelected}
                >
                  <Ungroup className="h-3.5 w-3.5" />
                  Ungroup
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Board Surface quick presets */}
      <div className="space-y-1.5 border-t border-white/10 pt-2">
        <Label className="text-[10px]">Board Surface</Label>
        <div className="flex items-center gap-1.5">
          {BOARD_BACKGROUND_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => setBackgroundColor(preset.value)}
              title={preset.label}
              className={`h-5 w-5 rounded-md border cursor-pointer ${
                backgroundColor === preset.value
                  ? "border-cyan-400 ring-2 ring-cyan-400/40"
                  : "border-white/20"
              }`}
              style={{ backgroundColor: preset.value }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
