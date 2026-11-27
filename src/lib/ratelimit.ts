import { headers } from "next/headers";
import { db } from "@/lib/db";

/**
 * Count one attempt against `key` and say whether it's still allowed. One atomic statement, so concurrent
 * requests can't slip past the limit. The window starts at the first attempt and then resets.
 */
export async function hit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, (now() at time zone 'utc') + ${windowSec}::int * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" < (now() at time zone 'utc') THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" < (now() at time zone 'utc')
                       THEN (now() at time zone 'utc') + ${windowSec}::int * interval '1 second'
                       ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  return Number(rows[0]?.count ?? 1) <= limit;
}

/** Forget a key (e.g. after a successful sign-in). */
export const clear = (key: string) => db.rateLimit.deleteMany({ where: { key } }).catch(() => undefined);

/** The caller's IP as reported by the hosting platform's proxy (Vercel sets x-forwarded-for). */
export function clientIp(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
export const requestIp = async () => clientIp(await headers());

const LOGIN_WINDOW_SEC = 15 * 60;

/** Sign-in throttle: a handful of tries per email, and a looser cap per network address. False = blocked. */
export async function loginAllowed(email: string, ip: string): Promise<boolean> {
  const [byEmail, byIp] = await Promise.all([
    hit(`login:email:${email.toLowerCase()}`, 8, LOGIN_WINDOW_SEC),
    hit(`login:ip:${ip}`, 40, LOGIN_WINDOW_SEC),
  ]);
  return byEmail && byIp;
}
export const loginSucceeded = (email: string) => clear(`login:email:${email.toLowerCase()}`);

/** Sign-up throttle per address, so invitation links can't be used to flood the approval queue. */
export const signupAllowed = (ip: string) => hit(`signup:ip:${ip}`, 10, 60 * 60);
