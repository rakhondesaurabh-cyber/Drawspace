# DRAWSPACE — Real-Time Multiplayer Live Whiteboard

DRAWSPACE is a production-oriented multiplayer collaborative whiteboard combining an infinite multi-layer Konva canvas, conflict-free CRDT drawing synchronization (`Yjs` + `Hocuspocus`), live player cursors, independent real-time text chat with reactions, curated stickers, server-proxied GIPHY search, and live WebRTC voice communication (`LiveKit`).

## Channel Separation Architecture

- **Next.js Frontend (`apps/web`)**: App Router UI, Konva multi-layer canvas, Zustand tool state, PNG/SVG/PDF exporters, and authenticated API route handlers.
- **Yjs + Hocuspocus (`apps/collab`)**: Primary real-time transport for whiteboard elements (`strokes`, `shapes`, `text`, `stickers`, `images`, `groups`), per-client `Y.UndoManager`, and Yjs Awareness (live cursors, active tool indicator, throttled live stroke previews).
- **Supabase**: Authentication (Email/Password, Google OAuth, Anonymous Guest Login with anti-impersonation protection), PostgreSQL + Row Level Security, Storage (`room-media`), and Supabase Realtime strictly for persisted chat messages, reactions, and room moderation updates.
- **LiveKit**: WebRTC audio rooms, active speaker indicators, mic mute/unmute, and per-participant volume attenuation.
- **GIPHY + Built-in Stickers**: Server-side GIPHY API proxy (`/api/media/giphy`) and local vector SVG sticker pack (`apps/web/public/stickers`).

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Supabase Database
Run the SQL migrations in `supabase/migrations/` in order inside your Supabase SQL Editor (or via `supabase db push`):
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_policies.sql`
3. `supabase/migrations/0003_storage_realtime.sql`

In your Supabase Dashboard under **Authentication → Providers**, enable:
- **Email**
- **Anonymous Sign-Ins** (required for frictionless Guest mode)
- **Google** (optional, add redirect URL `http://localhost:3000/auth/callback`)

### 3. Configure Environment Variables
Copy `.env.example` into both workspaces:
- `apps/web/.env.local`
- `apps/collab/.env`

Fill in your Supabase, LiveKit, GIPHY, and shared `COLLAB_TOKEN_SECRET` / `COLLAB_ADMIN_SECRET` values.

### 4. Start Both Services
```bash
npm run dev
```
- Next.js Web App: `http://localhost:3000`
- Hocuspocus WebSocket Server: `ws://localhost:1234` (Admin hook: `http://localhost:1235/health`)

---

## Scripts
- `npm run dev` — Run `apps/web` and `apps/collab` concurrently
- `npm run build` — Build `@drawspace/shared`, `apps/collab`, and `apps/web`
- `npm run typecheck` — Strict TypeScript checks across all workspaces
- `npm run lint` — ESLint checks on `apps/web`
- `npm test` — Run Vitest unit & CRDT integration tests
- `npm run test:e2e` — Run Playwright multi-session browser tests

See [docs/deployment.md](docs/deployment.md) for production deployment instructions across Vercel, Railway/Fly.io/Render, Supabase, and LiveKit Cloud.
