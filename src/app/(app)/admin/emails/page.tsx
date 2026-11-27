import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";

const STATUS: Record<string, string> = {
  SENT: "bg-green-100 text-green-800",
  LOGGED: "bg-slate-100 text-slate-700",
  FAILED: "bg-red-100 text-red-800",
};

export default async function SentEmailsPage() {
  await requireAdmin();
  const [logs, configured] = await Promise.all([
    db.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    Promise.resolve(!!process.env.SMTP_URL),
  ]);

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Sent emails</h1>
      {!configured && (
        <p className="rounded bg-amber-50 p-3 text-sm text-amber-900">
          No mail server is configured (<code>SMTP_URL</code>), so emails are recorded here and logged but <strong>not delivered</strong>.
        </p>
      )}
      {logs.length === 0 && <div className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">No emails yet.</div>}
      {logs.map((m) => (
        <details key={m.id} className="rounded-xl bg-white p-4 shadow">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[m.status] ?? ""}`}>{m.status}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{m.kind}</span>
            <span className="font-medium">{m.subject}</span>
            <span className="text-sm text-slate-500">to {m.to}</span>
            <span className="ml-auto text-xs text-slate-400">{m.createdAt.toISOString().replace("T", " ").slice(0, 16)} UTC</span>
          </summary>
          {m.error && <p className="mt-2 text-sm text-red-700">Error: {m.error}</p>}
          <pre className="mt-3 whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">{m.body}</pre>
        </details>
      ))}
    </div>
  );
}
