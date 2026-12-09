import { Database } from "@hocuspocus/extension-database";
import type { SupabaseClient } from "@supabase/supabase-js";

export function decodePostgresBytea(raw: unknown): Uint8Array | null {
  if (!raw) return null;
  if (raw instanceof Uint8Array) return raw;
  if (Buffer.isBuffer(raw)) return new Uint8Array(raw);
  if (typeof raw === "string") {
    if (raw.startsWith("\\x") || raw.startsWith("\\X")) {
      const buf = Buffer.from(raw.slice(2), "hex");
      return new Uint8Array(buf);
    }
    // Base64 fallback
    const buf = Buffer.from(raw, "base64");
    return new Uint8Array(buf);
  }
  return null;
}

export function encodePostgresBytea(state: Uint8Array): string {
  return `\\x${Buffer.from(state).toString("hex")}`;
}

export function extractRoomId(documentName: string): string | null {
  if (!documentName.startsWith("room:")) return null;
  const id = documentName.slice("room:".length).trim();
  return id || null;
}

export function createPersistenceExtension(
  supabase: SupabaseClient | null,
  memoryFallback: Map<string, Uint8Array>
) {
  return new Database({
    fetch: async ({ documentName }) => {
      const roomId = extractRoomId(documentName);
      if (!roomId) return null;

      if (!supabase) {
        return memoryFallback.get(documentName) ?? null;
      }

      const { data, error } = await supabase
        .from("board_snapshots")
        .select("document_state")
        .eq("room_id", roomId)
        .order("version", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data?.document_state) {
        return memoryFallback.get(documentName) ?? null;
      }

      return decodePostgresBytea(data.document_state);
    },

    store: async ({ documentName, state }) => {
      const roomId = extractRoomId(documentName);
      if (!roomId) return;

      if (!supabase) {
        memoryFallback.set(documentName, state);
        return;
      }

      const { data: roomExists } = await supabase
        .from("rooms")
        .select("id")
        .eq("id", roomId)
        .maybeSingle();

      if (!roomExists) {
        memoryFallback.delete(documentName);
        return;
      }

      memoryFallback.set(documentName, state);

      const { data: latest } = await supabase
        .from("board_snapshots")
        .select("id, version, is_manual")
        .eq("room_id", roomId)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();

      const encoded = encodePostgresBytea(state);

      if (latest && !latest.is_manual) {
        // Keep auto-save row updated without flooding table rows
        await supabase
          .from("board_snapshots")
          .update({
            document_state: encoded,
            version: (latest.version ?? 1) + 1,
            created_at: new Date().toISOString(),
          })
          .eq("id", latest.id);
      } else {
        await supabase.from("board_snapshots").insert({
          room_id: roomId,
          document_state: encoded,
          version: (latest?.version ?? 0) + 1,
          is_manual: false,
        });
      }
    },
  });
}
