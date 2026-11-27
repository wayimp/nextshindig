import { fitsAge } from "@/lib/singles";
import { isNearHome, type HomeArea } from "@/lib/home-area";
export type EventView = {
  id: string;
  title: string;
  description: string;
  start: string; // ISO
  end: string; // ISO
  venue: string | null;
  city: string | null;
  state: string | null;
  lat: number | null;
  lng: number | null;
  timezone: string | null; // IANA zone of the venue; times are shown in this zone
  url: string | null;
  themes: { slug: string; name: string; kind: string }[];
  host: string | null; // organizer's organization, falling back to their display name
  format: string; // FormatKey, see lib/singles.ts
  features: string[]; // FeatureKey[]: what the event includes (alcohol, dancing, movies...)
  maybeFeatures: string[]; // might be present: not planned, not prohibited
  familyEvent: boolean; // families attend and parents are present
  image: string; // address of the small picture
  minAge: number;
  maxAge: number;
};

export type ThemeView = { slug: string; name: string; kind: string };

export type Viewer = {
  themeSlugs: string[];
  /** The member's state, used as a weak "nearby" hint when they have no mappable home area */
  state: string | null;
  /** Null if not given, or switched off */
  home: HomeArea | null;
  age: number | null;
  /** FeatureKey[] this member would rather avoid. Private: only ever used to filter their own results. */
  avoids: string[];
  /** Hide events where an avoided thing only might be present */
  hideMaybes: boolean;
};

/** Local-time YYYY-MM-DD key, used by the calendar and day filter. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * How well an event fits a viewer's profile. Each shared theme is worth 3 points, being within the viewer's home
 * distance 3, and being in their age range 2. With no home area to measure from, being in their state is worth 1.
 * `fits` is whether the viewer's age is inside the event's range (true when their age isn't known).
 */
export function matchEvent(ev: Pick<EventView, "themes" | "state" | "lat" | "lng" | "minAge" | "maxAge">, viewer: Viewer) {
  const mine = new Set(viewer.themeSlugs);
  const shared = ev.themes.filter((t) => mine.has(t.slug));
  const fits = fitsAge(viewer.age, ev);
  const nearHome = viewer.home ? isNearHome(viewer.home, ev) : false;
  const place = viewer.home ? (nearHome ? 3 : 0) : viewer.state && ev.state === viewer.state ? 1 : 0;
  const score = shared.length * 3 + (viewer.age != null && fits ? 2 : 0) + place;
  return { score, shared, fits, nearby: place > 0 };
}
