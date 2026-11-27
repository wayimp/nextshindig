import { DateTime } from "luxon";
import tzLookup from "@photostructure/tz-lookup";

/**
 * Events are stored as a UTC instant plus the IANA zone of the venue.
 * People enter and read times as venue-local wall-clock time.
 */

// Fallback when an event has no map pin. Multi-zone states use their most populous zone,
// so a pin is always more accurate.
const STATE_ZONE: Record<string, string> = {
  AL: "America/Chicago", AK: "America/Anchorage", AZ: "America/Phoenix", AR: "America/Chicago",
  CA: "America/Los_Angeles", CO: "America/Denver", CT: "America/New_York", DE: "America/New_York",
  DC: "America/New_York", FL: "America/New_York", GA: "America/New_York", HI: "Pacific/Honolulu",
  ID: "America/Boise", IL: "America/Chicago", IN: "America/Indiana/Indianapolis", IA: "America/Chicago",
  KS: "America/Chicago", KY: "America/New_York", LA: "America/Chicago", ME: "America/New_York",
  MD: "America/New_York", MA: "America/New_York", MI: "America/Detroit", MN: "America/Chicago",
  MS: "America/Chicago", MO: "America/Chicago", MT: "America/Denver", NE: "America/Chicago",
  NV: "America/Los_Angeles", NH: "America/New_York", NJ: "America/New_York", NM: "America/Denver",
  NY: "America/New_York", NC: "America/New_York", ND: "America/Chicago", OH: "America/New_York",
  OK: "America/Chicago", OR: "America/Los_Angeles", PA: "America/New_York", RI: "America/New_York",
  SC: "America/New_York", SD: "America/Chicago", TN: "America/Chicago", TX: "America/Chicago",
  UT: "America/Denver", VT: "America/New_York", VA: "America/New_York", WA: "America/Los_Angeles",
  WV: "America/New_York", WI: "America/Chicago", WY: "America/Denver",
  PR: "America/Puerto_Rico", VI: "America/St_Thomas", GU: "Pacific/Guam", AS: "Pacific/Pago_Pago",
  MP: "Pacific/Guam",
};

/** The venue's zone from its pin, or failing that its state. Null when neither is known. */
export function zoneForLocation(lat: number | null, lng: number | null, state: string | null): string | null {
  if (lat != null && lng != null) {
    try {
      return tzLookup(lat, lng);
    } catch {
      /* out-of-range coordinates: fall through */
    }
  }
  return (state && STATE_ZONE[state]) || null;
}

/** "2026-12-08T19:00" typed as venue-local wall-clock time -> the real instant. Null if invalid. */
export function localToUtc(local: string, zone: string): Date | null {
  const dt = DateTime.fromISO(local, { zone });
  return dt.isValid ? dt.toJSDate() : null;
}

/** An instant -> the `datetime-local` value as seen in the venue's zone. */
export function utcToLocalInput(date: Date, zone: string): string {
  return DateTime.fromJSDate(date, { zone }).toFormat("yyyy-LL-dd'T'HH:mm");
}

/** YYYY-MM-DD of the instant in the venue's zone; used for calendar days. */
export function dayKeyInZone(iso: string | Date, zone: string | null): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone ?? undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Format an instant in the venue's zone, with the zone abbreviation (e.g. "CST"). */
export function formatInZone(
  iso: string | Date,
  zone: string | null,
  opts: Intl.DateTimeFormatOptions,
  showZone = true,
): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const timeZone = zone ?? undefined;

  // Intl rejects `timeZoneName` combined with `dateStyle`/`timeStyle`, so for those the zone
  // abbreviation is looked up separately and appended.
  if (opts.dateStyle || opts.timeStyle) {
    const text = new Intl.DateTimeFormat("en-US", { ...opts, timeZone }).format(d);
    if (!showZone) return text;
    const abbr = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(d)
      .find((p) => p.type === "timeZoneName")?.value;
    return abbr ? `${text} ${abbr}` : text;
  }

  return new Intl.DateTimeFormat("en-US", {
    ...opts,
    timeZone,
    ...(showZone ? { timeZoneName: "short" as const } : {}),
  }).format(d);
}
