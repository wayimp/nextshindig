import LocationPicker from "@/components/LocationPicker";
import DateTimeFields from "@/components/DateTimeFields";
import FeatureQuestions from "@/components/FeatureQuestions";
import FamilyEventField from "@/components/FamilyEventField";
import ThemePicker from "@/components/ThemePicker";
import AttachmentField, { type CurrentAttachment } from "@/components/AttachmentField";
import ImagePicker, { type CurrentThumbnail } from "@/components/ImagePicker";
import { DEFAULT_MAX_AGE, DEFAULT_MIN_AGE, featureSentence, FORMATS, MAX_EVENT_AGE, MIN_MEMBER_AGE } from "@/lib/singles";
import states from "@/data/states.json";

type Theme = { id: string; slug: string; name: string; kind: string; status: string };

export type EventDefaults = {
  title?: string;
  description?: string;
  /** Venue-local wall-clock time as YYYY-MM-DDTHH:mm */
  start?: string;
  end?: string;
  /** IANA zone the times above are in (shown as a hint on edit) */
  timezone?: string | null;
  venue?: string | null;
  city?: string | null;
  state?: string | null;
  url?: string | null;
  lat?: number | null;
  lng?: number | null;
  themeSlugs?: string[];
  format?: string;
  /** FeatureKey[] the event includes. Undefined for a new event, so nothing is pre-answered. */
  features?: string[];
  maybeFeatures?: string[];
  familyEvent?: boolean;
  eventId?: string;
  attachment?: CurrentAttachment | null;
  image?: string | null;
  thumbnail?: CurrentThumbnail | null;
  minAge?: number;
  maxAge?: number;
};

const ERRORS = {
  invalid: "Please check the form. The end time must be after the start, and the website must start with http:// or https://.",
  location: "Place a pin on the map or choose a state, so we know which time zone the event is in.",
  mixed: "Next Shindig events need to be open to both men and women. Please confirm that below.",
  features: `Please answer Yes, Maybe or No for ${featureSentence()}. Families rely on these answers.`,
  thumbnail: "That picture couldn't be used as a thumbnail. Please choose a JPG, PNG or WebP, or pick one of ours.",
  storage: "We couldn't save your file just now, so nothing was changed. Please try again, or save without the file.",
  file: "That file couldn't be used. Please choose a JPG, PNG, WebP or PDF of 4 MB or less.",
  theme: "We couldn't add one of your new themes. Use 2 to 40 ordinary characters; you can have up to 10 suggestions waiting for approval.",
  ages: `Ages must be between ${MIN_MEMBER_AGE} and ${MAX_EVENT_AGE}, with the minimum no higher than the maximum.`,
} as const;

type Props = {
  action: (formData: FormData) => void | Promise<void>;
  themes: Theme[];
  defaults?: EventDefaults;
  heading: string;
  submitLabel: string;
  error?: string;
  notice?: string;
  /** True unless an administrator is uploading */
  filesNeedReview: boolean;
};

export default function EventForm({ action, themes, defaults = {}, heading, submitLabel, error, notice, filesNeedReview }: Props) {
  const field = "mt-1 w-full rounded border p-2";
  const initial = defaults.lat != null && defaults.lng != null ? { lat: defaults.lat, lng: defaults.lng } : null;

  return (
    <form action={action} className="max-w-2xl space-y-4 rounded-xl bg-white p-6 shadow">
      <h1 className="text-xl font-semibold">{heading}</h1>
      {notice && <p className="rounded bg-amber-50 p-3 text-sm text-amber-900">{notice}</p>}
      {error && <p className="text-sm text-red-600">{ERRORS[error as keyof typeof ERRORS] ?? ERRORS.invalid}</p>}

      <p className="rounded bg-cyan-50 p-3 text-sm text-cyan-900">
        Next Shindig is for relaxed social events where young Protestant Christian singles can meet each other: a game night, a hike, a meal,
        serving together. Family gatherings are welcome too, where young singles can mingle while parents are nearby (mark them
        below). Lectures, single-gender events and events that don&apos;t give young singles a chance to meet belong elsewhere.
      </p>

      <label className="block">
        <span className="text-sm font-medium">Title</span>
        <input name="title" required maxLength={120} defaultValue={defaults.title} className={field} />
      </label>

      <label className="block">
        <span className="text-sm font-medium">Type of event</span>
        <select name="format" required defaultValue={defaults.format ?? ""} className={field}>
          <option value="" disabled>
            Choose one
          </option>
          {FORMATS.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Description</span>
        <textarea name="description" rows={4} maxLength={2000} defaultValue={defaults.description} className={field} />
      </label>
      <DateTimeFields start={defaults.start} end={defaults.end} />
      <p className="-mt-2 text-xs text-slate-500">
        Enter the time as it will be at the venue.
        {defaults.timezone
          ? ` Currently in ${defaults.timezone.replace(/_/g, " ")}.`
          : " The time zone is set from the map pin, or from the state if there's no pin."}
      </p>
      <fieldset>
        <legend className="text-sm font-medium">Who it&apos;s for</legend>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-sm">Ages</span>
          <input
            name="minAge"
            type="number"
            required
            min={MIN_MEMBER_AGE}
            max={MAX_EVENT_AGE}
            defaultValue={defaults.minAge ?? DEFAULT_MIN_AGE}
            aria-label="Minimum age"
            className="w-20 rounded border p-2"
          />
          <span className="text-sm">to</span>
          <input
            name="maxAge"
            type="number"
            required
            min={MIN_MEMBER_AGE}
            max={MAX_EVENT_AGE}
            defaultValue={defaults.maxAge ?? DEFAULT_MAX_AGE}
            aria-label="Maximum age"
            className="w-20 rounded border p-2"
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Members see events that fit their age first. {MIN_MEMBER_AGE} is the lowest allowed and {MAX_EVENT_AGE} the highest.
        </p>
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input type="checkbox" name="openToAll" required defaultChecked={defaults.title != null} className="mt-1" />
          <span>This event is open to both men and women.</span>
        </label>
        <div className="mt-2">
          <FamilyEventField checked={defaults.familyEvent} />
        </div>
      </fieldset>

      <FeatureQuestions
        legend="What will be at the event?"
        answers={defaults.features ? { yes: defaults.features, maybe: defaults.maybeFeatures ?? [] } : undefined}
      />

      <label className="block">
        <span className="text-sm font-medium">Venue</span>
        <input name="venue" maxLength={120} defaultValue={defaults.venue ?? ""} className={field} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">City</span>
          <input name="city" maxLength={80} defaultValue={defaults.city ?? ""} className={field} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">State</span>
          <select name="state" className={field} defaultValue={defaults.state ?? ""}>
            <option value="">Select a state</option>
            {states.map((s) => (
              <option key={s.abbreviation} value={s.abbreviation}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium">Event website (optional)</span>
        <input name="url" type="url" placeholder="https://" defaultValue={defaults.url ?? ""} className={field} />
      </label>

      <ImagePicker stock={defaults.image} current={defaults.thumbnail} eventId={defaults.eventId} needsReview={filesNeedReview} />

      <AttachmentField current={defaults.attachment} eventId={defaults.eventId} needsReview={filesNeedReview} />

      <div>
        <span className="text-sm font-medium">Location on the map</span>
        <LocationPicker initial={initial} />
      </div>

      <ThemePicker legend="Themes" themes={themes} selected={defaults.themeSlugs} />

      <button className="rounded bg-cyan-700 px-5 py-2 text-white hover:bg-cyan-800">{submitLabel}</button>
    </form>
  );
}
