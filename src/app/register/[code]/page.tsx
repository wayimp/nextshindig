import bcrypt from "bcryptjs";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { notifyJoinRequest } from "@/lib/notify";
import { requestIp, signupAllowed } from "@/lib/ratelimit";
import { z } from "zod";
import { db } from "@/lib/db";
import { MIN_MEMBER_AGE, parseBirthYear } from "@/lib/singles";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  alias: z.string().min(1).max(40),
  birthYear: z.string(),
});

async function register(code: string, formData: FormData) {
  "use server";
  const invite = await db.invite.findUnique({ where: { code }, include: { owner: { select: { status: true } } } });
  // A link stops working when its owner is suspended
  if (!invite?.active || invite.owner.status !== "ACTIVE") redirect(`/register/${code}?error=invite`);

  if (!(await signupAllowed(await requestIp()))) redirect(`/register/${code}?error=limited`);

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`/register/${code}?error=invalid`);

  // Adults only. Checked here on the server, whatever the browser form allowed. Members are also vouched for
  // by the person who invited them.
  const dob = parseBirthYear(parsed.data.birthYear.trim());
  if (!dob.ok) redirect(`/register/${code}?error=${dob.reason === "underage" ? "underage" : "dob"}`);

  const email = parsed.data.email.toLowerCase();
  if (await db.user.findUnique({ where: { email } })) redirect(`/register/${code}?error=exists`);

  const created = await db.user.create({
    data: {
      email,
      alias: parsed.data.alias,
      birthYear: dob.year,
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      invitedById: invite.ownerId,
      status: "PENDING", // the member who shared the link must approve them before they can sign in
    },
  });
  after(() => notifyJoinRequest(created.id));
  redirect("/login?joined=1");
}

const messages: Record<string, string> = {
  invite: "This invitation is no longer active.",
  invalid: "Please check your details (password needs 8+ characters).",
  limited: "Too many sign-up attempts from your network. Please try again in an hour.",
  exists: "An account with that email already exists.",
  underage: "Next Shindig is for adults aged 18 and over, so we can't create an account for you.",
  dob: "Please enter a valid four-digit birth year.",
};

export default async function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { code } = await params;
  const { error } = await searchParams;
  // This page is public, so load only the inviter's display name
  const invite = await db.invite.findUnique({ where: { code }, include: { owner: { select: { alias: true } } } });
  if (!invite) notFound();
  const thisYear = new Date().getFullYear();

  return (
    <main className="auth-background min-h-screen grid place-items-center p-4">
      <form action={register.bind(null, code)} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-semibold">Join Next Shindig</h1>
        <p className="text-sm text-slate-600">Relaxed social events for young Protestant Christian singles.</p>
        <p className="text-sm text-slate-500">
          Invited by {invite.owner.alias ?? "a member"}, who will need to approve your request before you can sign in.
        </p>
        {error && <p className="text-sm text-red-600">{messages[error] ?? "Something went wrong."}</p>}
        <input name="alias" required placeholder="Display name" className="w-full rounded border p-2" />
        <input name="email" type="email" required placeholder="Email" className="w-full rounded border p-2" />
        <input name="password" type="password" required minLength={8} placeholder="Password" className="w-full rounded border p-2" />
        <label className="block">
          <span className="text-sm font-medium">Year of birth</span>
          <input
            name="birthYear"
            type="number"
            required
            inputMode="numeric"
            min={thisYear - 110}
            max={thisYear - MIN_MEMBER_AGE}
            placeholder="For example, 1999"
            className="mt-1 w-full rounded border p-2"
          />
          <span className="text-xs text-slate-500">
            Just the year, never your full birth date. We use it only to show you events for your age. It isn&apos;t shown to other members.
          </span>
        </label>
        <button className="w-full rounded bg-cyan-700 p-2 text-white hover:bg-cyan-800">Create account</button>
        <p className="text-xs text-slate-500">
          By joining you agree to how we handle your information, described in our{" "}
          <a href="/privacy" className="underline">
            privacy notice
          </a>
          .
        </p>
      </form>
    </main>
  );
}
