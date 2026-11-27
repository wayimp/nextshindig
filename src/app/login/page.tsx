import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { db } from "@/lib/db";
import { loginAllowed, requestIp } from "@/lib/ratelimit";

async function login(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").toLowerCase();
  const password = String(formData.get("password") ?? "");

  // Say why sign-in is refused, but only to someone who knows the password (so this reveals nothing to others).
  // Normal sign-ins are throttled inside the auth check itself, so only this side path needs its own throttle.
  const user = await db.user.findUnique({ where: { email }, select: { status: true, passwordHash: true } });
  if (user && user.status !== "ACTIVE") {
    if (!(await loginAllowed(email, await requestIp()))) redirect("/login?error=limited");
    if (await bcrypt.compare(password, user.passwordHash)) {
      redirect(`/login?error=${user.status === "PENDING" ? "pending" : user.status === "SUSPENDED" ? "suspended" : "declined"}`);
    }
  }

  try {
    await signIn("credentials", { email, password, redirectTo: "/home" });
  } catch (e) {
    if (e instanceof AuthError) redirect("/login?error=1");
    throw e;
  }
}

const MESSAGES: Record<string, string> = {
  "1": "Invalid email or password.",
  pending: "Your request is still waiting for approval from the member who invited you. You'll be able to sign in once they approve it.",
  declined: "Your request to join was not approved.",
  suspended: "Your account has been suspended. Please contact the member who invited you or an administrator.",
  limited: "Too many attempts. Please wait about 15 minutes and try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; joined?: string }> }) {
  const { error, joined } = await searchParams;
  return (
    <main className="auth-background min-h-screen grid place-items-center p-4">
      <form action={login} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-semibold">Sign in to Next Shindig</h1>
        <p className="text-sm text-slate-600">Relaxed social events for young Protestant Christian singles.</p>
        {joined && (
          <p className="rounded bg-cyan-50 p-2 text-sm text-cyan-900">
            Thanks for signing up. The member who invited you needs to approve your request before you can sign in.
          </p>
        )}
        {error && <p className="text-sm text-red-600">{MESSAGES[error] ?? MESSAGES["1"]}</p>}
        <input name="email" type="email" required placeholder="Email" className="w-full rounded border p-2" />
        <input name="password" type="password" required minLength={8} placeholder="Password" className="w-full rounded border p-2" />
        <button className="w-full rounded bg-cyan-700 p-2 text-white hover:bg-cyan-800">Sign in</button>
        <p className="text-xs text-slate-500">Next Shindig is invite-only. Ask a member for an invitation link.{" "}
          <a href="/privacy" className="underline">
            Privacy
          </a>
        </p>
      </form>
    </main>
  );
}
