import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import ConfirmButton from "@/components/ConfirmButton";
import { reinstateMember, suspendMember } from "../members/actions";

async function createInvite(formData: FormData) {
  "use server";
  const user = await requireUser(); // active members only
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) return;
  await db.invite.create({ data: { name, ownerId: user.id } });
  revalidatePath("/invite");
}

async function deleteInvite(id: string) {
  "use server";
  const user = await requireUser();
  await db.invite.deleteMany({ where: { id, ownerId: user.id } });
  revalidatePath("/invite");
}

/** Approve or decline someone who signed up through your link. Only the member who invited them can decide. */
async function decide(id: string, decision: "ACTIVE" | "DECLINED") {
  "use server";
  const user = await requireUser();
  await db.user.updateMany({
    where: { id, invitedById: user.id, status: "PENDING" },
    data: decision === "ACTIVE" ? { status: "ACTIVE", activatedAt: new Date() } : { status: "DECLINED" },
  });
  revalidatePath("/", "layout");
}

export default async function InvitePage() {
  const session = await auth();
  const [invites, members, pending] = await Promise.all([
    db.invite.findMany({ where: { ownerId: session!.user.id }, orderBy: { createdAt: "desc" } }),
    // People you vouched for. Suspending is reversible; only whoever suspended someone (or an admin) can reinstate them.
    db.user.findMany({
      where: { invitedById: session!.user.id, status: { in: ["ACTIVE", "SUSPENDED"] } },
      orderBy: { createdAt: "desc" },
      select: { id: true, alias: true, email: true, role: true, status: true, suspendedById: true },
    }),
    db.user.findMany({
      where: { invitedById: session!.user.id, status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: { id: true, alias: true, email: true, createdAt: true },
    }),
  ]);
  const host = (await headers()).get("host");

  return (
    <div className="max-w-2xl space-y-4">
      {pending.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-6">
          <h2 className="text-lg font-semibold">Waiting for your approval</h2>
          <p className="mt-1 text-sm text-slate-600">
            These people signed up with a link you shared. Only approve people you know; they&apos;ll be able to see events and
            list their own.
          </p>
          <ul className="mt-3 divide-y divide-amber-200">
            {pending.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-medium">{p.alias ?? "(no name)"}</div>
                  <div className="truncate text-xs text-slate-500">{p.email}</div>
                </div>
                <div className="flex gap-2">
                  <form action={decide.bind(null, p.id, "ACTIVE")}>
                    <button className="rounded bg-green-700 px-3 py-1.5 text-sm text-white hover:bg-green-800">Approve</button>
                  </form>
                  <form action={decide.bind(null, p.id, "DECLINED")}>
                    <button className="rounded border border-red-600 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50">Decline</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {members.length > 0 && (
        <div className="rounded-xl bg-white p-6 shadow">
          <h2 className="text-lg font-semibold">People you invited</h2>
          <p className="mt-1 text-sm text-slate-600">
            If someone you vouched for is causing problems, you can suspend them. They&apos;re signed out and their events are
            hidden until you reinstate them. For anything more serious, contact an administrator.
          </p>
          <ul className="mt-3 divide-y">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-medium">
                    {m.alias ?? "(no name)"}
                    {m.status === "SUSPENDED" && (
                      <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">suspended</span>
                    )}
                  </div>
                  <div className="truncate text-xs text-slate-500">{m.email}</div>
                </div>
                {m.status === "ACTIVE" && m.role !== "ADMIN" && (
                  <form action={suspendMember.bind(null, m.id)} className="flex items-center gap-2">
                    <input name="reason" maxLength={300} placeholder="Reason (optional)" className="w-40 rounded border p-1.5 text-sm" />
                    <ConfirmButton
                      message={`Suspend ${m.alias ?? m.email}? They will be signed out and their events hidden until you reinstate them.`}
                      className="rounded border border-amber-600 px-3 py-1.5 text-sm text-amber-800 hover:bg-amber-50"
                    >
                      Suspend
                    </ConfirmButton>
                  </form>
                )}
                {m.status === "SUSPENDED" &&
                  (m.suspendedById === session!.user.id ? (
                    <form action={reinstateMember.bind(null, m.id)}>
                      <button className="rounded bg-green-700 px-3 py-1.5 text-sm text-white hover:bg-green-800">Reinstate</button>
                    </form>
                  ) : (
                    <span className="text-xs text-slate-500">Suspended by an administrator</span>
                  ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    <div className="rounded-xl bg-white p-6 shadow">
      <h1 className="text-xl font-semibold">Invitation links</h1>
      <form action={createInvite} className="mt-4 flex gap-2">
        <input name="name" required placeholder="Who is this for?" className="flex-1 rounded border p-2" />
        <button className="rounded bg-cyan-700 px-4 text-white hover:bg-cyan-800">New</button>
      </form>
      <ul className="mt-4 divide-y">
        {invites.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="font-medium">{i.name}</div>
              <code className="block truncate text-xs text-slate-500">{`http://${host}/register/${i.code}`}</code>
            </div>
            <form action={deleteInvite.bind(null, i.id)}>
              <button className="text-sm text-red-600 hover:underline">Delete</button>
            </form>
          </li>
        ))}
        {invites.length === 0 && <li className="py-3 text-sm text-slate-500">No invitations yet.</li>}
      </ul>
    </div>
    </div>
  );
}
