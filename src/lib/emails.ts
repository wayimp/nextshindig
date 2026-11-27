/** Email templates. Everything interpolated into HTML goes through esc(): titles and notes are user input. */

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

type Rendered = { subject: string; text: string; html: string };

const button = (href: string, label: string) =>
  `<p><a href="${esc(href)}" style="display:inline-block;background:#0e7490;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${esc(label)}</a></p>`;

const layout = (bodyHtml: string, footerHtml = "") =>
  `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:system-ui,Arial,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;background:#fff;padding:24px;border-radius:10px">
<div style="font-weight:700;color:#0e7490;margin-bottom:12px">Next Shindig</div>${bodyHtml}
</div><div style="max-width:560px;margin:12px auto;font-size:12px;color:#64748b">${footerHtml}</div></body></html>`;

export function reviewEmail(p: { title: string; approved: boolean; note: string | null; url: string }): Rendered {
  if (p.approved) {
    return {
      subject: `Your event is live: ${p.title}`,
      text: `Good news: "${p.title}" was approved and now appears in search.\n\nView it: ${p.url}\n`,
      html: layout(
        `<h2 style="margin:0 0 8px">Your event is live</h2><p><strong>${esc(p.title)}</strong> was approved and now appears in search.</p>${button(p.url, "View your event")}`,
      ),
    };
  }
  const note = p.note ? `\n\nReviewer's note: ${p.note}` : "";
  return {
    subject: `Your event needs changes: ${p.title}`,
    text: `"${p.title}" wasn't approved.${note}\n\nYou can edit it and save to resubmit: ${p.url}\n`,
    html: layout(
      `<h2 style="margin:0 0 8px">Your event needs changes</h2><p><strong>${esc(p.title)}</strong> wasn&#39;t approved.</p>${
        p.note ? `<p style="background:#fef2f2;padding:10px;border-radius:6px">Reviewer&#39;s note: ${esc(p.note)}</p>` : ""
      }<p>Edit it and save to send it back for review.</p>${button(p.url, "Edit event")}`,
    ),
  };
}

export function adminAlertEmail(p: { title: string; submitter: string; url: string }): Rendered {
  return {
    subject: `Event awaiting review: ${p.title}`,
    text: `${p.submitter} submitted "${p.title}" for review.\n\nReview it: ${p.url}\n`,
    html: layout(
      `<h2 style="margin:0 0 8px">An event needs review</h2><p>${esc(p.submitter)} submitted <strong>${esc(p.title)}</strong>.</p>${button(p.url, "Review events")}`,
    ),
  };
}

export function joinRequestEmail(p: { newMember: string; url: string }): Rendered {
  return {
    subject: `${p.newMember} wants to join Next Shindig`,
    text: `${p.newMember} signed up using your invitation link and is waiting for your approval.\n\nApprove or decline: ${p.url}\n`,
    html: layout(
      `<h2 style="margin:0 0 8px">Someone is waiting for your approval</h2><p><strong>${esc(p.newMember)}</strong> signed up using your invitation link. Only approve people you know.</p>${button(p.url, "Review request")}`,
    ),
  };
}

export type DigestItem = { title: string; when: string; where: string; shared: string[]; url: string };

export function digestEmail(p: {
  name: string;
  items: DigestItem[];
  unsubscribeUrl: string;
  preferencesUrl: string;
  browseUrl: string;
}): Rendered {
  const n = p.items.length;
  const subject = `${n} new event${n === 1 ? "" : "s"} that match your interests`;
  const text =
    `Hi ${p.name},\n\nNew events that match your interests:\n\n` +
    p.items
      .map((i) => `• ${i.title}\n  ${i.when}${i.where ? ` · ${i.where}` : ""}\n  Matches: ${i.shared.join(", ")}\n  ${i.url}`)
      .join("\n\n") +
    `\n\nSee all events: ${p.browseUrl}\n\n--\nYou get this because you turned on the weekly digest.\nUnsubscribe: ${p.unsubscribeUrl}\nPreferences: ${p.preferencesUrl}\n`;

  const rows = p.items
    .map(
      (i) => `<div style="padding:12px 0;border-top:1px solid #e2e8f0">
<a href="${esc(i.url)}" style="font-weight:600;color:#0e7490;text-decoration:none">${esc(i.title)}</a><br>
<span style="color:#475569">${esc(i.when)}${i.where ? ` · ${esc(i.where)}` : ""}</span><br>
<span style="font-size:12px;color:#166534">Matches: ${esc(i.shared.join(", "))}</span></div>`,
    )
    .join("");

  return {
    subject,
    text,
    html: layout(
      `<h2 style="margin:0 0 8px">New events for you</h2><p>Hi ${esc(p.name)}, these were added recently and match your interests.</p>${rows}${button(p.browseUrl, "See all events")}`,
      `You get this because you turned on the weekly digest. <a href="${esc(p.unsubscribeUrl)}">Unsubscribe</a> · <a href="${esc(p.preferencesUrl)}">Preferences</a>`,
    ),
  };
}
