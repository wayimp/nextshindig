/**
 * Place search via a Nominatim-compatible geocoder, shared by the "Near" filter and the iCal importer.
 * Honors its usage policy: at most one request per second (per server process), an identifying User-Agent,
 * and cached answers. Dev/low-volume only; for production swap NOMINATIM_URL for a hosted or self-hosted geocoder.
 */
// Public Nominatim is for development and light use only. In production point GEOCODER_URL at a Nominatim-compatible
// service (self-hosted, or a provider such as LocationIQ's /v1/search) and put its key in GEOCODER_API_KEY.
const NOMINATIM_URL = process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org/search";
const API_KEY = process.env.GEOCODER_API_KEY;
const MIN_GAP_MS = 1100;
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX = 500;

export type Place = { label: string; lat: number; lng: number; city: string | null; state: string | null };
const cache = new Map<string, { at: number; places: Place[] }>();
let lastCall = 0;
let queue: Promise<unknown> = Promise.resolve();

/** Run `fn` no sooner than MIN_GAP_MS after the previous upstream call (per server process). */
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined); // a failure must not block the next caller
  return run;
}

type Row = {
  display_name: string;
  lat: string;
  lon: string;
  address?: Record<string, string | undefined>;
};

/** Search for a place (US only). Throws if the geocoder is unreachable. */
export async function searchPlaces(query: string, limit = 5): Promise<Place[]> {
  const q = query.trim().replace(/\s+/g, " ");
  const key = `${q.toLowerCase()}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.places;

  const places = await throttled(async () => {
    const url = new URL(NOMINATIM_URL);
    const params = new URLSearchParams({ q, format: "jsonv2", limit: String(limit), countrycodes: "us", addressdetails: "1" });
    if (API_KEY) params.set("key", API_KEY);
    url.search = params.toString();
    const res = await fetch(url, {
      // Nominatim requires an identifying agent; deliberately carries no personal contact details
      headers: { "User-Agent": "NextShindigEventFinder/0.1", Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`geocoder responded ${res.status}`);
    const rows = (await res.json()) as Row[];
    return rows
      .map((r): Place => {
        const a = r.address ?? {};
        const iso = a["ISO3166-2-lvl4"]; // e.g. "US-TX"
        return {
          label: r.display_name,
          lat: Number(r.lat),
          lng: Number(r.lon),
          city: a.city ?? a.town ?? a.village ?? null,
          state: iso?.startsWith("US-") ? iso.slice(3) : null,
        };
      })
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  });

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!); // drop the oldest entry
  cache.set(key, { at: Date.now(), places });
  return places;
}
