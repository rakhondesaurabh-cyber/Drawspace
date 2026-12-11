import { NextResponse } from "next/server";
import { safeAvatarSchema, usernameSchema } from "@drawspace/shared";
import { z } from "zod";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { invalidateProfileCache } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

const profilePayloadSchema = z.object({
  username: usernameSchema,
  avatarUrl: safeAvatarSchema.nullable().optional(),
});

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: "Auth unavailable" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`profile:${user.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many profile updates" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = profilePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile input" },
      { status: 400 }
    );
  }

  const { username, avatarUrl } = parsed.data;
  const admin = createAdminClient();
  const lookupClient = admin ?? supabase;

  const { data: conflict } = await lookupClient
    .from("profiles")
    .select("id")
    .eq("is_guest", false)
    .ilike("username", username)
    .neq("id", user.id)
    .maybeSingle();

  if (conflict) {
    return NextResponse.json(
      { error: "That username is already claimed by another user." },
      { status: 409 }
    );
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        username,
        avatar_url: avatarUrl ?? null,
        is_guest: Boolean(user.is_anonymous),
      },
      { onConflict: "id" }
    )
    .select("id, username, avatar_url, is_guest")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  invalidateProfileCache(user.id);
  return NextResponse.json({ profile });
}
