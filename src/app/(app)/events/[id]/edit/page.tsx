import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import { pickableThemes } from "@/lib/themes";
import EventForm from "@/components/EventForm";
import { utcToLocalInput, zoneForLocation } from "@/lib/time";
import { parseFeatures } from "@/lib/singles";
import { saveEvent } from "../../actions";

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }, user] = await Promise.all([params, searchParams, requireUser()]);
  const event = await db.event.findUnique({
    where: { id },
    include: { themes: { select: { slug: true } }, attachments: { select: { id: true, kind: true, filename: true, status: true, reviewNote: true } } },
  });
  // Don't reveal whether someone else's event exists
  if (!event || (event.ownerId !== user.id && user.role !== "ADMIN")) notFound();
  const themes = await pickableThemes(user, id);
  const zone = event.timezone ?? zoneForLocation(event.lat, event.lng, event.state) ?? "America/New_York";

  return (
    <EventForm
      action={saveEvent.bind(null, id)}
      themes={themes}
      filesNeedReview={user.role !== "ADMIN"}
      heading="Edit event"
      submitLabel="Save changes"
      error={error}
      notice={
        user.role === "ADMIN" || event.status === "PENDING"
          ? undefined
          : "Saving changes sends this event back for review, and it won't appear in search until it's approved again."
      }
      defaults={{
        ...event,
        eventId: event.id,
        attachment: event.attachments.find((a) => a.kind === "FILE"),
        thumbnail: event.attachments.find((a) => a.kind === "THUMBNAIL"),
        start: utcToLocalInput(event.start, zone),
        end: utcToLocalInput(event.end, zone),
        timezone: zone,
        features: parseFeatures(event.features),
        maybeFeatures: parseFeatures(event.maybeFeatures),
        themeSlugs: event.themes.map((t) => t.slug),
      }}
    />
  );
}
