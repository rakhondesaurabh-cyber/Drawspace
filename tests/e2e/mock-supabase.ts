import http from "node:http";
import crypto from "node:crypto";
import type { Duplex } from "node:stream";

type Row = Record<string, unknown>;

interface SimpleSocket {
  closed: boolean;
  send: (text: string) => void;
  close: () => void;
}

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, "utf-8");
  const len = payload.length;
  if (len < 126) {
    return Buffer.concat([Buffer.from([0x81, len]), payload]);
  }
  if (len < 65536) {
    const hdr = Buffer.alloc(4);
    hdr[0] = 0x81;
    hdr[1] = 126;
    hdr.writeUInt16BE(len, 2);
    return Buffer.concat([hdr, payload]);
  }
  const hdr = Buffer.alloc(10);
  hdr[0] = 0x81;
  hdr[1] = 127;
  hdr.writeBigUInt64BE(BigInt(len), 2);
  return Buffer.concat([hdr, payload]);
}

function attachRfc6455Socket(
  socket: Duplex,
  onMessage: (text: string) => void,
  onClose: () => void
): SimpleSocket {
  let buf = Buffer.alloc(0);
  const client: SimpleSocket = {
    closed: false,
    send: (text: string) => {
      if (!client.closed && !socket.destroyed) {
        socket.write(encodeWsTextFrame(text));
      }
    },
    close: () => {
      client.closed = true;
      socket.destroy();
    },
  };

  socket.on("data", (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const opcode = buf[0]! & 0x0f;
      const masked = (buf[1]! & 0x80) !== 0;
      let payloadLen = buf[1]! & 0x7f;
      let offset = 2;
      if (payloadLen === 126) {
        if (buf.length < 4) return;
        payloadLen = buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buf.length < 10) return;
        payloadLen = Number(buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + payloadLen) return;

      const mask = masked ? buf.subarray(offset, offset + 4) : null;
      const payload = Buffer.from(
        buf.subarray(offset + maskLen, offset + maskLen + payloadLen)
      );
      buf = buf.subarray(offset + maskLen + payloadLen);

      if (mask) {
        for (let i = 0; i < payload.length; i += 1) {
          payload[i] = payload[i]! ^ mask[i % 4]!;
        }
      }

      if (opcode === 0x8) {
        client.closed = true;
        socket.end();
        onClose();
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload]));
        continue;
      }
      if (opcode === 0x1) {
        onMessage(payload.toString("utf-8"));
      }
    }
  });

  socket.on("close", () => {
    client.closed = true;
    onClose();
  });
  socket.on("error", () => {
    client.closed = true;
    onClose();
  });

  return client;
}

interface RealtimeBinding {
  id: number;
  event: string;
  schema: string;
  table: string;
  filter?: string;
}

interface RealtimeSub {
  ws: SimpleSocket;
  topic: string;
  bindings: RealtimeBinding[];
}

function makeFakeJwt(userId: string, isAnonymous: boolean, email?: string) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      aud: "authenticated",
      role: "authenticated",
      email: email ?? null,
      is_anonymous: isAnonymous,
      exp: Math.floor(Date.now() / 1000) + 86400,
    })
  ).toString("base64url");
  return `${header}.${payload}.test-sig`;
}

function decodeJwtSub(token: string | undefined): {
  sub: string;
  is_anonymous: boolean;
  email: string | null;
} | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf-8")) as {
      sub?: string;
      is_anonymous?: boolean;
      email?: string | null;
    };
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      is_anonymous: Boolean(payload.is_anonymous),
      email: payload.email ?? null,
    };
  } catch {
    return null;
  }
}

export async function startMockSupabaseServer(port = 54329) {
  const tables: Record<string, Row[]> = {
    profiles: [],
    rooms: [],
    room_members: [],
    board_snapshots: [],
    chat_messages: [],
    chat_reactions: [],
    room_bans: [],
  };

  const users = new Map<
    string,
    { id: string; email?: string; is_anonymous: boolean; user_metadata: Row }
  >();
  const subscriptions: RealtimeSub[] = [];

  function matchesFilter(row: Row, key: string, expr: string): boolean {
    if (expr.startsWith("eq.")) {
      const val = expr.slice(3);
      if (val === "true") return row[key] === true;
      if (val === "false") return row[key] === false;
      return String(row[key] ?? "") === val;
    }
    if (expr.startsWith("neq.")) {
      return String(row[key] ?? "") !== expr.slice(4);
    }
    if (expr.startsWith("ilike.")) {
      return String(row[key] ?? "").toLowerCase() === expr.slice(6).toLowerCase();
    }
    if (expr.startsWith("in.(") && expr.endsWith(")")) {
      const vals = expr
        .slice(4, -1)
        .split(",")
        .map((v) => v.replace(/^"|"$/g, ""));
      return vals.includes(String(row[key] ?? ""));
    }
    return true;
  }

  function applyQuery(rows: Row[], searchParams: URLSearchParams): Row[] {
    let result = [...rows];
    for (const [key, val] of searchParams.entries()) {
      if (["select", "order", "limit", "on_conflict", "columns"].includes(key)) continue;
      result = result.filter((r) => matchesFilter(r, key, val));
    }

    const orderParam = searchParams.get("order");
    if (orderParam) {
      const first = orderParam.split(",")[0]!;
      const [col, dir] = first.split(".");
      const desc = dir === "desc";
      result.sort((a, b) => {
        const av = a[col!] as string | number;
        const bv = b[col!] as string | number;
        if (av === bv) return 0;
        if (av === undefined || av === null) return 1;
        if (bv === undefined || bv === null) return -1;
        return desc ? (av > bv ? -1 : 1) : av > bv ? 1 : -1;
      });
    }

    const limitParam = searchParams.get("limit");
    if (limitParam) {
      result = result.slice(0, Number(limitParam));
    }
    return result;
  }

  function attachRelations(table: string, rows: Row[], selectParam: string | null): Row[] {
    if (!selectParam || !selectParam.includes("profiles(")) return rows;
    return rows.map((r) => {
      const uid =
        table === "chat_messages" ? (r.sender_id as string) : (r.user_id as string);
      const prof = tables.profiles.find((p) => p.id === uid) ?? null;
      return {
        ...r,
        profiles: prof
          ? {
              username: prof.username,
              avatar_url: prof.avatar_url ?? null,
              is_guest: prof.is_guest ?? false,
            }
          : null,
      };
    });
  }

  function broadcastDbChange(eventType: "INSERT" | "UPDATE" | "DELETE", table: string, record: Row) {
    for (const sub of subscriptions) {
      if (sub.ws.closed) continue;
      const matchedIds: number[] = [];
      for (const b of sub.bindings) {
        if (b.table !== table) continue;
        if (b.event !== "*" && b.event !== eventType) continue;
        if (b.filter) {
          const [col, rest] = b.filter.split("=");
          if (col && rest && !matchesFilter(record, col, rest)) continue;
        }
        matchedIds.push(b.id);
      }
      if (matchedIds.length > 0) {
        sub.ws.send(
          JSON.stringify([
            null,
            null,
            sub.topic,
            "postgres_changes",
            {
              ids: matchedIds,
              data: {
                schema: "public",
                table,
                type: eventType,
                record,
                old_record: {},
                columns: [],
              },
            },
          ])
        );
      }
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    const origin = req.headers.origin ?? "*";
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(chunk as Buffer);
    }
    const rawBody = Buffer.concat(chunks).toString("utf-8");
    const jsonBody = rawBody ? (JSON.parse(rawBody) as Row) : {};

    // Auth endpoints
    if (url.pathname === "/auth/v1/signup" && req.method === "POST") {
      const id = crypto.randomUUID();
      const email = typeof jsonBody.email === "string" ? jsonBody.email : undefined;
      const isAnonymous = !email;
      const userObj = {
        id,
        aud: "authenticated",
        role: "authenticated",
        email: email ?? null,
        is_anonymous: isAnonymous,
        user_metadata: (jsonBody.data as Row) ?? {},
        created_at: new Date().toISOString(),
      };
      users.set(id, {
        id,
        email,
        is_anonymous: isAnonymous,
        user_metadata: userObj.user_metadata,
      });
      const token = makeFakeJwt(id, isAnonymous, email);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          user: userObj,
          session: {
            access_token: token,
            refresh_token: `refresh-${id}`,
            expires_in: 3600,
            token_type: "bearer",
            user: userObj,
          },
        })
      );
      return;
    }

    if (url.pathname === "/auth/v1/user" && req.method === "GET") {
      const auth = req.headers.authorization;
      const bearer = auth?.startsWith("Bearer ") ? auth.slice(7) : undefined;
      const decoded = decodeJwtSub(bearer);
      if (!decoded) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Unauthorized" }));
        return;
      }
      const existing = users.get(decoded.sub);
      const userObj = existing
        ? {
            id: existing.id,
            aud: "authenticated",
            role: "authenticated",
            email: existing.email ?? null,
            is_anonymous: existing.is_anonymous,
            user_metadata: existing.user_metadata,
          }
        : {
            id: decoded.sub,
            aud: "authenticated",
            role: "authenticated",
            email: decoded.email,
            is_anonymous: decoded.is_anonymous,
            user_metadata: {},
          };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(userObj));
      return;
    }

    if (url.pathname === "/auth/v1/logout" && req.method === "POST") {
      res.writeHead(204);
      res.end();
      return;
    }

    // PostgREST endpoints
    if (url.pathname.startsWith("/rest/v1/")) {
      const table = url.pathname.slice("/rest/v1/".length);
      const rows = tables[table];
      if (!rows) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: `Unknown table ${table}` }));
        return;
      }

      const accept = String(req.headers.accept ?? "");
      const wantsObject = accept.includes("application/vnd.pgrst.object+json");
      const prefer = String(req.headers.prefer ?? "");

      if (req.method === "GET" || req.method === "HEAD") {
        const filtered = applyQuery(rows, url.searchParams);
        const enriched = attachRelations(table, filtered, url.searchParams.get("select"));

        if (prefer.includes("count=exact")) {
          res.setHeader(
            "Content-Range",
            enriched.length > 0 ? `0-${enriched.length - 1}/${enriched.length}` : "*/0"
          );
        }

        if (req.method === "HEAD") {
          res.writeHead(200);
          res.end();
          return;
        }

        if (wantsObject) {
          if (enriched.length !== 1) {
            res.writeHead(406, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                code: "PGRST116",
                details: `The result contains ${enriched.length} rows`,
                message: "JSON object requested, multiple (or no) rows returned",
              })
            );
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(enriched[0]));
          return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(enriched));
        return;
      }

      if (req.method === "POST") {
        const incomingList = Array.isArray(jsonBody) ? (jsonBody as Row[]) : [jsonBody];
        const onConflict = url.searchParams.get("on_conflict");
        const inserted: Row[] = [];

        for (const item of incomingList) {
          const row: Row = {
            id: item.id ?? crypto.randomUUID(),
            created_at: item.created_at ?? new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...item,
          };

          let updated = false;
          if (onConflict) {
            const cols = onConflict.split(",");
            const existingIdx = rows.findIndex((r) =>
              cols.every((c) => r[c] !== undefined && r[c] === row[c])
            );
            if (existingIdx !== -1) {
              rows[existingIdx] = { ...rows[existingIdx], ...row };
              inserted.push(rows[existingIdx]!);
              broadcastDbChange("UPDATE", table, rows[existingIdx]!);
              updated = true;
            }
          }

          if (!updated) {
            rows.push(row);
            inserted.push(row);
            broadcastDbChange("INSERT", table, row);
          }
        }

        if (wantsObject) {
          res.writeHead(201, { "Content-Type": "application/json" });
          res.end(JSON.stringify(inserted[0]));
          return;
        }
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify(inserted));
        return;
      }

      if (req.method === "PATCH") {
        const matched = applyQuery(rows, url.searchParams);
        for (const target of matched) {
          Object.assign(target, jsonBody, { updated_at: new Date().toISOString() });
          broadcastDbChange("UPDATE", table, target);
        }
        if (wantsObject) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(matched[0] ?? null));
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(matched));
        return;
      }

      if (req.method === "DELETE") {
        const matched = new Set(applyQuery(rows, url.searchParams));
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          if (matched.has(rows[i]!)) {
            const [removed] = rows.splice(i, 1);
            if (removed) broadcastDbChange("DELETE", table, removed);
          }
        }
        res.writeHead(204);
        res.end();
        return;
      }
    }

    res.writeHead(404);
    res.end();
  });

  const activeSockets = new Set<SimpleSocket>();
  server.on("upgrade", (req, socket) => {
    const reqUrl = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (reqUrl.pathname !== "/realtime/v1/websocket") {
      socket.destroy();
      return;
    }
    const wsKey = req.headers["sec-websocket-key"];
    if (typeof wsKey !== "string") {
      socket.destroy();
      return;
    }
    const acceptKey = crypto
      .createHash("sha1")
      .update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest("base64");

    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${acceptKey}`,
        "\r\n",
      ].join("\r\n")
    );

    const ws = attachRfc6455Socket(
      socket,
      (rawText) => {
        try {
          const parsed = JSON.parse(rawText) as [
            string | null,
            string | null,
            string,
            string,
            Row,
          ];
          const [joinRef, ref, topic, event, payload] = parsed;

          if (event === "heartbeat") {
            ws.send(
              JSON.stringify([
                null,
                ref,
                "phoenix",
                "phx_reply",
                { status: "ok", response: {} },
              ])
            );
            return;
          }

          if (event === "phx_join") {
            const cfg = (payload?.config as Row | undefined) ?? {};
            const pgFilters = (
              (cfg.postgres_changes as RealtimeBinding[] | undefined) ?? []
            ).map((f, idx) => ({
              id: idx + 1,
              event: f.event,
              schema: f.schema,
              table: f.table,
              ...(f.filter ? { filter: f.filter } : {}),
            }));

            subscriptions.push({ ws, topic, bindings: pgFilters });
            ws.send(
              JSON.stringify([
                joinRef,
                ref,
                topic,
                "phx_reply",
                { status: "ok", response: { postgres_changes: pgFilters } },
              ])
            );
            return;
          }

          if (event === "phx_leave") {
            for (let i = subscriptions.length - 1; i >= 0; i -= 1) {
              if (subscriptions[i]!.ws === ws && subscriptions[i]!.topic === topic) {
                subscriptions.splice(i, 1);
              }
            }
            ws.send(
              JSON.stringify([
                joinRef,
                ref,
                topic,
                "phx_reply",
                { status: "ok", response: {} },
              ])
            );
          }
        } catch {
          // Ignore malformed frames
        }
      },
      () => {
        activeSockets.delete(ws);
        for (let i = subscriptions.length - 1; i >= 0; i -= 1) {
          if (subscriptions[i]!.ws === ws) subscriptions.splice(i, 1);
        }
      }
    );
    activeSockets.add(ws);
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));

  return {
    url: `http://127.0.0.1:${port}`,
    tables,
    close: async () => {
      activeSockets.forEach((s) => s.close());
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
