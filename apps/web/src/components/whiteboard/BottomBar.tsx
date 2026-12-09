"use client";

import React from "react";
import {
  CheckCircle2,
  CloudOff,
  Download,
  Grid3X3,
  Loader2,
  Maximize2,
  Redo2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useWhiteboardStore } from "@/stores/whiteboard-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface BottomBarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToScreen: () => void;
  onOpenExport: () => void;
}

export function BottomBar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
  onOpenExport,
}: BottomBarProps) {
  const {
    stageScale,
    showGrid,
    gridStyle,
    saveStatus,
    setShowGrid,
    setGridStyle,
  } = useWhiteboardStore();

  const cycleGrid = () => {
    if (!showGrid) {
      setShowGrid(true);
      setGridStyle("dots");
    } else if (gridStyle === "dots") {
      setGridStyle("lines");
    } else {
      setShowGrid(false);
    }
  };

  const renderStatus = () => {
    switch (saveStatus) {
      case "synced":
        return (
          <Badge variant="success" className="text-[11px]">
            <CheckCircle2 className="h-3 w-3" />
            Synced
          </Badge>
        );
      case "saving":
        return (
          <Badge variant="cyan" className="text-[11px]">
            <Loader2 className="h-3 w-3 animate-spin" />
            Saving
          </Badge>
        );
      case "reconnecting":
      case "connecting":
        return (
          <Badge variant="warning" className="text-[11px]">
            <Loader2 className="h-3 w-3 animate-spin" />
            {saveStatus === "connecting" ? "Connecting" : "Reconnecting"}
          </Badge>
        );
      case "offline":
        return (
          <Badge variant="destructive" className="text-[11px]">
            <CloudOff className="h-3 w-3" />
            Offline Cache
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary" className="text-[11px]">
            Local Mode
          </Badge>
        );
    }
  };

  return (
    <div className="glass-toolbar pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl px-2.5 py-1.5 text-xs">
      {/* Undo / Redo */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo"
          >
            <Undo2 className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Undo (Ctrl+Z)</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo"
          >
            <Redo2 className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Redo (Ctrl+Y)</TooltipContent>
      </Tooltip>

      <div className="mx-1 h-4 w-px bg-white/10" />

      {/* Zoom Controls */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={onZoomOut}
        aria-label="Zoom Out"
      >
        <ZoomOut className="h-4 w-4" />
      </Button>
      <span className="min-w-[46px] text-center font-mono text-[11px] font-semibold text-slate-200">
        {Math.round(stageScale * 100)}%
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={onZoomIn}
        aria-label="Zoom In"
      >
        <ZoomIn className="h-4 w-4" />
      </Button>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onFitToScreen}
            aria-label="Fit to Screen"
          >
            <Maximize2 className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Fit to Screen</TooltipContent>
      </Tooltip>

      <div className="mx-1 hidden h-4 w-px bg-white/10 sm:block" />

      {/* Grid toggle */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={showGrid ? "secondary" : "ghost"}
            size="icon"
            className="h-8 w-8"
            onClick={cycleGrid}
            aria-label="Toggle Grid"
          >
            <Grid3X3 className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          Grid: {showGrid ? gridStyle : "off"} (click to cycle)
        </TooltipContent>
      </Tooltip>

      {/* Export Board */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 px-2.5 text-xs"
        onClick={onOpenExport}
      >
        <Download className="h-3.5 w-3.5 text-cyan-400" />
        <span className="hidden sm:inline">Export</span>
      </Button>

      <div className="ml-1 hidden sm:block">{renderStatus()}</div>
    </div>
  );
}
