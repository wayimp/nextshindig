// Reference data the app needs in every environment (production included): the theme list members and events pick from.
// Safe to re-run. `npm run db:themes` applies it to whatever DATABASE_URL points at.
import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";

// An app for young Protestant singles: Protestant traditions only; interests are things to do together.
export const THEMES = [
  ["DENOMINATION", "baptist", "Baptist"],
  ["DENOMINATION", "methodist", "Methodist"],
  ["DENOMINATION", "lutheran", "Lutheran"],
  ["DENOMINATION", "presbyterian", "Presbyterian"],
  ["DENOMINATION", "anglican", "Anglican / Episcopal"],
  ["DENOMINATION", "pentecostal", "Pentecostal"],
  ["DENOMINATION", "assemblies-of-god", "Assemblies of God"],
  ["DENOMINATION", "reformed", "Reformed"],
  ["DENOMINATION", "church-of-christ", "Church of Christ"],
  ["DENOMINATION", "adventist", "Seventh-day Adventist"],
  ["DENOMINATION", "evangelical-free", "Evangelical Free"],
  ["DENOMINATION", "nazarene", "Church of the Nazarene"],
  ["DENOMINATION", "mennonite", "Mennonite / Anabaptist"],
  ["DENOMINATION", "non-denominational", "Non-denominational"],
  ["ORGANIZATION", "cru", "Cru"],
  ["ORGANIZATION", "intervarsity", "InterVarsity"],
  ["ORGANIZATION", "navigators", "The Navigators"],
  ["ORGANIZATION", "chi-alpha", "Chi Alpha"],
  ["ORGANIZATION", "fca", "Fellowship of Christian Athletes"],
  ["ORGANIZATION", "samaritans-purse", "Samaritan's Purse"],
  ["TOPIC", "worship", "Worship"],
  ["TOPIC", "bible-study", "Bible study"],
  ["TOPIC", "prayer", "Prayer"],
  ["TOPIC", "missions", "Missions"],
  ["TOPIC", "service", "Service"],
  ["TOPIC", "outdoors", "Outdoors"],
  ["TOPIC", "sports", "Sports"],
  ["TOPIC", "games", "Games"],
  ["TOPIC", "music", "Music"],
  ["TOPIC", "arts", "Arts"],
  ["TOPIC", "food-coffee", "Food & coffee"],
  ["TOPIC", "travel", "Travel"],
  ["TOPIC", "career", "Career & calling"],
];
// Themes from earlier versions of the app that no longer fit
export const OBSOLETE = [
  "catholic", "orthodox", "young-life", "knights-of-columbus",
  "youth", "young-adults", "families", "mens", "womens", "marriage", "seniors",
];

export async function syncThemes(db) {
  await db.theme.deleteMany({ where: { slug: { in: OBSOLETE } } });
  for (const [kind, slug, name] of THEMES) {
    await db.theme.upsert({ where: { slug }, update: { name, kind, status: "APPROVED" }, create: { slug, name, kind } });
  }
  return db.theme.count();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = new PrismaClient();
  console.log(`Themes in place: ${await syncThemes(db)}`);
  await db.$disconnect();
}
