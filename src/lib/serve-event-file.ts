import { db } from "@/lib/db";
import { canViewEvent, requireUser } from "@/lib/authz";
import { isImage } from "@/lib/attachment-rules";
import { getFile } from "@/lib/storage";

/**
 * Serve one of an event's uploads, but only to members allowed to see it. Unapproved uploads go to the organizer and
 * admins only. The file is passed through this server, so the storage address is never revealed.
 */
export async function serveEventFile(eventId: string, kind: "FILE" | "THUMBNAIL", cacheControl: string) {
  const user = await requireUser();
  const ev = await db.event.findUnique({
    where: { id: eventId },
    select: { status: true, ownerId: true, owner: { select: { status: true } }, attachments: { where: { kind } } },
  });
  const file = ev?.attachments[0];
  const mayReview = !!ev && (ev.ownerId === user.id || user.role === "ADMIN");
  if (!ev || !file?.storageKey || !canViewEvent(ev, user) || (file.status !== "APPROVED" && !mayReview)) {
    return new Response("Not found", { status: 404 });
  }

  let body;
  try {
    body = await getFile(file.storageKey);
  } catch (e) {
    console.error("[files] couldn't read a stored file:", e instanceof Error ? e.message : e);
    return new Response("The file is temporarily unavailable", { status: 503 });
  }
  if (!body) return new Response("Not found", { status: 404 });

  return new Response(body, {
    headers: {
      "Content-Type": file.mime,
      // Pictures show in the page; documents are downloaded rather than opened inside our site
      "Content-Disposition": `${isImage(file.mime) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": cacheControl,
    },
  });
}
