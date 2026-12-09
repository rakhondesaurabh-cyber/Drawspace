# DRAWSPACE Production Deployment Guide

DRAWSPACE splits into two deployable codebases (`apps/web` and `apps/collab`) backed by managed Supabase, LiveKit Cloud, and GIPHY.

---

## 1. Supabase (Database, Auth, Storage, Realtime)

1. Create a production Supabase project.
2. Execute the three migration scripts in `supabase/migrations/` sequentially:
   - `0001_initial_schema.sql`
   - `0002_rls_policies.sql`
   - `0003_storage_realtime.sql`
3. Under **Authentication → Providers**:
   - Enable **Email/Password**.
   - Enable **Anonymous Sign-Ins** for Guest users.
   - Optionally configure **Google OAuth** with callback `https://<your-vercel-domain>/auth/callback`.
4. Under **Authentication → URL Configuration**, set **Site URL** to `https://<your-vercel-domain>` and add redirect URLs.
5. Configure **Authentication → Rate Limits** (and optionally Turnstile/CAPTCHA) to protect anonymous sign-ins from abuse.

---

## 2. Hocuspocus WebSocket Server (`apps/collab`)

Hocuspocus requires a persistent Node.js host supporting long-lived WebSockets (e.g., Railway, Render, Fly.io, or Cloud Run with WebSockets/min-instances >= 1).

1. Build using `apps/collab/Dockerfile` from the repository root:
   ```bash
   docker build -f apps/collab/Dockerfile -t drawspace-collab .
   ```
2. Set environment variables on the host:
   - `NODE_ENV=production`
   - `PORT=1234`
   - `ADMIN_PORT=1235`
   - `COLLAB_TOKEN_SECRET` (32+ random bytes, identical to `apps/web`)
   - `COLLAB_ADMIN_SECRET` (32+ random bytes, identical to `apps/web`)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - *(Optional horizontal scaling)* `REDIS_URL` with `@hocuspocus/extension-redis` and sticky load balancer sessions.
3. Expose `PORT` over TLS (`wss://collab.yourdomain.com`) and keep `ADMIN_PORT` on a private VPC or protected internal endpoint reachable by Next.js server routes (`COLLAB_ADMIN_WEBHOOK_URL`).

---

## 3. Next.js Application (`apps/web` on Vercel)

1. Import the repository in Vercel and set **Root Directory** to `apps/web`.
2. Vercel automatically detects npm workspaces. Ensure build command builds `@drawspace/shared` first if needed:
   - **Install Command**: `npm install` (from repo root)
   - **Build Command**: `npm --workspace=packages/shared run build && npm --workspace=apps/web run build`
3. Configure Environment Variables in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (Server-only)
   - `NEXT_PUBLIC_HOCUSPOCUS_URL=wss://collab.yourdomain.com`
   - `COLLAB_TOKEN_SECRET` (Server-only, matches `apps/collab`)
   - `COLLAB_ADMIN_WEBHOOK_URL` (Server-only)
   - `COLLAB_ADMIN_SECRET` (Server-only, matches `apps/collab`)
   - `NEXT_PUBLIC_LIVEKIT_URL=wss://<project>.livekit.cloud`
   - `LIVEKIT_API_KEY` (Server-only)
   - `LIVEKIT_API_SECRET` (Server-only)
   - `GIPHY_API_KEY` (Server-only)
   - *(Optional)* `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` for distributed API rate limiting.

---

## 4. LiveKit Cloud & GIPHY

- **LiveKit**: Create a project in [LiveKit Cloud](https://cloud.livekit.io), copy the WebSocket URL, API Key, and API Secret into Vercel env vars. Tokens are minted server-side at `/api/livekit/token`.
- **GIPHY**: Create an app in the [GIPHY Developers Portal](https://developers.giphy.com) and set `GIPHY_API_KEY` in Vercel env vars (never prefixed with `NEXT_PUBLIC_`).
