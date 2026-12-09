import { NextResponse } from "next/server";
import { canClearBoard, type RoomRole } from "@drawspace/shared";
import { z } from "zod";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerProfile } from "@/lib/auth-server";
import { notifyCollabRoomControl } from "@/lib/collab-admin";

const snapshotActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkpoint"),
    documentStateBase64: z.string().min(4),
  }),
  z.object({
    action: z.literal("restore"),
    snapshotId: z.string().uuid(),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  const profile = await getServerProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;
  if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const { data: member } = await db
    .from("room_members")
    .select("role")
    .eq("room_id", roomId)
    .eq("user_id", profile.id)
    .maybeSingle();

  if (!member) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data: snapshots, error } = await db
    .from("board_snapshots")
    .select("id, version, is_manual, created_at, created_by")
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ snapshots: snapshots ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { roomId } = await context.params;
  const profile = await getServerProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = snapshotActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid snapshot payload" }, { status: 400 });
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const db = admin ?? supabase;
  if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const { data: member } = await db
    .from("room_members")
    .select("role")
    .eq("room_id", roomId)
    .eq("user_id", profile.id)
    .maybeSingle();

  if (!member || !canClearBoard(member.role as RoomRole)) {
    return NextResponse.json(
      { error: "Only owners and moderators can manage snapshots." },
      { status: 403 }
    );
  }

  if (parsed.data.action === "checkpoint") {
    const rawBuf = Buffer.from(parsed.data.documentStateBase64, "base64");
    const hexState = `\\x${rawBuf.toString("hex")}`;

    const { data: latest } = await db
      .from("board_snapshots")
      .select("version")
      .eq("room_id", roomId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: snapshot, error } = await db
      .from("board_snapshots")
      .insert({
        room_id: roomId,
        document_state: hexState,
        version: (latest?.version ?? 0) + 1,
        is_manual: true,
        created_by: profile.id,
      })
      .select("id, version, is_manual, created_at")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ snapshot }, { status: 201 });
  }

  // Restore snapshot
  const { data: targetSnapshot } = await db
    .from("board_snapshots")
    .select("id, document_state")
    .eq("id", parsed.data.snapshotId)
    .eq("room_id", roomId)
    .maybeSingle();

  if (!targetSnapshot?.document_state) {
    return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
  }

  const rawState = targetSnapshot.document_state as string;
  const base64State = rawState.startsWith("\\x")
    ? Buffer.from(rawState.slice(2), "hex").toString("base64")
    : rawState;

  await notifyCollabRoomControl({
    roomId,
    action: "restore",
    documentStateBase64: base64State,
  });

  return NextResponse.json({
    restored: true,
    documentStateBase64: base64State,
  });
}
