"use client";

import React from "react";
import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function RoomError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-drawspace-grid p-6">
      <Card className="max-w-md space-y-4 p-8 text-center">
        <WifiOff className="mx-auto h-10 w-10 text-rose-400" />
        <h2 className="font-display text-xl font-bold text-white">
          Room Connection Error
        </h2>
        <p className="text-sm text-slate-400">
          {error.message || "Could not connect to this whiteboard room."}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Button onClick={reset}>
            <RefreshCw className="h-4 w-4" />
            Reconnect
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Back to Lobby</Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
