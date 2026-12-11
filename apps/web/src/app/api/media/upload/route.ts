import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  canDrawOnBoard,
  isValidUuid,
  type RoomRole,
} from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerProfile } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

function detectMagicMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Supabase Storage is not configured." },
      { status: 503 }
    );
  }

  const profile = await getServerProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`upload:${profile.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many uploads" }, { status: 429 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const roomId = String(formData?.get("roomId") ?? "").trim();

  if (!(file instanceof File) || !roomId || !isValidUuid(roomId)) {
    return NextResponse.json(
      { error: "Valid file and roomId are required" },
      { status: 400 }
    );
  }

  if (file.size > MAX_UPLOAD_BYTES || file.size === 0) {
    return NextResponse.json(
      { error: "File must be non-empty and under 5MB." },
      { status: 400 }
    );
  }

  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return NextResponse.json(
      { error: "Unsupported image format. Allowed: PNG, JPEG, WebP, GIF." },
      { status: 400 }
    );
  }

  const buf = new Uint8Array(await file.arrayBuffer());
  const magicMime = detectMagicMime(buf);
  if (!magicMime || magicMime !== file.type) {
    return NextResponse.json(
      { error: "File contents do not match declared image type." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;
  if (!db) return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });

  const [{ data: ban }, { data: member }, { data: room }] = await Promise.all([
    db
      .from("room_bans")
      .select("id")
      .eq("room_id", roomId)
      .eq("user_id", profile.id)
      .maybeSingle(),
    db
      .from("room_members")
      .select("role")
      .eq("room_id", roomId)
      .eq("user_id", profile.id)
      .maybeSingle(),
    db
      .from("rooms")
      .select("is_locked")
      .eq("id", roomId)
      .maybeSingle(),
  ]);

  if (ban || !member || !room) {
    return NextResponse.json({ error: "Room membership required" }, { status: 403 });
  }

  if (!canDrawOnBoard(member.role as RoomRole, Boolean(room.is_locked))) {
    return NextResponse.json(
      { error: "You do not have permission to upload media to this board." },
      { status: 403 }
    );
  }

  const ext = EXT_BY_MIME[magicMime] ?? "png";
  const path = `${roomId}/${profile.id}/${nanoid(12)}.${ext}`;

  const { error: uploadError } = await db.storage
    .from("room-media")
    .upload(path, buf, {
      contentType: magicMime,
      cacheControl: "31536000",
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const {
    data: { publicUrl },
  } = db.storage.from("room-media").getPublicUrl(path);

  return NextResponse.json({ url: publicUrl }, { status: 201 });
}
