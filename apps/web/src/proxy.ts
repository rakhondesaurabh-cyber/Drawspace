import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets and API routes (API handlers verify sessions directly without double getUser calls)
    "/((?!_next/static|_next/image|api/|favicon.ico|stickers/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
