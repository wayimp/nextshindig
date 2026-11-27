import { auth } from "@/auth";
import { db } from "@/lib/db";
import EventExplorer from "@/components/EventExplorer";
import { ageFromBirthYear, parseFeatures } from "@/lib/singles";
import { parseFilters, visibleMonth } from "@/lib/search-params";
import { RESULT_CAP, searchEvents } from "@/lib/search";
import { homeAreaOf } from "@/lib/home-area";

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await auth();
  const filters = parseFilters(await searchParams);
  const me = await db.user.findUniqueOrThrow({
    where: { id: session!.user.id },
    include: { themes: { select: { slug: true } }, savedEvents: { select: { id: true } } },
  });
  const age = me.birthYear ? ageFromBirthYear(me.birthYear) : null;
  const avoids = parseFeatures(me.avoids);
  // While searching around some other place, home doesn't rank or filter anything
  const home = filters.near ? null : homeAreaOf(me);

  // Filtering happens in the database; the browser only receives what matches
  const [themes, result] = await Promise.all([
    db.theme.findMany({ where: { status: "APPROVED" }, orderBy: { name: "asc" } }),
    searchEvents(filters, { id: me.id, age, avoids, hideMaybes: me.hideMaybes, home, defaultFit: age != null, defaultStd: avoids.length > 0 }),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Find a social event</h1>
        <p className="text-sm text-slate-600">Relaxed events where young Protestant Christian singles can meet each other.</p>
        {(me.themes.length === 0 || !me.birthYear) && (
          <p className="mt-1 text-sm text-amber-800">
            {!me.birthYear ? "Add your year of birth" : "Pick your interests"} in your{" "}
            <a href="/profile" className="underline">
              profile
            </a>{" "}
            to see events {me.birthYear ? "ranked for you" : "that fit your age"}.
          </p>
        )}
      </div>
      <EventExplorer
        events={result.events}
        total={result.total}
        cap={RESULT_CAP}
        monthDays={result.monthDays}
        month={visibleMonth(filters)}
        filters={filters}
        savedIds={me.savedEvents.map((s) => s.id)}
        themes={themes.map(({ slug, name, kind }) => ({ slug, name, kind }))}
        viewer={{ themeSlugs: me.themes.map((t) => t.slug), state: me.nearMode === "OFF" || filters.near ? null : me.state, home, age, avoids, hideMaybes: me.hideMaybes }}
      />
    </div>
  );
}
