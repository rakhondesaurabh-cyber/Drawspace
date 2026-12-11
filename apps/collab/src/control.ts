import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import type { Server } from "@hocuspocus/server";
import * as Y from "yjs";
import { z } from "zod";
import { invalidateCollabRoomCache } from "./auth.js";
import { decodePostgresBytea } from "./persistence.js";

const MAX_CONTROL_BODY_BYTES = 8 * 1024 * 1024; // 8MB max for snapshot restore payloads

function secretsEqual(provided: string | string[] | undefined, expected: string): boolean {
  if (typeof provided !== "string") return false;
  const a = Buffer.from(provided, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const controlPayloadSchema = z.discriminatedUnion("action", [
  z.object({
    roomId: z.string().min(1),
    action: z.enum(["kick", "ban"]),
    targetUserId: z.string().min(1),
  }),
  z.object({
    roomId: z.string().min(1),
    action: z.enum(["lock", "unlock", "clear", "delete"]),
  }),
  z.object({
    roomId: z.string().min(1),
    action: z.literal("restore"),
    documentStateBase64: z.string().min(1),
  }),
]);

function getAdminSecret(): string {
  const secret = process.env.COLLAB_ADMIN_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("COLLAB_ADMIN_SECRET must be set in production");
  }
  return "drawspace-local-dev-admin-secret-change-me";
}

function readRequestBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_CONTROL_BODY_BYTES) {
        req.destroy();
        reject(new Error("Payload too large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export async function handleControlHttpRequest(
  hocuspocus: Server,
  req: http.IncomingMessage,
  res: http.ServerResponse
): Promise<boolean> {
  const pathname = (req.url ?? "/").split("?")[0];

  if (req.method === "GET" && pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "drawspace-collab" }));
    return true;
  }

  if (pathname !== "/internal/room-control") {
    return false;
  }

  if (req.method !== "POST") {
    res.writeHead(405, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return true;
  }

  const expectedSecret = getAdminSecret();
  if (!secretsEqual(req.headers["x-collab-admin-secret"], expectedSecret)) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Unauthorized" }));
    return true;
  }

  try {
    const body = await readRequestBody(req);
    const raw = JSON.parse(body.toString("utf-8"));
    const parsed = controlPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid control payload" }));
      return true;
    }

    const payload = parsed.data;
    const docName = `room:${payload.roomId}`;
    const doc = hocuspocus.hocuspocus.documents.get(docName);

    if (payload.action === "kick" || payload.action === "ban") {
      invalidateCollabRoomCache(payload.roomId, payload.targetUserId);
      if (doc) {
        for (const conn of doc.getConnections()) {
          const userCtx = conn.context as { user?: { id?: string } } | undefined;
          if (userCtx?.user?.id === payload.targetUserId) {
            conn.close({ code: 4403, reason: `User ${payload.action}ned from room` });
          }
        }
      }
    } else if (payload.action === "lock" || payload.action === "unlock") {
      invalidateCollabRoomCache(payload.roomId);
      if (doc) {
        const locked = payload.action === "lock";
        doc.transact(() => {
          const meta = doc.getMap("boardMeta");
          meta.set("isLocked", locked);
        }, "server-control");

        // Force non-moderators to reconnect with read-only permissions
        if (locked) {
          for (const conn of doc.getConnections()) {
            const userCtx = conn.context as
              | { user?: { role?: string } }
              | undefined;
            const role = userCtx?.user?.role;
            if (role !== "owner" && role !== "moderator") {
              conn.readOnly = true;
            }
          }
        } else {
          for (const conn of doc.getConnections()) {
            conn.readOnly = false;
          }
        }
      }
    } else if (payload.action === "clear") {
      if (doc) {
        doc.transact(() => {
          const elements = doc.getMap("elements");
          for (const key of Array.from(elements.keys())) {
            elements.delete(key);
          }
        }, "server-control");
      }
    } else if (payload.action === "delete") {
      invalidateCollabRoomCache(payload.roomId);
      if (doc) {
        for (const conn of doc.getConnections()) {
          conn.close({ code: 4404, reason: "Room deleted by owner" });
        }
      }
    } else if (payload.action === "restore") {
      const decoded = decodePostgresBytea(payload.documentStateBase64);
      if (decoded && doc) {
        const restoredDoc = new Y.Doc();
        Y.applyUpdate(restoredDoc, decoded);
        const restoredElements = restoredDoc.getMap("elements");

        doc.transact(() => {
          const elements = doc.getMap("elements");
          for (const key of Array.from(elements.keys())) {
            elements.delete(key);
          }
          restoredElements.forEach((value, key) => {
            elements.set(key, value);
          });
        }, "server-control");
        restoredDoc.destroy();
      }
    }

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  } catch {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Control action failed" }));
  }

  return true;
}

export function startControlHttpServer(hocuspocus: Server, adminPort: number) {
  const httpServer = http.createServer(async (req, res) => {
    const handled = await handleControlHttpRequest(hocuspocus, req, res);
    if (!handled) {
      res.writeHead(404);
      res.end();
    }
  });

  httpServer.listen(adminPort, () => {
    console.log(
      `[drawspace-collab] Control HTTP server listening on http://0.0.0.0:${adminPort}`
    );
  });

  return httpServer;
}
