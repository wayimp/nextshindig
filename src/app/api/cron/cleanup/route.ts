import { refuseUnlessScheduler } from "@/lib/cron-auth";
import { purgeDeletedFiles } from "@/lib/file-lifecycle";

/** Daily: delete stored files that are no longer used, including any whose earlier deletion failed. */
async function handle(req: Request) {
  const refusal = refuseUnlessScheduler(req);
  if (refusal) return refusal;
  return Response.json(await purgeDeletedFiles(500));
}

export { handle as GET, handle as POST };
