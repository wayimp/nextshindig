# Next Shindig

An invitation-only site where young Protestant Christian singles find relaxed social events: searchable by map, calendar and theme, matched to each member's age and comfort settings.

Built with Next.js (App Router), Prisma + Postgres, Auth.js, MapLibre.

- **Deploying:** see [DEPLOY.md](DEPLOY.md) (Vercel + Postgres), including the launch checklist.
- **Environment variables:** see [.env.example](.env.example).
- **Local development:** `npm run db:dev` (embedded Postgres), `npm run db:migrate`, `npm run db:seed`, `npm run dev`. Sample logins after seeding: `admin@shindig.local` and `member@shindig.local`, password `changeme123`.
