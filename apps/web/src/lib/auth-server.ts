import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export interface AuthenticatedProfile {
  id: string;
  username: string;
  avatarUrl: string | null;
  isGuest: boolean;
  email: string | null;
}

const profileCache = new Map<
  string,
  { profile: AuthenticatedProfile; expiresAt: number }
>();

export function invalidateProfileCache(userId: string) {
  profileCache.delete(userId);
}

export async function ensureProfileRow(
  supabase: SupabaseClient,
  user: User
): Promise<AuthenticatedProfile> {
  const cached = profileCache.get(user.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.profile;
  }

  const { data: existing } = await supabase
    .from("profiles")
    .select("id, username, avatar_url, is_guest")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) {
    const profile: AuthenticatedProfile = {
      id: existing.id,
      username: existing.username,
      avatarUrl: existing.avatar_url,
      isGuest: existing.is_guest,
      email: user.email ?? null,
    };
    profileCache.set(user.id, { profile, expiresAt: Date.now() + 30_000 });
    return profile;
  }

  const rawBase =
    (user.user_metadata?.username as string | undefined) ||
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split("@")[0] ||
    "player";

  const sanitized = rawBase.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 16) || "player";
  const candidate =
    sanitized.length >= 3 ? sanitized : `${sanitized}_${user.id.slice(0, 4)}`;

  const { data: created, error } = await supabase
    .from("profiles")
    .insert({
      id: user.id,
      username: candidate,
      avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      is_guest: Boolean(user.is_anonymous),
    })
    .select("id, username, avatar_url, is_guest")
    .maybeSingle();

  if (!error && created) {
    const profile: AuthenticatedProfile = {
      id: created.id,
      username: created.username,
      avatarUrl: created.avatar_url,
      isGuest: created.is_guest,
      email: user.email ?? null,
    };
    profileCache.set(user.id, { profile, expiresAt: Date.now() + 30_000 });
    return profile;
  }

  const fallbackName = `${sanitized.slice(0, 14)}_${user.id.slice(0, 5)}`;
  const { data: retry } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        username: fallbackName,
        avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
        is_guest: Boolean(user.is_anonymous),
      },
      { onConflict: "id" }
    )
    .select("id, username, avatar_url, is_guest")
    .single();

  const profile: AuthenticatedProfile = {
    id: retry?.id ?? user.id,
    username: retry?.username ?? fallbackName,
    avatarUrl: retry?.avatar_url ?? null,
    isGuest: retry?.is_guest ?? Boolean(user.is_anonymous),
    email: user.email ?? null,
  };
  profileCache.set(user.id, { profile, expiresAt: Date.now() + 30_000 });
  return profile;
}

export async function getServerProfile(): Promise<AuthenticatedProfile | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  return ensureProfileRow(supabase, user);
}
