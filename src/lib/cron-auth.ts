import { timingSafeEqual } from "node:crypto";

/**
 * Scheduled jobs are protected by `Authorization: Bearer $CRON_SECRET`. They're disabled (503) until CRON_SECRET is
 * set, so they can never be open by accident. Returns the refusal to send, or null if the caller is allowed.
 */
export function refuseUnlessScheduler(req: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "Scheduled jobs are disabled (CRON_SECRET not set)" }, { status: 503 });

  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
