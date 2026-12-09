"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { IndexeddbPersistence } from "y-indexeddb";
import {
  pickCursorColor,
  type AwarenessState,
  type BoardElement,
  type EphemeralPreviewElement,
  type RoomRole,
} from "@drawspace/shared";
import { toast } from "sonner";
import { useWhiteboardStore } from "@/stores/whiteboard-store";
import type { BoardBatchChange } from "@/components/whiteboard/WhiteboardCanvas";

const LOCAL_TX_ORIGIN = "drawspace-local-client";

interface UseYjsBoardControllerParams {
  roomId: string;
  initialToken: string;
  collabUrl: string;
  user: {
    id: string;
    username: string;
    avatarUrl: string | null;
    role: RoomRole;
    isGuest: boolean;
  };
  onKickedOrBanned?: (reason: string) => void;
  onRemoteLockChanged?: (locked: boolean) => void;
}

export function useYjsBoardController({
  roomId,
  initialToken,
  collabUrl,
  user,
  onKickedOrBanned,
  onRemoteLockChanged,
}: UseYjsBoardControllerParams) {
  const [elements, setElements] = useState<BoardElement[]>([]);
  const [awarenessPeers, setAwarenessPeers] = useState<
    Array<{ clientId: number; state: AwarenessState }>
  >([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const {
    activeTool,
    strokeColor,
    setSaveStatus,
    setBackgroundColor,
  } = useWhiteboardStore();

  const ydocRef = useRef<Y.Doc | null>(null);
  const yElementsRef = useRef<Y.Map<BoardElement> | null>(null);
  const yMetaRef = useRef<Y.Map<unknown> | null>(null);
  const undoManagerRef = useRef<Y.UndoManager | null>(null);
  const providerRef = useRef<HocuspocusProvider | null>(null);

  const lastCursorSentRef = useRef<number>(0);
  const lastPreviewSentRef = useRef<number>(0);
  const saveTimerRef = useRef<number | null>(null);
  const peersRafRef = useRef<number | null>(null);
  const elementsRafRef = useRef<number | null>(null);

  const myColor = useMemo(() => pickCursorColor(user.id), [user.id]);

  // Initialize Y.Doc + IndexedDB cache + HocuspocusProvider
  useEffect(() => {
    const docName = `room:${roomId}`;
    const ydoc = new Y.Doc();
    const yElements = ydoc.getMap<BoardElement>("elements");
    const yMeta = ydoc.getMap<unknown>("boardMeta");
    const undoManager = new Y.UndoManager(yElements, {
      trackedOrigins: new Set([LOCAL_TX_ORIGIN]),
      captureTimeout: 350,
    });

    ydocRef.current = ydoc;
    yElementsRef.current = yElements;
    yMetaRef.current = yMeta;
    undoManagerRef.current = undoManager;

    setSaveStatus("connecting");

    const idb = new IndexeddbPersistence(docName, ydoc);
    idb.on("synced", () => {
      setElements(Array.from(yElements.values()));
    });

    let activeToken = initialToken;
    const provider = new HocuspocusProvider({
      url: collabUrl,
      name: docName,
      document: ydoc,
      token: async () => {
        if (activeToken) {
          const t = activeToken;
          activeToken = "";
          return t;
        }
        try {
          const res = await fetch("/api/collab/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ roomId }),
          });
          if (!res.ok) {
            throw new Error("Token refresh denied");
          }
          const json = (await res.json()) as { token?: string };
          return json.token ?? initialToken;
        } catch {
          return initialToken;
        }
      },
      onAuthenticated: () => {
        const current = provider.awareness?.getLocalState();
        if (provider.awareness && current) {
          provider.awareness.setLocalState({
            ...current,
            lastActiveAt: Date.now(),
          });
        }
        refreshPeers();
      },
      onStatus: ({ status }) => {
        if (status === "connected") {
          setSaveStatus("synced");
        } else if (status === "connecting") {
          setSaveStatus("reconnecting");
        } else {
          setSaveStatus("offline");
        }
      },
      onSynced: ({ state }) => {
        if (state) {
          setSaveStatus("synced");
          setElements(Array.from(yElements.values()));
          refreshPeers();
        }
      },
      onAuthenticationFailed: ({ reason }) => {
        toast.error(reason || "Collaboration authentication rejected.");
        onKickedOrBanned?.(reason || "Access denied");
      },
      onClose: ({ event }) => {
        if (event.code === 4403) {
          toast.error("You were removed from this room by a moderator.");
          onKickedOrBanned?.("Removed from room");
        } else if (event.code === 4404) {
          toast.info("This room was deleted by its owner.");
          onKickedOrBanned?.("Room deleted");
        }
      },
    });

    providerRef.current = provider;

    const syncElements = () => {
      if (elementsRafRef.current) return;
      elementsRafRef.current = window.requestAnimationFrame(() => {
        elementsRafRef.current = null;
        setElements(Array.from(yElements.values()));
      });
    };

    const syncMeta = () => {
      const bg = yMeta.get("backgroundColor");
      if (typeof bg === "string") setBackgroundColor(bg);
      const locked = yMeta.get("isLocked");
      if (typeof locked === "boolean") onRemoteLockChanged?.(locked);
    };

    const updateUndoFlags = () => {
      setCanUndo(undoManager.canUndo());
      setCanRedo(undoManager.canRedo());
    };

    yElements.observe(syncElements);
    yMeta.observe(syncMeta);
    undoManager.on("stack-item-added", updateUndoFlags);
    undoManager.on("stack-item-popped", updateUndoFlags);
    undoManager.on("stack-cleared", updateUndoFlags);

    // Seed local Awareness profile
    provider.awareness?.setLocalState({
      user: {
        id: user.id,
        username: user.username,
        avatarUrl: user.avatarUrl,
        color: myColor,
        role: user.role,
        isGuest: user.isGuest,
      },
      cursor: null,
      activeTool,
      activeColor: strokeColor,
      isDrawing: false,
      previewElement: null,
      lastActiveAt: Date.now(),
    } satisfies AwarenessState);

    const refreshPeers = () => {
      if (peersRafRef.current) return;
      peersRafRef.current = window.requestAnimationFrame(() => {
        peersRafRef.current = null;
        const awareness = provider.awareness;
        if (!awareness) return;
        const now = Date.now();
        const peers: Array<{ clientId: number; state: AwarenessState }> = [];
        awareness.getStates().forEach((rawState, clientId) => {
          if (clientId === awareness.clientID) return;
          const st = rawState as Partial<AwarenessState>;
          if (!st?.user?.id) return;
          const lastUpdated = awareness.meta.get(clientId)?.lastUpdated;
          if (typeof lastUpdated === "number" && now - lastUpdated > 60_000) return;
          peers.push({ clientId, state: st as AwarenessState });
        });
        setAwarenessPeers(peers);
      });
    };

    provider.awareness?.on("change", refreshPeers);
    refreshPeers();
    const heartbeat = window.setInterval(() => {
      const awareness = provider.awareness;
      if (!awareness) return;
      const current = awareness.getLocalState();
      if (current) {
        awareness.setLocalState({ ...current, lastActiveAt: Date.now() });
      }
      refreshPeers();
    }, 10_000);

    return () => {
      window.clearInterval(heartbeat);
      if (peersRafRef.current) {
        window.cancelAnimationFrame(peersRafRef.current);
        peersRafRef.current = null;
      }
      if (elementsRafRef.current) {
        window.cancelAnimationFrame(elementsRafRef.current);
        elementsRafRef.current = null;
      }
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      provider.awareness?.off("change", refreshPeers);
      yElements.unobserve(syncElements);
      yMeta.unobserve(syncMeta);
      undoManager.destroy();
      provider.destroy();

      void idb.destroy();
      ydoc.destroy();
      ydocRef.current = null;
      yElementsRef.current = null;
      yMetaRef.current = null;
      undoManagerRef.current = null;
      providerRef.current = null;
    };
    // Intentionally initialize once per room session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, collabUrl, user.id]);

  // Keep Awareness tool and color synchronized when local controls change
  useEffect(() => {
    const awareness = providerRef.current?.awareness;
    if (!awareness) return;
    const current = (awareness.getLocalState() as Partial<AwarenessState> | null) ?? {};
    awareness.setLocalState({
      ...current,
      activeTool,
      activeColor: strokeColor,
      lastActiveAt: Date.now(),
    });
  }, [activeTool, strokeColor]);

  const markSyncedSoon = useCallback(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (providerRef.current?.isSynced) setSaveStatus("synced");
    }, 250);
  }, [setSaveStatus]);

  const upsertElement = useCallback(
    (el: BoardElement) => {
      const ydoc = ydocRef.current;
      const yElements = yElementsRef.current;
      if (!ydoc || !yElements) return;

      setSaveStatus("saving");
      ydoc.transact(() => {
        yElements.set(el.id, el);
      }, LOCAL_TX_ORIGIN);
      markSyncedSoon();
    },
    [markSyncedSoon, setSaveStatus]
  );

  const updateElement = useCallback(
    (id: string, updates: Partial<BoardElement>) => {
      const ydoc = ydocRef.current;
      const yElements = yElementsRef.current;
      if (!ydoc || !yElements) return;

      const current = yElements.get(id);
      if (!current) return;

      setSaveStatus("saving");
      ydoc.transact(() => {
        yElements.set(id, { ...current, ...updates } as BoardElement);
      }, LOCAL_TX_ORIGIN);
      markSyncedSoon();
    },
    [markSyncedSoon, setSaveStatus]
  );

  const applyBatch = useCallback(
    (change: BoardBatchChange) => {
      const ydoc = ydocRef.current;
      const yElements = yElementsRef.current;
      if (!ydoc || !yElements) return;

      setSaveStatus("saving");
      ydoc.transact(() => {
        for (const id of change.removeIds ?? []) {
          yElements.delete(id);
        }
        for (const el of change.upsert ?? []) {
          yElements.set(el.id, el);
        }
      }, LOCAL_TX_ORIGIN);
      markSyncedSoon();
    },
    [markSyncedSoon, setSaveStatus]
  );

  const setSharedBackgroundColor = useCallback((color: string) => {
    const ydoc = ydocRef.current;
    const yMeta = yMetaRef.current;
    if (!ydoc || !yMeta) return;
    ydoc.transact(() => {
      yMeta.set("backgroundColor", color);
    }, LOCAL_TX_ORIGIN);
  }, []);

  const clearBoard = useCallback(() => {
    const ydoc = ydocRef.current;
    const yElements = yElementsRef.current;
    if (!ydoc || !yElements) return;
    ydoc.transact(() => {
      for (const key of Array.from(yElements.keys())) {
        yElements.delete(key);
      }
    }, LOCAL_TX_ORIGIN);
  }, []);

  const undo = useCallback(() => {
    undoManagerRef.current?.undo();
  }, []);

  const redo = useCallback(() => {
    undoManagerRef.current?.redo();
  }, []);

  const patchLocalAwareness = useCallback((patch: Partial<AwarenessState>) => {
    const awareness = providerRef.current?.awareness;
    if (!awareness) return;
    const current = (awareness.getLocalState() as Partial<AwarenessState> | null) ?? {};
    awareness.setLocalState({
      ...current,
      ...patch,
      lastActiveAt: Date.now(),
    });
  }, []);

  const setCursorPosition = useCallback(
    (worldPos: { x: number; y: number } | null) => {
      const now = performance.now();
      if (worldPos && now - lastCursorSentRef.current < 32) return;
      lastCursorSentRef.current = now;
      patchLocalAwareness({ cursor: worldPos });
    },
    [patchLocalAwareness]
  );

  const setPreviewElement = useCallback(
    (preview: EphemeralPreviewElement | null) => {
      const now = performance.now();
      if (preview && now - lastPreviewSentRef.current < 40) return;
      lastPreviewSentRef.current = now;
      patchLocalAwareness({
        isDrawing: Boolean(preview),
        previewElement: preview,
      });
    },
    [patchLocalAwareness]
  );

  const encodeCurrentDocState = useCallback((): Uint8Array | null => {
    if (!ydocRef.current) return null;
    return Y.encodeStateAsUpdate(ydocRef.current);
  }, []);

  const restoreDocStateBase64 = useCallback((base64: string) => {
    const ydoc = ydocRef.current;
    const yElements = yElementsRef.current;
    if (!ydoc || !yElements) return;

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    const tempDoc = new Y.Doc();
    Y.applyUpdate(tempDoc, bytes);
    const tempElements = tempDoc.getMap<BoardElement>("elements");

    ydoc.transact(() => {
      for (const key of Array.from(yElements.keys())) {
        yElements.delete(key);
      }
      tempElements.forEach((val, key) => {
        yElements.set(key, val);
      });
    }, LOCAL_TX_ORIGIN);
    tempDoc.destroy();
  }, []);

  return {
    elements,
    awarenessPeers,
    myColor,
    canUndo,
    canRedo,
    upsertElement,
    updateElement,
    applyBatch,
    setSharedBackgroundColor,
    clearBoard,
    undo,
    redo,
    setCursorPosition,
    setPreviewElement,
    encodeCurrentDocState,
    restoreDocStateBase64,
  };
}
