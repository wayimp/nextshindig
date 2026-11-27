import { requireUser } from "@/lib/authz";
import { pickableThemes } from "@/lib/themes";
import EventForm from "@/components/EventForm";
import { saveEvent } from "../actions";

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ error }, user] = await Promise.all([searchParams, requireUser()]);
  const themes = await pickableThemes(user);

  return (
    <EventForm
      action={saveEvent.bind(null, null)}
      themes={themes}
      filesNeedReview={user.role !== "ADMIN"}
      heading="Add an event"
      submitLabel={user.role === "ADMIN" ? "Publish event" : "Submit for review"}
      error={error}
      notice={user.role === "ADMIN" ? undefined : "New events are reviewed by an admin before they appear in search."}
      defaults={{ state: user.state }}
    />
  );
}
