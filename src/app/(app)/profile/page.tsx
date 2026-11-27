import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { purgeDeletedFiles } from "@/lib/file-lifecycle";
import Image from "next/image";
import { auth, signOut } from "@/auth";
import ConfirmButton from "@/components/ConfirmButton";
import { db } from "@/lib/db";
import { AVATARS, GENDERS, missingFields, NEAR_MODES, profileSchema } from "@/lib/profile";
import { searchPlaces } from "@/lib/geocode";
import { RADII_MI } from "@/lib/geo";
import { ageFromBirthYear, FEATURES, MIN_MEMBER_AGE, parseBirthYear, parseFeatures } from "@/lib/singles";
import states from "@/data/states.json";

/** Permanently delete the signed-in member's account and everything tied to it (their events, saved list, reports, invitations). */
async function deleteAccount() {
  "use server";
  const session = await auth();
  if (!session?.user) redirect("/login");
  const id = session.user.id;
  const me = await db.user.findUnique({ where: { id }, select: { role: true } });
  if (!me) redirect("/login");

  // Never leave the community without an administrator
  if (me.role === "ADMIN" && (await db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } })) <= 1) {
    redirect("/profile?error=lastAdmin");
  }
  await db.$transaction([
    // Anyone still waiting for this member's approval can't be approved any more: they can ask again through another link
    db.user.deleteMany({ where: { invitedById: id, status: "PENDING" } }),
    db.user.delete({ where: { id } }),
  ]);
  after(() => purgeDeletedFiles()); // files on their events
  await signOut({ redirectTo: "/login" });
}

const AREA_PROBLEMS: Record<string, string> = {
  state: "Choose a state as well as a city, so we can place your home area. The rest of your profile was saved.",
  notfound: "We couldn't find that town on the map, so distance isn't being used yet. Check the spelling and state. The rest was saved.",
  unavailable: "Place search isn't available right now, so distance isn't being used yet. Save again later. The rest was saved.",
};

async function saveProfile(formData: FormData) {
  "use server";
  const session = await auth();
  if (!session?.user) redirect("/login");

  const parsed = profileSchema.safeParse({
    alias: formData.get("alias") ?? "",
    gender: formData.get("gender") ?? "",
    state: formData.get("state") ?? "",
    city: formData.get("city") ?? "",
    homeRadius: formData.get("homeRadius") ?? "50",
    nearMode: formData.get("nearMode") ?? "PREFER",
    avatar: formData.get("avatar") ?? "",
    organization: formData.get("organization") ?? "",
    bio: formData.get("bio") ?? "",
  });
  if (!parsed.success) redirect("/profile?error=invalid");

  const { alias, gender, state, city, homeRadius, nearMode, avatar, organization, bio } = parsed.data;
  const slugs = formData.getAll("themes").map(String);
  const me = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, birthYear: true, city: true, state: true, homeLat: true, homeLng: true },
  });
  // Birth year can be set once (it drives the 18+ rule and age matching), never changed afterwards
  const yearInput = String(formData.get("birthYear") ?? "").trim();
  let birthYear: number | undefined;
  if (me && !me.birthYear && yearInput) {
    const dob = parseBirthYear(yearInput);
    if (!dob.ok) redirect(`/profile?error=${dob.reason === "underage" ? "underage" : "invalid"}`);
    birthYear = dob.year;
  }
  // What this member isn't comfortable with. Only known keys are kept, so nothing else can be stored.
  const avoids = JSON.stringify(parseFeatures(JSON.stringify(formData.getAll("avoids").map(String))));
  // Find the town on the map, only when it has changed. Only the town and state are sent to the place search.
  let home: { homeLat: number | null; homeLng: number | null } = { homeLat: me?.homeLat ?? null, homeLng: me?.homeLng ?? null };
  let areaProblem = "";
  if (!city || !state) {
    home = { homeLat: null, homeLng: null };
    if (city) areaProblem = "state"; // a town alone can't be placed
  } else if (city !== me?.city || state !== me?.state || home.homeLat == null) {
    home = { homeLat: null, homeLng: null };
    try {
      const stateName = states.find((s) => s.abbreviation === state)?.name ?? state;
      const found = (await searchPlaces(`${city}, ${stateName}`, 1))[0];
      if (found && (!found.state || found.state === state)) {
        // Rounded to about a kilometre: all we need, and no more precise than a town
        home = { homeLat: Math.round(found.lat * 100) / 100, homeLng: Math.round(found.lng * 100) / 100 };
      } else areaProblem = "notfound";
    } catch {
      areaProblem = "unavailable";
    }
  }
  // An unchecked checkbox isn't submitted at all, so "absent" means off
  const on = (name: string) => formData.get(name) === "on";
  await db.user.update({
    where: { id: session.user.id },
    data: {
      ...(birthYear ? { birthYear } : {}),
      avoids,
      hideMaybes: on("hideMaybes"),
      emailReviews: on("emailReviews"),
      digestEnabled: on("digestEnabled"),
      // only admins see this option, so only admins can change it
      ...(me?.role === "ADMIN" ? { emailAdminAlerts: on("emailAdminAlerts") } : {}),
      alias,
      gender: gender || null,
      state: state || null,
      city: city || null,
      ...home,
      homeRadius,
      nearMode,
      avatar: avatar || null,
      organization: organization || null,
      bio: bio || null,
      // `set` replaces the whole list; unknown slugs are simply ignored
      themes: { set: await db.theme.findMany({ where: { slug: { in: slugs }, status: "APPROVED" }, select: { id: true } }) },
    },
  });
  revalidatePath("/", "layout"); // refresh the nav badge and header avatar
  redirect(`/profile?saved=1${areaProblem && nearMode !== "OFF" ? `&area=${areaProblem}` : ""}`);
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; area?: string }>;
}) {
  const { saved, error, area } = await searchParams;
  const session = await auth();
  const user = await db.user.findUniqueOrThrow({
    where: { id: session!.user.id },
    include: { themes: { select: { id: true } } },
  });
  const allThemes = await db.theme.findMany({ where: { status: "APPROVED" }, orderBy: { name: "asc" } });
  const mine = new Set(user.themes.map((t) => t.id));
  const missing = missingFields(user);
  const needs = new Set<string>(missing.map((f) => f.key));
  // Amber outline and a "Please complete" tag on each expected field that's still empty
  const outline = (key: string) => (needs.has(key) ? "border-amber-500 ring-2 ring-amber-300" : "");
  const flag = (key: string) =>
    needs.has(key) ? (
      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Please complete</span>
    ) : null;
  const avoidSet = new Set<string>(parseFeatures(user.avoids));
  const thisYear = new Date().getFullYear();
  const groups = [
    ["DENOMINATION", "Denominations & traditions"],
    ["ORGANIZATION", "Organizations"],
    ["TOPIC", "Interests"],
  ] as const;

  return (
    <div className="max-w-2xl space-y-6">
    <form action={saveProfile} className="space-y-5 rounded-xl bg-white p-6 shadow">
      <h1 className="text-xl font-semibold">Profile</h1>
      {saved && <p className="text-sm text-green-700">Profile saved.</p>}
      {area && AREA_PROBLEMS[area] && <p className="rounded bg-amber-50 p-3 text-sm text-amber-900">{AREA_PROBLEMS[area]}</p>}
      {missing.length > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">
            {missing.length} item{missing.length === 1 ? "" : "s"} to complete:
          </p>
          <ul className="mt-1 flex flex-wrap gap-x-4">
            {missing.map((f) => (
              <li key={f.key}>
                <a href={`#field-${f.key}`} className="underline">
                  {f.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs">Everything else is optional.</p>
        </div>
      )}
      {error && (
        <p className="text-sm text-red-600">
          {error === "underage"
            ? "Next Shindig is for adults aged 18 and over."
            : error === "lastAdmin"
              ? "You're the only administrator, so make someone else an administrator before deleting your account."
              : "Please check your details and try again."}
        </p>
      )}

      <label id="field-alias" className="block scroll-mt-4">
        <span className="text-sm font-medium">Display name</span>
        {flag("alias")}
        <input name="alias" defaultValue={user.alias ?? ""} required maxLength={40} className={`mt-1 w-full rounded border p-2 ${outline("alias")}`} />
      </label>

      <div id="field-birthYear" className="scroll-mt-4">
        <span className="text-sm font-medium">Year of birth</span>
        {flag("birthYear")}
        {user.birthYear ? (
          <p className="mt-1 text-sm">
            {user.birthYear} <span className="text-slate-500">(about {ageFromBirthYear(user.birthYear)})</span>
            <span className="block text-xs text-slate-500">
              Used only to show you events for your age. It isn&apos;t shown to other members.
            </span>
          </p>
        ) : (
          <div className="mt-1 space-y-2">
            <input
              name="birthYear"
              type="number"
              inputMode="numeric"
              min={thisYear - 110}
              max={thisYear - MIN_MEMBER_AGE}
              placeholder="For example, 1999"
              aria-label="Year of birth"
              className={`w-full rounded border p-2 ${outline("birthYear")}`}
            />
            <span className="block text-xs text-slate-500">
              Just the year. It can&apos;t be changed once saved, so please double-check it.
            </span>
          </div>
        )}
      </div>

      <fieldset className="space-y-2 rounded border p-3">
        <legend className="px-1 text-sm font-medium">What suits you</legend>
        <p className="text-xs text-slate-600">
          Tick anything you or your family would rather avoid. Events that include it are hidden from your search. This is private:
          it&apos;s never shown to other members or organizers.
        </p>
        {FEATURES.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="avoids" value={key} defaultChecked={avoidSet.has(key)} />
            <span>I&apos;d rather avoid events with {label.toLowerCase()}</span>
          </label>
        ))}
        <label className="mt-2 flex items-start gap-2 border-t pt-2 text-sm">
          <input type="checkbox" name="hideMaybes" defaultChecked={user.hideMaybes} className="mt-1" />
          <span>
            Also hide events where something I avoid <strong>might</strong> be present
            <span className="block text-xs text-slate-500">
              Organizers answer &quot;Maybe&quot; when it isn&apos;t planned but isn&apos;t prohibited, such as guests bringing their
              own drinks. Untick to see those events with a warning instead.
            </span>
          </span>
        </label>
      </fieldset>

      <label id="field-gender" className="block scroll-mt-4">
        <span className="text-sm font-medium">Gender</span>
        {flag("gender")}
        <select name="gender" defaultValue={user.gender ?? ""} className={`mt-1 w-full rounded border p-2 ${outline("gender")}`}>
          <option value="">Choose one</option>
          {GENDERS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="space-y-3 rounded border p-3">
        <legend className="px-1 text-sm font-medium">
          Home area <span className="font-normal text-slate-500">(optional)</span>
        </legend>
        <p className="text-xs text-slate-600">
          Just your town, never your street address. It&apos;s private and only used for your own results. Leave it blank if you&apos;d
          rather not say or you travel often.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm">City or town</span>
            <input
              name="city"
              defaultValue={user.city ?? ""}
              maxLength={60}
              pattern="[^0-9]*"
              title="A town name only, without numbers"
              className="mt-1 w-full rounded border p-2"
            />
          </label>
          <label className="block">
            <span className="text-sm">State</span>
            <select name="state" defaultValue={user.state ?? ""} className="mt-1 w-full rounded border p-2">
              <option value="">Select a state</option>
              {states.map((s) => (
                <option key={s.abbreviation} value={s.abbreviation}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm">
          Distance I&apos;m happy to travel
          <select name="homeRadius" defaultValue={String(user.homeRadius)} className="ml-2 rounded border p-1.5">
            {RADII_MI.map((r) => (
              <option key={r} value={r}>
                {r} miles
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-1">
          <span className="text-sm">How should search use it?</span>
          {NEAR_MODES.map(([value, label, help]) => (
            <label key={value} className="flex items-start gap-2 text-sm">
              <input type="radio" name="nearMode" value={value} defaultChecked={user.nearMode === value} className="mt-1" />
              <span>
                {label}
                <span className="block text-xs text-slate-500">{help}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3 rounded border p-3">
        <legend className="px-1 text-sm font-medium">If you organize events</legend>
        <label className="block">
          <span className="text-sm">Church or organization</span>
          <input name="organization" defaultValue={user.organization ?? ""} maxLength={80} className="mt-1 w-full rounded border p-2" />
          <span className="text-xs text-slate-500">Shown as &ldquo;Hosted by&rdquo; on your events.</span>
        </label>
        <label className="block">
          <span className="text-sm">About you or your organization</span>
          <textarea name="bio" defaultValue={user.bio ?? ""} maxLength={500} rows={3} className="mt-1 w-full rounded border p-2" />
        </label>
      </fieldset>

      <fieldset id="field-avatar" className={`scroll-mt-4 ${needs.has("avatar") ? "rounded border p-2 " + outline("avatar") : ""}`}>
        <legend className="text-sm font-medium">
          Avatar
          {flag("avatar")}
        </legend>
        <div className="mt-2 grid grid-cols-6 gap-2 sm:grid-cols-9">
          {AVATARS.map((a) => (
            <label key={a} className="cursor-pointer">
              <input type="radio" name="avatar" value={a} defaultChecked={user.avatar === a} className="peer sr-only" />
              <Image
                src={`/avatars/${a}.png`}
                alt={a}
                width={56}
                height={56}
                className="rounded-full border-2 border-transparent peer-checked:border-cyan-600 peer-focus-visible:ring-2"
              />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">What are you looking for in events?</legend>
        <p className="text-xs text-slate-500">We use these to rank events for you.</p>
        {groups.map(([kind, label]) => (
          <div key={kind}>
            <div className="mb-1 text-xs font-medium uppercase text-slate-500">{label}</div>
            <div className="flex flex-wrap gap-2">
              {allThemes
                .filter((t) => t.kind === kind)
                .map((t) => (
                  <label key={t.id} className="cursor-pointer">
                    <input type="checkbox" name="themes" value={t.slug} defaultChecked={mine.has(t.id)} className="peer sr-only" />
                    <span className="inline-block rounded-full border px-3 py-1 text-sm peer-checked:border-cyan-700 peer-checked:bg-cyan-700 peer-checked:text-white peer-focus-visible:ring-2">
                      {t.name}
                    </span>
                  </label>
                ))}
            </div>
          </div>
        ))}
      </fieldset>

      <fieldset className="space-y-2 rounded border p-3">
        <legend className="px-1 text-sm font-medium">Email</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="digestEnabled" defaultChecked={user.digestEnabled} className="mt-1" />
          <span>
            Send me a weekly digest of new events that match my themes
            <span className="block text-xs text-slate-500">Off unless you turn it on. Every email has an unsubscribe link.</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="emailReviews" defaultChecked={user.emailReviews} className="mt-1" />
          <span>
            Email me when my events are approved or need changes
            <span className="block text-xs text-slate-500">Only applies if you add events.</span>
          </span>
        </label>
        {user.role === "ADMIN" && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="emailAdminAlerts" defaultChecked={user.emailAdminAlerts} className="mt-1" />
            <span>Email me when an event is waiting for review</span>
          </label>
        )}
      </fieldset>

      <button className="rounded bg-cyan-700 px-5 py-2 text-white hover:bg-cyan-800">Save</button>
    </form>

    <form action={deleteAccount} className="space-y-2 rounded-xl border border-red-200 bg-white p-6">
      <h2 className="font-semibold text-red-800">Delete my account</h2>
      <p className="text-sm text-slate-600">
        Permanently removes your profile, comfort settings, saved events and the events you added. This can&apos;t be undone.
        See our <a href="/privacy" className="text-cyan-700 underline">privacy notice</a> for what we keep.
      </p>
      <ConfirmButton
        message="Delete your account and everything tied to it? This cannot be undone."
        className="rounded border border-red-600 px-4 py-2 text-sm text-red-700 hover:bg-red-50"
      >
        Delete my account
      </ConfirmButton>
    </form>
    </div>
  );
}
