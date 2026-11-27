import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { db } from "@/lib/db";
import { missingProfileFields } from "@/lib/profile";

const nav = [
  { href: "/home", label: "Find events" },
  { href: "/events/new", label: "Add an event" },
  { href: "/events/mine", label: "My events" },
  { href: "/profile", label: "Profile" },
  { href: "/invite", label: "Invite" },
];
const adminNav = [
  { href: "/admin/events", label: "Review events" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/themes", label: "Themes" },
  { href: "/admin/files", label: "Files" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/log", label: "Moderation log" },
  { href: "/admin/emails", label: "Sent emails" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const me = await db.user.findUnique({ where: { id: session.user.id } });
  if (!me || me.status !== "ACTIVE") redirect("/login");
  const isAdmin = me.role === "ADMIN";
  const badges: Record<string, number> = {
    "/profile": missingProfileFields(me),
    "/invite": await db.user.count({ where: { invitedById: me.id, status: "PENDING" } }),
    ...(isAdmin
      ? {
          "/admin/events": await db.event.count({ where: { status: "PENDING" } }),
          "/admin/reports": await db.report.count({ where: { status: "OPEN" } }),
          "/admin/themes": await db.theme.count({ where: { status: "PENDING" } }),
          "/admin/files": await db.attachment.count({ where: { status: "PENDING" } }),
        }
      : {}),
  };
  const links = isAdmin ? [...nav, ...adminNav] : nav;

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="w-44 shrink-0 border-r bg-white p-3">
        <div className="mb-4 text-lg font-bold text-cyan-700">Next Shindig</div>
        <nav className="flex flex-col gap-1">
          {links.map((n) => (
            <Link key={n.href} href={n.href} className="rounded px-3 py-2 text-sm hover:bg-cyan-50">
              {n.label}
              {badges[n.href] > 0 && (
                <span className="ml-2 rounded-full bg-red-600 px-1.5 py-0.5 text-xs text-white">{badges[n.href]}</span>
              )}
            </Link>
          ))}
        </nav>
        <Link href="/privacy" className="mt-6 block px-3 text-xs text-slate-500 hover:underline">
          Privacy
        </Link>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b bg-white px-5 py-3">
          <span className="flex items-center gap-2 text-sm text-slate-600">
            {me.avatar && <Image src={`/avatars/${me.avatar}.png`} alt="" width={28} height={28} className="rounded-full" />}
            {me.alias ?? me.email}
          </span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button className="text-sm text-slate-600 hover:underline">Sign out</button>
          </form>
        </header>
        <main className="flex-1 p-5">{children}</main>
      </div>
    </div>
  );
}
