import { NextResponse } from "next/server";
import { isValidUuid, toggleReactionSchema } from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerProfile } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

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
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = await checkRateLimit(`reaction:${roomId}:${profile.id}`, 30, 10_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many reaction requests" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = toggleReactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reaction payload" }, { status: 400 });
  }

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
      .select("id")
      .eq("id", parsed.data.messageId)
      .eq("room_id", roomId)
      .maybeSingle(),
  ]);

  if (ban || !member || !msg) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: existing } = await db
    .from("chat_reactions")
    .select("id")
    .eq("message_id", parsed.data.messageId)
    .eq("user_id", profile.id)
    .eq("emoji", parsed.data.emoji)
    .maybeSingle();

  if (existing) {
    await db.from("chat_reactions").delete().eq("id", existing.id);
    return NextResponse.json({ active: false });
  }

  const { error } = await db.from("chat_reactions").insert({
    message_id: parsed.data.messageId,
    user_id: profile.id,
    emoji: parsed.data.emoji,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ active: true });
}
