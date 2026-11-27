import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import ConfirmButton from "@/components/ConfirmButton";
import { reinstateMember, removeMember, setMemberRole, suspendMember } from "../../members/actions";

const BADGE: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-800",
  PENDING: "bg-amber-100 text-amber-900",
  SUSPENDED: "bg-red-100 text-red-800",
  DECLINED: "bg-slate-200 text-slate-700",
};
const FILTERS = [
  ["", "All"],
  ["ACTIVE", "Active"],
  ["PENDING", "Waiting for approval"],
  ["SUSPENDED", "Suspended"],
  ["DECLINED", "Declined"],
] as const;
const LIMIT = 200;

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const me = await requireAdmin();
  const { status, q } = await searchParams;
  const filter = FILTERS.find(([k]) => k === status)?.[0] ?? "";
  const needle = (q ?? "").replace(/[%_]/g, " ").trim().slice(0, 80);

  const where = {
    ...(filter ? { status: filter as "ACTIVE" | "PENDING" | "SUSPENDED" | "DECLINED" } : {}),
    ...(needle
      ? { OR: [{ alias: { contains: needle, mode: "insensitive" as const } }, { email: { contains: needle, mode: "insensitive" as const } }] }
      : {}),
  };
  // Only what this page shows. Birth year and comfort settings are never loaded here.
  const [members, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      take: LIMIT,
      select: {
        id: true,
        alias: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        invitedBy: { select: { alias: true, email: true } },
        _count: { select: { events: true, invitees: true } },
      },
    }),
    db.user.count({ where }),
  ]);

  return (
    <div className="max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">Members</h1>
      <p className="text-sm text-slate-600">
        <strong>Suspend</strong> locks someone out and hides their events and invitation links until you reinstate them.{" "}
        <strong>Remove</strong> permanently deletes the account and its events. Every change is recorded in the{" "}
        <a href="/admin/log" className="text-cyan-700 underline">
          moderation log
        </a>
        .
      </p>

      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={needle} placeholder="Search name or email" className="min-w-52 rounded border p-2 text-sm" />
        <select name="status" defaultValue={filter} className="rounded border p-2 text-sm" aria-label="Status">
          {FILTERS.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <button className="rounded bg-cyan-700 px-3 py-2 text-sm text-white hover:bg-cyan-800">Filter</button>
      </form>

      <p className="text-xs text-slate-500">
        {total} member{total === 1 ? "" : "s"}
        {total > LIMIT && ` (showing the newest ${LIMIT}; narrow with search)`}
      </p>

      <ul className="space-y-2">
        {members.map((m) => {
          const isSelf = m.id === me.id;
          const isAdmin = m.role === "ADMIN";
          const name = m.alias ?? m.email;
          return (
            <li key={m.id} className="rounded-xl bg-white p-4 shadow">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{m.alias ?? "(no name)"}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${BADGE[m.status]}`}>{m.status.toLowerCase()}</span>
                    {isAdmin && <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-xs text-cyan-900">administrator</span>}
                    {isSelf && <span className="text-xs text-slate-500">(you)</span>}
                  </div>
                  <div className="truncate text-sm text-slate-600">{m.email}</div>
                  <div className="text-xs text-slate-500">
                    Joined {m.createdAt.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                    {m.invitedBy && ` · invited by ${m.invitedBy.alias ?? m.invitedBy.email}`}
                    {` · ${m._count.events} event${m._count.events === 1 ? "" : "s"} · invited ${m._count.invitees}`}
                  </div>
                </div>

                {!isSelf && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!isAdmin && m.status === "ACTIVE" && (
                      <form action={suspendMember.bind(null, m.id)} className="flex items-center gap-2">
                        <input name="reason" maxLength={300} placeholder="Reason (optional, kept in the log)" className="w-48 rounded border p-1.5 text-sm" />
                        <ConfirmButton
                          message={`Suspend ${name}? They will be signed out, and their events and invitation links hidden, until you reinstate them.`}
                          className="rounded border border-amber-600 px-3 py-1.5 text-sm text-amber-800 hover:bg-amber-50"
                        >
                          Suspend
                        </ConfirmButton>
                      </form>
                    )}
                    {m.status === "SUSPENDED" && (
                      <form action={reinstateMember.bind(null, m.id)}>
                        <button className="rounded bg-green-700 px-3 py-1.5 text-sm text-white hover:bg-green-800">Reinstate</button>
                      </form>
                    )}
                    {m.status === "ACTIVE" && (
                      <form action={setMemberRole.bind(null, m.id, isAdmin ? "MEMBER" : "ADMIN")}>
                        <ConfirmButton
                          message={
                            isAdmin
                              ? `Make ${name} a regular member?`
                              : `Make ${name} an administrator? They will be able to review events, see every member's email, and suspend or remove members.`
                          }
                          className="rounded border px-3 py-1.5 text-sm hover:bg-slate-50"
                        >
                          {isAdmin ? "Remove admin role" : "Make admin"}
                        </ConfirmButton>
                      </form>
                    )}
                    {!isAdmin && (
                      <form action={removeMember.bind(null, m.id)} className="flex items-center gap-2">
                        <input name="reason" maxLength={300} placeholder="Reason (optional, kept in the log)" className="w-48 rounded border p-1.5 text-sm" />
                        <ConfirmButton
                          message={`Permanently delete ${name} and their ${m._count.events} event(s)? This cannot be undone.`}
                          className="rounded border border-red-600 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
                        >
                          Remove
                        </ConfirmButton>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
        {members.length === 0 && <li className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">No members match.</li>}
      </ul>
    </div>
  );
}
