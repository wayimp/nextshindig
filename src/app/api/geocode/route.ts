import { auth } from "@/auth";
import { searchPlaces } from "@/lib/geocode";

/** Place search for the "Near" filter. Proxied so browsers never contact the geocoder directly (their IPs stay private). */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "Sign in required" }, { status: 401 });

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > 120) return Response.json({ error: "Enter a place to search for" }, { status: 400 });

  try {
    const places = await searchPlaces(q);
    return Response.json({ places: places.map(({ label, lat, lng }) => ({ label, lat, lng })) });
  } catch (err) {
    console.error("geocode failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Place search is unavailable right now" }, { status: 502 });
  }
}
