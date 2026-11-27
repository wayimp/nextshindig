import Link from "next/link";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/tokens";
import { unsubscribeDigest } from "@/lib/unsubscribe";

async function confirm(userId: string, token: string) {
  "use server";
  const ok = await unsubscribeDigest(userId, token);
  redirect(ok ? "/unsubscribe?done=1" : "/unsubscribe");
}

/**
 * Public page (no sign-in needed). Opening the link only shows a confirm button; the change is made by
 * the button, so mail scanners that pre-fetch links can't unsubscribe anyone by accident.
 */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ u?: string; t?: string; done?: string }>;
}) {
  const { u = "", t = "", done } = await searchParams;
  const valid = !!u && !!t && verifyToken("digest", u, t);

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
      <div className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-semibold">Weekly digest</h1>
        {done ? (
          <>
            <p className="text-sm text-green-800">You&apos;re unsubscribed. You won&apos;t get the weekly digest any more.</p>
            <Link href="/profile" className="text-sm text-cyan-700 hover:underline">
              Manage email preferences
            </Link>
          </>
        ) : valid ? (
          <form action={confirm.bind(null, u, t)} className="space-y-3">
            <p className="text-sm text-slate-700">Stop sending me the weekly digest of new events?</p>
            <button className="rounded bg-cyan-700 px-4 py-2 text-white hover:bg-cyan-800">Unsubscribe</button>
          </form>
        ) : (
          <p className="text-sm text-red-700">
            This unsubscribe link isn&apos;t valid. You can change your email settings from your{" "}
            <Link href="/profile" className="underline">
              profile
            </Link>
            .
          </p>
        )}
      </div>
    </main>
  );
}
