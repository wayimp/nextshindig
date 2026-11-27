import { db } from "@/lib/db";
import {
  cleanThemeName,
  isValidThemeName,
  MAX_NEW_THEMES,
  MAX_PENDING_PER_MEMBER,
  slugify,
  THEME_KINDS,
  type ThemeKindKey,
} from "@/lib/theme-rules";

type User = { id: string; role: string };

/** Themes someone may pick for an event: approved ones, their own suggestions, and any already on that event. */
export function pickableThemes(user: User, eventId?: string) {
  return db.theme.findMany({
    where: {
      OR: [{ status: "APPROVED" }, { proposedById: user.id }, ...(eventId ? [{ events: { some: { id: eventId } } }] : [])],
    },
    orderBy: { name: "asc" },
  });
}

export type Proposal = { kind: ThemeKindKey; name: string; slug: string };

/** Read and check suggested themes from a form. Null if any is malformed or there are too many. */
export function readProposals(formData: FormData): Proposal[] | null {
  const out = new Map<string, Proposal>();
  for (const raw of formData.getAll("newTheme")) {
    const [kind, ...rest] = String(raw).split("|");
    const name = cleanThemeName(rest.join("|"));
    const slug = slugify(name);
    if (!THEME_KINDS.includes(kind as ThemeKindKey) || !isValidThemeName(name) || !slug) return null;
    out.set(slug, { kind: kind as ThemeKindKey, name, slug });
  }
  return out.size > MAX_NEW_THEMES ? null : [...out.values()];
}

/**
 * Turn the form's theme choices into ids to attach, creating any new suggestions. A suggestion matching an existing
 * theme (by name or address form) reuses it. Administrators' additions are approved at once; others wait for review.
 * Returns null if the member already has too many suggestions waiting.
 */
export async function resolveThemes(formData: FormData, user: User, proposals: Proposal[], eventId?: string) {
  const slugs = formData.getAll("themes").map(String);
  const allowed = await pickableThemes(user, eventId);
  const ids = new Set(allowed.filter((t) => slugs.includes(t.slug)).map((t) => t.id));
  const isAdmin = user.role === "ADMIN";

  const existing = proposals.length
    ? await db.theme.findMany({
        where: { OR: proposals.flatMap((p) => [{ slug: p.slug }, { name: { equals: p.name, mode: "insensitive" as const } }]) },
      })
    : [];
  const match = (p: Proposal) => existing.find((t) => t.slug === p.slug || t.name.toLowerCase() === p.name.toLowerCase());
  const fresh = proposals.filter((p) => !match(p));

  if (!isAdmin && fresh.length) {
    const waiting = await db.theme.count({ where: { status: "PENDING", proposedById: user.id } });
    if (waiting + fresh.length > MAX_PENDING_PER_MEMBER) return null;
  }

  for (const p of proposals) {
    const found = match(p);
    const theme =
      found ??
      // upsert, so two people suggesting the same theme at once don't collide
      (await db.theme.upsert({
        where: { slug: p.slug },
        update: {},
        create: { slug: p.slug, name: p.name, kind: p.kind, status: isAdmin ? "APPROVED" : "PENDING", proposedById: user.id },
      }));
    ids.add(theme.id);
  }
  return [...ids].map((id) => ({ id }));
}
