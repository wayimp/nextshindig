import { db } from "@/lib/db";
import { verifyToken } from "@/lib/tokens";

/** Turn off a member's weekly digest if the signed token is valid. Returns whether it was valid. */
export async function unsubscribeDigest(userId: string, token: string): Promise<boolean> {
  if (!userId || !token || !verifyToken("digest", userId, token)) return false;
  await db.user.updateMany({ where: { id: userId }, data: { digestEnabled: false } });
  return true;
}
