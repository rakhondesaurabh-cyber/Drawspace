"use client";

import React, { useState } from "react";
import type { BoardElement } from "@drawspace/shared";
import { Download, FileCode, FileImage, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  exportBoardToPdf,
  exportBoardToPng,
  exportBoardToSvg,
  triggerDataUrlDownload,
  triggerTextDownload,
} from "@/lib/export/board-exporter";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomName: string;
  roomCode: string;
  elements: BoardElement[];
  backgroundColor: string;
}

export function ExportModal({
  open,
  onOpenChange,
  roomName,
  roomCode,
  elements,
  backgroundColor,
}: ExportModalProps) {
  const [exporting, setExporting] = useState<"png" | "svg" | "pdf" | null>(null);

  const baseName = `${roomName.replace(/[^a-zA-Z0-9_-]/g, "_")}_${roomCode}`;

  const handleExportPng = async () => {
    setExporting("png");
    try {
      const { dataUrl } = await exportBoardToPng(elements, backgroundColor);
      triggerDataUrlDownload(dataUrl, `${baseName}.png`);
      toast.success("Exported clean PNG!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PNG export failed");
    } finally {
      setExporting(null);
    }
  };

  const handleExportSvg = () => {
    setExporting("svg");
    try {
      const svg = exportBoardToSvg(elements, backgroundColor);
      triggerTextDownload(svg, `${baseName}.svg`, "image/svg+xml;charset=utf-8");
      toast.success("Exported vector SVG!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "SVG export failed");
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting("pdf");
    try {
      await exportBoardToPdf(elements, backgroundColor, baseName);
      toast.success("Exported PDF document!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF export failed");
    } finally {
      setExporting(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-5 w-5 text-cyan-400" />
            Export Whiteboard
          </DialogTitle>
          <DialogDescription>
            Exports pure canvas content ({elements.length} element
            {elements.length === 1 ? "" : "s"}) without UI panels, grid, or cursors.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-2">
          <Button
            type="button"
            variant="outline"
            className="h-14 w-full justify-start gap-3 px-4"
            disabled={exporting !== null}
            onClick={() => void handleExportPng()}
          >
            {exporting === "png" ? (
              <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
            ) : (
              <FileImage className="h-5 w-5 text-cyan-400" />
            )}
            <div className="text-left">
              <p className="font-semibold text-white">High-DPI PNG Image</p>
              <p className="text-xs text-slate-400">
                2x crisp raster image fitted to your drawings
              </p>
            </div>
          </Button>

          <Button
            type="button"
            variant="outline"
            className="h-14 w-full justify-start gap-3 px-4"
            disabled={exporting !== null}
            onClick={handleExportSvg}
          >
            {exporting === "svg" ? (
              <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
            ) : (
              <FileCode className="h-5 w-5 text-violet-400" />
            )}
            <div className="text-left">
              <p className="font-semibold text-white">Vector SVG</p>
              <p className="text-xs text-slate-400">
                Infinite-resolution scalable vector paths and shapes
              </p>
            </div>
          </Button>

          <Button
            type="button"
            variant="outline"
            className="h-14 w-full justify-start gap-3 px-4"
            disabled={exporting !== null}
            onClick={() => void handleExportPdf()}
          >
            {exporting === "pdf" ? (
              <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
            ) : (
              <FileText className="h-5 w-5 text-blue-400" />
            )}
            <div className="text-left">
              <p className="font-semibold text-white">PDF Document</p>
              <p className="text-xs text-slate-400">
                Auto-oriented page sized to your whiteboard content
              </p>
            </div>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
