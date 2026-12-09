import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function sanitizeNextPath(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/dashboard";
  }
  return nextParam;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const { data: existing } = await supabase
            .from("profiles")
            .select("id")
            .eq("id", user.id)
            .maybeSingle();

          if (!existing) {
            const rawBase =
              (user.user_metadata?.username as string | undefined) ||
              (user.user_metadata?.full_name as string | undefined) ||
              user.email?.split("@")[0] ||
              "player";
            const cleanBase = rawBase.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 18) || "player";
            const suffix = user.id.slice(0, 4);
            const candidate = cleanBase.length >= 3 ? cleanBase : `${cleanBase}_${suffix}`;

            const { error: insertErr } = await supabase.from("profiles").insert({
              id: user.id,
              username: candidate,
              avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
              is_guest: Boolean(user.is_anonymous),
            });

            if (insertErr) {
              // Fallback if username collided
              await supabase.from("profiles").insert({
                id: user.id,
                username: `${cleanBase.slice(0, 14)}_${suffix}`,
                avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
                is_guest: Boolean(user.is_anonymous),
              });
            }
          }
        }
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/auth?error=oauth_callback_failed`);
}
