import { z } from "zod";
import { RADII_MI } from "@/lib/geo";

export const AVATARS = [
  ...Array.from({ length: 18 }, (_, i) => `female${String(i + 1).padStart(2, "0")}`),
  ...Array.from({ length: 18 }, (_, i) => `male${String(i + 1).padStart(2, "0")}`),
];

/** "unspecified" is a real answer ("Prefer not to say"), different from not having answered yet. */
export const GENDERS = [
  ["female", "Female"],
  ["male", "Male"],
  ["unspecified", "Prefer not to say"],
] as const;

/** How the member's home area affects what they see. */
export const NEAR_MODES = [
  ["PREFER", "Show nearby events first", "Events farther away still appear."],
  ["FILTER", "Only show events within my distance", "You can switch this off on the search page whenever you like."],
  ["OFF", "Don't use my location", "A good choice if you travel often."],
] as const;

export const profileSchema = z.object({
  alias: z.string().trim().min(1, "Display name is required").max(40),
  gender: z.enum(["female", "male", "unspecified"]).or(z.literal("")),
  state: z.string().max(2).or(z.literal("")),
  // A town name only: no digits, so a street address can't be entered here
  city: z.string().trim().max(60).regex(/^[^\d]*$/),
  homeRadius: z.coerce.number().refine((n) => (RADII_MI as readonly number[]).includes(n)),
  nearMode: z.enum(["PREFER", "FILTER", "OFF"]),
  avatar: z.enum(AVATARS as [string, ...string[]]).or(z.literal("")),
  organization: z.string().trim().max(80),
  bio: z.string().trim().max(500),
});

type Completeness = { alias: string | null; gender: string | null; avatar: string | null; birthYear: number | null };

/** The fields every member is asked to complete. Everything else in the profile is optional. */
const EXPECTED: readonly { key: keyof Completeness; label: string }[] = [
  { key: "alias", label: "Display name" },
  { key: "birthYear", label: "Year of birth" },
  { key: "gender", label: "Gender" },
  { key: "avatar", label: "Avatar" },
];

/** Which expected fields are still empty. The nav badge and the markers on the profile page both come from this. */
export const missingFields = (u: Completeness) => EXPECTED.filter((f) => !u[f.key]);
export const missingProfileFields = (u: Completeness) => missingFields(u).length;
