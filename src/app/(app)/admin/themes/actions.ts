"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { cleanThemeName, isValidThemeName, THEME_KINDS, type ThemeKindKey } from "@/lib/theme-rules";

const BACK = "/admin/themes";

function done(message: string): never {
  revalidatePath("/home");
  revalidatePath("/profile");
  revalidatePath("/", "layout"); // pending-count badge
  redirect(`${BACK}?done=${message}`);
}

/** Publish a suggested theme, optionally fixing its name or group first. */
export async function approveTheme(id: string, formData: FormData) {
  await requireAdmin();
  const name = cleanThemeName(String(formData.get("name") ?? ""));
  const kind = String(formData.get("kind") ?? "") as ThemeKindKey;
  if (!isValidThemeName(name) || !THEME_KINDS.includes(kind)) redirect(`${BACK}?error=invalid`);
  const clash = await db.theme.findFirst({ where: { id: { not: id }, name: { equals: name, mode: "insensitive" } } });
  if (clash) redirect(`${BACK}?error=duplicate`);

  await db.theme.updateMany({ where: { id, status: "PENDING" }, data: { name, kind, status: "APPROVED" } });
  done("approved");
}

/** Replace a suggestion with an existing theme: its events move over, and the suggestion is deleted. */
export async function mergeTheme(id: string, formData: FormData) {
  await requireAdmin();
  const intoId = String(formData.get("into") ?? "");
  const [pending, into] = await Promise.all([
    db.theme.findFirst({ where: { id, status: "PENDING" }, include: { events: { select: { id: true } } } }),
    db.theme.findFirst({ where: { id: intoId, status: "APPROVED" } }),
  ]);
  if (!pending || !into) redirect(`${BACK}?error=merge`);

  await db.$transaction([
    db.theme.update({ where: { id: into.id }, data: { events: { connect: pending.events } } }),
    db.theme.delete({ where: { id: pending.id } }),
  ]);
  done("merged");
}

/** Delete a suggestion. Events that used it simply lose that theme. */
export async function rejectTheme(id: string) {
  await requireAdmin();
  await db.theme.deleteMany({ where: { id, status: "PENDING" } });
  done("rejected");
}
