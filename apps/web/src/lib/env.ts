export interface IntegrationStatus {
  supabaseConfigured: boolean;
  supabaseAdminConfigured: boolean;
  collabConfigured: boolean;
  livekitConfigured: boolean;
  giphyConfigured: boolean;
}

export function getSupabasePublishableKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    undefined
  );
}

export function getIntegrationStatus(): IntegrationStatus {
  return {
    supabaseConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && getSupabasePublishableKey()
    ),
    supabaseAdminConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ),
    collabConfigured: Boolean(process.env.NEXT_PUBLIC_HOCUSPOCUS_URL),
    livekitConfigured: Boolean(
      process.env.NEXT_PUBLIC_LIVEKIT_URL &&
        process.env.LIVEKIT_API_KEY &&
        process.env.LIVEKIT_API_SECRET
    ),
    giphyConfigured: Boolean(process.env.GIPHY_API_KEY),
  };
}

export function getHocuspocusUrl(): string {
  return process.env.NEXT_PUBLIC_HOCUSPOCUS_URL || "ws://localhost:1234";
}

export function getCollabSecret(): string {
  const secret = process.env.COLLAB_TOKEN_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("COLLAB_TOKEN_SECRET must be set to at least 16 characters in production");
  }
  return "drawspace-local-dev-collab-secret-change-me";
}

export function getCollabAdminSecret(): string {
  const secret = process.env.COLLAB_ADMIN_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("COLLAB_ADMIN_SECRET must be set in production");
  }
  return "drawspace-local-dev-admin-secret-change-me";
}
