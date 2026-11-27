"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { matchEvent, type EventView, type ThemeView, type Viewer } from "@/lib/events";
import { formatInZone } from "@/lib/time";
import Link from "next/link";
import { distanceMi, type Origin } from "@/lib/geo";
import { ageRangeLabel, clashes, featureBadge, maybeBadge, FORMATS, formatLabel } from "@/lib/singles";
import { filtersToQuery, type Filters, type Sort } from "@/lib/search-params";
import MonthCalendar from "./MonthCalendar";
import SaveButton from "./SaveButton";
import NearFilter from "./NearFilter";
import EventMap, { type Bounds } from "./EventMap";

type Props = {
  /** Already filtered by the database (text, themes, type, age, standards, saved, radius, day) */
  events: EventView[];
  total: number;
  cap: number;
  monthDays: { k: string; lat: number | null; lng: number | null }[];
  /** Month shown in the calendar, YYYY-MM */
  month: string;
  filters: Filters;
  themes: ThemeView[];
  viewer: Viewer;
  savedIds: string[];
};

const KINDS = [
  ["DENOMINATION", "Denominations"],
  ["ORGANIZATION", "Organizations"],
  ["TOPIC", "Interests"],
] as const;

export default function EventExplorer({ events, total, cap, monthDays, month, filters, themes, viewer, savedIds }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  // Filters live in the address; changing one asks the server for fresh results
  const go = (patch: Partial<Filters>) =>
    startTransition(() => {
      const qs = filtersToQuery({ ...filters, ...patch });
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });

  const fitOnly = filters.fit ?? viewer.age != null;
  const standardsOnly = filters.std ?? viewer.avoids.length > 0;
  // Ranking by match is the default when there's something to match on: chosen themes or a home area
  const canMatch = viewer.themeSlugs.length > 0 || !!viewer.home;
  const defaultSort: Sort = canMatch ? "match" : "date";
  const homeOnly = !filters.near && !!viewer.home && (filters.home ?? viewer.home.filter);
  const sort: Sort = filters.sort ?? (filters.near ? "distance" : defaultSort);
  const origin = filters.near;
  const home = viewer.home;
  const picked = useMemo(() => new Set(filters.themes), [filters.themes]);
  const formats = useMemo(() => new Set(filters.formats), [filters.formats]);
  const day = filters.day;

  // Only the pieces that never need the server stay local
  const [saved, setSaved] = useState<Set<string>>(() => new Set(savedIds));
  const [inMapOnly, setInMapOnly] = useState(false);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map());

  // Typing is sent to the server after a short pause, not on every key
  const [q, setQ] = useState(filters.q);
  const sentQ = useRef(filters.q);
  // When the address changes the text from outside (e.g. "Clear all filters", or Back), show it in the box
  const [seenQ, setSeenQ] = useState(filters.q);
  if (filters.q !== seenQ) {
    setSeenQ(filters.q);
    setQ(filters.q);
  }
  useEffect(() => {
    sentQ.current = filters.q;
  }, [filters.q]);
  useEffect(() => {
    if (q.trim() === sentQ.current) return;
    const t = setTimeout(() => go({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const changeOrigin = (o: Origin | null) => {
    setInMapOnly(false); // the radius takes over from "only what's in the map view"
    // Nearest-first is the natural order once a place is chosen; drop it again when the place is cleared
    go({ near: o, sort: o ? "distance" : filters.sort === "distance" ? null : filters.sort });
  };

  const inBounds = (p: { lat: number | null; lng: number | null }) =>
    !inMapOnly || !bounds
      ? true
      : p.lat != null && p.lng != null && p.lng >= bounds[0] && p.lng <= bounds[2] && p.lat >= bounds[1] && p.lat <= bounds[3];

  const rows = useMemo(
    () =>
      events.map((ev) => ({
        ev,
        ...matchEvent(ev, viewer),
        clash: clashes(ev, viewer.avoids, viewer.hideMaybes),
        // miles from the chosen place; null when there's no place or the event has no map pin
        dist: (origin ?? home) && ev.lat != null && ev.lng != null ? distanceMi((origin ?? home)!, { lat: ev.lat, lng: ev.lng }) : null,
      })),
    [events, viewer, origin, home],
  );

  // Calendar numbers come from the server for the shown month; the map view can still narrow them
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of monthDays) if (inBounds(d)) c[d.k] = (c[d.k] ?? 0) + 1;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthDays, inMapOnly, bounds]);

  // Unsaving while "Saved only" is on removes the event straight away, without waiting for the server
  const visible = useMemo(() => rows.filter((r) => !filters.saved || saved.has(r.ev.id)), [rows, filters.saved, saved]);
  const mapEvents = useMemo(() => visible.map((r) => r.ev), [visible]);

  const list = useMemo(() => {
    const out = visible.filter(({ ev }) => inBounds(ev));
    return out.sort((a, b) => {
      if (sort === "distance" && a.dist != null && b.dist != null && a.dist !== b.dist) return a.dist - b.dist;
      if (sort === "match" && b.score !== a.score) return b.score - a.score;
      return +new Date(a.ev.start) - +new Date(b.ev.start);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, sort, inMapOnly, bounds]);

  useEffect(() => {
    if (selectedId) rowRefs.current.get(selectedId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  const toggleIn = (arr: string[], key: string) => (arr.includes(key) ? arr.filter((k) => k !== key) : [...arr, key]);

  const filtersActive = filters.q || picked.size || day || inMapOnly || filters.saved || filters.family || filters.home != null || origin || formats.size;
  const mine = new Set(viewer.themeSlugs);
  const [my, mm] = month.split("-").map(Number);
  const radius = filters.radius;

  return (
    <div className={`space-y-4 transition-opacity ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
      <div className="space-y-3 rounded-xl bg-white p-4 shadow">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search"
            placeholder="Search events, places, themes…"
            className="min-w-60 flex-1 rounded border p-2"
          />
          <select value={sort} onChange={(e) => go({ sort: e.target.value as Sort })} className="rounded border p-2 text-sm" aria-label="Sort">
            <option value="match">Best match for me</option>
            <option value="date">Soonest first</option>
            {origin && <option value="distance">Nearest first</option>}
          </select>
          {filtersActive ? (
            <button
              onClick={() => {
                setInMapOnly(false);
                go({ q: "", themes: [], formats: [], day: null, month: null, saved: false, family: false, near: null, home: null, sort: null });
              }}
              className="text-sm text-cyan-700 hover:underline"
            >
              Clear all filters
            </button>
          ) : null}
        </div>
        <NearFilter origin={origin} radius={radius} onOrigin={changeOrigin} onRadius={(r) => go({ radius: r })} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 shrink-0 text-xs font-medium uppercase text-slate-500">Type</span>
          {FORMATS.map(([key, label]) => {
            const on = formats.has(key);
            return (
              <button
                key={key}
                onClick={() => go({ formats: toggleIn(filters.formats, key) })}
                aria-pressed={on}
                className={`rounded-full border px-3 py-1 text-sm ${on ? "border-cyan-700 bg-cyan-700 text-white" : "hover:bg-slate-50"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        {KINDS.map(([kind, label]) => (
          <div key={kind} className="flex flex-wrap items-center gap-2">
            <span className="w-24 shrink-0 text-xs font-medium uppercase text-slate-500">{label}</span>
            {themes
              .filter((t) => t.kind === kind)
              .map((t) => {
                const on = picked.has(t.slug);
                return (
                  <button
                    key={t.slug}
                    onClick={() => go({ themes: toggleIn(filters.themes, t.slug) })}
                    aria-pressed={on}
                    className={`rounded-full border px-3 py-1 text-sm ${
                      on ? "border-cyan-700 bg-cyan-700 text-white" : mine.has(t.slug) ? "border-cyan-600 text-cyan-800 hover:bg-cyan-50" : "hover:bg-slate-50"
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
          </div>
        ))}
        {viewer.themeSlugs.length > 0 && <p className="text-xs text-slate-500">Outlined chips are the themes in your profile.</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_26rem]">
        <section aria-label="Events" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700" aria-live="polite">
              {list.length} event{list.length === 1 ? "" : "s"}
              {day && ` on ${new Date(day + "T00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
              {total > cap && !inMapOnly && <span className="font-normal text-slate-500"> (first {cap} of {total}; narrow the search to see the rest)</span>}
            </h2>
            <div className="flex flex-wrap items-center gap-4">
              {viewer.age != null && (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={fitOnly} onChange={(e) => go({ fit: e.target.checked })} />
                  Fits my age
                </label>
              )}
              {viewer.avoids.length > 0 && (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={standardsOnly} onChange={(e) => go({ std: e.target.checked })} />
                  Hide what I avoid
                </label>
              )}
              {home && !origin && (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={homeOnly}
                    onChange={(e) => {
                      setInMapOnly(false);
                      go({ home: e.target.checked });
                    }}
                  />
                  Only within {home.radius} mi of {home.label}
                </label>
              )}
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={filters.family} onChange={(e) => go({ family: e.target.checked })} />
                Family gatherings only
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={filters.saved} onChange={(e) => go({ saved: e.target.checked })} />
                Saved only ({saved.size})
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={inMapOnly} disabled={!!origin || homeOnly} onChange={(e) => setInMapOnly(e.target.checked)} />
                <span className={origin || homeOnly ? "text-slate-400" : ""} title={origin || homeOnly ? "Turn off the distance filter to use this" : undefined}>
                  Only events in the map view
                </span>
              </label>
            </div>
          </div>

          {list.length === 0 && (
            <div className="rounded-xl bg-white p-6 text-sm text-slate-500 shadow">
              {origin
                ? `No events within ${radius} miles of ${origin.label}. Try a larger radius or clear some filters.`
                : homeOnly
                  ? `No events within ${home!.radius} miles of ${home!.label} match. Untick “Only within ${home!.radius} mi” to look farther away.`
                  : "No events match these filters. Try clearing a filter or zooming the map out."}
            </div>
          )}

          {list.map(({ ev, shared, nearby, dist, fits, clash }) => {
            const selected = ev.id === selectedId;
            return (
              <article
                key={ev.id}
                ref={(node) => {
                  if (node) rowRefs.current.set(ev.id, node);
                  else rowRefs.current.delete(ev.id);
                }}
                onClick={() => setSelectedId(ev.id)}
                className={`@container cursor-pointer rounded-xl bg-white p-4 shadow ring-2 ${selected ? "ring-amber-400" : "ring-transparent"}`}
              >
                <div className="flex flex-col items-start gap-3 @lg:flex-row">
                  {/* Decorative here: the title beside it names the event. Private uploads can't use Next's image optimizer. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ev.image} alt="" loading="lazy" width={640} height={360} className="aspect-video max-h-48 w-full shrink-0 rounded-lg bg-slate-100 object-cover @lg:w-44" />
                  <div className="flex w-full min-w-0 flex-1 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      <Link href={`/events/${ev.id}`} className="hover:text-cyan-800 hover:underline">
                        {ev.title}
                      </Link>
                    </h3>
                    <p className="text-sm text-slate-600">
                      {formatInZone(ev.start, ev.timezone, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    </p>
                    <p className="text-sm text-slate-500">
                      {[ev.venue, ev.city, ev.state].filter(Boolean).join(", ")}
                      {dist != null && <span className="font-medium text-slate-700"> · {dist < 1 ? "<1" : Math.round(dist)} mi {origin ? "away" : "from home"}</span>}
                    </p>
                    {ev.host && <p className="text-xs text-slate-500">Hosted by {ev.host}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {canMatch && (shared.length > 0 || nearby) && (
                      <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-800">
                        {[nearby && "Near you", shared.length > 0 && `${shared.length} shared`].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    <SaveButton
                      variant="icon"
                      eventId={ev.id}
                      saved={saved.has(ev.id)}
                      onChange={(now) =>
                        setSaved((s) => {
                          const n = new Set(s);
                          if (now) n.add(ev.id);
                          else n.delete(ev.id);
                          return n;
                        })
                      }
                    />
                  </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{formatLabel(ev.format)}</span>
                  {ev.familyEvent && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-900">Family gathering</span>}
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${fits ? "bg-slate-200 text-slate-800" : "bg-red-50 text-red-800"}`}
                    title={fits ? undefined : "Your age is outside this event's range"}
                  >
                    {ageRangeLabel(ev)}
                    {!fits && " · outside your age"}
                  </span>
                  {ev.features.map((f) => (
                    <span
                      key={f}
                      className={`rounded-full px-2 py-0.5 text-xs ${clash.definite.includes(f) ? "bg-red-100 font-medium text-red-900" : "bg-purple-100 text-purple-900"}`}
                      title={clash.definite.includes(f) ? "You said you'd rather avoid this" : undefined}
                    >
                      {featureBadge(f)}
                    </span>
                  ))}
                  {ev.maybeFeatures.map((f) => (
                    <span
                      key={`maybe-${f}`}
                      className={`rounded-full border border-dashed px-2 py-0.5 text-xs ${clash.possible.includes(f) ? "border-amber-600 bg-amber-100 font-medium text-amber-900" : "border-purple-400 text-purple-900"}`}
                      title={clash.possible.includes(f) ? "You said you'd rather avoid this" : "Not planned, but not prohibited"}
                    >
                      {maybeBadge(f)}
                    </span>
                  ))}
                  {ev.themes.map((t) => (
                    <span
                      key={t.slug}
                      className={`rounded-full px-2 py-0.5 text-xs ${mine.has(t.slug) ? "bg-cyan-700 text-white" : "bg-slate-100 text-slate-700"}`}
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}
        </section>

        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <EventMap
            events={mapEvents}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onBoundsChange={setBounds}
            freeze={inMapOnly || !!origin || homeOnly}
            origin={origin ? { lat: origin.lat, lng: origin.lng, radiusMi: radius } : homeOnly ? { lat: home!.lat, lng: home!.lng, radiusMi: home!.radius } : null}
          />
          <MonthCalendar
            month={new Date(my, mm - 1, 1)}
            onMonthChange={(d) => go({ month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, day: null })}
            counts={counts}
            selectedDay={day}
            onSelectDay={(k) => go({ day: k, month: k ? k.slice(0, 7) : filters.month })}
          />
        </aside>
      </div>
    </div>
  );
}
