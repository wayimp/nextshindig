import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import ConfirmButton from "@/components/ConfirmButton";
import StatusBadge from "@/components/StatusBadge";
import { formatInZone } from "@/lib/time";
import { eventImageSrc } from "@/lib/event-images";
import { deleteEvent } from "../actions";

export default async function MyEventsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [{ saved }, user] = await Promise.all([searchParams, requireUser()]);
  const events = await db.event.findMany({
    where: { ownerId: user.id },
    orderBy: { start: "desc" },
    include: { themes: { select: { name: true } }, attachments: { where: { kind: "THUMBNAIL", status: { not: "REJECTED" } }, select: { id: true } } },
  });

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">My events</h1>
        <div className="flex gap-2">
          <Link href="/events/import" className="rounded border border-cyan-700 px-4 py-2 text-sm text-cyan-700 hover:bg-cyan-50">
            Import from calendar
          </Link>
          <Link href="/events/new" className="rounded bg-cyan-700 px-4 py-2 text-sm text-white hover:bg-cyan-800">
            Add an event
          </Link>
        </div>
      </div>
      {saved && (
        <p className="rounded bg-green-50 p-3 text-sm text-green-800">
          Saved.{" "}
          {user.role !== "ADMIN" && "Your event will appear in search once an admin approves it."}
        </p>
      )}

      {events.length === 0 && <div className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">You haven&apos;t added any events yet.</div>}

      {events.map((ev) => (
        <article key={ev.id} className="rounded-xl bg-white p-4 shadow">
          <div className="flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={eventImageSrc(ev, ev.attachments[0]?.id)} alt="" width={640} height={360} className="hidden aspect-video w-32 shrink-0 rounded-lg bg-slate-100 object-cover sm:block" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">{ev.title}</h2>
              <p className="text-sm text-slate-600">
                {formatInZone(ev.start, ev.timezone, { dateStyle: "medium", timeStyle: "short" })}
              </p>
              <p className="text-sm text-slate-500">{[ev.venue, ev.city, ev.state].filter(Boolean).join(", ")}</p>
            </div>
            <StatusBadge status={ev.status} />
          </div>
          {ev.status === "REJECTED" && (
            <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">
              {ev.reviewNote ? `Reviewer note: ${ev.reviewNote}` : "This event wasn't approved."} Edit it and save to resubmit.
            </p>
          )}
          <div className="mt-3 flex items-center gap-4 text-sm">
            <Link href={`/events/${ev.id}/edit`} className="text-cyan-700 hover:underline">
              Edit
            </Link>
            <form action={deleteEvent.bind(null, ev.id)}>
              <ConfirmButton message={`Delete "${ev.title}"? This can't be undone.`} className="text-red-600 hover:underline">
                Delete
              </ConfirmButton>
            </form>
          </div>
        </article>
      ))}
    </div>
  );
}
