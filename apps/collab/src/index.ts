import "dotenv/config";
import { Server } from "@hocuspocus/server";
import { Throttle } from "@hocuspocus/extension-throttle";
import {
  authenticateCollabConnection,
  createServiceSupabase,
  isReadOnlyConnection,
} from "./auth.js";
import { createPersistenceExtension } from "./persistence.js";
import { handleControlHttpRequest, startControlHttpServer } from "./control.js";

const port = Number(process.env.PORT ?? 1234);
const adminPort = process.env.ADMIN_PORT
  ? Number(process.env.ADMIN_PORT)
  : process.env.NODE_ENV === "production"
    ? 0
    : 1235;
const supabase = createServiceSupabase();
const memoryFallback = new Map<string, Uint8Array>();

if (!supabase) {
  console.warn(
    "[drawspace-collab] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set. Running with in-memory document state only."
  );
}

const server = new Server({
  port,
  name: "drawspace-collab",
  debounce: 4000,
  maxDebounce: 15000,
  extensions: [
    new Throttle({
      throttle: 45,
      banTime: 30,
    }),
    createPersistenceExtension(supabase, memoryFallback),
  ],
  async onRequest({ request, response }) {
    const handled = await handleControlHttpRequest(server, request, response);
    if (handled) {
      // Hocuspocus skips its default 200 response when onRequest rejects with null/undefined
      return Promise.reject();
    }
  },
  async onAuthenticate(data) {
    const user = await authenticateCollabConnection(
      data.token,
      data.documentName,
      supabase
    );
    data.connectionConfig.readOnly = isReadOnlyConnection(user);
    return { user };
  },
});

server.listen().then(() => {
  console.log(
    `[drawspace-collab] Hocuspocus server listening on ws://0.0.0.0:${port}`
  );
  if (adminPort > 0 && adminPort !== port) {
    startControlHttpServer(server, adminPort);
  }
});
