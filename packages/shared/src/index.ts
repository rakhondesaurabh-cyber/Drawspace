import { customAlphabet } from "nanoid";

export * from "./board.js";
export * from "./schemas.js";
export * from "./permissions.js";
export * from "./colors.js";
export * from "./stickers.js";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generateCode = customAlphabet(ROOM_CODE_ALPHABET, 8);

export function createRoomCode(): string {
  return generateCode();
}
