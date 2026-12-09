import Link from "next/link";
import {
  ArrowRight,
  Download,
  Lock,
  MessageSquare,
  Mic,
  MousePointerClick,
  Shield,
  Users,
} from "lucide-react";
import { DrawspaceLogo } from "@/components/brand/DrawspaceLogo";
import { SetupNotice } from "@/components/brand/SetupNotice";
import { HeroBoardPreview } from "@/components/landing/HeroBoardPreview";
import { Button } from "@/components/ui/button";
import { getIntegrationStatus } from "@/lib/env";
import { getServerProfile } from "@/lib/auth-server";

const CHANNELS = [
  {
    index: "01",
    label: "Canvas & Cursors",
    engine: "Yjs + Hocuspocus",
    detail:
      "Vector strokes, shapes, text, and pointer coordinates sync via conflict-free CRDT state—isolated from database queries.",
  },
  {
    index: "02",
    label: "Rooms, Chat & History",
    engine: "Supabase PostgreSQL",
    detail:
      "Row-level access policies, guest and creator identities, threaded room chat with reactions, and versioned snapshots.",
  },
  {
    index: "03",
    label: "Room Audio",
    engine: "LiveKit WebRTC",
    detail:
      "Dedicated media routing with open-mic or Push-to-Talk, active speaker indicators, microphone switching, and per-user volume.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Spin up or enter a room",
    description:
      "Launch a public workspace or a private invite-code room. Collaborators can authenticate or join in one click as guests.",
  },
  {
    step: "02",
    title: "Sketch, annotate, and talk live",
    description:
      "Draw together with smooth Konva rendering, transform shapes and stickers, drop GIFs, and speak on built-in room voice.",
  },
  {
    step: "03",
    title: "Save versions and export clean assets",
    description:
      "Auto-saved snapshots preserve history while owners manage roles, lock edits, or export pure PNG, SVG, and PDF files.",
  },
];

export default async function HomePage() {
  const integrationStatus = getIntegrationStatus();
  const profile = await getServerProfile();

  return (
    <div className="min-h-screen bg-drawspace-grid text-zinc-100">
      {/* Studio Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <DrawspaceLogo />

          <nav className="hidden items-center gap-7 text-[13px] font-medium text-zinc-400 md:flex">
            <a href="#features" className="transition-colors hover:text-zinc-100">
              Capabilities
            </a>
            <a href="#architecture" className="transition-colors hover:text-zinc-100">
              Architecture
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-zinc-100">
              Workflow
            </a>
            <Link href="/dashboard" className="transition-colors hover:text-zinc-100">
              Lobby
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {profile ? (
              <Button asChild size="sm">
                <Link href="/dashboard">
                  Open Lobby
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/auth?mode=signin">Sign In</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/auth?mode=guest">
                    Create Room
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 lg:pt-12">
        <div className="mb-8">
          <SetupNotice status={integrationStatus} />
        </div>

        {/* Hero Section */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-3 py-1 text-xs font-medium text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Collaborative canvas · Live audio rooms
          </div>

          <h1 className="font-display mt-6 text-4xl font-semibold leading-[1.06] tracking-[-0.035em] text-zinc-50 sm:text-5xl lg:text-[3.5rem]">
            Draw together on an infinite canvas.{" "}
            <span className="text-zinc-400">Talk in the same room.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-[17px]">
            Drawspace brings real-time whiteboarding, live cursor presence, WebRTC voice
            chat, room messaging, and lossless SVG or PDF export into one focused workspace.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg">
              <Link href={profile ? "/dashboard?create=1" : "/auth?next=/dashboard?create=1"}>
                Create Room
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href={profile ? "/dashboard?join=1" : "/auth?mode=guest&next=/dashboard?join=1"}>
                <Users className="h-4 w-4 text-zinc-400" />
                Join Room
              </Link>
            </Button>
          </div>

          <p className="mt-5 text-xs text-zinc-500">
            Instant browser access · Guest or registered accounts · Auto-saved board versions
          </p>
        </section>

        {/* Interactive Workspace Showcase */}
        <section className="mt-12">
          <HeroBoardPreview />
        </section>

        {/* Channel Separation Architecture Strip */}
        <section id="architecture" className="mt-24">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-zinc-500">
                System Architecture
              </p>
              <h2 className="font-display mt-1 text-2xl font-semibold text-zinc-50 sm:text-3xl">
                Separated real-time transport channels
              </h2>
            </div>
            <p className="max-w-md text-sm text-zinc-400">
              High-frequency drawing stays fast because strokes, chat persistence, and
              audio never contend for the same connection.
            </p>
          </div>

          <div className="grid divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0D0E12] md:grid-cols-3 md:divide-x md:divide-y-0">
            {CHANNELS.map((ch) => (
              <div key={ch.index} className="p-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-zinc-500">{ch.index}</span>
                  <span className="rounded border border-white/[0.08] bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    {ch.engine}
                  </span>
                </div>
                <h3 className="font-display mt-4 text-lg font-semibold text-zinc-100">
                  {ch.label}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {ch.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Bento Product Capabilities */}
        <section id="features" className="mt-24 space-y-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-wider text-zinc-500">
              Capabilities
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold text-zinc-50 sm:text-3xl">
              Built for live collaboration from first stroke to final export
            </h2>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Bento 1: Canvas + Live Cursors */}
            <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0E0F14] p-6 lg:col-span-7">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-sky-400">
                  <MousePointerClick className="h-4 w-4" />
                  CRDT Infinite Canvas &amp; Presence
                </div>
                <h3 className="font-display mt-2 text-xl font-semibold text-zinc-100">
                  Freehand strokes, shapes, rich text, and full object transforms
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  Every player keeps an isolated Yjs undo stack. Select, resize, rotate,
                  color-fill, or edit inline text while teammates see live cursor tool
                  badges and real-time stroke previews.
                </p>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-2.5 rounded-xl border border-white/[0.07] bg-[#090A0D] p-3 text-xs">
                <div className="rounded-lg border border-white/[0.06] bg-[#121318] p-2.5">
                  <p className="font-mono text-[10px] text-zinc-500">TRANSFORM</p>
                  <p className="mt-1 font-medium text-zinc-200">Resize &amp; Rotate</p>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-[#121318] p-2.5">
                  <p className="font-mono text-[10px] text-zinc-500">PRESENCE</p>
                  <p className="mt-1 font-medium text-zinc-200">Live Cursor Labels</p>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-[#121318] p-2.5">
                  <p className="font-mono text-[10px] text-zinc-500">HISTORY</p>
                  <p className="mt-1 font-medium text-zinc-200">Per-User Undo</p>
                </div>
              </div>
            </div>

            {/* Bento 2: LiveKit Voice */}
            <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0E0F14] p-6 lg:col-span-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                  <Mic className="h-4 w-4" />
                  LiveKit Voice Channels
                </div>
                <h3 className="font-display mt-2 text-xl font-semibold text-zinc-100">
                  Low-latency audio built right into the board
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  Open-mic or Push-to-Talk (`V`), input device switching, active speaker
                  detection, and individual participant volume controls.
                </p>
              </div>

              <div className="mt-6 space-y-2 rounded-xl border border-white/[0.07] bg-[#090A0D] p-3 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#121318] px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="font-medium text-zinc-200">Maya</span>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">Speaking</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#121318] px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-zinc-500" />
                    <span className="font-medium text-zinc-300">Devon</span>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-500">Push-to-Talk</span>
                </div>
              </div>
            </div>

            {/* Bento 3: Chat, Stickers & Moderation */}
            <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0E0F14] p-6 lg:col-span-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                  <MessageSquare className="h-4 w-4" />
                  Chat, Stickers &amp; GIPHY
                </div>
                <h3 className="font-display mt-2 text-xl font-semibold text-zinc-100">
                  Context stays beside the canvas
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  Discuss ideas in persistent room chat with emoji reactions, drag vector
                  stickers or curated GIPHY clips directly onto the whiteboard.
                </p>
              </div>

              <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#090A0D] p-3 text-xs space-y-2">
                <div className="flex items-center justify-between text-zinc-300">
                  <span className="font-medium">Updated hero spacing — looks clean.</span>
                  <span className="rounded border border-white/[0.08] bg-[#121318] px-1.5 py-0.5 text-[10px]">
                    +3
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <Shield className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Owner, Moderator &amp; Member permissions</span>
                </div>
              </div>
            </div>

            {/* Bento 4: Snapshots & Exports */}
            <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0E0F14] p-6 lg:col-span-7">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                  <Download className="h-4 w-4" />
                  Persistence, Locks &amp; Clean Exports
                </div>
                <h3 className="font-display mt-2 text-xl font-semibold text-zinc-100">
                  Versioned checkpoints, room controls, and portable files
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  Automatic board state persistence lets teams return anytime, save manual
                  checkpoints, lock editing for presentations, or delete finished rooms cleanly.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#090A0D] px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-zinc-300">
                  <Lock className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Checkpoint v14 · Auto-saved</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span className="rounded border border-white/[0.1] bg-[#121318] px-2 py-0.5 text-zinc-200">
                    PNG
                  </span>
                  <span className="rounded border border-white/[0.1] bg-[#121318] px-2 py-0.5 text-zinc-200">
                    SVG
                  </span>
                  <span className="rounded border border-white/[0.1] bg-[#121318] px-2 py-0.5 text-zinc-200">
                    PDF
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="how-it-works" className="mt-24 space-y-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-zinc-500">
              Workflow
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold text-zinc-50 sm:text-3xl">
              From idea to live room in seconds
            </h2>
          </div>

          <div className="grid gap-6 border-t border-white/[0.08] pt-8 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="space-y-2">
                <span className="font-mono text-xs font-medium text-zinc-500">
                  STEP {item.step}
                </span>
                <h3 className="font-display text-lg font-semibold text-zinc-100">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mt-24 flex flex-col items-start justify-between gap-6 rounded-2xl border border-white/[0.08] bg-[#0E0F14] px-6 py-8 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h2 className="font-display text-xl font-semibold text-zinc-50 sm:text-2xl">
              Ready to open a shared board?
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Start as a guest in one click or sign in to keep permanent rooms.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="default">
              <Link href={profile ? "/dashboard?create=1" : "/auth?mode=guest"}>
                Create Room
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="default">
              <Link href="/dashboard">Open Lobby</Link>
            </Button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-[#09090b]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <DrawspaceLogo size="sm" />
          <p>
            Powered by Next.js, Konva, Yjs + Hocuspocus, Supabase, LiveKit, and GIPHY.
          </p>
          <div className="flex items-center gap-5">
            <Link href="/auth" className="transition-colors hover:text-zinc-200">
              Sign In
            </Link>
            <Link href="/dashboard" className="transition-colors hover:text-zinc-200">
              Lobby
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
