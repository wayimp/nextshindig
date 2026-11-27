"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { purgeDeletedFiles } from "@/lib/file-lifecycle";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/authz";

/**
 * Managing members. Who may do what:
 *  - Suspend / reinstate: an administrator (any non-admin), or the member who invited them. A suspension can be lifted
 *    only by whoever made it, or by an administrator, so an inviter can't undo an admin's decision.
 *  - Remove (delete the account) and change roles: administrators only.
 * Nobody can act on themselves, and administrators can't be suspended or removed (demote them first).
 * Every change is written to the moderation log, with an optional reason, in the same transaction as the change.
 */

function refresh() {
  revalidatePath("/admin/members");
  revalidatePath("/admin/log");
  revalidatePath("/invite");
  revalidatePath("/home");
  revalidatePath("/", "layout");
}

const nameOf = (u: { alias: string | null; email: string }) => u.alias ?? u.email;
const reasonFrom = (formData?: FormData) => {
  const r = String(formData?.get("reason") ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  return r || null;
};

type Action = "SUSPEND" | "REINSTATE" | "REMOVE" | "MAKE_ADMIN" | "REMOVE_ADMIN";
const entry = (
  action: Action,
  actor: { id: string; alias: string | null; email: string },
  target: { id: string; alias: string | null; email: string },
  reason: string | null,
) =>
  db.moderationLog.create({
    data: { action, actorId: actor.id, actorName: nameOf(actor), targetId: target.id, targetName: nameOf(target), reason },
  });

export async function suspendMember(targetId: string, formData?: FormData) {
  const me = await requireUser();
  if (targetId === me.id) return;
  const target = await db.user.findUnique({
    where: { id: targetId },
    select: { id: true, alias: true, email: true, role: true, status: true, invitedById: true },
  });
  if (!target || target.role === "ADMIN" || target.status !== "ACTIVE") return;
  if (me.role !== "ADMIN" && target.invitedById !== me.id) return;

  await db.$transaction([
    db.user.update({ where: { id: targetId }, data: { status: "SUSPENDED", suspendedById: me.id } }),
    entry("SUSPEND", me, target, reasonFrom(formData)),
  ]);
  refresh();
}

export async function reinstateMember(targetId: string, formData?: FormData) {
  const me = await requireUser();
  const target = await db.user.findUnique({
    where: { id: targetId },
    select: { id: true, alias: true, email: true, status: true, suspendedById: true },
  });
  if (!target || target.status !== "SUSPENDED") return;
  if (me.role !== "ADMIN" && target.suspendedById !== me.id) return;

  await db.$transaction([
    db.user.update({ where: { id: targetId }, data: { status: "ACTIVE", suspendedById: null } }),
    entry("REINSTATE", me, target, reasonFrom(formData)),
  ]);
  refresh();
}

/** Permanently delete a member and everything tied to them. Administrators only. */
export async function removeMember(targetId: string, formData?: FormData) {
  const me = await requireUser();
  if (me.role !== "ADMIN" || targetId === me.id) return;
  const target = await db.user.findUnique({ where: { id: targetId }, select: { id: true, alias: true, email: true, role: true } });
  if (!target || target.role === "ADMIN") return;

  await db.$transaction([
    // People waiting on this member's approval can't be approved any more; they can ask again through another link
    db.user.deleteMany({ where: { invitedById: targetId, status: "PENDING" } }),
    db.user.delete({ where: { id: targetId } }),
    entry("REMOVE", me, target, reasonFrom(formData)),
  ]);
  after(() => purgeDeletedFiles()); // files on their events
  refresh();
}

export async function setMemberRole(targetId: string, role: "ADMIN" | "MEMBER") {
  const me = await requireUser();
  if (me.role !== "ADMIN" || targetId === me.id) return;
  const target = await db.user.findUnique({ where: { id: targetId }, select: { id: true, alias: true, email: true, role: true, status: true } });
  // Only active members can be made administrators
  if (!target || target.role === role || (role === "ADMIN" && target.status !== "ACTIVE")) return;

  await db.$transaction([
    db.user.update({ where: { id: targetId }, data: { role } }),
    entry(role === "ADMIN" ? "MAKE_ADMIN" : "REMOVE_ADMIN", me, target, null),
  ]);
  refresh();
}
