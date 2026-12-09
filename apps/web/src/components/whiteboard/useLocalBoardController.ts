"use client";

import { useCallback, useRef, useState } from "react";
import type { BoardElement } from "@drawspace/shared";
import type { BoardBatchChange } from "./WhiteboardCanvas";

export interface BoardHistoryController {
  elements: BoardElement[];
  canUndo: boolean;
  canRedo: boolean;
  upsertElement: (el: BoardElement) => void;
  updateElement: (id: string, updates: Partial<BoardElement>) => void;
  applyBatch: (change: BoardBatchChange) => void;
  clearBoard: () => void;
  undo: () => void;
  redo: () => void;
}

export function useLocalBoardController(
  initialElements: BoardElement[] = []
): BoardHistoryController {
  const [elements, setElements] = useState<BoardElement[]>(initialElements);
  const [historyFlags, setHistoryFlags] = useState({ canUndo: false, canRedo: false });
  const undoStack = useRef<BoardElement[][]>([]);
  const redoStack = useRef<BoardElement[][]>([]);

  const syncFlags = () => {
    setHistoryFlags({
      canUndo: undoStack.current.length > 0,
      canRedo: redoStack.current.length > 0,
    });
  };

  const commit = useCallback((updater: (prev: BoardElement[]) => BoardElement[]) => {
    setElements((prev) => {
      undoStack.current.push(prev);
      if (undoStack.current.length > 60) undoStack.current.shift();
      redoStack.current = [];
      return updater(prev);
    });
    syncFlags();
  }, []);

  const upsertElement = useCallback(
    (el: BoardElement) => {
      commit((prev) => {
        const idx = prev.findIndex((item) => item.id === el.id);
        if (idx === -1) return [...prev, el];
        const copy = [...prev];
        copy[idx] = el;
        return copy;
      });
    },
    [commit]
  );

  const updateElement = useCallback(
    (id: string, updates: Partial<BoardElement>) => {
      commit((prev) =>
        prev.map((item) =>
          item.id === id ? ({ ...item, ...updates } as BoardElement) : item
        )
      );
    },
    [commit]
  );

  const applyBatch = useCallback(
    (change: BoardBatchChange) => {
      commit((prev) => {
        const removeSet = new Set(change.removeIds ?? []);
        const filtered = prev.filter((e) => !removeSet.has(e.id));
        if (!change.upsert || change.upsert.length === 0) return filtered;

        const map = new Map(filtered.map((e) => [e.id, e]));
        for (const item of change.upsert) {
          map.set(item.id, item);
        }
        return Array.from(map.values());
      });
    },
    [commit]
  );

  const clearBoard = useCallback(() => {
    commit(() => []);
  }, [commit]);

  const undo = useCallback(() => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    setElements((current) => {
      redoStack.current.push(current);
      return prev;
    });
    syncFlags();
  }, []);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    setElements((current) => {
      undoStack.current.push(current);
      return next;
    });
    syncFlags();
  }, []);

  return {
    elements,
    canUndo: historyFlags.canUndo,
    canRedo: historyFlags.canRedo,
    upsertElement,
    updateElement,
    applyBatch,
    clearBoard,
    undo,
    redo,
  };
}
