import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { REPORT_REASONS } from "@/lib/singles";
import ConfirmButton from "@/components/ConfirmButton";
import { resolveReports } from "../../events/actions";

const reasonLabel = (k: string) => REPORT_REASONS.find(([key]) => key === k)?.[1] ?? k;

export default async function ReportsPage() {
  await requireAdmin();
  const open = await db.report.findMany({
    where: { status: "OPEN" },
    orderBy: { createdAt: "asc" },
    include: { event: { select: { id: true, title: true, status: true, owner: { select: { alias: true, email: true } } } }, reporter: { select: { alias: true } } },
  });

  // One card per event, with every open report under it
  const byEvent = new Map<string, typeof open>();
  for (const r of open) byEvent.set(r.eventId, [...(byEvent.get(r.eventId) ?? []), r]);

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Reported events</h1>
      {byEvent.size === 0 && <div className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">No open reports.</div>}

      {[...byEvent.entries()].map(([eventId, reports]) => {
        const ev = reports[0].event;
        return (
          <article key={eventId} className="rounded-xl bg-white p-4 shadow">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">
                <Link href={`/events/${ev.id}`} className="hover:underline">
                  {ev.title}
                </Link>
              </h2>
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                {reports.length} report{reports.length === 1 ? "" : "s"}
              </span>
            </div>
            <p className="text-sm text-slate-500">Hosted by {ev.owner.alias ?? ev.owner.email}</p>

            <ul className="mt-3 space-y-2">
              {reports.map((r) => (
                <li key={r.id} className="rounded bg-slate-50 p-2 text-sm">
                  <span className="font-medium">{reasonLabel(r.reason)}</span>
                  <span className="text-slate-500"> · from {r.reporter.alias ?? "a member"}</span>
                  {r.note && <p className="mt-1 whitespace-pre-line text-slate-700">{r.note}</p>}
                </li>
              ))}
            </ul>

            <div className="mt-4 flex flex-wrap items-end gap-3 border-t pt-3">
              <form action={resolveReports.bind(null, eventId, "DISMISS")}>
                <button className="rounded border px-4 py-2 text-sm hover:bg-slate-50">Dismiss reports</button>
              </form>
              <form action={resolveReports.bind(null, eventId, "UNPUBLISH")} className="flex flex-1 items-end gap-2">
                <input name="note" maxLength={500} placeholder="Reason (shown to the organizer)" className="min-w-40 flex-1 rounded border p-2 text-sm" />
                <ConfirmButton
                  message={`Unpublish "${ev.title}"? It will disappear from search and the organizer will be told.`}
                  className="rounded border border-red-600 px-4 py-2 text-sm text-red-700 hover:bg-red-50"
                >
                  Unpublish event
                </ConfirmButton>
              </form>
            </div>
          </article>
        );
      })}
    </div>
  );
}
