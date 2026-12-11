import Link from "next/link";
import { ArrowLeft, Compass, LayoutGrid, Plus } from "lucide-react";
import { DrawspaceLogo } from "@/components/brand/DrawspaceLogo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-drawspace-grid text-zinc-100">
      {/* Top Studio Bar */}
      <header className="border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <DrawspaceLogo />
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard">Lobby</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/dashboard?create=1">Create Room</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Main 404 Canvas Frame */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <div className="w-full overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0D0E12] shadow-[0_32px_80px_-24px_rgba(0,0,0,0.9)]">
          {/* Canvas Artwork Strip */}
          <div className="relative border-b border-white/[0.07] bg-[#090A0D] px-6 py-10">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)",
                backgroundSize: "22px 22px",
              }}
            />

            {/* Empty Selection Frame Vector Motif */}
            <div className="relative mx-auto flex max-w-xs items-center justify-center">
              <div className="relative flex w-full items-center justify-center rounded-xl border border-dashed border-sky-400/50 bg-[#101218]/90 px-8 py-6">
                {/* Corner transform handles */}
                <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-[2px] border border-sky-400 bg-[#090A0D]" />
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-[2px] border border-sky-400 bg-[#090A0D]" />
                <span className="absolute -bottom-1 -left-1 h-2.5 w-2.5 rounded-[2px] border border-sky-400 bg-[#090A0D]" />
                <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-[2px] border border-sky-400 bg-[#090A0D]" />

                <span className="font-mono text-5xl font-semibold tracking-tight text-zinc-100 sm:text-6xl">
                  404
                </span>
              </div>

              {/* Pointer badge */}
              <div className="pointer-events-none absolute -bottom-3 right-3 flex items-center gap-1 rounded-full bg-sky-400 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-950 shadow-md">
                <span>Missing route</span>
              </div>
            </div>
          </div>

          {/* Copy & Recovery Actions */}
          <div className="space-y-6 p-7 sm:p-9">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                Page Not Found
              </p>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
                Nothing was drawn at this address
              </h1>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-zinc-400">
                The page or room link you tried to open may have moved, expired, or been
                deleted by its owner.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="default">
                <Link href="/">
                  <ArrowLeft className="h-4 w-4" />
                  Back to Home
                </Link>
              </Button>
              <Button asChild variant="outline" size="default">
                <Link href="/dashboard">
                  <LayoutGrid className="h-4 w-4 text-zinc-400" />
                  Open Lobby
                </Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5 border-t border-white/[0.07] pt-5 text-xs text-zinc-500">
              <Link
                href="/dashboard?create=1"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Start a new room
              </Link>
              <Link
                href="/dashboard?join=1"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-zinc-200"
              >
                <Compass className="h-3.5 w-3.5" />
                Join with invite code
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
