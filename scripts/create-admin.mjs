// Create (or promote) the first administrator on whatever database DATABASE_URL points at. Production has no seed users.
//   ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='long passphrase' npm run admin:create
// Also creates a first invitation link if none exists, so the admin can start inviting people.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim() || "Admin";
const password = process.env.ADMIN_PASSWORD;
if (!email || !email.includes("@") || !password) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (and optionally ADMIN_NAME).");
  process.exit(1);
}
if (password.length < 12) {
  console.error("Use a password of at least 12 characters for an administrator.");
  process.exit(1);
}

const db = new PrismaClient();
const passwordHash = await bcrypt.hash(password, 12);
const admin = await db.user.upsert({
  where: { email },
  update: { role: "ADMIN", status: "ACTIVE", passwordHash },
  create: { email, alias: name, role: "ADMIN", status: "ACTIVE", passwordHash },
});
if ((await db.invite.count({ where: { ownerId: admin.id } })) === 0) {
  await db.invite.create({ data: { name: "First invitation", ownerId: admin.id } });
}
console.log(`Administrator ready: ${email}. Sign in, then create invitation links from the Invite page.`);
await db.$disconnect();
