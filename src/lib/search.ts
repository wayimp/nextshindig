import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { EventView } from "@/lib/events";
import { distanceMi } from "@/lib/geo";
import type { HomeArea } from "@/lib/home-area";
import { dayKeyInZone } from "@/lib/time";
import { parseFeatures } from "@/lib/singles";
import { eventImageSrc } from "@/lib/event-images";
import { visibleMonth, type Filters } from "@/lib/search-params";

/** The database does the filtering; this is only the safety cap on what one page receives. */
export const RESULT_CAP = 300;
const POST_FILTER_CAP = 2000; // rows fetched when radius / day have to be finished off in code
const DAY_MS = 86_400_000;
const MILES_PER_DEGREE = 69;

export type SearchViewer = { id: string; age: number | null; avoids: string[]; hideMaybes: boolean; home: HomeArea | null; defaultFit: boolean; defaultStd: boolean };

export type SearchResult = {
  events: EventView[];
  /** Matching events in all (may exceed what's returned) */
  total: number;
  /** One entry per matching event in the calendar's month, ignoring the selected day */
  monthDays: { k: string; lat: number | null; lng: number | null }[];
};

const eventInclude = {
  // suggested themes stay hidden until an administrator approves them
  themes: { where: { status: "APPROVED" }, select: { slug: true, name: true, kind: true } },
  owner: { select: { alias: true, organization: true } },
  // only an approved upload replaces the stock picture in search results
  attachments: { where: { kind: "THUMBNAIL", status: "APPROVED" }, select: { id: true } },
} satisfies Prisma.EventInclude;

type Row = Prisma.EventGetPayload<{ include: typeof eventInclude }>;

const toView = (e: Row): EventView => ({
  id: e.id,
  title: e.title,
  description: e.description,
  start: e.start.toISOString(),
  end: e.end.toISOString(),
  venue: e.venue,
  city: e.city,
  state: e.state,
  lat: e.lat,
  lng: e.lng,
  timezone: e.timezone,
  url: e.url,
  themes: e.themes,
  host: e.owner.organization ?? e.owner.alias,
  format: e.format,
  features: parseFeatures(e.features),
  maybeFeatures: parseFeatures(e.maybeFeatures),
  familyEvent: e.familyEvent,
  image: eventImageSrc(e, e.attachments[0]?.id),
  minAge: e.minAge,
  maxAge: e.maxAge,
});

/** UTC window that certainly contains a calendar day (or month) in any US time zone. */
const dayWindow = (day: string) => {
  const t = Date.parse(`${day}T00:00:00Z`);
  return { gte: new Date(t - DAY_MS), lt: new Date(t + 2 * DAY_MS) };
};
const monthWindow = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1) - DAY_MS), lt: new Date(Date.UTC(y, m, 1) + DAY_MS) };
};

/** Everything except the day: shared by the list and the calendar counts. */
function baseWhere(f: Filters, v: SearchViewer, now: Date): Prisma.EventWhereInput[] {
  const and: Prisma.EventWhereInput[] = [{ status: "APPROVED", end: { gte: now }, owner: { status: "ACTIVE" } }];

  // Every word must appear somewhere: title, description, place, or a theme name
  // % and _ are wildcards in the database's LIKE/ILIKE and aren't escaped by Prisma, so they're simply ignored
  for (const word of f.q.replace(/[%_]/g, " ").split(" ").filter(Boolean)) {
    and.push({
      OR: [
        { title: { contains: word, mode: "insensitive" } },
        { description: { contains: word, mode: "insensitive" } },
        { venue: { contains: word, mode: "insensitive" } },
        { city: { contains: word, mode: "insensitive" } },
        { state: { contains: word, mode: "insensitive" } },
        { themes: { some: { status: "APPROVED", name: { contains: word, mode: "insensitive" } } } },
      ],
    });
  }
  if (f.themes.length) and.push({ themes: { some: { status: "APPROVED", slug: { in: f.themes } } } });
  if (f.family) and.push({ familyEvent: true });
  if (f.formats.length) and.push({ format: { in: f.formats as never[] } });
  if (f.saved) and.push({ savedBy: { some: { id: v.id } } });

  // Age: the member's age is `age` or `age - 1` (we only know their birth year); see fitsAge
  const fit = f.fit ?? v.defaultFit;
  if (fit && v.age != null) and.push({ minAge: { lte: v.age }, maxAge: { gte: v.age - 1 } });

  // Hide what the member avoids. features is a JSON list like ["ALCOHOL","DANCING"], so the quoted key is an exact match.
  const std = f.std ?? v.defaultStd;
  if (std && v.avoids.length) {
    and.push({ NOT: v.avoids.map((k) => ({ features: { contains: `"${k}"` } })) });
    // "Might be present" is hidden too, unless the member chose to see those
    if (v.hideMaybes) and.push({ NOT: v.avoids.map((k) => ({ maybeFeatures: { contains: `"${k}"` } })) });
  }

  if (f.near) {
    // A rectangle around the place lets the database discard far-away events; the exact circle is finished in code
    const dLat = f.radius / MILES_PER_DEGREE;
    const dLng = f.radius / (MILES_PER_DEGREE * Math.max(0.1, Math.cos((f.near.lat * Math.PI) / 180)));
    and.push({
      lat: { gte: f.near.lat - dLat, lte: f.near.lat + dLat },
      lng: { gte: f.near.lng - dLng, lte: f.near.lng + dLng },
    });
  }
  return and;
}

const withinRadius = (f: Filters, e: { lat: number | null; lng: number | null }) =>
  !f.near || (e.lat != null && e.lng != null && distanceMi(f.near, { lat: e.lat, lng: e.lng }) <= f.radius);

export async function searchEvents(asked: Filters, v: SearchViewer, now = new Date()): Promise<SearchResult> {
  // "Within my distance" works like a place search around home. A place the member searched for takes priority.
  const useHome = !asked.near && !!v.home && (asked.home ?? v.home.filter);
  const f: Filters = useHome ? { ...asked, near: v.home!, radius: v.home!.radius } : asked;
  const and = baseWhere(f, v, now);
  const listWhere: Prisma.EventWhereInput = { AND: f.day ? [...and, { start: dayWindow(f.day) }] : and };
  const monthWhere: Prisma.EventWhereInput = { AND: [...and, { start: monthWindow(visibleMonth(f, now)) }] };

  // The radius and the exact day (in each venue's own zone) can't be done in SQL, so those searches finish in code
  const needsCode = !!f.near || !!f.day;

  const [listRows, count, monthRows] = await Promise.all([
    db.event.findMany({
      where: listWhere,
      orderBy: { start: "asc" },
      take: needsCode ? POST_FILTER_CAP : RESULT_CAP,
      include: eventInclude,
    }),
    needsCode ? Promise.resolve(0) : db.event.count({ where: listWhere }),
    db.event.findMany({ where: monthWhere, select: { start: true, timezone: true, lat: true, lng: true }, take: POST_FILTER_CAP }),
  ]);

  const filtered = needsCode
    ? listRows.filter((e) => withinRadius(f, e) && (!f.day || dayKeyInZone(e.start, e.timezone) === f.day))
    : listRows;

  const month = visibleMonth(f, now);
  const monthDays = monthRows
    .filter((e) => withinRadius(f, e))
    .map((e) => ({ k: dayKeyInZone(e.start, e.timezone), lat: e.lat, lng: e.lng }))
    .filter((d) => d.k.startsWith(month));

  return {
    events: filtered.slice(0, RESULT_CAP).map(toView),
    total: needsCode ? filtered.length : count,
    monthDays,
  };
}
