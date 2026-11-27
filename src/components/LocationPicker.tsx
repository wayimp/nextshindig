"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_STYLE } from "@/lib/map-style";
import states from "@/data/states.json";

// The bundler breaks MapLibre's default worker address, so point it at the static copy (same as the search map)
if (typeof window !== "undefined") maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

type Pos = { lat: number; lng: number };
const WAIT_MS = 900;

/**
 * Click the map to drop a pin. Submits `lat` and `lng` as hidden form fields.
 * Until the organizer places a pin themselves, it follows the form's `city` and `state` fields.
 */
export default function LocationPicker({ initial }: { initial?: Pos | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  // A saved or clicked pin is the organizer's choice: it is never moved automatically
  const manual = useRef(!!initial);
  const [pos, setPos] = useState<Pos | null>(initial ?? null);
  const [note, setNote] = useState<string | null>(null);
  /** The city's position, offered as a button when we mustn't move the organizer's own pin */
  const [offer, setOffer] = useState<(Pos & { name: string }) | null>(null);

  const place = (p: Pos) => {
    setPos(p);
    if (!map.current) return;
    if (marker.current) marker.current.setLngLat([p.lng, p.lat]);
    else marker.current = new maplibregl.Marker({ color: "#0e7490" }).setLngLat([p.lng, p.lat]).addTo(map.current);
  };

  const flyTo = (p: Pos) => map.current?.jumpTo({ center: [p.lng, p.lat], zoom: 11 });

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      style: MAP_STYLE,
      center: initial ? [initial.lng, initial.lat] : [-96, 38],
      zoom: initial ? 9 : 3,
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    if (initial) marker.current = new maplibregl.Marker({ color: "#0e7490" }).setLngLat([initial.lng, initial.lat]).addTo(m);
    m.on("click", (e) => {
      manual.current = true;
      setNote(null);
      setOffer(null);
      place({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });
    return () => {
      m.remove();
      map.current = null;
      marker.current = null;
    };
    // `initial` only seeds the first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watch the surrounding form's city and state
  useEffect(() => {
    const form = el.current?.closest("form");
    const city = form?.querySelector<HTMLInputElement>('input[name="city"]');
    const state = form?.querySelector<HTMLSelectElement>('select[name="state"]');
    if (!city || !state) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest = 0;
    let lastQuery = `${city.value.trim()}|${state.value}`; // what's already there doesn't trigger a lookup

    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const town = city.value.trim();
        const key = `${town}|${state.value}`;
        if (key === lastQuery) return;
        lastQuery = key;
        const mine = ++latest; // any earlier lookup still in flight is now out of date
        setOffer(null);
        if (town.length < 2 || !state.value) return;

        const stateName = states.find((s) => s.abbreviation === state.value)?.name ?? state.value;
        const name = `${town}, ${state.value}`;
        try {
          const res = await fetch(`/api/geocode?q=${encodeURIComponent(`${town}, ${stateName}`)}`);
          const body = (await res.json()) as { places?: Pos[] };
          if (mine !== latest) return;
          const hit = res.ok ? body.places?.[0] : undefined;
          if (!hit) {
            setNote(`We couldn't find ${name} on the map. Click the map to place the pin.`);
            return;
          }
          if (manual.current) {
            setNote(null);
            setOffer({ lat: hit.lat, lng: hit.lng, name });
            return;
          }
          place(hit);
          flyTo(hit);
          setNote(`Pin placed at ${name}. Click the map to move it to the exact spot.`);
        } catch {
          if (mine === latest) setNote("Place search isn't available right now. Click the map to place the pin.");
        }
      }, WAIT_MS);
    };

    city.addEventListener("input", changed);
    state.addEventListener("change", changed);
    return () => {
      clearTimeout(timer);
      latest++;
      city.removeEventListener("input", changed);
      state.removeEventListener("change", changed);
    };
    // (`place` and `flyTo` only touch refs and state setters)
  }, []);

  return (
    <div>
      <div ref={el} className="h-72 w-full overflow-hidden rounded border" />
      <input type="hidden" name="lat" value={pos?.lat ?? ""} />
      <input type="hidden" name="lng" value={pos?.lng ?? ""} />
      <p className="mt-1 text-xs text-slate-500" aria-live="polite">
        {note ??
          (pos
            ? `Pin set at ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`
            : "Enter a city and state to place the pin, or click the map. Events without a pin won't appear on the map.")}
      </p>
      {offer && (
        <button
          type="button"
          onClick={() => {
            place(offer);
            flyTo(offer);
            manual.current = false;
            setNote(`Pin placed at ${offer.name}. Click the map to move it to the exact spot.`);
            setOffer(null);
          }}
          className="mt-1 text-xs text-cyan-700 underline"
        >
          Move the pin to {offer.name}
        </button>
      )}
    </div>
  );
}
