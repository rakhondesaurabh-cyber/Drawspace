import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import type { BoardElement } from "@drawspace/shared";
import { signCollabToken, verifyCollabToken } from "@/lib/collab-jwt";
import { authenticateCollabConnection } from "../../apps/collab/src/auth";
import {
  decodePostgresBytea,
  encodePostgresBytea,
} from "../../apps/collab/src/persistence";

describe("Yjs CRDT multiplayer sync and per-player undo isolation", () => {
  it("synchronizes concurrent edits and isolates undo per player origin", () => {
    const ORIGIN_A = "player-a-origin";
    const ORIGIN_B = "player-b-origin";

    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const syncDocs = () => {
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
      Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));
    };

    const mapA = docA.getMap<BoardElement>("elements");
    const mapB = docB.getMap<BoardElement>("elements");

    const undoA = new Y.UndoManager(mapA, { trackedOrigins: new Set([ORIGIN_A]) });
    const undoB = new Y.UndoManager(mapB, { trackedOrigins: new Set([ORIGIN_B]) });

    // Player A draws stroke-a
    docA.transact(() => {
      mapA.set("stroke-a", {
        id: "stroke-a",
        type: "stroke",
        variant: "pencil",
        x: 0,
        y: 0,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        zIndex: 1,
        createdBy: "user-a",
        updatedAt: Date.now(),
        points: [0, 0, 50, 50],
        stroke: "#06B6D4",
        strokeWidth: 4,
        tension: 0.4,
      });
    }, ORIGIN_A);

    syncDocs();

    // Player B creates shape-b
    docB.transact(() => {
      mapB.set("shape-b", {
        id: "shape-b",
        type: "shape",
        shapeKind: "rect",
        x: 100,
        y: 100,
        width: 80,
        height: 60,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        zIndex: 2,
        createdBy: "user-b",
        updatedAt: Date.now(),
        stroke: "#7C3AED",
        strokeWidth: 2,
        fill: { type: "solid", color: "#7C3AED" },
      });
    }, ORIGIN_B);

    syncDocs();
    expect(mapA.has("stroke-a")).toBe(true);
    expect(mapA.has("shape-b")).toBe(true);
    expect(mapB.has("stroke-a")).toBe(true);
    expect(mapB.has("shape-b")).toBe(true);

    // Player A undoes ONLY their own stroke
    undoA.undo();
    syncDocs();

    expect(mapA.has("stroke-a")).toBe(false);
    expect(mapB.has("stroke-a")).toBe(false);
    expect(mapA.has("shape-b")).toBe(true);
    expect(mapB.has("shape-b")).toBe(true);

    // Player B undoes ONLY their own shape
    undoB.undo();
    syncDocs();
    expect(mapA.has("shape-b")).toBe(false);
    expect(mapB.has("shape-b")).toBe(false);

    undoA.destroy();
    undoB.destroy();
    docA.destroy();
    docB.destroy();
  });

  it("round-trips binary Y.Doc state through PostgreSQL bytea hex encoding", () => {
    const doc = new Y.Doc();
    doc.getMap("elements").set("test", { id: "test" });
    const binary = Y.encodeStateAsUpdate(doc);
    const pgHex = encodePostgresBytea(binary);
    expect(pgHex.startsWith("\\x")).toBe(true);

    const decoded = decodePostgresBytea(pgHex);
    expect(decoded).not.toBeNull();
    const restored = new Y.Doc();
    Y.applyUpdate(restored, decoded!);
    expect(restored.getMap("elements").get("test")).toEqual({ id: "test" });
  });
});

describe("Collab JWT authentication and room isolation", () => {
  it("authenticates valid room tokens and rejects mismatched room IDs", async () => {
    const token = await signCollabToken({
      userId: "user-123",
      username: "Astra",
      avatarUrl: null,
      roomId: "room-aaa",
      roomCode: "AAAA2222",
      role: "owner",
      isGuest: false,
      isLocked: false,
    });

    const verified = await verifyCollabToken(token);
    expect(verified?.userId).toBe("user-123");
    expect(verified?.roomId).toBe("room-aaa");

    const authUser = await authenticateCollabConnection(token, "room:room-aaa", null);
    expect(authUser.username).toBe("Astra");

    await expect(
      authenticateCollabConnection(token, "room:room-bbb", null)
    ).rejects.toThrow(/Forbidden/);
  });
});
