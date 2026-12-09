import { NextResponse } from "next/server";
import { giphyQuerySchema } from "@drawspace/shared";
import { getServerProfile } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";

interface GiphyImageVariant {
  url?: string;
  width?: string;
  height?: string;
}

interface GiphyApiResult {
  id: string;
  title?: string;
  images?: {
    fixed_height?: GiphyImageVariant;
    fixed_width_small?: GiphyImageVariant;
    original?: GiphyImageVariant;
  };
}

export async function GET(request: Request) {
  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GIPHY_API_KEY is not configured on the server. Add it to apps/web/.env.local to enable GIF search.",
      },
      { status: 503 }
    );
  }

  const profile = await getServerProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`giphy:${profile.id}`, 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "GIF search rate limit reached. Please wait a moment." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = giphyQuerySchema.safeParse({
    q: searchParams.get("q") ?? "",
    offset: searchParams.get("offset") ?? 0,
    limit: searchParams.get("limit") ?? 18,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid GIF query" }, { status: 400 });
  }

  const { q, offset, limit } = parsed.data;
  const endpoint = q ? "search" : "trending";
  const url = new URL(`https://api.giphy.com/v1/gifs/${endpoint}`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("rating", "pg-13");
  if (q) url.searchParams.set("q", q);

  try {
    const res = await fetch(url.toString(), { next: { revalidate: 60 } });
    if (!res.ok) {
      return NextResponse.json(
        { error: `GIPHY API responded with ${res.status}` },
        { status: 502 }
      );
    }

    const payload = (await res.json()) as { data?: GiphyApiResult[] };
    const gifs = (payload.data ?? [])
      .map((item) => {
        const preview =
          item.images?.fixed_width_small?.url || item.images?.fixed_height?.url;
        const full = item.images?.fixed_height?.url || item.images?.original?.url;
        const w = Number(item.images?.fixed_height?.width ?? 220) || 220;
        const h = Number(item.images?.fixed_height?.height ?? 160) || 160;
        if (!preview || !full) return null;
        return {
          id: item.id,
          title: item.title || "GIF",
          previewUrl: preview,
          url: full,
          width: w,
          height: h,
        };
      })
      .filter(Boolean);

    return NextResponse.json(
      { gifs },
      {
        headers: {
          "Cache-Control": "private, max-age=60, stale-while-revalidate=120",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to reach GIPHY API. Please retry." },
      { status: 502 }
    );
  }
}
