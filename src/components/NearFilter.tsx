"use client";

import { useState } from "react";
import { RADII_MI, type Origin } from "@/lib/geo";

type Props = {
  origin: Origin | null;
  radius: number;
  onOrigin: (o: Origin | null) => void;
  onRadius: (miles: number) => void;
};

type Place = { label: string; lat: number; lng: number };

const short = (label: string) => label.split(",").slice(0, 2).join(",").trim();

export default function NearFilter({ origin, radius, onOrigin, onRadius }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [choices, setChoices] = useState<Place[]>([]);

  const choose = (p: Place) => {
    onOrigin({ lat: p.lat, lng: p.lng, label: short(p.label) });
    setChoices([]);
    setMessage(null);
    setText("");
  };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (q.length < 2) return;
    setBusy(true);
    setMessage(null);
    setChoices([]);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const body = (await res.json()) as { places?: Place[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Place search failed");
      const places = body.places ?? [];
      if (places.length === 0) setMessage(`No places found for "${q}". Try a city and state, or a ZIP code.`);
      else if (places.length === 1) choose(places[0]);
      else setChoices(places);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Place search failed");
    } finally {
      setBusy(false);
    }
  };

  // The browser's position is used only here, in the page. It is never sent to our server.
  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setMessage("This browser can't share your location.");
      return;
    }
    setBusy(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        setChoices([]);
        onOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "My location" });
      },
      (err) => {
        setBusy(false);
        setMessage(
          err.code === err.PERMISSION_DENIED
            ? "Location access was blocked. You can search for a city or ZIP code instead."
            : "Couldn't get your location. Try searching for a city or ZIP code.",
        );
      },
      { timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-24 shrink-0 text-xs font-medium uppercase text-slate-500">Near</span>
        {origin ? (
          <>
            <span className="text-sm">Within</span>
            <select
              value={radius}
              onChange={(e) => onRadius(Number(e.target.value))}
              aria-label="Search radius in miles"
              className="rounded border p-1.5 text-sm"
            >
              {RADII_MI.map((r) => (
                <option key={r} value={r}>
                  {r} miles
                </option>
              ))}
            </select>
            <span className="text-sm">of</span>
            <span className="rounded-full bg-cyan-700 py-1 pl-3 pr-1 text-sm text-white">
              {origin.label}
              <button onClick={() => onOrigin(null)} aria-label="Clear location filter" className="ml-1 rounded-full px-2 hover:bg-cyan-900">
                ×
              </button>
            </span>
          </>
        ) : (
          <form onSubmit={search} role="search" className="flex flex-1 flex-wrap items-center gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="City, address or ZIP code"
              aria-label="Search near a place"
              maxLength={120}
              className="min-w-48 flex-1 rounded border p-2 text-sm"
            />
            <button disabled={busy || text.trim().length < 2} className="rounded border px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">
              {busy ? "Searching…" : "Find"}
            </button>
            <button type="button" onClick={useMyLocation} disabled={busy} className="rounded border px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">
              Use my location
            </button>
          </form>
        )}
      </div>

      {message && (
        <p role="status" className="ml-0 text-sm text-red-700 sm:ml-[6.5rem]">
          {message}
        </p>
      )}
      {choices.length > 0 && (
        <ul className="ml-0 divide-y rounded border bg-white text-sm sm:ml-[6.5rem]" aria-label="Matching places">
          {choices.map((p) => (
            <li key={`${p.lat},${p.lng}`}>
              <button onClick={() => choose(p)} className="w-full px-3 py-2 text-left hover:bg-cyan-50">
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
