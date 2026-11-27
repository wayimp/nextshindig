import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";

const LIMIT = 200;

const VERB: Record<string, { text: string; style: string }> = {
  SUSPEND: { text: "suspended", style: "bg-amber-100 text-amber-900" },
  REINSTATE: { text: "reinstated", style: "bg-green-100 text-green-800" },
  REMOVE: { text: "removed", style: "bg-red-100 text-red-800" },
  MAKE_ADMIN: { text: "made administrator", style: "bg-cyan-100 text-cyan-900" },
  REMOVE_ADMIN: { text: "removed as administrator", style: "bg-slate-200 text-slate-700" },
};

export default async function ModerationLogPage() {
  await requireAdmin();
  const [entries, total] = await Promise.all([
    db.moderationLog.findMany({ orderBy: { createdAt: "desc" }, take: LIMIT }),
    db.moderationLog.count(),
  ]);

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Moderation log</h1>
      <p className="text-sm text-slate-600">
        Who suspended, reinstated, removed or changed the role of a member, and why. Names are kept even after a member is removed.
        Only administrators can see this page.
      </p>
      <p className="text-xs text-slate-500">
        {total} entr{total === 1 ? "y" : "ies"}
        {total > LIMIT && ` (showing the latest ${LIMIT})`}
      </p>

      <ul className="space-y-2">
        {entries.map((e) => {
          const v = VERB[e.action] ?? { text: e.action.toLowerCase(), style: "bg-slate-100 text-slate-700" };
          return (
            <li key={e.id} className="rounded-xl bg-white p-4 shadow">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{e.actorName}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${v.style}`}>{v.text}</span>
                <span className="font-medium">{e.targetName}</span>
              </div>
              {e.reason && <p className="mt-1 text-sm text-slate-700">Reason: {e.reason}</p>}
              <time dateTime={e.createdAt.toISOString()} className="mt-1 block text-xs text-slate-500">
                {e.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
              </time>
            </li>
          );
        })}
        {entries.length === 0 && <li className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">Nothing has been moderated yet.</li>}
      </ul>
    </div>
  );
}
