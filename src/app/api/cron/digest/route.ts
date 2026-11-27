import { refuseUnlessScheduler } from "@/lib/cron-auth";
import { db } from "@/lib/db";
import { runDigests } from "@/lib/notify";

/**
 * Called by a scheduler (e.g. weekly). Protected by `Authorization: Bearer $CRON_SECRET`.
 * Disabled (503) until CRON_SECRET is set, so it can never be open by accident.
 */
async function handle(req: Request) {
  const refusal = refuseUnlessScheduler(req);
  if (refusal) return refusal;

  // Housekeeping: drop expired throttle counters
  await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 86_400_000) } } });
  return Response.json(await runDigests());
}

export { handle as GET, handle as POST };
