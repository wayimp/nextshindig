import { distanceMi } from "@/lib/geo";

/** A member's approximate home, as used for search. Private: only ever used for their own results. */
export type HomeArea = { lat: number; lng: number; radius: number; label: string; filter: boolean };

type Stored = { city: string | null; state: string | null; homeLat: number | null; homeLng: number | null; homeRadius: number; nearMode: string };

/** Null when the member gave no location, we couldn't find it, or they chose not to use it. */
export function homeAreaOf(u: Stored): HomeArea | null {
  if (u.nearMode === "OFF" || u.homeLat == null || u.homeLng == null) return null;
  return {
    lat: u.homeLat,
    lng: u.homeLng,
    radius: u.homeRadius,
    label: [u.city, u.state].filter(Boolean).join(", "),
    filter: u.nearMode === "FILTER",
  };
}

/** Miles from home, or null if the event has no map pin. */
export const milesFromHome = (home: HomeArea, event: { lat: number | null; lng: number | null }) =>
  event.lat == null || event.lng == null ? null : distanceMi(home, { lat: event.lat, lng: event.lng });

export const isNearHome = (home: HomeArea, event: { lat: number | null; lng: number | null }) => {
  const miles = milesFromHome(home, event);
  return miles != null && miles <= home.radius;
};
