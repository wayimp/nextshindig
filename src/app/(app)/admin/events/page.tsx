import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { formatInZone } from "@/lib/time";
import { safeHttpUrl } from "@/lib/url";
import { ageRangeLabel, featureBadge, featureSentence, maybeBadge, formatLabel, parseFeatures } from "@/lib/singles";
import { reviewEvent } from "../../events/actions";
import FileReview from "@/components/FileReview";

export default async function ReviewQueuePage() {
  await requireAdmin();
  const pending = await db.event.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    // only what the page shows; organizers' other profile data (birth year, preferences) is never loaded here
    include: { owner: { select: { alias: true, email: true, organization: true } }, themes: { select: { name: true, status: true } }, attachments: { select: { id: true, kind: true, filename: true, mime: true, size: true, status: true } } },
  });

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Review events</h1>
      <div className="rounded-xl bg-cyan-50 p-4 text-sm text-cyan-900">
        <p className="mb-1 font-medium">Approve only events that are:</p>
        <ul className="list-inside list-disc space-y-0.5">
          <li>A relaxed social setting where young single Christians can meet (not a lecture or worship service)</li>
          <li>Open to both men and women</li>
          <li>
            Either for young adults, or a family gathering (marked as one) where young singles can mingle with parents present
          </li>
          <li>An age range for singles of 18 or over that suits young adults</li>
          <li>Welcoming to Protestant Christians, with clear and honest details</li>
        </ul>
      </div>
      {pending.length === 0 && <div className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">Nothing waiting for review.</div>}

      {pending.map((ev) => (
        <article key={ev.id} className="rounded-xl bg-white p-4 shadow">
          <h2 className="font-semibold">{ev.title}</h2>
          <div className="mt-1 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">{formatLabel(ev.format)}</span>
            <span className="rounded-full bg-slate-200 px-2 py-0.5">{ageRangeLabel(ev)}</span>
            {ev.familyEvent && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-900">Family gathering</span>}
            {parseFeatures(ev.maybeFeatures).map((f) => (
              <span key={`maybe-${f}`} className="rounded-full border border-dashed border-purple-400 px-2 py-0.5 text-purple-900">
                {maybeBadge(f)}
              </span>
            ))}
            {parseFeatures(ev.features).length === 0 && parseFeatures(ev.maybeFeatures).length === 0 ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">None of: {featureSentence()}</span>
            ) : (
              parseFeatures(ev.features).map((f) => (
                <span key={f} className="rounded-full bg-purple-100 px-2 py-0.5 text-purple-900">
                  {featureBadge(f)}
                </span>
              ))
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {formatInZone(ev.start, ev.timezone, { dateStyle: "full", timeStyle: "short" })}
          </p>
          <p className="text-sm text-slate-500">
            {[ev.venue, ev.city, ev.state].filter(Boolean).join(", ") || "No location"}
            {ev.lat == null && " (no map pin)"}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Submitted by {ev.owner.alias ?? ev.owner.email}
            {ev.owner.organization && ` · ${ev.owner.organization}`}
          </p>
          {ev.description && <p className="mt-2 whitespace-pre-line text-sm">{ev.description}</p>}
          {ev.url && (
            // Show the raw text always (so a reviewer can see what was submitted), link it only if it's http(s)
            safeHttpUrl(ev.url) ? (
              <a href={safeHttpUrl(ev.url)!} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-sm text-cyan-700 hover:underline">
                {ev.url}
              </a>
            ) : (
              <span className="mt-1 inline-block text-sm text-red-700">Unsafe link not shown: {ev.url}</span>
            )
          )}
          <div className="mt-2 flex flex-wrap gap-1">
            {ev.themes.map((t) => (
              <span key={t.name} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">
                {t.name}
                {t.status === "PENDING" && (
                  <a href="/admin/themes" className="ml-1 text-amber-700 underline">
                    new, needs approval
                  </a>
                )}
              </span>
            ))}
          </div>

          {ev.attachments
            .filter((a) => a.status !== "REJECTED")
            .map((a) => (
              <div key={a.id} className="mt-3">
                <FileReview eventId={ev.id} file={a} />
                {a.status === "PENDING" && (
                  <p className="mt-1 text-xs text-slate-500">Approving the event doesn&apos;t approve this upload; decide on it separately.</p>
                )}
              </div>
            ))}

          <div className="mt-4 flex flex-wrap items-end gap-3 border-t pt-3">
            <form action={reviewEvent.bind(null, ev.id, "APPROVED")}>
              <button className="rounded bg-green-700 px-4 py-2 text-sm text-white hover:bg-green-800">Approve</button>
            </form>
            <form action={reviewEvent.bind(null, ev.id, "REJECTED")} className="flex flex-1 items-end gap-2">
              <input name="note" placeholder="Reason (shown to the organizer)" maxLength={500} className="min-w-40 flex-1 rounded border p-2 text-sm" />
              <button className="rounded border border-red-600 px-4 py-2 text-sm text-red-700 hover:bg-red-50">Reject</button>
            </form>
            <Link href={`/events/${ev.id}/edit`} className="text-sm text-cyan-700 hover:underline">
              Edit
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
