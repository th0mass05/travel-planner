import { NextResponse } from "next/server";
import { findPreviewImage } from "../../helpers/linkPreview";
import { ApiError, authorizeTrip, bearerToken, createRateLimiter } from "../../helpers/tripAuth";
import type { PhotoSuggestion } from "../../types";

export const runtime = "nodejs";

const HOUR = 60 * 60_000;
const MAX_BODY = 5_000;
const REQUESTS_PER_HOUR = 60;
const takeRate = createRateLimiter(HOUR, "You've searched for a lot of photos. Please try again later, or upload your own.");

// Repeat searches are free. Unsplash allows new apps only about 50 an hour in total.
const cache = new Map<string, { value: unknown; expires: number }>();
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  cache.delete(key);
  if (cache.size >= 300) cache.delete(cache.keys().next().value!);
  cache.set(key, { value, expires: Date.now() + HOUR });
  return value;
}

const str = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

type UnsplashPhoto = {
  id: string; slug?: string; description?: string | null; alt_description?: string | null;
  urls: { regular: string; small: string };
  links: { download_location: string };
  user: { name: string; links: { html: string } };
};

function unsplashKey() {
  const key = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (!key) throw new ApiError("Photo suggestions are not set up yet. You can still upload your own.", 503);
  return key;
}

async function searchUnsplash(query: string): Promise<(PhotoSuggestion & { named: boolean })[]> {
  const key = unsplashKey();
  return cached(`search:${plain(query)}`, async () => {
    const params = new URLSearchParams({ query, per_page: "20", orientation: "landscape", content_filter: "high" });
    const res = await fetch(`https://api.unsplash.com/search/photos?${params}`, {
      headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" }, cache: "no-store", signal: AbortSignal.timeout(10_000),
    });
    // Unsplash answers 403 when the hourly limit is used up
    if (res.status === 403 || res.status === 429) throw new ApiError("Photo suggestions are busy. Please try again later, or upload your own.", 429);
    if (!res.ok) {
      console.error("Unsplash error", res.status);
      throw new ApiError("Could not load photo suggestions.", 502);
    }
    const photos: UnsplashPhoto[] = (await res.json()).results ?? [];
    const name = ` ${plain(query)} `;
    return photos.map(photo => ({
      id: photo.id, url: photo.urls.regular, thumb: photo.urls.small, alt: photo.alt_description || "",
      credit: { source: "unsplash" as const, name: photo.user.name, link: photo.user.links.html },
      downloadLocation: photo.links.download_location,
      named: ` ${plain([photo.slug, photo.description, photo.alt_description].filter(Boolean).join(" "))} `.includes(name),
    })).sort((a, b) => Number(b.named) - Number(a.named));
  });
}

async function websitePhoto(link: string): Promise<PhotoSuggestion[]> {
  const preview = await cached(`link:${link}`, () => findPreviewImage(link));
  if (!preview) return [];
  return [{
    id: "website", url: preview.image, thumb: preview.image, alt: `Preview from ${preview.site}`,
    credit: { source: "website", name: preview.site, link: preview.page },
  }];
}

// Unsplash asks to be told when one of its photos is used
async function trackUse(location: string) {
  let url: URL;
  try { url = new URL(location); } catch { throw new ApiError("Invalid request", 400); }
  if (url.origin !== "https://api.unsplash.com" || !/^\/photos\/[\w-]+\/download$/.test(url.pathname)) throw new ApiError("Invalid request", 400);
  await fetch(url, { headers: { Authorization: `Client-ID ${unsplashKey()}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) });
}

export async function POST(req: Request) {
  try {
    const token = bearerToken(req);
    if (Number(req.headers.get("content-length")) > MAX_BODY) throw new ApiError("Request is too large.", 413);
    const text = await req.text();
    if (text.length > MAX_BODY) throw new ApiError("Request is too large.", 413);
    let body;
    try { body = JSON.parse(text); } catch { throw new ApiError("Invalid request", 400); }
    const { tripId, query = "", link = "", namedOnly = false, used } = body ?? {};
    if (!Number.isSafeInteger(tripId) || tripId <= 0 || !str(query, 100) || !str(link, 2000)
      || typeof namedOnly !== "boolean" || (used !== undefined && !str(used, 1000))) {
      throw new ApiError("Invalid request", 400);
    }
    await authorizeTrip(token, tripId, uid => takeRate(uid, REQUESTS_PER_HOUR));

    if (used !== undefined) {
      await trackUse(used);
      return NextResponse.json({ ok: true });
    }

    // One source failing should not hide what the other found
    const [website, unsplash] = await Promise.allSettled([
      link.trim() ? websitePhoto(link.trim()) : [],
      plain(query) ? searchUnsplash(query.trim()) : [],
    ]);
    const fromWebsite = website.status === "fulfilled" ? website.value : [];
    if (unsplash.status === "rejected" && fromWebsite.length === 0) throw unsplash.reason;
    const fromUnsplash = (unsplash.status === "fulfilled" ? unsplash.value : [])
      .filter(photo => photo.named || !namedOnly)
      .slice(0, 12)
      .map(({ id, url, thumb, alt, credit, downloadLocation }) => ({ id, url, thumb, alt, credit, downloadLocation }));
    return NextResponse.json({ photos: [...fromWebsite, ...fromUnsplash] });
  } catch (error) {
    if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("place-photos error", error);
    return NextResponse.json({ error: "Could not load photo suggestions." }, { status: 500 });
  }
}
