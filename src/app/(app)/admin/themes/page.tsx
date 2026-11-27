import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import ConfirmButton from "@/components/ConfirmButton";
import { THEME_GROUPS, THEME_NAME_MAX } from "@/lib/theme-rules";
import { approveTheme, mergeTheme, rejectTheme } from "./actions";

const MESSAGES: Record<string, string> = {
  invalid: "Use a name of 2 to 40 letters, numbers and ordinary punctuation, and choose a group.",
  duplicate: "A theme with that name already exists. Use “Merge into” instead.",
  merge: "Choose an existing theme to merge into.",
  approved: "Theme approved.",
  merged: "Theme merged.",
  rejected: "Suggestion rejected.",
};

export default async function ThemeModerationPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
  await requireAdmin();
  const { error, done } = await searchParams;
  const [pending, approved] = await Promise.all([
    db.theme.findMany({
      where: { status: "PENDING" },
      orderBy: { name: "asc" },
      include: { events: { select: { id: true, title: true }, take: 5 }, _count: { select: { events: true } } },
    }),
    db.theme.findMany({ where: { status: "APPROVED" }, orderBy: { name: "asc" } }),
  ]);
  const proposers = await db.user.findMany({
    where: { id: { in: pending.flatMap((t) => (t.proposedById ? [t.proposedById] : [])) } },
    select: { id: true, alias: true, email: true },
  });
  const proposer = new Map(proposers.map((p) => [p.id, p.alias ?? p.email]));

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Suggested themes</h1>
      <p className="rounded-xl bg-cyan-50 p-4 text-sm text-cyan-900">
        Approve only themes that are Protestant denominations or organizations, or interests that fit relaxed social events. Check
        for spelling and for an existing theme that means the same thing. Until approved, a theme is visible only to the person who
        suggested it and to administrators.
      </p>
      {done && MESSAGES[done] && <p className="text-sm text-green-700">{MESSAGES[done]}</p>}
      {error && MESSAGES[error] && <p className="text-sm text-red-600">{MESSAGES[error]}</p>}
      {pending.length === 0 && <div className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">No suggestions waiting.</div>}

      {pending.map((t) => (
        <article key={t.id} className="space-y-3 rounded-xl bg-white p-4 shadow">
          <div>
            <h2 className="font-semibold">{t.name}</h2>
            <p className="text-xs text-slate-500">
              Suggested by {(t.proposedById && proposer.get(t.proposedById)) || "a former member"} · used on {t._count.events} event
              {t._count.events === 1 ? "" : "s"}
            </p>
            <ul className="mt-1 text-sm">
              {t.events.map((e) => (
                <li key={e.id}>
                  <Link href={`/events/${e.id}`} className="text-cyan-700 hover:underline">
                    {e.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <form action={approveTheme.bind(null, t.id)} className="flex flex-wrap items-center gap-2">
            <input name="name" defaultValue={t.name} maxLength={THEME_NAME_MAX} aria-label="Name" className="w-56 rounded border p-2 text-sm" />
            <select name="kind" defaultValue={t.kind} aria-label="Group" className="rounded border p-2 text-sm">
              {THEME_GROUPS.map(([kind, label]) => (
                <option key={kind} value={kind}>
                  {label}
                </option>
              ))}
            </select>
            <button className="rounded bg-green-700 px-4 py-2 text-sm text-white hover:bg-green-800">Approve</button>
          </form>

          <div className="flex flex-wrap items-center gap-3 border-t pt-3">
            <form action={mergeTheme.bind(null, t.id)} className="flex items-center gap-2">
              <select name="into" defaultValue="" aria-label="Merge into" className="rounded border p-2 text-sm">
                <option value="" disabled>
                  Merge into an existing theme…
                </option>
                {approved.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button className="rounded border px-3 py-2 text-sm hover:bg-slate-50">Merge</button>
            </form>
            <form action={rejectTheme.bind(null, t.id)}>
              <ConfirmButton
                message={`Reject "${t.name}"? It will be removed from the events using it.`}
                className="rounded border border-red-600 px-3 py-2 text-sm text-red-700 hover:bg-red-50"
              >
                Reject
              </ConfirmButton>
            </form>
          </div>
        </article>
      ))}
    </div>
  );
}
