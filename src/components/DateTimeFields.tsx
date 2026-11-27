"use client";

import { useRef, useState } from "react";

const DEFAULT_LENGTH_HOURS = 3;

/** One date-and-time as the organizer picks it. The browser's own date-time box can't preset minutes or AM/PM, so we split it. */
type Parts = { date: string; hour: string; minute: string; half: "AM" | "PM" };
const BLANK: Parts = { date: "", hour: "", minute: "00", half: "PM" };

const pad = (n: number | string) => String(n).padStart(2, "0");

function fromLocal(local?: string): Parts {
  const m = local?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!m) return BLANK;
  const h = Number(m[2]);
  return { date: m[1], hour: String(h % 12 || 12), minute: m[3], half: h < 12 ? "AM" : "PM" };
}

/** "YYYY-MM-DDTHH:mm", or "" until there's a real date and an hour. */
function toLocal(p: Parts): string {
  // While a year is still being typed the browser reports values like 0002, so wait for a real one
  if (!p.hour || !/^[2-9]\d{3}-\d{2}-\d{2}$/.test(p.date)) return "";
  const h = (Number(p.hour) % 12) + (p.half === "PM" ? 12 : 0);
  return `${p.date}T${pad(h)}:${p.minute}`;
}

/** Plain wall-clock arithmetic (no time zones involved). */
function addHours(local: string, hours: number): string {
  const [y, mo, d, h, mi] = local.split(/[-T:]/).map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h + hours, mi)).toISOString().slice(0, 16);
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(String);
const EVERY_FIVE = Array.from({ length: 12 }, (_, i) => pad(i * 5));

function TimeRow({ label, value, onChange }: { label: string; value: Parts; onChange: (p: Parts) => void }) {
  // Keep an unusual saved minute (e.g. 18:07 from an imported calendar) selectable
  const minutes = EVERY_FIVE.includes(value.minute) ? EVERY_FIVE : [...EVERY_FIVE, value.minute].sort();
  const box = "rounded border p-2";
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input type="date" required value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value })} aria-label={`${label} date`} className={box} />
        <span className="flex items-center gap-1">
          <select required value={value.hour} onChange={(e) => onChange({ ...value, hour: e.target.value })} aria-label={`${label} hour`} className={box}>
            <option value="">Hour</option>
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
          :
          <select value={value.minute} onChange={(e) => onChange({ ...value, minute: e.target.value })} aria-label={`${label} minutes`} className={box}>
            {minutes.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select value={value.half} onChange={(e) => onChange({ ...value, half: e.target.value as Parts["half"] })} aria-label={`${label} AM or PM`} className={box}>
            <option value="AM">AM</option>
            <option value="PM">PM</option>
          </select>
        </span>
      </div>
    </fieldset>
  );
}

/**
 * Start and end pickers (minutes begin at 00 and PM). The end fills in three hours after the start, unless the
 * organizer has chosen their own. Submits `start` and `end` as "YYYY-MM-DDTHH:mm".
 */
export default function DateTimeFields({ start, end }: { start?: string; end?: string }) {
  const [from, setFrom] = useState(() => fromLocal(start));
  const [to, setTo] = useState(() => fromLocal(end));
  const filled = useRef<string | null>(null); // the end time we last filled in ourselves

  const changeStart = (next: Parts) => {
    setFrom(next);
    const value = toLocal(next);
    if (!value) return;
    const current = toLocal(to);
    // Replace the end only if it's incomplete, still our own suggestion, or no longer after the start
    if (!current || current === filled.current || current <= value) {
      filled.current = addHours(value, DEFAULT_LENGTH_HOURS);
      setTo(fromLocal(filled.current));
    }
  };

  return (
    <div className="space-y-3">
      <TimeRow label="Starts" value={from} onChange={changeStart} />
      <TimeRow label="Ends" value={to} onChange={setTo} />
      <p className="text-xs text-slate-500">The end fills in {DEFAULT_LENGTH_HOURS} hours after the start; change it if needed.</p>
      <input type="hidden" name="start" value={toLocal(from)} />
      <input type="hidden" name="end" value={toLocal(to)} />
    </div>
  );
}
