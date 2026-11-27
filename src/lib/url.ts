/**
 * Returns the URL only if it is plain http(s). Anything else (javascript:, data:, …) becomes null,
 * so user-supplied links are safe to put in an href.
 */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}
