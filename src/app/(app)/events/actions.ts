"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyAdminsEventPending, notifyEventReviewed } from "@/lib/notify";
import { z } from "zod";
import { db } from "@/lib/db";
import { canViewEvent, requireAdmin, requireUser } from "@/lib/authz";
import { localToUtc, zoneForLocation } from "@/lib/time";
import { safeHttpUrl } from "@/lib/url";
import { readProposals, resolveThemes } from "@/lib/themes";
import { cleanThumbnail, cleanUpload, type CleanFile } from "@/lib/attachments";
import { isStockKey } from "@/lib/event-images";
import { keepFile, purgeDeletedFiles, stageFile } from "@/lib/file-lifecycle";
import { readFeatureAnswers, FORMAT_KEYS, MAX_EVENT_AGE, MIN_MEMBER_AGE, REPORT_REASONS } from "@/lib/singles";

const optional = (max: number) => z.string().trim().max(max).transform((v) => v || null);

const eventSchema = z.object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000),
    // venue-local wall-clock time from <input type="datetime-local">; converted using the venue's zone
    start: z.string().min(1),
    end: z.string().min(1),
    venue: optional(120),
    city: optional(80),
    state: z.string().max(2).transform((v) => v || null),
    url: z
      .string()
      .trim()
      .max(300)
      .transform((v) => v || null)
      .pipe(z.string().url().refine((u) => safeHttpUrl(u) !== null, "Only http(s) links are allowed").nullable()),
    lat: z.string().transform((v) => (v === "" ? null : Number(v))).pipe(z.number().min(-90).max(90).nullable()),
    lng: z.string().transform((v) => (v === "" ? null : Number(v))).pipe(z.number().min(-180).max(180).nullable()),
    format: z.enum(FORMAT_KEYS),
    minAge: z.coerce.number().int().min(MIN_MEMBER_AGE).max(MAX_EVENT_AGE),
    maxAge: z.coerce.number().int().min(MIN_MEMBER_AGE).max(MAX_EVENT_AGE),
});

/** Validate the form and turn venue-local times into instants. Redirects back on any problem. */
function readEvent(formData: FormData, back: string) {
  // Next Shindig is for meeting people: events must welcome both men and women
  if (formData.get("openToAll") !== "on") redirect(`${back}?error=mixed`);

  // Families choose events by these, so the organizer must answer every one explicitly (no silent default)
  const answers = readFeatureAnswers(formData);
  if (!answers) redirect(`${back}?error=features`);

  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const ageProblem = parsed.error.issues.some((i) => i.path[0] === "minAge" || i.path[0] === "maxAge");
    redirect(`${back}?error=${ageProblem ? "ages" : "invalid"}`);
  }
  if (parsed.data.maxAge < parsed.data.minAge) redirect(`${back}?error=ages`);

  const { start: startLocal, end: endLocal, ...rest } = parsed.data;
  const timezone = zoneForLocation(rest.lat, rest.lng, rest.state);
  if (!timezone) redirect(`${back}?error=location`);

  const start = localToUtc(startLocal, timezone);
  const end = localToUtc(endLocal, timezone);
  if (!start || !end || end < start) redirect(`${back}?error=invalid`);

  return {
    ...rest,
    start,
    end,
    timezone,
    features: JSON.stringify(answers.yes),
    maybeFeatures: JSON.stringify(answers.maybe),
    familyEvent: formData.get("familyEvent") === "on",
  };
}

function refresh() {
  revalidatePath("/home");
  revalidatePath("/events/mine");
  revalidatePath("/admin/events");
  revalidatePath("/", "layout"); // pending-count badge in the nav
}

/** Create (id = null) or update an event. Members' events go through review; admins' don't. */
export async function saveEvent(id: string | null, formData: FormData) {
  const user = await requireUser();
  const back = id ? `/events/${id}/edit` : "/events/new";

  const data = readEvent(formData, back);
  const proposals = readProposals(formData);
  if (!proposals) redirect(`${back}?error=theme`);
  // The optional photo or document is checked before anything is saved
  const upload = formData.get("attachment");
  let file: CleanFile | null = null;
  if (upload instanceof File && upload.size > 0) {
    file = await cleanUpload(upload);
    if (!file) redirect(`${back}?error=file`);
  }
  // The thumbnail: keep the current one, upload a new one, or use a stock picture (chosen, or automatic)
  const imageChoice = String(formData.get("imageChoice") ?? "auto");
  const thumbUpload = formData.get("thumbnail");
  let thumb: CleanFile | null = null;
  if (imageChoice === "upload" && thumbUpload instanceof File && thumbUpload.size > 0) {
    thumb = await cleanThumbnail(thumbUpload);
    if (!thumb) redirect(`${back}?error=thumbnail`);
  } else if (imageChoice === "upload") {
    redirect(`${back}?error=thumbnail`);
  }
  // Check ownership before anything is written, including newly suggested themes
  const existing = id ? await db.event.findUnique({ where: { id } }) : null;
  if (id && (!existing || (existing.ownerId !== user.id && user.role !== "ADMIN"))) redirect("/events/mine");
  const themes = await resolveThemes(formData, user, proposals, id ?? undefined);
  if (!themes) redirect(`${back}?error=theme`);
  // Upload before writing the event, so a storage problem can't leave it half saved
  const uploads: { kind: "FILE" | "THUMBNAIL"; clean: CleanFile; storageKey: string }[] = [];
  try {
    if (file) uploads.push({ kind: "FILE", clean: file, storageKey: await stageFile(file) });
    if (thumb) uploads.push({ kind: "THUMBNAIL", clean: thumb, storageKey: await stageFile(thumb) });
  } catch (e) {
    console.error("[files] upload failed:", e instanceof Error ? e.message : e);
    redirect(`${back}?error=storage`); // anything already uploaded stays queued and is cleaned up
  }

  const isAdmin = user.role === "ADMIN";
  let eventId: string;
  let alertAdmins = false; // only when an event newly enters the review queue

  if (!id) {
    const created = await db.event.create({
      data: {
        ...data,
        image: isStockKey(imageChoice) ? imageChoice : null,
        ownerId: user.id,
        themes: { connect: themes },
        status: isAdmin ? "APPROVED" : "PENDING",
        approvedAt: isAdmin ? new Date() : null,
      },
    });
    eventId = created.id;
    alertAdmins = !isAdmin;
  } else {
    await db.event.update({
      where: { id },
      data: {
        ...data,
        // "keep" leaves the picture as it is
        ...(imageChoice === "keep" ? {} : { image: isStockKey(imageChoice) ? imageChoice : null }),
        themes: { set: themes },
        // An edit by a non-admin needs a fresh review; admins keep the current status.
        ...(isAdmin ? {} : { status: "PENDING", reviewNote: null }),
      },
    });
    eventId = id;
    // Editing something that's already waiting shouldn't ping the admins again
    alertAdmins = !isAdmin && existing!.status !== "PENDING";
  }
  for (const { kind, clean, storageKey } of uploads) {
    // A replacement is a new record (new id), so it needs its own approval. Administrators' uploads are trusted.
    const { filename, mime, size } = clean;
    await db.$transaction([
      db.attachment.deleteMany({ where: { eventId, kind } }),
      db.attachment.create({ data: { eventId, kind, filename, mime, size, storageKey, status: isAdmin ? "APPROVED" : "PENDING" } }),
      keepFile(storageKey),
    ]);
  }
  if (!file && formData.get("removeAttachment") === "on") {
    await db.attachment.deleteMany({ where: { eventId, kind: "FILE" } });
  }
  // Switching to a stock or automatic picture removes the organizer's own
  if (!thumb && imageChoice !== "keep") {
    await db.attachment.deleteMany({ where: { eventId, kind: "THUMBNAIL" } });
  }
  revalidatePath("/admin/files");
  after(() => purgeDeletedFiles()); // a replaced or removed file

  if (alertAdmins) after(() => notifyAdminsEventPending(eventId, user.id));
  refresh();
  redirect("/events/mine?saved=1");
}

export async function deleteEvent(id: string) {
  const user = await requireUser();
  const existing = await db.event.findUnique({ where: { id } });
  if (existing && (existing.ownerId === user.id || user.role === "ADMIN")) {
    await db.event.delete({ where: { id } });
    after(() => purgeDeletedFiles());
  }
  refresh();
  redirect("/events/mine");
}

export async function reviewEvent(id: string, decision: "APPROVED" | "REJECTED", formData: FormData) {
  const admin = await requireAdmin();
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  const existing = await db.event.findUnique({ where: { id }, select: { approvedAt: true } });
  if (!existing) return;
  await db.event.update({
    where: { id },
    data: {
      status: decision,
      reviewNote: decision === "REJECTED" ? note || null : null,
      // First approval time is kept, so a re-approved edit isn't announced in a digest twice
      ...(decision === "APPROVED" ? { approvedAt: existing.approvedAt ?? new Date() } : {}),
    },
  });
  after(() => notifyEventReviewed(id, decision, admin.id));
  refresh();
}

/** Save or unsave an event for the current member. Returns the new saved state. */
export async function toggleSaved(eventId: string): Promise<{ saved: boolean }> {
  const user = await requireUser();
  const event = await db.event.findUnique({ where: { id: eventId }, select: { status: true, ownerId: true, owner: { select: { status: true } } } });
  // Only events the member is allowed to see can be saved
  if (!event || !canViewEvent(event, user)) {
    return { saved: false };
  }
  const already = await db.user.count({ where: { id: user.id, savedEvents: { some: { id: eventId } } } });
  await db.user.update({
    where: { id: user.id },
    data: { savedEvents: already ? { disconnect: { id: eventId } } : { connect: { id: eventId } } },
  });
  revalidatePath("/home");
  revalidatePath(`/events/${eventId}`);
  return { saved: !already };
}

/** A member reports an event they can see. One report per member per event; reporting again updates it. */
export async function reportEvent(eventId: string, formData: FormData) {
  const user = await requireUser();
  const reason = String(formData.get("reason") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  const back = `/events/${eventId}`;
  if (!REPORT_REASONS.some(([k]) => k === reason)) redirect(`${back}?report=invalid`);

  const event = await db.event.findUnique({ where: { id: eventId }, select: { status: true, ownerId: true, owner: { select: { status: true } } } });
  // Only things you can see, and not your own event
  if (!event || event.ownerId === user.id || event.status !== "APPROVED" || event.owner.status !== "ACTIVE") redirect(back);

  await db.report.upsert({
    where: { eventId_reporterId: { eventId, reporterId: user.id } },
    create: { eventId, reporterId: user.id, reason, note: note || null },
    update: { reason, note: note || null, status: "OPEN" },
  });
  revalidatePath("/admin/reports");
  revalidatePath("/", "layout"); // open-report badge in the admin nav
  redirect(`${back}?report=sent`);
}

/** Admin decision on all open reports for an event: dismiss them, or unpublish the event. */
export async function resolveReports(eventId: string, decision: "DISMISS" | "UNPUBLISH", formData: FormData) {
  const admin = await requireAdmin();
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);

  if (decision === "UNPUBLISH") {
    await db.event.update({
      where: { id: eventId },
      data: { status: "REJECTED", reviewNote: note || "Removed after a member report." },
    });
    await db.report.updateMany({ where: { eventId, status: "OPEN" }, data: { status: "RESOLVED" } });
    after(() => notifyEventReviewed(eventId, "REJECTED", admin.id));
  } else {
    await db.report.updateMany({ where: { eventId, status: "OPEN" }, data: { status: "DISMISSED" } });
  }
  refresh();
  revalidatePath("/admin/reports");
}
