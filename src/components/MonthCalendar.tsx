"use client";

import { dayKey } from "@/lib/events";

type Props = {
  month: Date; // any date within the month to show
  onMonthChange: (d: Date) => void;
  counts: Record<string, number>;
  selectedDay: string | null;
  onSelectDay: (key: string | null) => void;
};

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export default function MonthCalendar({ month, onMonthChange, counts, selectedDay, onSelectDay }: Props) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array<null>(first.getDay()).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
  ];
  const todayKey = dayKey(new Date());
  const shift = (n: number) => onMonthChange(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="rounded-xl bg-white p-3 shadow">
      <div className="mb-2 flex items-center justify-between">
        <button onClick={() => shift(-1)} aria-label="Previous month" className="rounded px-2 py-1 hover:bg-slate-100">
          ‹
        </button>
        <div className="text-sm font-semibold" suppressHydrationWarning>
          {first.toLocaleString(undefined, { month: "long", year: "numeric" })}
        </div>
        <button onClick={() => shift(1)} aria-label="Next month" className="rounded px-2 py-1 hover:bg-slate-100">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-500">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <div key={`b${i}`} />;
          const key = dayKey(d);
          const n = counts[key] ?? 0;
          const selected = selectedDay === key;
          return (
            <button
              key={key}
              onClick={() => onSelectDay(selected ? null : key)}
              aria-pressed={selected}
              aria-label={`${key}, ${n} event${n === 1 ? "" : "s"}`}
              className={`relative flex h-9 flex-col items-center justify-center rounded text-sm ${
                selected ? "bg-cyan-700 text-white" : n ? "bg-cyan-50 font-medium hover:bg-cyan-100" : "text-slate-400 hover:bg-slate-50"
              } ${key === todayKey && !selected ? "ring-1 ring-cyan-600" : ""}`}
            >
              {d.getDate()}
              {n > 0 && (
                <span className={`text-[10px] leading-none ${selected ? "text-cyan-100" : "text-cyan-700"}`}>{n}</span>
              )}
            </button>
          );
        })}
      </div>
      {selectedDay && (
        <button onClick={() => onSelectDay(null)} className="mt-2 text-xs text-cyan-700 hover:underline">
          Clear date filter
        </button>
      )}
    </div>
  );
}
