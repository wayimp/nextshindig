import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";

/** The signed-in user's full record, or a redirect to /login. */
export async function requireUser() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.status !== "ACTIVE") redirect("/login");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/home");
  return user;
}

/**
 * Approved events are visible to every member; others only to their owner and admins.
 * Events of a suspended member are hidden from everyone but admins (pass `owner` to apply this).
 */
export const canViewEvent = (
  event: { status: string; ownerId: string; owner?: { status: string } },
  user: { id: string; role: string },
) =>
  user.role === "ADMIN" ||
  event.ownerId === user.id ||
  (event.status === "APPROVED" && (event.owner?.status ?? "ACTIVE") === "ACTIVE");
