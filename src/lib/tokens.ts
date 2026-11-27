import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed, stateless tokens for links in emails (e.g. unsubscribe).
 * A token proves the link was issued by us for that user and purpose; it can't be forged
 * or reused for a different user or purpose.
 */
function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
}

export function signToken(purpose: string, userId: string): string {
  return createHmac("sha256", secret()).update(`${purpose}:${userId}`).digest("base64url");
}

export function verifyToken(purpose: string, userId: string, token: string): boolean {
  const expected = Buffer.from(signToken(purpose, userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
