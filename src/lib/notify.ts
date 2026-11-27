import { db } from "@/lib/db";
import { homeAreaOf, isNearHome } from "@/lib/home-area";
import { appUrl, sendMail } from "@/lib/mail";
import { adminAlertEmail, digestEmail, joinRequestEmail, reviewEmail, type DigestItem } from "@/lib/emails";
import { signToken } from "@/lib/tokens";
import { formatInZone } from "@/lib/time";
import { ageFromBirthYear, clashes, fitsAge, parseFeatures } from "@/lib/singles";

/** Tell an organizer their event was approved or rejected. Skipped if they opted out or reviewed it themselves. */
export async function notifyEventReviewed(eventId: string, decision: "APPROVED" | "REJECTED", reviewerId: string) {
  const event = await db.event.findUnique({
    where: { id: eventId },
    include: { owner: { select: { id: true, email: true, emailReviews: true } } },
  });
  if (!event || event.owner.id === reviewerId || !event.owner.emailReviews) return;

  const approved = decision === "APPROVED";
  const rendered = reviewEmail({
    title: event.title,
    approved,
    note: event.reviewNote,
    url: `${appUrl()}/events/${event.id}${approved ? "" : "/edit"}`,
  });
  await sendMail({ to: event.owner.email, kind: "review", ...rendered });
}

/** Tell admins who opted in that an event is waiting for review. */
export async function notifyAdminsEventPending(eventId: string, submitterId: string) {
  const event = await db.event.findUnique({
    where: { id: eventId },
    include: { owner: { select: { alias: true, email: true } } },
  });
  if (!event) return;
  const admins = await db.user.findMany({
    where: { role: "ADMIN", emailAdminAlerts: true, id: { not: submitterId } },
    select: { email: true },
  });
  const rendered = adminAlertEmail({
    title: event.title,
    submitter: event.owner.alias ?? event.owner.email,
    url: `${appUrl()}/admin/events`,
  });
  await Promise.all(admins.map((a) => sendMail({ to: a.email, kind: "admin-alert", ...rendered })));
}

/** Tell the member who shared an invitation link that someone is waiting for their approval. */
export async function notifyJoinRequest(newUserId: string) {
  const user = await db.user.findUnique({
    where: { id: newUserId },
    select: { alias: true, email: true, invitedBy: { select: { email: true } } },
  });
  if (!user?.invitedBy) return;
  const rendered = joinRequestEmail({ newMember: user.alias ?? user.email, url: `${appUrl()}/invite` });
  await sendMail({ to: user.invitedBy.email, kind: "join-request", ...rendered });
}

export const unsubscribeLinks = (userId: string) => {
  const q = new URLSearchParams({ u: userId, t: signToken("digest", userId) }).toString();
  return { page: `${appUrl()}/unsubscribe?${q}`, oneClick: `${appUrl()}/api/unsubscribe?${q}` };
};

const DIGEST_MAX_ITEMS = 8;
const FIRST_DIGEST_LOOKBACK_DAYS = 7;
const MAX_LOOKBACK_DAYS = 14;
const DAY_MS = 86_400_000;

/**
 * Email each opted-in member the events approved since their last digest that match their themes.
 * Safe to run repeatedly: a member is "claimed" before sending, so overlapping runs never double-send,
 * and nothing is sent (or recorded as sent) when there is nothing matching.
 */
export async function runDigests(now = new Date()) {
  const users = await db.user.findMany({
    where: { digestEnabled: true },
    include: { themes: { select: { slug: true } } },
  });
  const result = { considered: users.length, sent: 0, failed: 0, skippedNoMatch: 0, skippedClaimed: 0 };

  for (const user of users) {
    const slugs = user.themes.map((t) => t.slug);
    const since = new Date(
      Math.max(
        (user.lastDigestAt ?? new Date(now.getTime() - FIRST_DIGEST_LOOKBACK_DAYS * DAY_MS)).getTime(),
        now.getTime() - MAX_LOOKBACK_DAYS * DAY_MS,
      ),
    );

    const events = slugs.length
      ? await db.event.findMany({
          where: {
            status: "APPROVED",
            end: { gte: now },
            approvedAt: { gt: since },
            ownerId: { not: user.id },
            owner: { status: "ACTIVE" },
            themes: { some: { status: "APPROVED", slug: { in: slugs } } },
          },
          include: { themes: { where: { status: "APPROVED" }, select: { slug: true, name: true } }, owner: { select: { alias: true, organization: true } } },
        })
      : [];

    // Only suggest events whose age range includes the member
    const age = user.birthYear ? ageFromBirthYear(user.birthYear, now) : null;
    const avoids = parseFeatures(user.avoids);
    const home = homeAreaOf(user);
    const ranked = events
      .filter((e) => fitsAge(age, e))
      // never suggest something the member said they'd rather avoid
      .filter(
        (e) => !clashes({ features: parseFeatures(e.features), maybeFeatures: parseFeatures(e.maybeFeatures) }, avoids, user.hideMaybes).blocked,
      )
      // "Only within my distance" applies to the digest too
      .filter((e) => !home?.filter || isNearHome(home, e))
      .map((e) => ({ e, nearby: home ? isNearHome(home, e) : false, shared: e.themes.filter((t) => slugs.includes(t.slug)).map((t) => t.name) }))
      .sort((a, b) => Number(b.nearby) - Number(a.nearby) || b.shared.length - a.shared.length || +a.e.start - +b.e.start)
      .slice(0, DIGEST_MAX_ITEMS);

    if (ranked.length === 0) {
      result.skippedNoMatch++;
      continue;
    }

    // Claim this member: only one concurrent run can move lastDigestAt from the value we read
    const claimed = await db.user.updateMany({
      where: { id: user.id, lastDigestAt: user.lastDigestAt },
      data: { lastDigestAt: now },
    });
    if (claimed.count === 0) {
      result.skippedClaimed++;
      continue;
    }

    const items: DigestItem[] = ranked.map(({ e, shared }) => ({
      title: e.title,
      when: formatInZone(e.start, e.timezone, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
      where: [e.venue, e.city, e.state].filter(Boolean).join(", "),
      shared,
      url: `${appUrl()}/events/${e.id}`,
    }));
    const links = unsubscribeLinks(user.id);
    const rendered = digestEmail({
      name: user.alias ?? "there",
      items,
      unsubscribeUrl: links.page,
      preferencesUrl: `${appUrl()}/profile`,
      browseUrl: `${appUrl()}/home`,
    });
    const status = await sendMail({
      to: user.email,
      kind: "digest",
      ...rendered,
      headers: { "List-Unsubscribe": `<${links.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    if (status === "FAILED") {
      // Give the member their window back so the next run retries, rather than silently skipping this digest
      await db.user.updateMany({ where: { id: user.id, lastDigestAt: now }, data: { lastDigestAt: user.lastDigestAt } });
      result.failed++;
    } else {
      result.sent++;
    }
  }
  return result;
}
