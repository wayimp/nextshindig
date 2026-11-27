import { RADII_MI, type Origin } from "@/lib/geo";
import { FORMATS } from "@/lib/singles";

/**
 * The event search, as it appears in the page address (so a search can be shared, bookmarked, and survives Back).
 * Pure functions shared by the server (which runs the query) and the browser (which edits the filters).
 */

export type Sort = "match" | "date" | "distance";

export type Filters = {
  q: string;
  themes: string[];
  formats: string[];
  /** Selected day, YYYY-MM-DD in each event's own time zone */
  day: string | null;
  /** Month shown in the calendar, YYYY-MM */
  month: string | null;
  saved: boolean;
  /** Only family gatherings */
  family: boolean;
  near: Origin | null;
  /** Limit to the member's home distance. null = their profile's choice. Their location itself is never put in the address. */
  home: boolean | null;
  radius: number;
  /** null = use the member's default (on when we know their age) */
  fit: boolean | null;
  /** null = use the member's default (on when they've said they avoid something) */
  std: boolean | null;
  sort: Sort | null;
};

export const EMPTY_FILTERS: Filters = {
  q: "", themes: [], formats: [], day: null, month: null, saved: false, family: false, near: null, home: null, radius: 50, fit: null, std: null, sort: null,
};

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const list = (v: string | string[] | undefined, max = 40) =>
  (first(v) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9_-]{1,60}$/i.test(s))
    .slice(0, max);

const FORMAT_SET = new Set<string>(FORMATS.map(([k]) => k));

/** Read filters out of the address, ignoring anything malformed. */
export function parseFilters(raw: Raw): Filters {
  const num = (s: string | undefined) => (s != null && s.trim() !== "" && Number.isFinite(Number(s)) ? Number(s) : null);
  const [lat, lng] = [num(first(raw.lat)), num(first(raw.lng))];
  const r = Number(first(raw.r));
  const day = first(raw.day);
  const month = first(raw.m);
  const sort = first(raw.sort);
  const flag = (v: string | undefined) => (v === "1" ? true : v === "0" ? false : null);
  return {
    q: (first(raw.q) ?? "").replace(/\s+/g, " ").trim().slice(0, 100),
    themes: list(raw.t),
    formats: list(raw.type).filter((f) => FORMAT_SET.has(f)),
    day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : null,
    month: month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null,
    saved: first(raw.saved) === "1",
    family: first(raw.family) === "1",
    near:
      lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        ? { lat, lng, label: (first(raw.place) ?? "").slice(0, 120) || "Chosen place" }
        : null,
    radius: (RADII_MI as readonly number[]).includes(r) ? r : 50,
    home: flag(first(raw.home)),
    fit: flag(first(raw.fit)),
    std: flag(first(raw.std)),
    sort: sort === "match" || sort === "date" || sort === "distance" ? sort : null,
  };
}

/** The address query string for a set of filters (empty when nothing is set). */
export function filtersToQuery(f: Filters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.themes.length) p.set("t", f.themes.join(","));
  if (f.formats.length) p.set("type", f.formats.join(","));
  if (f.day) p.set("day", f.day);
  if (f.month) p.set("m", f.month);
  if (f.saved) p.set("saved", "1");
  if (f.family) p.set("family", "1");
  if (f.near) {
    p.set("lat", String(f.near.lat));
    p.set("lng", String(f.near.lng));
    p.set("place", f.near.label);
    p.set("r", String(f.radius));
  }
  if (f.home != null) p.set("home", f.home ? "1" : "0");
  if (f.fit != null) p.set("fit", f.fit ? "1" : "0");
  if (f.std != null) p.set("std", f.std ? "1" : "0");
  if (f.sort) p.set("sort", f.sort);
  return p.toString();
}

/** What the calendar should show: the chosen day's month, else the chosen month, else this one. */
export function visibleMonth(f: Filters, now = new Date()): string {
  if (f.day) return f.day.slice(0, 7);
  if (f.month) return f.month;
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
