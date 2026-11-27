import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import { localToUtc, zoneForLocation } from "@/lib/time";
import { safeHttpUrl } from "@/lib/url";
import { fetchPublicText, FetchError } from "@/lib/safe-fetch";
import { parseIcs, IMPORT_LIMITS } from "@/lib/ical-import";
import { searchPlaces, type Place } from "@/lib/geocode";
import { DEFAULT_MAX_AGE, DEFAULT_MIN_AGE, featureSentence, readFeatureAnswers, FORMATS, FORMAT_KEYS, MAX_EVENT_AGE, MIN_MEMBER_AGE } from "@/lib/singles";
import states from "@/data/states.json";
import FeatureQuestions from "@/components/FeatureQuestions";
import FamilyEventField from "@/components/FamilyEventField";
import ThemePicker from "@/components/ThemePicker";
import { pickableThemes, readProposals, resolveThemes } from "@/lib/themes";

const MAX_FILE_BYTES = 2_000_000;
const MAX_GEOCODES = 15;
const NOT_A_PLACE = /zoom|online|virtual|teams\.microsoft|meet\.google|webex|https?:\/\//i;

const defaultsSchema = z.object({
  format: z.enum(FORMAT_KEYS),
  minAge: z.coerce.number().int().min(MIN_MEMBER_AGE).max(MAX_EVENT_AGE),
  maxAge: z.coerce.number().int().min(MIN_MEMBER_AGE).max(MAX_EVENT_AGE),
  state: z.string().max(2),
});

const field = "mt-1 w-full rounded border p-2";

async function importEvents(formData: FormData) {
  "use server";
  const user = await requireUser();
  const back = "/events/import";
  const fail = (error: string, msg?: string) =>
    redirect(`${back}?${new URLSearchParams({ error, ...(msg ? { msg: msg.slice(0, 160) } : {}) })}`);

  // Same promises organizers make on the normal form, applied to the whole batch
  if (formData.get("openToAll") !== "on") fail("mixed");
  const answers = readFeatureAnswers(formData);
  if (!answers) fail("features");
  const proposals = readProposals(formData);
  if (!proposals) fail("theme");
  const d = defaultsSchema.safeParse(Object.fromEntries(formData));
  if (!d.success || d.data.maxAge < d.data.minAge) fail("ages");
  const defaults = d.data!;

  // Get the calendar text from an uploaded file or a link
  const file = formData.get("file");
  const link = String(formData.get("url") ?? "").trim();
  let source: string;
  try {
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_BYTES) fail("source", "That calendar file is too large (limit 2 MB)");
      source = await file.text();
    } else if (link) {
      source = await fetchPublicText(link);
    } else {
      return fail("source", "Choose a calendar file or paste a calendar link");
    }
  } catch (e) {
    return fail("source", e instanceof FetchError ? e.message : "Couldn't read that calendar");
  }

  let parsed;
  try {
    parsed = parseIcs(source);
  } catch (e) {
    return fail("source", e instanceof Error ? e.message : "Couldn't read that calendar");
  }

  const existing = new Set(
    (await db.event.findMany({ where: { ownerId: user.id, importKey: { in: parsed.candidates.map((c) => c.key) } }, select: { importKey: true } })).map(
      (e) => e.importKey,
    ),
  );

  // Done only once the calendar has been read, so a bad link doesn't leave suggested themes behind
  const themes = await resolveThemes(formData, user, proposals!);
  if (!themes) fail("theme");

  const tally = { created: 0, duplicate: 0, noPlace: 0, past: 0 };
  let geocodes = 0;
  const now = Date.now();

  for (const c of parsed.candidates) {
    if (existing.has(c.key)) {
      tally.duplicate++;
      continue;
    }

    // Where is it? The feed's coordinates if present, otherwise look up its address (a few per import), otherwise the chosen state
    let lat = c.lat;
    let lng = c.lng;
    let place: Place | null = null;
    if (lat == null && c.location && !NOT_A_PLACE.test(c.location) && geocodes < MAX_GEOCODES) {
      geocodes++;
      try {
        place = (await searchPlaces(c.location, 1))[0] ?? null;
      } catch {
        place = null; // geocoder down: fall back to the chosen state
      }
      if (place) {
        lat = place.lat;
        lng = place.lng;
      }
    }
    const state = place?.state ?? (defaults.state || null);
    const timezone = zoneForLocation(lat, lng, state);
    if (!timezone) {
      tally.noPlace++;
      continue;
    }

    const start = c.startUtc ?? localToUtc(c.startWall, timezone);
    let end = c.endUtc ?? localToUtc(c.endWall, timezone);
    if (!start) continue;
    if (start.getTime() < now) {
      tally.past++;
      continue;
    }
    if (!end || end < start) end = new Date(start.getTime() + 2 * 3_600_000);

    try {
      await db.event.create({
        data: {
          title: c.title,
          description: c.description,
          start,
          end,
          timezone,
          venue: (c.location.split(",")[0] || "").slice(0, 120) || null,
          city: place?.city?.slice(0, 80) ?? null,
          state,
          lat,
          lng,
          url: c.url && safeHttpUrl(c.url) ? c.url : null,
          format: defaults.format,
          minAge: defaults.minAge,
          maxAge: defaults.maxAge,
          features: JSON.stringify(answers!.yes),
          maybeFeatures: JSON.stringify(answers!.maybe),
          familyEvent: formData.get("familyEvent") === "on",
          importKey: c.key,
          ownerId: user.id,
          // Imported text is unvetted, so it always goes to review, even for admins
          status: "PENDING",
          themes: { connect: themes! },
        },
      });
      tally.created++;
    } catch {
      tally.duplicate++; // lost a race with an identical import
    }
  }

  revalidatePath("/events/mine");
  revalidatePath("/admin/events");
  revalidatePath("/", "layout");
  const q = new URLSearchParams({
    done: "1",
    created: String(tally.created),
    duplicate: String(tally.duplicate),
    noPlace: String(tally.noPlace),
    past: String(tally.past),
    allDay: String(parsed.skippedAllDay),
    cancelled: String(parsed.skippedCancelled),
    truncated: parsed.truncated ? "1" : "0",
  });
  redirect(`${back}?${q}`);
}

const KNOWN_MESSAGES = new RegExp(
  "^(That calendar file is too large \\(limit 2 MB\\)|Choose a calendar file or paste a calendar link|Couldn't read that calendar|" +
    "That doesn't look like a calendar \\(\\.ics\\) file|That address points to a private network|Couldn't download that calendar link|" +
    "Enter a full web address starting with https://|The calendar link took too long to respond|" +
    "The calendar link redirected (somewhere unsupported|too many times)|The calendar link responded with an error \\(\\d{3}\\))$",
);

const ERRORS: Record<string, string> = {
  mixed: "Next Shindig events need to be open to both men and women. Please confirm that below.",
  features: `Please answer Yes, Maybe or No for ${featureSentence()}.`,
  theme: "We couldn't add one of your new themes. Use 2 to 40 ordinary characters; you can have up to 10 suggestions waiting for approval.",
  ages: `Ages must be between ${MIN_MEMBER_AGE} and ${MAX_EVENT_AGE}, with the minimum no higher than the maximum.`,
};

export default async function ImportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const themes = await pickableThemes(user);
  const n = (k: string) => Number(sp[k] ?? 0) || 0;

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Import events from a calendar</h1>

      {sp.done && (
        <div className="rounded-xl bg-green-50 p-4 text-sm text-green-900">
          <p className="font-medium">
            Imported {n("created")} event{n("created") === 1 ? "" : "s"}. They&apos;re waiting for review before members can see them.
          </p>
          <ul className="mt-1 list-inside list-disc text-green-800">
            {n("duplicate") > 0 && <li>{n("duplicate")} already imported earlier</li>}
            {n("noPlace") > 0 && <li>{n("noPlace")} skipped because no location or state could be worked out (choose a default state and try again)</li>}
            {n("past") > 0 && <li>{n("past")} skipped because they&apos;re in the past</li>}
            {n("allDay") > 0 && <li>{n("allDay")} all-day events skipped</li>}
            {n("cancelled") > 0 && <li>{n("cancelled")} cancelled events skipped</li>}
            {sp.truncated === "1" && <li>Only the first {IMPORT_LIMITS.maxEvents} upcoming events were imported</li>}
          </ul>
          <Link href="/events/mine" className="mt-2 inline-block text-cyan-700 hover:underline">
            Review them in My events
          </Link>
        </div>
      )}
      {sp.error && (
        // The message travels in the URL, so only ever show wording we wrote ourselves, never text from the link
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">
          {(sp.msg && KNOWN_MESSAGES.test(sp.msg) ? sp.msg : null) ?? ERRORS[sp.error] ?? "Something went wrong."}
        </p>
      )}

      <form action={importEvents} encType="multipart/form-data" className="space-y-5 rounded-xl bg-white p-6 shadow">
        <p className="text-sm text-slate-600">
          Bring in upcoming events from a church or ministry calendar (Google Calendar, Outlook, Planning Center and most others can
          share an <code>.ics</code> link or file). Every event is saved for review first, with the same answers you give below, so
          only import calendars where those answers are true for every event. You can edit each event afterwards.
        </p>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Calendar</legend>
          <label className="block text-sm">
            Calendar link
            <input name="url" placeholder="https://… or webcal://…" className={field} />
          </label>
          <label className="block text-sm">
            …or a calendar file (.ics, up to 2 MB)
            <input name="file" type="file" accept=".ics,text/calendar" className={field} />
          </label>
          <p className="text-xs text-slate-500">
            Only the next year is imported, up to {IMPORT_LIMITS.maxEvents} events. Repeating events are expanded (up to{" "}
            {IMPORT_LIMITS.perSeries} dates each). Importing the same calendar again skips events you already imported.
          </p>
        </fieldset>

        <label className="block">
          <span className="text-sm font-medium">Type of event</span>
          <select name="format" defaultValue="MIXER" className={field}>
            {FORMATS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend className="text-sm font-medium">Who it&apos;s for</legend>
          <div className="mt-1 flex items-center gap-2 text-sm">
            Ages
            <input name="minAge" type="number" required min={MIN_MEMBER_AGE} max={MAX_EVENT_AGE} defaultValue={DEFAULT_MIN_AGE} aria-label="Minimum age" className="w-20 rounded border p-2" />
            to
            <input name="maxAge" type="number" required min={MIN_MEMBER_AGE} max={MAX_EVENT_AGE} defaultValue={DEFAULT_MAX_AGE} aria-label="Maximum age" className="w-20 rounded border p-2" />
          </div>
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="checkbox" name="openToAll" required className="mt-1" />
            <span>These events are open to both men and women.</span>
          </label>
          <div className="mt-2">
            <FamilyEventField />
          </div>
        </fieldset>

        <FeatureQuestions legend="What will be at these events?" />

        <label className="block">
          <span className="text-sm font-medium">Default state</span>
          <select name="state" defaultValue="" className={field}>
            <option value="">None</option>
            {states.map((s) => (
              <option key={s.abbreviation} value={s.abbreviation}>
                {s.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500">
            Used when an event&apos;s address can&apos;t be found on the map. Events with no usable location or state are skipped.
          </span>
        </label>

        <ThemePicker legend="Themes for all of them" themes={themes} />

        <button className="rounded bg-cyan-700 px-4 py-2 text-white hover:bg-cyan-800">Import events</button>
        <p className="text-xs text-slate-500">Looking up addresses takes about a second each, so a large calendar can take a little while.</p>
      </form>
    </div>
  );
}
