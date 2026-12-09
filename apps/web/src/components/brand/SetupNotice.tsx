import { AlertTriangle } from "lucide-react";
import type { IntegrationStatus } from "@/lib/env";

interface SetupNoticeProps {
  status: IntegrationStatus;
}

export function SetupNotice({ status }: SetupNoticeProps) {
  const missing: string[] = [];
  if (!status.supabaseConfigured) missing.push("Supabase (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)");
  if (!status.livekitConfigured) missing.push("LiveKit (NEXT_PUBLIC_LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET)");
  if (!status.giphyConfigured) missing.push("GIPHY (GIPHY_API_KEY)");

  if (missing.length === 0) return null;

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="space-y-1">
          <p className="font-semibold text-amber-200">
            External service credentials required in <code className="font-mono">apps/web/.env.local</code>
          </p>
          <p className="text-amber-100/80">
            Missing configuration: {missing.join(" · ")}. See <code className="font-mono">.env.example</code> and{" "}
            <code className="font-mono">supabase/migrations/</code> to connect your project services.
          </p>
        </div>
      </div>
    </div>
  );
}
