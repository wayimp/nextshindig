"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { purgeDeletedFiles } from "@/lib/file-lifecycle";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";

function refresh(eventId: string) {
  revalidatePath("/admin/files");
  revalidatePath("/admin/events");
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/", "layout"); // pending-count badge
}

/**
 * Approve or reject exactly the file the administrator looked at: the id changes whenever a file is replaced,
 * so a newer upload can never be approved by a click on an older one.
 */
export async function approveFile(fileId: string, eventId: string) {
  await requireAdmin();
  await db.attachment.updateMany({ where: { id: fileId, status: "PENDING" }, data: { status: "APPROVED", reviewNote: null } });
  refresh(eventId);
}

/** Rejecting (or taking down an approved file) deletes its contents; the note stays so the organizer knows why. */
export async function rejectFile(fileId: string, eventId: string, formData: FormData) {
  await requireAdmin();
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  await db.attachment.updateMany({
    where: { id: fileId, status: { in: ["PENDING", "APPROVED"] } },
    data: { status: "REJECTED", reviewNote: note || null, storageKey: null, size: 0 },
  });
  after(() => purgeDeletedFiles());
  refresh(eventId);
}
