import { NextResponse } from "next/server";
import {
  canModerateChat,
  isValidUuid,
  sendChatMessageSchema,
  type ChatMessageDTO,
  type RoomRole,
} from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerProfile } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

const recentMessageHash = new Map<string, { content: string; at: number }>();

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  if (!isValidUuid(roomId)) {
    return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
  }
  const profile = await getServerProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;
  if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const [{ data: ban }, { data: member }] = await Promise.all([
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
  ]);

  if (ban || !member) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: rows, error } = await db
    .from("chat_messages")
    .select(
      "id, room_id, sender_id, message_type, content, media_url, is_deleted, created_at, profiles(username, avatar_url, is_guest)"
    )
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(80);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const msgIds = (rows ?? []).map((r) => r.id);
  const reactionsByMessage = new Map<
    string,
    Map<string, { count: number; reactedByMe: boolean }>
  >();

  if (msgIds.length > 0) {
    const { data: reactionRows } = await db
      .from("chat_reactions")
      .select("message_id, user_id, emoji")
      .in("message_id", msgIds);

    for (const r of reactionRows ?? []) {
      let emojiMap = reactionsByMessage.get(r.message_id);
      if (!emojiMap) {
        emojiMap = new Map();
        reactionsByMessage.set(r.message_id, emojiMap);
      }
      const entry = emojiMap.get(r.emoji) ?? { count: 0, reactedByMe: false };
      entry.count += 1;
      if (r.user_id === profile.id) entry.reactedByMe = true;
      emojiMap.set(r.emoji, entry);
    }
  }

  const messages: ChatMessageDTO[] = (rows ?? [])
    .reverse()
    .map((row) => {
      const sender = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      const emojiMap = reactionsByMessage.get(row.id);
      const reactions = emojiMap
        ? Array.from(emojiMap.entries()).map(([emoji, stats]) => ({
            emoji,
            count: stats.count,
            reactedByMe: stats.reactedByMe,
          }))
        : [];

      return {
        id: row.id,
        roomId: row.room_id,
        senderId: row.sender_id,
        senderUsername: sender?.username ?? "Player",
        senderAvatarUrl: sender?.avatar_url ?? null,
        senderIsGuest: Boolean(sender?.is_guest),
        messageType: row.message_type,
        content: row.is_deleted ? "[message deleted]" : row.content,
        mediaUrl: row.is_deleted ? null : row.media_url,
        isDeleted: row.is_deleted,
        createdAt: row.created_at,
        reactions,
      };
    });

  return NextResponse.json({ messages });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  if (!isValidUuid(roomId)) {
    return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
  }
  const profile = await getServerProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Chat spam protection
  const rl = await checkRateLimit(`chat:${roomId}:${profile.id}`, 8, 10_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "You are sending messages too quickly. Please slow down." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = sendChatMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message" },
      { status: 400 }
    );
  }

  const burstKey = `${roomId}:${profile.id}`;
  const last = recentMessageHash.get(burstKey);
  if (
    parsed.data.messageType === "text" &&
    last &&
    last.content === parsed.data.content &&
    Date.now() - last.at < 2500
  ) {
    return NextResponse.json(
      { error: "Duplicate message ignored to prevent chat spam." },
      { status: 429 }
    );
  }
  recentMessageHash.set(burstKey, {
    content: parsed.data.content,
    at: Date.now(),
  });

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;
  if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const [{ data: ban }, { data: member }] = await Promise.all([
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
  ]);

  if (ban || !member) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: inserted, error } = await db
    .from("chat_messages")
    .insert({
      room_id: roomId,
      sender_id: profile.id,
      message_type: parsed.data.messageType,
      content: parsed.data.content,
      media_url: parsed.data.mediaUrl ?? null,
    })
    .select("id, room_id, sender_id, message_type, content, media_url, is_deleted, created_at")
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to send message" },
      { status: 500 }
    );
  }

  const dto: ChatMessageDTO = {
    id: inserted.id,
    roomId: inserted.room_id,
    senderId: inserted.sender_id,
    senderUsername: profile.username,
    senderAvatarUrl: profile.avatarUrl,
    senderIsGuest: profile.isGuest,
    messageType: inserted.message_type,
    content: inserted.content,
    mediaUrl: inserted.media_url,
    isDeleted: inserted.is_deleted,
    createdAt: inserted.created_at,
    reactions: [],
  };

  return NextResponse.json({ message: dto }, { status: 201 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  if (!isValidUuid(roomId)) {
    return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
  }
  const { searchParams } = new URL(request.url);
  const messageId = searchParams.get("messageId");
  if (!messageId || !isValidUuid(messageId)) {
    return NextResponse.json({ error: "Valid messageId is required" }, { status: 400 });
  }

  const profile = await getServerProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;
  if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const [{ data: ban }, { data: member }, { data: msg }] = await Promise.all([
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
      .from("chat_messages")
      .select("id, sender_id")
      .eq("id", messageId)
      .eq("room_id", roomId)
      .maybeSingle(),
  ]);

  if (ban || !member || !msg) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const role = member.role as RoomRole;
  if (msg.sender_id !== profile.id && !canModerateChat(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await db
    .from("chat_messages")
    .update({ is_deleted: true, content: "", media_url: null })
    .eq("id", messageId);

  return NextResponse.json({ deleted: true });
}
