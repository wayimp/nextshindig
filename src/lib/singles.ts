/** Rules and vocabulary for a young-Protestant-singles event app. */

/** Members must be adults. */
export const MIN_MEMBER_AGE = 18;
/** The community's target range; events default to it, organizers can narrow it. */
export const DEFAULT_MIN_AGE = 18;
export const DEFAULT_MAX_AGE = 35;
/** An event's age range can't extend past this, so the app stays a young-adults app. */
export const MAX_EVENT_AGE = 45;

// Labels are deliberately different from the interest names ("Outdoors", "Sports") so the two filters read differently.
export const FORMATS = [
  ["MIXER", "Mixer"],
  ["GAME_NIGHT", "Game night"],
  ["OUTDOORS", "Outdoor outing"],
  ["MEAL", "Meal"],
  ["SERVICE", "Serving together"],
  ["SMALL_GROUP", "Small group"],
  ["WORSHIP_SOCIAL", "Worship & social"],
  ["SPORTS", "Sports game"],
  ["TRIP", "Trip"],
  ["OTHER", "Other"],
] as const;

export type FormatKey = (typeof FORMATS)[number][0];
export const FORMAT_KEYS = FORMATS.map(([k]) => k) as unknown as [FormatKey, ...FormatKey[]];
export const formatLabel = (key: string) => FORMATS.find(([k]) => k === key)?.[1] ?? "Other";

/**
 * Things some families and individuals avoid. Organizers must say, for every one, whether their event
 * includes it; members can mark what they aren't comfortable with. To add another, add a row here.
 * [key, short label, question put to organizers, badge text shown on an event]
 */
export const FEATURES = [
  ["ALCOHOL", "Alcohol", "Will alcohol be served, or brought by guests?", "Alcohol present"],
  ["DANCING", "Dancing", "Will there be dancing?", "Dancing"],
  ["MOVIES", "Movies", "Will movies or films be shown?", "Movies shown"],
  ["SECULAR_MUSIC", "Secular music", "Will secular (non-Christian) music be played or performed?", "Secular music"],
  ["GAMBLING", "Gambling", "Will there be gambling, or games played for money (cards, raffles for cash, betting)?", "Gambling"],
  ["SMOKING", "Smoking", "Will people be smoking or vaping at the event?", "Smoking / vaping"],
  ["SWIMWEAR", "Swimming", "Will people be swimming or in swimsuits (pool, beach, lake, water park)?", "Swimming / swimsuits"],
] as const;

export type FeatureKey = (typeof FEATURES)[number][0];
export const FEATURE_KEYS = FEATURES.map(([k]) => k) as readonly FeatureKey[];
const isFeatureKey = (v: unknown): v is FeatureKey => FEATURE_KEYS.includes(v as FeatureKey);
export const featureLabel = (key: string) => FEATURES.find(([k]) => k === key)?.[1] ?? key;
export const featureBadge = (key: string) => FEATURES.find(([k]) => k === key)?.[3] ?? key;

/** "alcohol, dancing, movies, secular music, gambling, smoking or swimming", for sentences that list every standard. */
export const featureSentence = () => {
  const names = FEATURES.map(([, label]) => label.toLowerCase());
  return `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
};

/** Read a stored JSON list of feature keys, ignoring anything unknown or malformed. */
export function parseFeatures(json: string | null | undefined): FeatureKey[] {
  try {
    const v: unknown = JSON.parse(json || "[]");
    return Array.isArray(v) ? [...new Set(v.filter(isFeatureKey))] : [];
  } catch {
    return [];
  }
}

/** Features an event includes that this member said they aren't comfortable with. */
export const conflicts = (eventFeatures: readonly string[], avoids: readonly string[]): string[] =>
  eventFeatures.filter((f) => avoids.includes(f));

/** Short wording for something that might be present. */
export const maybeBadge = (key: string) => `${featureLabel(key)} possible`;

/**
 * How an event clashes with what a member avoids: `definite` for things it includes, `possible` for things that might
 * be there. `blocked` says whether to hide it: always for definite clashes, and for possible ones unless the member
 * chose to see those.
 */
export function clashes(
  ev: { features: readonly string[]; maybeFeatures: readonly string[] },
  avoids: readonly string[],
  hideMaybes: boolean,
) {
  const definite = conflicts(ev.features, avoids);
  const possible = conflicts(ev.maybeFeatures, avoids);
  return { definite, possible, blocked: definite.length > 0 || (hideMaybes && possible.length > 0) };
}

/** Read the Yes / Maybe / No answers from a form. Null unless every question was answered. */
export function readFeatureAnswers(formData: FormData): { yes: FeatureKey[]; maybe: FeatureKey[] } | null {
  const yes: FeatureKey[] = [];
  const maybe: FeatureKey[] = [];
  for (const key of FEATURE_KEYS) {
    const answer = formData.get(`feature_${key}`);
    if (answer === "yes") yes.push(key);
    else if (answer === "maybe") maybe.push(key);
    else if (answer !== "no") return null;
  }
  return { yes, maybe };
}

/**
 * Age from a birth YEAR only (we deliberately don't ask for a full birth date).
 * Someone born in year Y is Y-based age or one less, depending on their birthday, so this is an upper bound.
 */
export const ageFromBirthYear = (birthYear: number, now = new Date()) => now.getUTCFullYear() - birthYear;

export type BirthYearResult = { ok: true; year: number; age: number } | { ok: false; reason: "invalid" | "underage" };

/**
 * Parse a 4-digit birth year. A year can't prove someone is 18 (a person born in 2008 may be 17 or 18 in 2026),
 * so the sign-up form also requires an explicit "I am 18 or older" confirmation. Here we reject any year
 * that makes the person definitely a minor.
 */
export function parseBirthYear(value: string, now = new Date()): BirthYearResult {
  if (!/^\d{4}$/.test(value)) return { ok: false, reason: "invalid" };
  const year = Number(value);
  const thisYear = now.getUTCFullYear();
  if (year > thisYear || thisYear - year > 110) return { ok: false, reason: "invalid" };
  const age = thisYear - year;
  if (age < MIN_MEMBER_AGE) return { ok: false, reason: "underage" };
  return { ok: true, year, age };
}

/**
 * Whether a member's age is within an event's range. Because we only know the birth year, their real age is
 * `age` or `age - 1`; we count it as a fit if either is in range, so nobody is wrongly excluded at the edges.
 */
export const fitsAge = (age: number | null, ev: { minAge: number; maxAge: number }) =>
  age == null ? true : age >= ev.minAge && age - 1 <= ev.maxAge;

export const ageRangeLabel = (ev: { minAge: number; maxAge: number }) => `Ages ${ev.minAge}–${ev.maxAge}`;

/** Why a member might report an event. */
export const REPORT_REASONS = [
  ["not-social", "Not a social event for singles"],
  ["not-mixed", "Not open to both men and women"],
  ["not-appropriate", "Inappropriate or unsafe"],
  ["wrong-details", "Wrong or misleading details"],
  ["other", "Something else"],
] as const;
