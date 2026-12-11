import { describe, expect, it } from "vitest";
import {
  canClearBoard,
  canDrawOnBoard,
  canKickOrBanTarget,
  canManageRoomSettings,
  canModerateChat,
  canPromoteModerators,
  createRoomCode,
  createRoomSchema,
  guestLoginSchema,
  isSafeAvatarUrl,
  isSafeMediaUrl,
  isValidUuid,
  joinRoomSchema,
  sendChatMessageSchema,
  usernameSchema,
} from "@drawspace/shared";

describe("DRAWSPACE Zod schemas", () => {
  it("validates usernames and rejects unsafe characters", () => {
    expect(usernameSchema.safeParse("Neon_Fox99").success).toBe(true);
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("bad name!").success).toBe(false);
    expect(guestLoginSchema.safeParse({ username: "Guest-01" }).success).toBe(true);
  });

  it("validates room creation and join payloads", () => {
    const valid = createRoomSchema.safeParse({
      roomName: "Squad Jam",
      description: "Sketching UI",
      isPublic: false,
      maxPlayers: 12,
      backgroundColor: "#0B0F1A",
    });
    expect(valid.success).toBe(true);

    const invalidPlayers = createRoomSchema.safeParse({
      roomName: "Too Big",
      maxPlayers: 500,
    });
    expect(invalidPlayers.success).toBe(false);

    expect(joinRoomSchema.safeParse({ roomCode: "ab12cd34" }).success).toBe(true);
    expect(joinRoomSchema.safeParse({ roomCode: "??" }).success).toBe(false);
  });

  it("validates chat text and media requirements", () => {
    expect(
      sendChatMessageSchema.safeParse({ messageType: "text", content: "Hello!" }).success
    ).toBe(true);
    expect(
      sendChatMessageSchema.safeParse({ messageType: "text", content: "   " }).success
    ).toBe(false);
    expect(
      sendChatMessageSchema.safeParse({
        messageType: "gif",
        content: "",
        mediaUrl: "https://media.giphy.com/media/123/giphy.gif",
      }).success
    ).toBe(true);
    expect(
      sendChatMessageSchema.safeParse({
        messageType: "gif",
        content: "missing url",
      }).success
    ).toBe(false);
  });

  it("generates unambiguous 8-char room codes", () => {
    const code = createRoomCode();
    expect(code).toMatch(/^[A-Z0-9]{8}$/);
  });

  it("blocks unsafe media and avatar URL schemes while allowing safe assets", () => {
    expect(isSafeMediaUrl("/stickers/rocket.svg")).toBe(true);
    expect(isSafeMediaUrl("https://media.giphy.com/media/1/giphy.gif")).toBe(true);
    expect(isSafeMediaUrl("data:image/png;base64,AAAA")).toBe(true);

    expect(isSafeMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeMediaUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeMediaUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeMediaUrl("//evil.example/payload.png")).toBe(false);

    expect(
      sendChatMessageSchema.safeParse({
        messageType: "gif",
        content: "",
        mediaUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);

    expect(isSafeAvatarUrl("preset:cyber-fox")).toBe(true);
    expect(isSafeAvatarUrl("https://example.com/avatar.png")).toBe(true);
    expect(isSafeAvatarUrl("javascript:alert(1)")).toBe(false);
    expect(
      guestLoginSchema.safeParse({
        username: "SafeUser",
        avatarUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);

    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);
  });
});

describe("DRAWSPACE permission matrix", () => {
  it("enforces board lock by role", () => {
    expect(canDrawOnBoard("member", false)).toBe(true);
    expect(canDrawOnBoard("member", true)).toBe(false);
    expect(canDrawOnBoard("moderator", true)).toBe(true);
    expect(canDrawOnBoard("owner", true)).toBe(true);
  });

  it("restricts settings and moderator promotion to owner", () => {
    expect(canManageRoomSettings("owner")).toBe(true);
    expect(canManageRoomSettings("moderator")).toBe(false);
    expect(canPromoteModerators("owner")).toBe(true);
    expect(canPromoteModerators("moderator")).toBe(false);
    expect(canModerateChat("moderator")).toBe(true);
    expect(canClearBoard("member")).toBe(false);
  });

  it("prevents moderators from kicking owner or other moderators", () => {
    expect(canKickOrBanTarget("owner", "moderator", "u1", "u2")).toBe(true);
    expect(canKickOrBanTarget("owner", "owner", "u1", "u1")).toBe(false);
    expect(canKickOrBanTarget("moderator", "member", "u2", "u3")).toBe(true);
    expect(canKickOrBanTarget("moderator", "moderator", "u2", "u4")).toBe(false);
    expect(canKickOrBanTarget("moderator", "owner", "u2", "u1")).toBe(false);
    expect(canKickOrBanTarget("member", "member", "u3", "u4")).toBe(false);
  });
});
