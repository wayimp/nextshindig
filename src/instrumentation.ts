/** Runs once when the server starts. Refuses to boot a production server that is missing something it can't run safely without. */
export function register() {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") return;

  const problems: string[] = [];
  const need = (name: string) => {
    if (!process.env[name]) problems.push(`${name} is not set`);
  };
  need("DATABASE_URL");
  need("AUTH_SECRET");
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length < 32) problems.push("AUTH_SECRET is too short (use at least 32 random characters)");
  if (!process.env.APP_URL && !process.env.VERCEL_PROJECT_PRODUCTION_URL) problems.push("APP_URL is not set (links in emails would point at localhost)");
  if (/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) problems.push("DATABASE_URL points at a local database");

  if (problems.length) {
    const message = `Next Shindig can't run safely:\n - ${problems.join("\n - ")}`;
    // Refuse to start when deployed on Vercel; locally (e.g. `next start` against a dev database) just warn
    if (process.env.VERCEL) throw new Error(message);
    console.warn(`[config] ${message}`);
  }

  // Things that work without but you'll want to know about
  const notes: string[] = [];
  if (!process.env.SMTP_URL) notes.push("SMTP_URL not set: emails are only logged, never sent");
  if (!process.env.MAIL_POSTAL_ADDRESS) notes.push("MAIL_POSTAL_ADDRESS not set: the weekly digest should carry a postal address");
  if (!process.env.CRON_SECRET) notes.push("CRON_SECRET not set: the weekly digest and file cleanup jobs are disabled");
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
    notes.push(
      process.env.VERCEL
        ? "No Vercel Blob store connected: file uploads will fail"
        : "No Vercel Blob store configured: uploads are kept in ./.uploads",
    );
  }
  if (!process.env.NEXT_PUBLIC_TILE_URL) notes.push("NEXT_PUBLIC_TILE_URL not set: using OpenStreetMap's public tiles (not for production traffic)");
  if (!process.env.GEOCODER_URL) notes.push("GEOCODER_URL not set: using public Nominatim (not for production traffic)");
  for (const n of notes) console.warn(`[config] ${n}`);
}
