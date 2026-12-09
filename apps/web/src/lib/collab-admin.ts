import { getCollabAdminSecret } from "@/lib/env";

export type CollabControlPayload =
  | {
      roomId: string;
      action: "kick" | "ban";
      targetUserId: string;
    }
  | {
      roomId: string;
      action: "lock" | "unlock" | "clear" | "delete";
    }
  | {
      roomId: string;
      action: "restore";
      documentStateBase64: string;
    };

/**
 * Normalizes COLLAB_ADMIN_WEBHOOK_URL (accepting http://host:1235 or https://collab.onrender.com/)
 * and sends an authenticated control command to the Hocuspocus collab server.
 */
export async function notifyCollabRoomControl(
  payload: CollabControlPayload
): Promise<void> {
  const rawUrl = process.env.COLLAB_ADMIN_WEBHOOK_URL?.trim();
  if (!rawUrl) return;

  const baseUrl = rawUrl.replace(/\/+$/, "");

  try {
    await fetch(`${baseUrl}/internal/room-control`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-collab-admin-secret": getCollabAdminSecret(),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-fatal if collab service is cold-starting or temporarily unreachable; DB state remains authoritative.
  }
}
