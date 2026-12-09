import { redirect } from "next/navigation";
import { DrawspaceLogo } from "@/components/brand/DrawspaceLogo";
import { SetupNotice } from "@/components/brand/SetupNotice";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { getIntegrationStatus } from "@/lib/env";
import { getServerProfile } from "@/lib/auth-server";

interface AuthPageProps {
  searchParams: Promise<{ mode?: string; next?: string; error?: string }>;
}

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = await searchParams;
  const profile = await getServerProfile();
  const nextPath =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/dashboard";

  if (profile) {
    redirect(nextPath);
  }

  const initialMode =
    params.mode === "signin" || params.mode === "register" ? params.mode : "guest";

  return (
    <div className="min-h-screen bg-drawspace-grid flex flex-col">
      <header className="border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <DrawspaceLogo />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-6 px-4 py-12">
        <div className="w-full max-w-md">
          <SetupNotice status={getIntegrationStatus()} />
        </div>
        {params.error && (
          <div className="w-full max-w-md rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            Authentication error: {params.error}
          </div>
        )}
        <AuthPanel initialMode={initialMode} nextPath={nextPath} />
      </main>
    </div>
  );
}
