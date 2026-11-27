// A real Postgres for local development, with nothing to install and no Docker: the `embedded-postgres` package ships
// genuine Postgres binaries. Data is kept in ./.pgdata. Leave this running in its own terminal.
//   npm run db:dev
// then use  postgresql://postgres:postgres@localhost:5433/shindig  for DATABASE_URL and DIRECT_URL.
import fs from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

const port = Number(process.env.DEV_DB_PORT ?? 5433);
const dataDir = "./.pgdata";
const fresh = !fs.existsSync(`${dataDir}/PG_VERSION`);

const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: "postgres", password: "postgres", port, persistent: true });
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("shindig");
console.log(`Local Postgres listening on localhost:${port} (database "shindig"). Press Ctrl+C to stop.`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
