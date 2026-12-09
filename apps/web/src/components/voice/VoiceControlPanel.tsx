"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
} from "livekit-client";
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Volume2,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

export interface VoiceParticipantState {
  identity: string;
  name: string;
  isMuted: boolean;
  isSpeaking: boolean;
  volume: number;
}

interface VoiceControlPanelProps {
  roomId: string;
  onVoiceParticipantsChange?: (states: Record<string, VoiceParticipantState>) => void;
}

export function VoiceControlPanel({
  roomId,
  onVoiceParticipantsChange,
}: VoiceControlPanelProps) {
  const [status, setStatus] = useState<
    "disconnected" | "connecting" | "connected" | "reconnecting" | "error"
  >("disconnected");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [canPlaybackAudio, setCanPlaybackAudio] = useState(true);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [expanded, setExpanded] = useState(false);
  const [localIdentity, setLocalIdentity] = useState<string | null>(null);
  const [participants, setParticipants] = useState<
    Record<string, VoiceParticipantState>
  >({});

  const roomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement | null>(null);
  const audioElementsRef = useRef<Map<string, HTMLMediaElement[]>>(new Map());
  const volumesRef = useRef<Map<string, number>>(new Map());
  const pushToTalkRef = useRef(false);
  const pttActiveKeyRef = useRef(false);

  const syncParticipants = useCallback(
    (room: Room) => {
      const next: Record<string, VoiceParticipantState> = {};

      const addParticipant = (
        identity: string,
        name: string,
        muted: boolean,
        speaking: boolean
      ) => {
        next[identity] = {
          identity,
          name: name || "Player",
          isMuted: muted,
          isSpeaking: speaking,
          volume: volumesRef.current.get(identity) ?? 1,
        };
      };

      const lp = room.localParticipant;
      addParticipant(
        lp.identity,
        lp.name || "You",
        !lp.isMicrophoneEnabled,
        lp.isSpeaking
      );

      room.remoteParticipants.forEach((rp) => {
        addParticipant(
          rp.identity,
          rp.name || "Player",
          !rp.isMicrophoneEnabled,
          rp.isSpeaking
        );
      });

      setParticipants(next);
      onVoiceParticipantsChange?.(next);
    },
    [onVoiceParticipantsChange]
  );

  const refreshAudioDevices = useCallback(async () => {
    try {
      const devices = await Room.getLocalDevices("audioinput");
      setAudioDevices(devices);
    } catch {
      // Device enumeration unavailable without media permissions
    }
  }, []);

  const cleanupRoom = useCallback(() => {
    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }
    setLocalIdentity(null);
    setCanPlaybackAudio(true);
    setAudioDevices([]);
    pttActiveKeyRef.current = false;
    audioElementsRef.current.forEach((els) => {
      els.forEach((el) => el.remove());
    });
    audioElementsRef.current.clear();
    setParticipants({});
    onVoiceParticipantsChange?.({});
  }, [onVoiceParticipantsChange]);

  useEffect(() => {
    pushToTalkRef.current = pushToTalk;
  }, [pushToTalk]);

  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || !pushToTalkRef.current) return;
      if (e.key.toLowerCase() !== "v" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const room = roomRef.current;
      if (!room) return;
      pttActiveKeyRef.current = true;
      void room.localParticipant
        .setMicrophoneEnabled(true)
        .then(() => {
          setIsMuted(false);
          syncParticipants(room);
        })
        .catch(() => null);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!pttActiveKeyRef.current || e.key.toLowerCase() !== "v") return;
      pttActiveKeyRef.current = false;
      const room = roomRef.current;
      if (!room) return;
      void room.localParticipant
        .setMicrophoneEnabled(false)
        .then(() => {
          setIsMuted(true);
          syncParticipants(room);
        })
        .catch(() => null);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [syncParticipants]);

  useEffect(() => {
    return () => {
      cleanupRoom();
    };
  }, [cleanupRoom]);

  const joinVoice = async () => {
    if (status === "connecting" || status === "connected") return;
    setStatus("connecting");
    setErrorMessage(null);

    try {
      const res = await fetch("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId }),
      });
      const json = (await res.json()) as {
        token?: string;
        serverUrl?: string;
        error?: string;
      };

      if (!res.ok || !json.token || !json.serverUrl) {
        throw new Error(json.error || "Unable to get voice access token");
      }

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        reconnectPolicy: {
          nextRetryDelayInMs: (ctx) =>
            ctx.retryCount > 5 ? null : Math.min(5000, 500 * 2 ** ctx.retryCount),
        },
      });

      room.on(RoomEvent.ConnectionStateChanged, (connState) => {
        if (connState === ConnectionState.Connected) setStatus("connected");
        else if (connState === ConnectionState.Reconnecting) setStatus("reconnecting");
        else if (connState === ConnectionState.Disconnected) {
          setStatus("disconnected");
          setParticipants({});
          onVoiceParticipantsChange?.({});
        }
      });

      room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        setCanPlaybackAudio(room.canPlaybackAudio);
      });
      room.on(RoomEvent.MediaDevicesChanged, () => {
        void refreshAudioDevices();
      });
      room.on(RoomEvent.ActiveSpeakersChanged, () => syncParticipants(room));
      room.on(RoomEvent.ParticipantConnected, () => syncParticipants(room));
      room.on(RoomEvent.ParticipantDisconnected, (rp) => {
        const els = audioElementsRef.current.get(rp.identity) ?? [];
        els.forEach((el) => el.remove());
        audioElementsRef.current.delete(rp.identity);
        syncParticipants(room);
      });
      room.on(RoomEvent.LocalTrackPublished, () => syncParticipants(room));
      room.on(RoomEvent.LocalTrackUnpublished, () => syncParticipants(room));
      room.on(RoomEvent.TrackMuted, () => syncParticipants(room));
      room.on(RoomEvent.TrackUnmuted, () => syncParticipants(room));

      room.on(
        RoomEvent.TrackSubscribed,
        (track: RemoteTrack, _pub, participant: RemoteParticipant) => {
          if (track.kind !== Track.Kind.Audio) return;
          const el = track.attach();
          const vol = volumesRef.current.get(participant.identity) ?? 1;
          el.volume = vol;
          audioContainerRef.current?.appendChild(el);
          const list = audioElementsRef.current.get(participant.identity) ?? [];
          list.push(el);
          audioElementsRef.current.set(participant.identity, list);
          syncParticipants(room);
        }
      );

      room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        if (track.kind !== Track.Kind.Audio) return;
        track.detach().forEach((el) => el.remove());
      });

      await room.connect(json.serverUrl, json.token);
      await room.startAudio().catch(() => null);
      setCanPlaybackAudio(room.canPlaybackAudio);

      try {
        await room.localParticipant.setMicrophoneEnabled(!pushToTalkRef.current);
        setIsMuted(pushToTalkRef.current);
      } catch (micErr) {
        const msg =
          micErr instanceof Error && micErr.name === "NotAllowedError"
            ? "Microphone permission denied. Joined in listen-only mode."
            : "Microphone unavailable. Joined in listen-only mode.";
        toast.warning(msg);
        setIsMuted(true);
      }

      roomRef.current = room;
      setLocalIdentity(room.localParticipant.identity);
      setStatus("connected");
      setExpanded(true);
      syncParticipants(room);
      void refreshAudioDevices();
      toast.success("Joined LiveKit voice chat");
    } catch (err) {
      cleanupRoom();
      const message = err instanceof Error ? err.message : "Voice connection failed";
      setErrorMessage(message);
      setStatus("error");
      toast.error(message);
    }
  };

  const leaveVoice = () => {
    cleanupRoom();
    setStatus("disconnected");
    setExpanded(false);
    toast.info("Left voice chat");
  };

  const toggleMute = async () => {
    const room = roomRef.current;
    if (!room) return;
    const nextMuted = !isMuted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      setIsMuted(nextMuted);
      syncParticipants(room);
    } catch {
      toast.error("Microphone permission required to unmute.");
    }
  };

  const handleVolumeChange = (identity: string, vol: number) => {
    volumesRef.current.set(identity, vol);
    const els = audioElementsRef.current.get(identity) ?? [];
    els.forEach((el) => {
      el.volume = vol;
    });
    setParticipants((prev) => {
      const existing = prev[identity];
      if (!existing) return prev;
      return { ...prev, [identity]: { ...existing, volume: vol } };
    });
  };

  const togglePushToTalk = async () => {
    const room = roomRef.current;
    const next = !pushToTalk;
    setPushToTalk(next);
    if (room && next && !isMuted) {
      await room.localParticipant.setMicrophoneEnabled(false).catch(() => null);
      setIsMuted(true);
      syncParticipants(room);
    }
    toast.info(next ? "Push-to-Talk enabled (hold V to speak)" : "Open-mic mode enabled");
  };

  const handleDeviceChange = async (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    const room = roomRef.current;
    if (!room || !deviceId) return;
    try {
      await room.switchActiveDevice("audioinput", deviceId);
      toast.success("Switched microphone input");
    } catch {
      toast.error("Failed to switch microphone device");
    }
  };

  const handleUnlockAudio = async () => {
    const room = roomRef.current;
    if (!room) return;
    await room.startAudio().catch(() => null);
    setCanPlaybackAudio(room.canPlaybackAudio);
  };

  const participantList = Object.values(participants);

  return (
    <div className="pointer-events-auto relative">
      <div ref={audioContainerRef} className="hidden" aria-hidden="true" />

      <div className="glass-toolbar rounded-2xl border border-white/15 p-2 shadow-2xl">
        {status === "disconnected" && (
          <Button
            type="button"
            variant="cyan"
            size="sm"
            onClick={() => void joinVoice()}
            className="h-8 gap-1.5 text-xs"
          >
            <Headphones className="h-3.5 w-3.5" />
            Join Voice
          </Button>
        )}

        {status === "connecting" && (
          <div className="flex items-center gap-2 px-2 py-1 text-xs text-cyan-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Connecting voice...
          </div>
        )}

        {status === "error" && (
          <div className="flex max-w-xs items-center gap-2 px-1 text-xs">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate text-amber-200" title={errorMessage ?? undefined}>
              Voice unavailable
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[11px]"
              onClick={() => void joinVoice()}
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </Button>
          </div>
        )}

        {(status === "connected" || status === "reconnecting") && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Badge
                variant={status === "connected" ? "success" : "warning"}
                className="text-[10px]"
              >
                {status === "connected"
                  ? `Voice (${participantList.length})`
                  : "Reconnecting"}
              </Badge>

              <Button
                type="button"
                variant={isMuted ? "secondary" : "default"}
                size="icon"
                className="h-7 w-7"
                onClick={() => void toggleMute()}
                aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
              >
                {isMuted ? (
                  <MicOff className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
              </Button>

              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="h-7 w-7"
                onClick={leaveVoice}
                aria-label="Leave voice chat"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setExpanded((v) => !v)}
                aria-label="Toggle voice participants"
              >
                {expanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>

            {!canPlaybackAudio && (
              <Button
                type="button"
                variant="cyan"
                size="sm"
                className="h-7 w-full text-[11px]"
                onClick={() => void handleUnlockAudio()}
              >
                <Volume2 className="mr-1 h-3 w-3" />
                Enable Speaker Audio
              </Button>
            )}

            {expanded && (
              <div className="max-h-64 w-64 space-y-2 overflow-y-auto border-t border-white/10 pt-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-[11px]">
                  <span className="text-slate-300">Push-to-Talk (Hold V)</span>
                  <Button
                    type="button"
                    size="sm"
                    variant={pushToTalk ? "cyan" : "outline"}
                    className="h-6 px-2 text-[10px]"
                    onClick={() => void togglePushToTalk()}
                  >
                    {pushToTalk ? "On" : "Off"}
                  </Button>
                </div>

                {audioDevices.length > 0 && (
                  <label className="block space-y-1 text-[10px] text-slate-400">
                    <span>Microphone Input</span>
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => void handleDeviceChange(e.target.value)}
                      className="h-7 w-full rounded-lg border border-white/15 bg-slate-950/90 px-2 text-[11px] text-slate-100 outline-none focus:border-cyan-400"
                    >
                      <option value="">System Default</option>
                      {audioDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Microphone (${d.deviceId.slice(0, 6)})`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {participantList.map((p) => (
                  <div
                    key={p.identity}
                    className="space-y-1 rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            p.isSpeaking
                              ? "animate-ping bg-emerald-400"
                              : p.isMuted
                                ? "bg-slate-500"
                                : "bg-cyan-400"
                          }`}
                        />
                        <span className="truncate font-medium text-white">
                          {p.name}
                        </span>
                      </div>
                      {p.isMuted ? (
                        <MicOff className="h-3 w-3 text-rose-400" />
                      ) : (
                        <Volume2
                          className={`h-3 w-3 ${
                            p.isSpeaking ? "text-emerald-400" : "text-slate-400"
                          }`}
                        />
                      )}
                    </div>

                    {p.identity !== localIdentity && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="text-[10px] text-slate-400">Vol</span>
                        <Slider
                          value={[Math.round(p.volume * 100)]}
                          min={0}
                          max={100}
                          step={5}
                          onValueChange={([v]) => {
                            if (v !== undefined) handleVolumeChange(p.identity, v / 100);
                          }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
