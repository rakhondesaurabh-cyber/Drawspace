import { NextResponse } from "next/server";
import { isValidUuid } from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

export async function POST(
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
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: room } = await supabase
    .from("rooms")
    .select("owner_id")
    .eq("id", roomId)
    .maybeSingle();

  if (room && room.owner_id !== user.id) {
    await supabase
      .from("room_members")
      .delete()
      .eq("room_id", roomId)
      .eq("user_id", user.id);
  }

  return NextResponse.json({ left: true });
}
