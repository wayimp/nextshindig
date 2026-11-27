import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { canViewEvent, requireUser } from "@/lib/authz";
import { dayKeyInZone, formatInZone } from "@/lib/time";
import { googleCalendarUrl } from "@/lib/ics";
import { safeHttpUrl } from "@/lib/url";
import { isImage } from "@/lib/attachment-rules";
import { eventImageSrc } from "@/lib/event-images";
import type { EventView } from "@/lib/events";
import EventMap from "@/components/EventMap";
import SaveButton from "@/components/SaveButton";
import CopyLinkButton from "@/components/CopyLinkButton";
import StatusBadge from "@/components/StatusBadge";
import {
  ageFromBirthYear,
  ageRangeLabel,
  clashes,
  featureBadge,
  featureLabel,
  featureSentence,
  maybeBadge,
  fitsAge,
  formatLabel,
  parseFeatures,
  REPORT_REASONS,
} from "@/lib/singles";
import { reportEvent } from "../actions";

export default async function EventDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ report?: string }>;
}) {
  const [{ id }, { report }, user] = await Promise.all([params, searchParams, requireUser()]);
  const ev = await db.event.findUnique({
    where: { id },
    include: {
      themes: { select: { slug: true, name: true, kind: true, status: true } },
      owner: { select: { id: true, alias: true, organization: true, bio: true, status: true } },
      attachments: { select: { id: true, kind: true, filename: true, mime: true, status: true, reviewNote: true } },
    },
  });
  // Same response whether it doesn't exist or isn't yours to see
  if (!ev || !canViewEvent(ev, user)) notFound();

  const [alreadyReported, mine, saved, moreFromHost] = await Promise.all([
    db.report.count({ where: { eventId: id, reporterId: user.id } }),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { themes: { select: { slug: true } } } }),
    db.user.count({ where: { id: user.id, savedEvents: { some: { id } } } }),
    db.event.findMany({
      where: { ownerId: ev.ownerId, id: { not: ev.id }, status: "APPROVED", end: { gte: new Date() } },
      orderBy: { start: "asc" },
      take: 4,
    }),
  ]);

  const viewerAge = user.birthYear ? ageFromBirthYear(user.birthYear) : null;
  const features = parseFeatures(ev.features);
  // Things in this event the viewer said they'd rather avoid (computed here, shown only to them)
  const maybeFeatures = parseFeatures(ev.maybeFeatures);
  const clash = clashes({ features, maybeFeatures }, parseFeatures(user.avoids), user.hideMaybes);
  const zone = ev.timezone;
  const mySlugs = new Set(mine.themes.map((t) => t.slug));
  const shared = ev.themes.filter((t) => mySlugs.has(t.slug));
  const website = safeHttpUrl(ev.url);
  const place = [ev.venue, ev.address, ev.city, ev.state].filter(Boolean).join(", ");
  const sameDay = dayKeyInZone(ev.start, zone) === dayKeyInZone(ev.end, zone);
  const canEdit = ev.ownerId === user.id || user.role === "ADMIN";
  // Other members see the file only once it's approved
  const upload = ev.attachments.find((a) => a.kind === "FILE");
  const file = upload && (upload.status === "APPROVED" || canEdit) ? upload : null;
  // The organizer and admins preview their own picture before approval; a rejected one has no file to show
  const thumb = ev.attachments.find((a) => a.kind === "THUMBNAIL" && (a.status === "APPROVED" || (canEdit && a.status === "PENDING")));
  // Suggested themes are visible only to the organizer and administrators until approved
  const themes = ev.themes.filter((t) => t.status === "APPROVED" || canEdit);
  const host = ev.owner.organization ?? ev.owner.alias;
  const hasPin = ev.lat != null && ev.lng != null;

  const mapView: EventView = {
    id: ev.id,
    title: ev.title,
    description: "",
    start: ev.start.toISOString(),
    end: ev.end.toISOString(),
    venue: ev.venue,
    city: ev.city,
    state: ev.state,
    lat: ev.lat,
    lng: ev.lng,
    timezone: ev.timezone,
    url: null,
    themes: [],
    host: null,
    format: ev.format,
    features,
    maybeFeatures,
    familyEvent: ev.familyEvent,
    image: eventImageSrc(ev, thumb?.id),
    minAge: ev.minAge,
    maxAge: ev.maxAge,
  };

  const btn = "rounded border px-4 py-2 text-sm hover:bg-slate-50";

  return (
    <div className="max-w-5xl space-y-4">
      <Link href="/home" className="text-sm text-cyan-700 hover:underline">
        ← All events
      </Link>

      {ev.status !== "APPROVED" && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          <div className="mb-1 flex items-center gap-2 font-medium">
            This event isn&apos;t public yet <StatusBadge status={ev.status} />
          </div>
          {ev.status === "REJECTED" && ev.reviewNote ? <>Reviewer note: {ev.reviewNote}</> : "Only you and the admins can see this page until it's approved."}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
        <article className="space-y-5 rounded-xl bg-white p-6 shadow">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mapView.image} alt="" width={640} height={360} className="aspect-[16/7] w-full rounded-lg bg-slate-100 object-cover" />
            {thumb?.status === "PENDING" && (
              <p className="mt-1 text-xs text-amber-800">Your picture is waiting for approval. Other members see a stock picture for now.</p>
            )}
          </div>
          <header>
            <h1 className="text-2xl font-semibold">{ev.title}</h1>
            {host && <p className="mt-1 text-sm text-slate-600">Hosted by {host}</p>}
            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-900">{formatLabel(ev.format)}</span>
              <span className={`rounded-full px-3 py-1 ${fitsAge(viewerAge, ev) ? "bg-slate-200 text-slate-800" : "bg-red-50 text-red-800"}`}>
                {ageRangeLabel(ev)}
                {!fitsAge(viewerAge, ev) && " · outside your age"}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">Open to men and women</span>
              {ev.familyEvent && <span className="rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-900">Family gathering</span>}
              {features.map((f) => (
                <span key={f} className={`rounded-full px-3 py-1 ${clash.definite.includes(f) ? "bg-red-100 font-medium text-red-900" : "bg-purple-100 text-purple-900"}`}>
                  {featureBadge(f)}
                </span>
              ))}
              {maybeFeatures.map((f) => (
                <span
                  key={`maybe-${f}`}
                  className={`rounded-full border border-dashed px-3 py-1 ${clash.possible.includes(f) ? "border-amber-600 bg-amber-100 font-medium text-amber-900" : "border-purple-400 text-purple-900"}`}
                >
                  {maybeBadge(f)}
                </span>
              ))}
            </div>
            {ev.familyEvent && (
              <p className="mt-2 text-xs text-slate-600">
                Whole families attend this gathering, and parents are present while young adults socialize. The age range is for the
                young singles it welcomes.
              </p>
            )}
            {maybeFeatures.length > 0 && (
              <p className="mt-2 text-xs text-slate-600">
                &quot;Possible&quot; means the organizer isn&apos;t planning or providing it, but it could happen and isn&apos;t prohibited.
              </p>
            )}
            {features.length === 0 && maybeFeatures.length === 0 && (
              <p className="mt-2 text-xs text-slate-500">The organizer says there is none of the following at this event: {featureSentence()}.</p>
            )}
          </header>

          {clash.definite.length > 0 && (
            <p className="rounded bg-red-50 p-3 text-sm text-red-900">
              This event includes {clash.definite.map((c) => featureLabel(c).toLowerCase()).join(" and ")}, which you said you&apos;d rather
              avoid.
            </p>
          )}
          {clash.possible.length > 0 && (
            <p className="rounded bg-amber-50 p-3 text-sm text-amber-900">
              There might be {clash.possible.map((c) => featureLabel(c).toLowerCase()).join(" and ")} at this event, which you said
              you&apos;d rather avoid.
            </p>
          )}

          <section aria-label="When and where" className="space-y-1">
            <p className="font-medium">
              {formatInZone(ev.start, zone, { weekday: "long", month: "long", day: "numeric", year: "numeric" }, false)}
            </p>
            <p className="text-slate-700">
              {formatInZone(ev.start, zone, { hour: "numeric", minute: "2-digit" }, false)}
              {" – "}
              {sameDay
                ? formatInZone(ev.end, zone, { hour: "numeric", minute: "2-digit" })
                : formatInZone(ev.end, zone, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </p>
            <p className="text-xs text-slate-500">Times are local to the venue.</p>
            {place && <p className="pt-2 text-slate-700">{place}</p>}
          </section>

          {shared.length > 0 && (
            <p className="rounded bg-green-50 p-3 text-sm text-green-900">
              Matches your interests: <strong>{shared.map((t) => t.name).join(", ")}</strong>
            </p>
          )}

          {ev.description ? (
            <section aria-label="About this event">
              <h2 className="mb-1 text-sm font-semibold uppercase text-slate-500">About</h2>
              <p className="whitespace-pre-line">{ev.description}</p>
            </section>
          ) : null}

          {file && (
            <section aria-label="Photo or document" className="space-y-2">
              {file.status === "REJECTED" ? (
                <p className="rounded bg-red-50 p-3 text-sm text-red-900">
                  The file &quot;{file.filename}&quot; wasn&apos;t approved.{file.reviewNote ? ` Reviewer note: ${file.reviewNote}` : ""}
                </p>
              ) : (
                <>
                  {file.status === "PENDING" && (
                    <p className="text-xs text-amber-800">
                      This file is waiting for approval. Only the organizer and administrators can see it.
                    </p>
                  )}
                  {isImage(file.mime) ? (
                    // Private file served through an access check, so Next's image optimizer can't be used
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/events/${ev.id}/attachment?v=${file.id}`} alt={`Photo for ${ev.title}`} className="max-h-96 rounded border" />
                  ) : (
                    <a href={`/events/${ev.id}/attachment`} className="inline-block rounded border px-4 py-2 text-sm text-cyan-700 hover:bg-slate-50">
                      Download {file.filename} (PDF)
                    </a>
                  )}
                </>
              )}
            </section>
          )}

          {themes.length > 0 && (
            <section aria-label="Themes" className="flex flex-wrap gap-2">
              {themes.map((t) => (
                <span
                  key={t.slug}
                  className={`rounded-full px-3 py-1 text-sm ${mySlugs.has(t.slug) ? "bg-cyan-700 text-white" : "bg-slate-100 text-slate-700"}`}
                >
                  {t.name}
                  {t.status === "PENDING" && " (awaiting approval)"}
                </span>
              ))}
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <SaveButton eventId={ev.id} saved={saved > 0} />
            <a href={`/events/${ev.id}/calendar.ics`} className={btn}>
              Add to calendar (.ics)
            </a>
            <a
              href={googleCalendarUrl({
                title: ev.title,
                description: ev.description,
                start: ev.start,
                end: ev.end,
                location: place || null,
              })}
              target="_blank"
              rel="noreferrer noopener"
              className={btn}
            >
              Google Calendar
            </a>
            <CopyLinkButton />
            {website && (
              <a href={website} target="_blank" rel="noreferrer noopener" className={btn}>
                Event website
              </a>
            )}
            {canEdit && (
              <Link href={`/events/${ev.id}/edit`} className={btn}>
                Edit
              </Link>
            )}
          </div>

          {ev.status === "APPROVED" && ev.ownerId !== user.id && (
            <section aria-label="Report this event" className="border-t pt-3 text-sm">
              {report === "sent" || alreadyReported > 0 ? (
                <p className="text-slate-600">
                  Thanks. {report === "sent" ? "We've received your report" : "You've reported this event"} and an admin will take a look.
                </p>
              ) : (
                <details>
                  <summary className="cursor-pointer text-slate-500 hover:text-slate-800">Report this event</summary>
                  <form action={reportEvent.bind(null, ev.id)} className="mt-2 space-y-2">
                    {report === "invalid" && <p className="text-red-700">Please choose a reason.</p>}
                    <select name="reason" required defaultValue="" className="w-full rounded border p-2">
                      <option value="" disabled>
                        What&apos;s wrong?
                      </option>
                      {REPORT_REASONS.map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <textarea name="note" rows={2} maxLength={500} placeholder="Anything else we should know? (optional)" className="w-full rounded border p-2" />
                    <button className="rounded border px-4 py-2 hover:bg-slate-50">Send report</button>
                  </form>
                </details>
              )}
            </section>
          )}
        </article>

        <aside className="space-y-4">
          {hasPin ? (
            <>
              <EventMap events={[mapView]} selectedId={null} freeze={false} />
              <a
                href={`https://www.openstreetmap.org/directions?to=${ev.lat}%2C${ev.lng}`}
                target="_blank"
                rel="noreferrer noopener"
                className="block text-sm text-cyan-700 hover:underline"
              >
                Get directions
              </a>
            </>
          ) : (
            <div className="rounded-xl bg-white p-4 text-sm text-slate-500 shadow">No map location was given for this event.</div>
          )}

          {(ev.owner.organization || ev.owner.alias) && (
            <section className="rounded-xl bg-white p-4 shadow" aria-label="Host">
              <h2 className="text-sm font-semibold uppercase text-slate-500">Host</h2>
              <p className="mt-1 font-medium">{host}</p>
              {ev.owner.organization && ev.owner.alias && <p className="text-sm text-slate-600">{ev.owner.alias}</p>}
              {ev.owner.bio && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{ev.owner.bio}</p>}
            </section>
          )}

          {moreFromHost.length > 0 && (
            <section className="rounded-xl bg-white p-4 shadow" aria-label="More from this host">
              <h2 className="text-sm font-semibold uppercase text-slate-500">More from {host}</h2>
              <ul className="mt-2 space-y-2">
                {moreFromHost.map((m) => (
                  <li key={m.id}>
                    <Link href={`/events/${m.id}`} className="block text-sm hover:underline">
                      <span className="font-medium">{m.title}</span>
                      <span className="block text-xs text-slate-500">
                        {formatInZone(m.start, m.timezone, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
