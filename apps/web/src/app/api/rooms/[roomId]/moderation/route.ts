import { NextResponse } from "next/server";
import {
  canKickOrBanTarget,
  canPromoteModerators,
  isValidUuid,
  moderationActionSchema,
  type RoomRole,
} from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyCollabRoomControl } from "@/lib/collab-admin";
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
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = await checkRateLimit(`mod:${roomId}:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many moderation requests" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = moderationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid moderation payload" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const db = admin ?? supabase;

  const [{ data: actorBan }, { data: actorMember }] = await Promise.all([
    db
      .from("room_bans")
      .select("id")
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .maybeSingle(),
    db
      .from("room_members")
      .select("role")
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (actorBan || !actorMember) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const actorRole = actorMember.role as RoomRole;
  const payload = parsed.data;

  const { data: targetMember } = await db
    .from("room_members")
    .select("role")
    .eq("room_id", roomId)
    .eq("user_id", payload.targetUserId)
    .maybeSingle();

  const targetRole = (targetMember?.role as RoomRole | undefined) ?? "member";

  if (payload.action === "setRole") {
    if (!canPromoteModerators(actorRole)) {
      return NextResponse.json(
        { error: "Only the room owner can promote or demote moderators." },
        { status: 403 }
      );
    }
    if (payload.targetUserId === user.id || targetRole === "owner") {
      return NextResponse.json(
        { error: "Cannot change owner role." },
        { status: 400 }
      );
    }

    const { error } = await db
      .from("room_members")
      .update({ role: payload.role })
      .eq("room_id", roomId)
      .eq("user_id", payload.targetUserId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, role: payload.role });
  }

  if (payload.action === "unban") {
    if (!canPromoteModerators(actorRole) && actorRole !== "moderator") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await db
      .from("room_bans")
      .delete()
      .eq("room_id", roomId)
      .eq("user_id", payload.targetUserId);
    return NextResponse.json({ success: true });
  }

  if (!canKickOrBanTarget(actorRole, targetRole, user.id, payload.targetUserId)) {
    return NextResponse.json(
      { error: "Insufficient permissions to moderate this player." },
      { status: 403 }
    );
  }

  if (payload.action === "ban") {
    const { error: banError } = await db.from("room_bans").upsert(
      {
        room_id: roomId,
        user_id: payload.targetUserId,
        banned_by: user.id,
        reason: payload.reason ?? null,
      },
      { onConflict: "room_id,user_id" }
    );
    if (banError) {
      return NextResponse.json({ error: banError.message }, { status: 500 });
    }
  }

  await db
    .from("room_members")
    .delete()
    .eq("room_id", roomId)
    .eq("user_id", payload.targetUserId);

  await notifyCollabRoomControl({
    roomId,
    action: payload.action,
    targetUserId: payload.targetUserId,
  });

  return NextResponse.json({ success: true });
}
