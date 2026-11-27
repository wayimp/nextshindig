import ICAL from "ical.js";
import { DateTime } from "luxon";

/**
 * Read an iCalendar (.ics) feed into plain candidate events. Nothing here touches the database: callers decide
 * what to do with the candidates. Recurring events are expanded for the next year, up to a cap.
 */

export const IMPORT_LIMITS = { maxEvents: 50, perSeries: 12, windowDays: 365, maxSteps: 5000 };

export type Candidate = {
  /** Stable id for re-import dedupe: "<UID>|<local start>" */
  key: string;
  title: string;
  description: string;
  location: string;
  url: string | null;
  lat: number | null;
  lng: number | null;
  /** Local wall-clock times "YYYY-MM-DDTHH:mm", as written in the feed */
  startWall: string;
  endWall: string;
  /** Exact instants when the feed gave a zone (UTC or a known IANA name); null means "floating", use the venue's zone */
  startUtc: Date | null;
  endUtc: Date | null;
};

export type ParseResult = { candidates: Candidate[]; skippedAllDay: number; skippedCancelled: number; truncated: boolean };

const pad = (n: number) => String(n).padStart(2, "0");
const wall = (t: ICAL.Time) => `${t.year}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}`;

/** The exact instant for a feed time, or null when it's floating / in a zone we can't resolve. */
function instant(t: ICAL.Time, tzid: string | null): Date | null {
  if (t.zone === ICAL.Timezone.utcTimezone || tzid === "UTC" || tzid === "Z") {
    return new Date(Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second));
  }
  if (tzid) {
    const dt = DateTime.fromObject({ year: t.year, month: t.month, day: t.day, hour: t.hour, minute: t.minute }, { zone: tzid });
    if (dt.isValid) return dt.toJSDate();
  }
  return null;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, max) : "");

export function parseIcs(source: string, now = new Date()): ParseResult {
  let root: ICAL.Component;
  try {
    root = new ICAL.Component(ICAL.parse(source));
  } catch {
    throw new Error("That doesn't look like a calendar (.ics) file");
  }
  if (root.name !== "vcalendar") throw new Error("That doesn't look like a calendar (.ics) file");

  const masters = new Map<string, ICAL.Event>();
  const exceptions: ICAL.Event[] = [];
  const loose: ICAL.Event[] = [];
  root.getAllSubcomponents("vevent").forEach((vevent, i) => {
    const ev = new ICAL.Event(vevent);
    if (!ev.uid) ev.uid = `no-uid-${i}`;
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else masters.set(ev.uid, ev);
  });
  for (const ex of exceptions) {
    const m = masters.get(ex.uid);
    if (m) m.relateException(ex);
    else loose.push(ex); // an edited occurrence whose series isn't in the feed
  }

  const out: Candidate[] = [];
  const result: ParseResult = { candidates: out, skippedAllDay: 0, skippedCancelled: 0, truncated: false };
  const from = now.getTime();
  const until = from + IMPORT_LIMITS.windowDays * 86_400_000;

  const add = (ev: ICAL.Event, start: ICAL.Time, end: ICAL.Time | null, startTz: string | null, endTz: string | null) => {
    if (start.isDate) return void result.skippedAllDay++;
    const status = String(ev.component.getFirstPropertyValue("status") ?? "").toUpperCase();
    if (status === "CANCELLED") return void result.skippedCancelled++;

    const startUtc = instant(start, startTz);
    // Floating times can't be placed exactly yet, so judge the window by their wall-clock reading
    const approx = startUtc?.getTime() ?? Date.UTC(start.year, start.month - 1, start.day, start.hour, start.minute);
    if (approx < from - 86_400_000 || approx > until) return;

    const e = end && !end.isDate ? end : null;
    const startWall = wall(start);
    const endWall = e ? wall(e) : wall(start.clone().adjust(0, 2, 0, 0)); // no end given: assume 2 hours
    const geo = ev.component.getFirstPropertyValue("geo");
    const [lat, lng] = Array.isArray(geo) ? [Number(geo[0]), Number(geo[1])] : [NaN, NaN];
    out.push({
      key: `${ev.uid}|${startWall}`,
      title: text(ev.summary, 120) || "Untitled event",
      description: text(ev.description, 2000),
      location: text(ev.location, 200),
      url: text(ev.component.getFirstPropertyValue("url"), 300) || null,
      lat: Number.isFinite(lat) && Number.isFinite(lng) ? lat : null,
      lng: Number.isFinite(lat) && Number.isFinite(lng) ? lng : null,
      startWall,
      endWall,
      startUtc,
      endUtc: e ? instant(e, endTz) : startUtc ? new Date(startUtc.getTime() + 2 * 3_600_000) : null,
    });
  };

  const tzidOf = (ev: ICAL.Event, name: "dtstart" | "dtend") =>
    (ev.component.getFirstProperty(name)?.getParameter("tzid") as string | undefined) ?? null;

  for (const ev of [...masters.values(), ...loose]) {
    const startTz = tzidOf(ev, "dtstart");
    const endTz = tzidOf(ev, "dtend") ?? startTz;
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let taken = 0;
      for (let step = 0; step < IMPORT_LIMITS.maxSteps && taken < IMPORT_LIMITS.perSeries; step++) {
        const next = it.next();
        if (!next) break;
        const d = ev.getOccurrenceDetails(next);
        const approx = Date.UTC(d.startDate.year, d.startDate.month - 1, d.startDate.day, d.startDate.hour, d.startDate.minute);
        if (approx > until) break;
        const before = out.length;
        add(d.item, d.startDate, d.endDate, startTz, endTz);
        if (out.length > before) taken++;
      }
    } else {
      add(ev, ev.startDate, ev.endDate, startTz, endTz);
    }
  }

  out.sort((a, b) => a.startWall.localeCompare(b.startWall));
  if (out.length > IMPORT_LIMITS.maxEvents) {
    out.length = IMPORT_LIMITS.maxEvents;
    result.truncated = true;
  }
  return result;
}
