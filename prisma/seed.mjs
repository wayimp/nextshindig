// Dev seed: admin + member accounts, themes, and clearly-labelled SAMPLE events. Safe to re-run.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DateTime } from "luxon";
import tzLookup from "@photostructure/tz-lookup";
import { syncThemes } from "./themes.mjs";

const db = new PrismaClient();


const hash = await bcrypt.hash("changeme123", 12);

const thisYear = new Date().getFullYear();
const admin = await db.user.upsert({
  where: { email: "admin@shindig.local" },
  update: { role: "ADMIN", birthYear: thisYear - 30 },
  create: { email: "admin@shindig.local", alias: "Admin", role: "ADMIN", birthYear: thisYear - 30, passwordHash: hash },
});
await db.user.upsert({
  where: { email: "member@shindig.local" },
  update: { birthYear: thisYear - 26 },
  create: { email: "member@shindig.local", alias: "Pat Member", organization: "Grace Community Church", birthYear: thisYear - 26, passwordHash: hash },
});
if ((await db.invite.count()) === 0) await db.invite.create({ data: { name: "Bootstrap", ownerId: admin.id } });

await syncThemes(db);

// Replace earlier sample events (they were written for a different audience); never touch real ones
const removed = await db.event.deleteMany({ where: { description: { startsWith: "Sample event" } } });

const day = (offset, hour, zone, len = 2) => {
  const s = DateTime.now().setZone(zone).plus({ days: offset }).set({ hour, minute: 0, second: 0, millisecond: 0 });
  return [s.toJSDate(), s.plus({ hours: len }).toJSDate()];
};

// [title, days from today, hour, venue, city, state, lat, lng, format, minAge, maxAge, themes, description, features]
// features: what the event includes, from ALCOHOL | DANCING | MOVIES (omitted = none of them)
const SAMPLES = [
  ["Singles Coffee & Conversation", 3, 10, "Cultivate Coffee House", "Dallas", "TX", 32.7767, -96.797, "MIXER", 21, 35, ["non-denominational", "food-coffee"], "Come as you are. Relaxed table conversation over coffee, with a few icebreakers for anyone who wants them."],
  ["Young Adults Game Night", 5, 19, "First Baptist Church fellowship hall", "Austin", "TX", 30.2672, -97.7431, "GAME_NIGHT", 18, 30, ["baptist", "games", "food-coffee"], "Board games, card games and snacks. Bring a friend or come on your own; we'll mix up the tables."],
  ["Saturday Hike & Brunch", 6, 8, "Chautauqua trailhead", "Boulder", "CO", 39.9989, -105.2826, "OUTDOORS", 22, 35, ["non-denominational", "outdoors", "food-coffee"], "An easy 4-mile group hike followed by brunch. Good for beginners; we stay together."],
  ["Sunday Dinner Table", 8, 17, "Wesley UMC fellowship hall", "Atlanta", "GA", 33.749, -84.388, "MEAL", 22, 35, ["methodist", "food-coffee"], "A home-cooked family-style dinner at long tables, with seating that rotates between courses."],
  ["Serve Together: Food Bank Saturday", 10, 9, "Houston Food Bank", "Houston", "TX", 29.7604, -95.3698, "SERVICE", 18, 35, ["baptist", "service", "missions"], "Sort and pack food for neighbors, then lunch together. A good way to meet people while doing something useful."],
  ["Young Adults Small Group Kickoff", 12, 19, "Lakeside Presbyterian", "Charlotte", "NC", 35.2271, -80.8431, "SMALL_GROUP", 23, 35, ["presbyterian", "bible-study", "food-coffee"], "Meet the group, share dessert, and decide together what we'd like to study this season."],
  ["Worship Night & Dessert", 14, 19, "Trinity Lutheran", "Minneapolis", "MN", 44.9778, -93.265, "WORSHIP_SOCIAL", 18, 35, ["lutheran", "worship", "food-coffee"], "An hour of acoustic worship, then dessert and conversation in the commons."],
  ["Co-ed Sand Volleyball Social", 16, 18, "Lake Eola courts", "Orlando", "FL", 28.5383, -81.3792, "SPORTS", 21, 35, ["non-denominational", "sports"], "Casual, rotating teams, all skill levels. Bring water and sunscreen."],
  ["Board Games & Pizza", 18, 19, "Covenant Seminary commons", "St. Louis", "MO", 38.627, -90.1994, "GAME_NIGHT", 21, 35, ["reformed", "games", "food-coffee"], "Pizza provided. We have a big game library, or bring your favorite."],
  ["Winter Ski Weekend", 21, 7, "Winter Park Resort", "Denver", "CO", 39.7392, -104.9903, "TRIP", 22, 35, ["assemblies-of-god", "outdoors", "travel"], "A group ski weekend in shared cabins (separate by gender). Sign up in advance; beginners welcome."],
  ["Open Mic & Dessert Night", 23, 19, "St. Paul's parish hall", "Seattle", "WA", 47.6062, -122.3321, "MIXER", 21, 35, ["anglican", "music", "arts", "food-coffee"], "Sing, read, or just listen. Sign up at the door or come to enjoy the evening."],
  ["Campus Alumni Fellowship Mixer", 25, 18, "The Row event space", "Nashville", "TN", 36.1627, -86.7816, "MIXER", 22, 32, ["cru", "intervarsity", "career"], "A relaxed meet-up for recent graduates and young professionals from campus ministries."],
  ["Sunset Kickball in the Park", 27, 18, "Encanto Park", "Phoenix", "AZ", 33.4484, -112.074, "SPORTS", 21, 35, ["evangelical-free", "sports", "food-coffee"], "Kickball followed by a potluck dinner on the lawn. Everyone plays, nobody keeps score."],
  ["Swing Dance Social", 4, 19, "Heritage Hall", "Dallas", "TX", 32.7831, -96.8067, "MIXER", 21, 35, ["non-denominational", "music", "arts"], "Beginner lesson at the start, then open dancing. No partner needed; we rotate.", ["DANCING"]],
  ["Movie Night & Discussion", 9, 19, "Grace Community fellowship hall", "Austin", "TX", 30.2711, -97.7437, "MIXER", 21, 35, ["baptist", "arts", "food-coffee"], "A film followed by relaxed conversation over popcorn and dessert.", ["MOVIES"]],
  ["Brewery Trivia Night", 11, 19, "Lakeside Taproom", "Nashville", "TN", 36.1659, -86.7844, "GAME_NIGHT", 21, 35, ["presbyterian", "games"], "Team trivia at a local taproom. Drinks are available to buy, and plenty of non-alcoholic options too.", ["ALCOHOL"]],
  ["Lake Day & Cookout", 13, 12, "Lake Travis park", "Austin", "TX", 30.3855, -97.8838, "OUTDOORS", 21, 35, ["non-denominational", "outdoors", "food-coffee"], "Swimming, paddleboards and a cookout on the shore. Bring a towel and something to share.", ["SWIMWEAR"]],
  ["Career & Calling Night", 30, 19, "Covenant Church lounge", "Chicago", "IL", 41.8781, -87.6298, "SMALL_GROUP", 24, 35, ["church-of-christ", "career", "bible-study"], "Short talks from three young professionals on work and faith, followed by small-group conversation."],
];

for (const [title, off, hour, venue, city, state, lat, lng, format, minAge, maxAge, slugs, text, features = []] of SAMPLES) {
  const timezone = tzLookup(lat, lng);
  const [start, end] = day(off, hour, timezone);
  await db.event.create({
    data: {
      title, start, end, timezone, venue, city, state, lat, lng, format, minAge, maxAge, features: JSON.stringify(features),
      ownerId: admin.id, status: "APPROVED", approvedAt: new Date(),
      description: `Sample event (fictional). ${text}`,
      themes: { connect: slugs.map((slug) => ({ slug })) },
    },
  });
}
console.log(
  `Seeded: ${await db.theme.count()} themes; replaced ${removed.count} old sample events with ${SAMPLES.length} new ones; ${await db.event.count()} events total`,
);
await db.$disconnect();
