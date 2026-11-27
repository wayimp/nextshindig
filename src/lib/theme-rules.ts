/** Rules for member-suggested themes, shared by the browser form and the server. */
export const THEME_KINDS = ["DENOMINATION", "ORGANIZATION", "TOPIC"] as const;
export type ThemeKindKey = (typeof THEME_KINDS)[number];

export const THEME_GROUPS: readonly (readonly [ThemeKindKey, string, string])[] = [
  ["DENOMINATION", "Denominations & traditions", "denomination"],
  ["ORGANIZATION", "Organizations", "organization"],
  ["TOPIC", "Interests", "interest"],
];

export const THEME_NAME_MIN = 2;
export const THEME_NAME_MAX = 40;
/** How many new themes one event submission may suggest. */
export const MAX_NEW_THEMES = 5;
/** How many suggestions one member may have waiting at once. */
export const MAX_PENDING_PER_MEMBER = 10;

export const cleanThemeName = (name: string) => name.replace(/\s+/g, " ").trim();

/** Letters, numbers and ordinary name punctuation only. */
export const isValidThemeName = (name: string) =>
  name.length >= THEME_NAME_MIN &&
  name.length <= THEME_NAME_MAX &&
  /^[\p{L}\p{N}][\p{L}\p{N} &'’().,/+-]*$/u.test(name);

export const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ'’]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
