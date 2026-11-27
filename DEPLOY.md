# Deploying Next Shindig (Vercel + Postgres)

Next Shindig is a Next.js app with a Postgres database. These steps take it from this folder to a running, invitation-only site.

## 1. One-time accounts

| What | Why | Notes |
| --- | --- | --- |
| **Vercel** project | Hosting and the weekly cron | Import this folder (push it to a Git repo first). |
| **Postgres** database | Everything the app stores | Neon, Supabase, or Vercel's Postgres marketplace. Keep both the *pooled* and the *direct* connection strings. |
| **Vercel Blob** store, set to **private** | Uploaded event photos and PDFs | Create it from the project's Storage tab and connect it to the project. |
| **Email (SMTP)** | Approval, review and digest emails | Postmark, Resend, SES, etc. Verify your sending domain (SPF/DKIM). |
| **Map tiles** | The map | MapTiler or similar. OpenStreetMap's public tiles are not allowed for production traffic. |
| **Geocoder** | "Near me" search and calendar import | A Nominatim-compatible service (self-hosted, or e.g. LocationIQ). Public Nominatim is not allowed for production traffic. |

## 2. Environment variables

Set these in Vercel (Project, Settings, Environment Variables). `.env.example` lists every one with comments.

**Required**

- `DATABASE_URL` pooled connection string
- `DIRECT_URL` direct connection string (used only to run migrations)
- `AUTH_SECRET` 32+ random characters (`openssl rand -base64 32`); never reuse the development value
- `APP_URL` the public address: `https://nextshindig.com`

**Needed for the features to work properly**

- `SMTP_URL`, `MAIL_FROM` without these, emails are only logged to the admin outbox and never delivered, so inviters would not be told when someone is waiting for approval
- `MAIL_POSTAL_ADDRESS` a real postal address, added to every email (CAN-SPAM requires it on the digest)
- `CRON_SECRET` 32+ random characters; Vercel sends it automatically to the weekly digest job
- `NEXT_PUBLIC_TILE_URL`, `NEXT_PUBLIC_TILE_ATTRIBUTION` your tile provider's URL (use a key restricted to your domain, since it is visible in the browser)
- `GEOCODER_URL`, `GEOCODER_API_KEY`
- `BLOB_READ_WRITE_TOKEN` set for you when you connect the Blob store (a `BLOB_STORE_ID` connection works too). Without it, uploads fail on Vercel. Create the store with **private** access: it can't be changed later, and the app only uploads private files. From a linked project folder: `vercel blob create-store next-shindig-uploads --access private --yes`. Use a separate store for preview deployments if they have their own database, so one environment's cleanup never works against another's files.

On Vercel the server **refuses to start** if the required variables are missing or look wrong, and logs a warning for the optional ones.

## Domain: nextshindig.com

1. In the Vercel project, open **Settings, Domains**, add `nextshindig.com` (and `www.nextshindig.com`, redirecting to it), then add the DNS records Vercel shows at your domain registrar.
2. Set `APP_URL=https://nextshindig.com`, so links in emails use the domain.
3. To send email from the domain, add the SPF, DKIM and DMARC records your email provider gives you, and set `MAIL_FROM="Next Shindig <no-reply@nextshindig.com>"`. This only sends; set up mail receiving separately if you want an address people can write to.
4. Restrict your map tile key to `nextshindig.com`.

## 3. First deploy

1. Deploy. The build runs `npm run vercel-build`, which generates the Prisma client, **applies database migrations**, then builds.
2. Load the reference data (themes) and create your administrator. From your computer, with `DATABASE_URL` and `DIRECT_URL` pointing at the production database:

   ```powershell
   npm run db:themes
   $env:ADMIN_EMAIL="you@example.org"; $env:ADMIN_NAME="Your Name"; $env:ADMIN_PASSWORD="a long passphrase"; npm run admin:create
   ```

   Do **not** run `db:seed` in production: it creates sample accounts with a known password and fictional events.
3. Sign in, open **Invite**, and create the first invitation links.

## 4. Check it works

- `https://nextshindig.com/api/health` returns `{"ok":true}`.
- Upload a photo to an event, approve it, and confirm it displays. Then delete the event and confirm the file disappears from the store in the Vercel dashboard.
- Create an invitation link, open it in a private window, sign up, and confirm the inviter gets an email and can approve you.
- Add an event as a member, then approve it as admin; confirm it appears in search.
- Trigger the digest once by hand (replace the values):

  ```powershell
  curl.exe -H "Authorization: Bearer YOUR_CRON_SECRET" https://nextshindig.com/api/cron/digest
  ```

- Visit `/robots.txt` (everything disallowed) and check response headers at securityheaders.com.

## 5. Running it

- **Weekly digest**: `vercel.json` schedules it for Mondays 14:00 UTC.
- **File cleanup**: a daily job (`/api/cron/cleanup`) retries any file deletion that failed. Deletions normally happen immediately. Rows in the `FileDeletion` table with many `attempts` mean storage is failing.
- **Backups**: turn on your database provider's point-in-time recovery or daily backups. The database holds everything.
- **Migrations**: change `prisma/schema.prisma`, then create a migration against a local database (`npx prisma migrate dev --name what_changed`) and commit it. Deploys apply it automatically.
- **Uptime**: point a monitor at `/api/health`.

## Local development

Without installing anything, use the bundled local Postgres (real Postgres binaries, no Docker):

```powershell
npm run db:dev        # leave running in its own terminal (data kept in .pgdata)
npm run db:migrate
npm run db:seed       # dev-only sample accounts and events (password: changeme123)
npm run dev
```


## Before inviting real people

- [ ] Replace the placeholder contact line in `src/app/privacy/page.tsx` and have a lawyer read the notice. It describes sensitive data (birth year and religious comfort settings).
- [ ] Set `MAIL_POSTAL_ADDRESS`.
- [ ] Use paid or self-hosted map tiles and geocoder (see step 1).
- [ ] Confirm email really delivers (step 4) and lands in the inbox, not spam.
- [ ] Decide your moderation policy for the new member controls (Admin, Members): inviters can suspend people they invited, administrators can suspend, reinstate, remove, and grant or remove the admin role. Suspended and removed members are not notified by email.
- [ ] Add a Content-Security-Policy (deliberately left out; the map's web workers and Next's inline scripts need it designed and tested).

## Known limits

- Event uploads (one photo or PDF up to 4 MB, and one small thumbnail, per event) are in Vercel Blob, **which database backups don't include**. Restoring an older database can leave records whose files have since been deleted; those show as missing.
- Uploaded PDFs are not virus-scanned. They're only offered as downloads, after an administrator approves them.
- The geocoder's one-request-per-second politeness limit is tracked per server instance. Fine for a small community; use a provider with a proper quota if usage grows.
- Search is plain substring matching with a 300-result cap per search.
- The calendar importer fetches links from the server; it refuses private addresses, but treat it as a feature for trusted members.
