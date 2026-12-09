import type { RoomRole } from "./board.js";

const ROLE_WEIGHT: Record<RoomRole, number> = {
  member: 1,
  moderator: 2,
  owner: 3,
};

export function hasRoleAtLeast(role: RoomRole, minimum: RoomRole): boolean {
  return ROLE_WEIGHT[role] >= ROLE_WEIGHT[minimum];
}

export function canDrawOnBoard(role: RoomRole, isLocked: boolean): boolean {
  if (!isLocked) return true;
  return hasRoleAtLeast(role, "moderator");
}

export function canManageRoomSettings(role: RoomRole): boolean {
  return role === "owner";
}

export function canPromoteModerators(role: RoomRole): boolean {
  return role === "owner";
}

export function canKickOrBanTarget(
  actorRole: RoomRole,
  targetRole: RoomRole,
  actorId: string,
  targetId: string
): boolean {
  if (actorId === targetId) return false;
  if (actorRole === "owner") return targetRole !== "owner";
  if (actorRole === "moderator") return targetRole === "member";
  return false;
}

export function canModerateChat(role: RoomRole): boolean {
  return hasRoleAtLeast(role, "moderator");
}

export function canClearBoard(role: RoomRole): boolean {
  return hasRoleAtLeast(role, "moderator");
}
