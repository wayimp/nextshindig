import Link from "next/link";

export const metadata = { title: "Privacy · Next Shindig" };

/*
 * DRAFT: written to describe what the app actually does today. Have it reviewed by a lawyer before launch, and fill in the
 * contact details marked below.
 */
export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-slate-50 p-4">
      <article className="mx-auto max-w-2xl space-y-5 rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-semibold">Privacy notice</h1>
        <p className="text-sm text-slate-600">
          Next Shindig is a private, invitation-only site for young Protestant Christian singles to find relaxed social events. This page
          explains what we keep and who can see it.
        </p>

        <section className="space-y-1">
          <h2 className="font-semibold">What we collect</h2>
          <ul className="list-inside list-disc text-sm text-slate-700">
            <li>Your email address, display name and a password (stored only as a one-way hash).</li>
            <li>Your year of birth, never your full birth date. It is used to show you events for your age.</li>
            <li>
              An optional home area: your town and state, saved with approximate map coordinates (never a street address). It only orders
              or filters your own search results and digest. To find it on the map, the town and state are sent to the place-search
              service.
            </li>
            <li>Optional profile details: church or organization, a short bio, an avatar, and the themes you care about.</li>
            <li>
              Your comfort settings: things you&apos;d rather avoid at events (for example alcohol, dancing or swimming). These
              reflect personal religious conviction, so we treat them as sensitive.
            </li>
            <li>Events you add, events you save, reports you make about events, and any new themes you suggest.</li>
            <li>
              Any thumbnail picture, photo or PDF you add to an event. Other members see it only after an administrator approves it. We remove hidden
              information (such as location data) from photos, but not from PDFs. Files are kept in private storage. When a file is
              rejected, replaced or removed, or its event or your account is deleted, we delete it too, retrying if that fails.
            </li>
            <li>Who invited you, and when your invitation was approved.</li>
          </ul>
        </section>

        <section className="space-y-1">
          <h2 className="font-semibold">Who can see it</h2>
          <ul className="list-inside list-disc text-sm text-slate-700">
            <li>
              <strong>Never shown to other members:</strong> your year of birth, your comfort settings, your home area, your email address,
              and your saved events. Comfort settings are only used to filter your own search results and your own emails.
            </li>
            <li>
              <strong>Shown to others:</strong> your display name and organization appear as the host of events you add. The member who
              invited you sees your name and email while approving your request.
            </li>
            <li>Administrators who review events can see event details and who submitted them.</li>
            <li>
              Administrators can see a moderation log of suspensions, removals and role changes, with the names of the people involved
              and any reason given. The log is kept even after a member is removed or deletes their account.
            </li>
            <li>We do not sell your information or use it for advertising.</li>
          </ul>
        </section>

        <section className="space-y-1">
          <h2 className="font-semibold">Services we use</h2>
          <p className="text-sm text-slate-700">
            Our hosting, database and file-storage providers store the data above. Map pictures are loaded from a map provider, and when you search
            for a place, the text you type is sent to a place-search service. Neither receives your name or email. Emails are sent
            through an email provider.
          </p>
        </section>

        <section className="space-y-1">
          <h2 className="font-semibold">Your choices</h2>
          <ul className="list-inside list-disc text-sm text-slate-700">
            <li>You can change your details, comfort settings and email preferences at any time in your profile.</li>
            <li>
              You can delete your account in your profile. That permanently removes your profile, comfort settings, saved events and the
              events you added. Short-lived technical records, such as sign-in attempt counters, expire on their own.
            </li>
            <li>Every digest email has an unsubscribe link.</li>
          </ul>
        </section>

        <section className="space-y-1">
          <h2 className="font-semibold">Questions</h2>
          <p className="text-sm text-slate-700">
            {/* TODO before launch: replace with a real contact address */}
            Contact the person who invited you, or the site administrator at [contact email to be added].
          </p>
        </section>

        <p className="text-sm">
          <Link href="/login" className="text-cyan-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </article>
    </main>
  );
}
