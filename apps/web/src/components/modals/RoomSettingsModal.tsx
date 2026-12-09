"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BOARD_BACKGROUND_PRESETS,
  canClearBoard,
  canManageRoomSettings,
  type RoomRole,
  type RoomSummary,
} from "@drawspace/shared";
import {
  History,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Settings,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

interface SnapshotSummary {
  id: string;
  version: number;
  is_manual: boolean;
  created_at: string;
}

interface RoomSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: RoomSummary;
  myRole: RoomRole;
  isLocked: boolean;
  onRoomUpdated: (updates: {
    roomName: string;
    description: string;
    isPublic: boolean;
    isLocked: boolean;
    maxPlayers: number;
    backgroundColor: string;
  }) => void;
  onClearBoard: () => void;
  onDeleteRoom?: () => Promise<void>;
  encodeCurrentDocState: () => Uint8Array | null;
  onRestoreDocStateBase64: (base64: string) => void;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function RoomSettingsModal({
  open,
  onOpenChange,
  room,
  myRole,
  isLocked: initialLocked,
  onRoomUpdated,
  onClearBoard,
  onDeleteRoom,
  encodeCurrentDocState,
  onRestoreDocStateBase64,
}: RoomSettingsModalProps) {
  const [roomName, setRoomName] = useState(room.roomName);
  const [description, setDescription] = useState(room.description);
  const [isPublic, setIsPublic] = useState(room.isPublic);
  const [isLocked, setIsLocked] = useState(initialLocked);
  const [maxPlayers, setMaxPlayers] = useState(room.maxPlayers);
  const [backgroundColor, setBackgroundColor] = useState(room.backgroundColor);

  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);
  const [deletingRoom, setDeletingRoom] = useState(false);
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [savingCheckpoint, setSavingCheckpoint] = useState(false);
  const [prevInitialLocked, setPrevInitialLocked] = useState(initialLocked);

  if (initialLocked !== prevInitialLocked) {
    setPrevInitialLocked(initialLocked);
    setIsLocked(initialLocked);
  }

  const canManage = canManageRoomSettings(myRole);
  const canModerate = canClearBoard(myRole);

  const loadSnapshots = useCallback(async () => {
    setLoadingSnapshots(true);
    try {
      const res = await fetch(`/api/rooms/${room.id}/snapshots`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { snapshots?: SnapshotSummary[] };
      setSnapshots(data.snapshots ?? []);
    } finally {
      setLoadingSnapshots(false);
    }
  }, [room.id]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(`/api/rooms/${room.id}/snapshots`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { snapshots?: SnapshotSummary[] } | null) => {
        if (!cancelled && data?.snapshots) {
          setSnapshots(data.snapshots);
        }
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [open, room.id]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/rooms/${room.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomName,
          description,
          isPublic,
          isLocked,
          maxPlayers,
          backgroundColor,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to update room");

      onRoomUpdated({
        roomName,
        description,
        isPublic,
        isLocked,
        maxPlayers,
        backgroundColor,
      });
      toast.success("Room settings saved!");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCheckpoint = async () => {
    const bytes = encodeCurrentDocState();
    if (!bytes) {
      toast.error("Board document is still syncing.");
      return;
    }
    setSavingCheckpoint(true);
    try {
      const res = await fetch(`/api/rooms/${room.id}/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkpoint",
          documentStateBase64: uint8ToBase64(bytes),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to save checkpoint");
      toast.success("Snapshot checkpoint saved!");
      void loadSnapshots();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Snapshot error");
    } finally {
      setSavingCheckpoint(false);
    }
  };

  const handleRestoreSnapshot = async (snapshotId: string) => {
    try {
      const res = await fetch(`/api/rooms/${room.id}/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "restore",
          snapshotId,
        }),
      });
      const json = (await res.json()) as {
        documentStateBase64?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Restore failed");
      if (json.documentStateBase64) {
        onRestoreDocStateBase64(json.documentStateBase64);
      }
      toast.success("Restored previous board snapshot!");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not restore snapshot");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setConfirmClear(false);
          setConfirmDeleteRoom(false);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-violet-400" />
            Room Controls & History
          </DialogTitle>
          <DialogDescription>
            Manage room permissions, board lock, snapshots, and clear controls.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue={canManage ? "general" : "snapshots"}>
          <TabsList className="w-full">
            {canManage && <TabsTrigger value="general">Settings</TabsTrigger>}
            <TabsTrigger value="snapshots">Snapshots</TabsTrigger>
            {canModerate && <TabsTrigger value="danger">Board Actions</TabsTrigger>}
          </TabsList>

          {canManage && (
            <TabsContent value="general">
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-room-name">Room Name</Label>
                  <Input
                    id="edit-room-name"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={60}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-room-desc">Description</Label>
                  <Textarea
                    id="edit-room-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={240}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-max-players">Max Players</Label>
                    <Input
                      id="edit-max-players"
                      type="number"
                      min={2}
                      max={100}
                      value={maxPlayers}
                      onChange={(e) =>
                        setMaxPlayers(Math.max(2, Math.min(100, Number(e.target.value) || 2)))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Default Background</Label>
                    <div className="flex items-center gap-2 pt-1.5">
                      {BOARD_BACKGROUND_PRESETS.map((p) => (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setBackgroundColor(p.value)}
                          className={`h-7 w-7 rounded-lg border cursor-pointer ${
                            backgroundColor === p.value
                              ? "border-cyan-400 ring-2 ring-cyan-400/50"
                              : "border-white/20"
                          }`}
                          style={{ backgroundColor: p.value }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-white">Public Lobby Room</p>
                    <p className="text-xs text-slate-400">
                      Visible on the public room directory
                    </p>
                  </div>
                  <Switch checked={isPublic} onCheckedChange={setIsPublic} />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-amber-400" />
                    <div>
                      <p className="text-sm font-medium text-white">Lock Board</p>
                      <p className="text-xs text-slate-400">
                        Only Owner & Moderators can draw when locked
                      </p>
                    </div>
                  </div>
                  <Switch checked={isLocked} onCheckedChange={setIsLocked} />
                </div>

                <Button type="submit" className="w-full" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Room Settings
                </Button>
              </form>
            </TabsContent>
          )}

          <TabsContent value="snapshots" className="space-y-3">
            {canModerate && (
              <Button
                type="button"
                variant="cyan"
                className="w-full"
                disabled={savingCheckpoint}
                onClick={() => void handleCreateCheckpoint()}
              >
                {savingCheckpoint ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Board Checkpoint Now
              </Button>
            )}

            <div className="max-h-60 space-y-2 overflow-y-auto">
              {loadingSnapshots ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Loading snapshots...
                </div>
              ) : snapshots.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-slate-400">
                  No saved snapshots yet. Auto-save runs continuously while connected to Hocuspocus.
                </div>
              ) : (
                snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <History className="h-4 w-4 text-cyan-400" />
                      <div>
                        <p className="font-semibold text-white">
                          Version #{snap.version}
                          {snap.is_manual && (
                            <Badge variant="default" className="ml-2 text-[9px] py-0">
                              Checkpoint
                            </Badge>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {new Date(snap.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {canModerate && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleRestoreSnapshot(snap.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          {canModerate && (
            <TabsContent value="danger" className="space-y-4">
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 space-y-3">
                <p className="text-sm font-semibold text-red-200">
                  Clear Entire Whiteboard
                </p>
                <p className="text-xs text-red-200/80">
                  Removes all drawings, shapes, text, and stickers for all connected players.
                  Save a checkpoint first if you want a restore point.
                </p>

                {!confirmClear ? (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setConfirmClear(true)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear Board...
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => {
                        onClearBoard();
                        setConfirmClear(false);
                        onOpenChange(false);
                        toast.success("Whiteboard cleared for all participants.");
                      }}
                    >
                      Confirm Clear All
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setConfirmClear(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </div>

              {canManage && onDeleteRoom && (
                <div className="rounded-xl border border-red-500/40 bg-red-950/35 p-4 space-y-3">
                  <p className="text-sm font-semibold text-red-200">
                    Delete Room Permanently
                  </p>
                  <p className="text-xs text-red-200/80">
                    Permanently deletes this room, removes all participants, and erases
                    saved snapshots, drawings, and chat messages.
                  </p>

                  {!confirmDeleteRoom ? (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => setConfirmDeleteRoom(true)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete Room...
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={deletingRoom}
                        onClick={async () => {
                          setDeletingRoom(true);
                          try {
                            await onDeleteRoom();
                          } finally {
                            setDeletingRoom(false);
                          }
                        }}
                      >
                        {deletingRoom && <Loader2 className="h-4 w-4 animate-spin" />}
                        Confirm Delete Room
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={deletingRoom}
                        onClick={() => setConfirmDeleteRoom(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </TabsContent>
          )}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
