import { z } from "zod";

export const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,24}$/;
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{6,12}$/;
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

/**
 * Validates that a media URL points to a safe relative app asset, HTTPS origin,
 * or non-SVG raster data URI (blocking javascript:, file:, data:text/html, data:image/svg+xml).
 */
export function isSafeMediaUrl(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  if (url.startsWith("/") && !url.startsWith("//")) {
    return true;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url)) {
    return true;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isSafeAvatarUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (/^preset:[a-zA-Z0-9_-]{1,32}$/.test(value)) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const safeAvatarSchema = z
  .string()
  .trim()
  .max(300)
  .refine((v) => isSafeAvatarUrl(v), "Invalid avatar URL");

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(24, "Username must be at most 24 characters")
  .regex(
    USERNAME_REGEX,
    "Username can only contain letters, numbers, underscores, dots, and hyphens"
  );

export const guestLoginSchema = z.object({
  username: usernameSchema,
  avatarUrl: safeAvatarSchema.optional(),
});

export const registerSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  username: usernameSchema,
  avatarUrl: safeAvatarSchema.optional(),
});

export const createRoomSchema = z.object({
  roomName: z
    .string()
    .trim()
    .min(2, "Room name must be at least 2 characters")
    .max(60, "Room name must be at most 60 characters"),
  description: z
    .string()
    .trim()
    .max(240, "Description must be at most 240 characters")
    .optional()
    .default(""),
  isPublic: z.boolean().default(true),
  maxPlayers: z.number().int().min(2).max(100).default(16),
  backgroundColor: z
    .string()
    .regex(HEX_COLOR_REGEX, "Invalid hex background color")
    .default("#0B0F1A"),
});

export const updateRoomSchema = z.object({
  roomName: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  isPublic: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  maxPlayers: z.number().int().min(2).max(100).optional(),
  backgroundColor: z.string().regex(HEX_COLOR_REGEX).optional(),
});

export const joinRoomSchema = z.object({
  roomCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(ROOM_CODE_REGEX, "Room code must be 6-12 alphanumeric characters"),
});

export const moderationActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("kick"),
    targetUserId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("ban"),
    targetUserId: z.string().uuid(),
    reason: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal("unban"),
    targetUserId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("setRole"),
    targetUserId: z.string().uuid(),
    role: z.enum(["moderator", "member"]),
  }),
]);

export const sendChatMessageSchema = z
  .object({
    messageType: z.enum(["text", "gif", "sticker"]),
    content: z.string().trim().max(1000).default(""),
    mediaUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => isSafeMediaUrl(v), "Invalid or unsafe media URL")
      .nullable()
      .optional(),
  })
  .refine(
    (val) => {
      if (val.messageType === "text") {
        return val.content.length > 0;
      }
      return Boolean(val.mediaUrl);
    },
    {
      message: "Text messages require content and media messages require a URL",
    }
  );

export const toggleReactionSchema = z.object({
  messageId: z.string().uuid(),
  emoji: z.string().trim().min(1).max(16),
});

export const giphyQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(""),
  offset: z.coerce.number().int().min(0).max(500).default(0),
  limit: z.coerce.number().int().min(1).max(30).default(18),
});

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB
