import { NextResponse } from "next/server";
import { guestLoginSchema } from "@drawspace/shared";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { invalidateProfileCache } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured on the server." },
      { status: 503 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const clientIp =
    request.headers.get("x-real-ip") ??
    forwardedFor?.split(",").pop()?.trim() ??
    "local";
  const rl = await checkRateLimit(`guest-auth:${clientIp}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many guest login attempts. Please wait a moment." },
      { status: 429 }
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: "Auth client unavailable" }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "No active anonymous session found. Please retry." },
      { status: 401 }
    );
  }

  if (!user.is_anonymous) {
    return NextResponse.json(
      { error: "Registered accounts must use /api/auth/profile." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = guestLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid username" },
      { status: 400 }
    );
  }

  const { username, avatarUrl } = parsed.data;
  const admin = createAdminClient();
  const lookupClient = admin ?? supabase;

  // Prevent impersonation: ensure username does not match a registered player
  const { data: existingRegistered } = await lookupClient
    .from("profiles")
    .select("id")
    .eq("is_guest", false)
    .ilike("username", username)
    .neq("id", user.id)
    .maybeSingle();

  if (existingRegistered) {
    return NextResponse.json(
      {
        error: `The username "${username}" belongs to a registered account. Please choose another guest name.`,
      },
      { status: 409 }
    );
  }

  const isAnonymous = Boolean(user.is_anonymous);
  const { data: profile, error: upsertError } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        username,
        avatar_url: avatarUrl ?? null,
        is_guest: isAnonymous,
      },
      { onConflict: "id" }
    )
    .select("id, username, avatar_url, is_guest")
    .single();

  if (upsertError) {
    return NextResponse.json(
      { error: upsertError.message || "Failed to save guest profile" },
      { status: 400 }
    );
  }

  invalidateProfileCache(user.id);
  return NextResponse.json({ profile });
}
