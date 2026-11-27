"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { EventView } from "@/lib/events";
import { circleRing } from "@/lib/geo";
import { MAP_STYLE } from "@/lib/map-style";

// Serve MapLibre's worker as a static file; the bundled URL doesn't resolve under Next.js.
// The file is copied into /public by scripts/copy-maplibre-worker.mjs.
if (typeof window !== "undefined") maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

export type Bounds = [number, number, number, number]; // west, south, east, north

type Props = {
  events: EventView[];
  selectedId: string | null;
  /** Optional: omit for a display-only map (e.g. on a server-rendered page). */
  onSelect?: (id: string) => void;
  onBoundsChange?: (b: Bounds) => void;
  /** When true the map does not auto-fit to the markers (the user is driving it). */
  freeze: boolean;
  /** A search centre with its radius: drawn as a circle, and the map zooms to fit it. */
  origin?: { lat: number; lng: number; radiusMi: number } | null;
};

const RADIUS_SOURCE = "radius";
const EMPTY_AREA: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export default function EventMap({ events, selectedId, onSelect, onBoundsChange, freeze, origin }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<Map<string, maplibregl.Marker>>(new Map());
  const originMarker = useRef<maplibregl.Marker | null>(null);
  // True once the style has loaded. (map.loaded() is false while tiles load, so it can't be used for this.)
  const ready = useRef(false);
  const cb = useRef({ onSelect, onBoundsChange });
  useEffect(() => {
    cb.current = { onSelect, onBoundsChange };
  });

  // create the map once
  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({ container: el.current, style: MAP_STYLE, center: [-96, 38], zoom: 3 });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    const report = () => {
      const b = m.getBounds();
      cb.current.onBoundsChange?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    };
    m.on("moveend", report);
    m.on("load", () => {
      ready.current = true;
      report();
    });
    map.current = m;
    const known = markers.current;
    return () => {
      known.forEach((mk) => mk.remove());
      known.clear();
      originMarker.current?.remove();
      originMarker.current = null;
      ready.current = false;
      m.remove();
      map.current = null;
    };
  }, []);

  // draw the search radius and centre, and zoom to fit them
  const oLat = origin?.lat;
  const oLng = origin?.lng;
  const oRadius = origin?.radiusMi;
  useEffect(() => {
    const m = map.current;
    if (!m) return;

    const apply = () => {
      if (map.current !== m) return; // the map was torn down before it finished loading
      const source = m.getSource(RADIUS_SOURCE) as maplibregl.GeoJSONSource | undefined;

      if (oLat == null || oLng == null || oRadius == null) {
        source?.setData(EMPTY_AREA);
        originMarker.current?.remove();
        originMarker.current = null;
        return;
      }

      const ring = circleRing({ lat: oLat, lng: oLng }, oRadius);
      const area: GeoJSON.Feature = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
      if (source) source.setData(area);
      else {
        m.addSource(RADIUS_SOURCE, { type: "geojson", data: area });
        m.addLayer({ id: "radius-fill", type: "fill", source: RADIUS_SOURCE, paint: { "fill-color": "#0e7490", "fill-opacity": 0.08 } });
        m.addLayer({
          id: "radius-line",
          type: "line",
          source: RADIUS_SOURCE,
          paint: { "line-color": "#0e7490", "line-width": 2, "line-dasharray": [2, 2] },
        });
      }

      if (originMarker.current) originMarker.current.setLngLat([oLng, oLat]);
      else originMarker.current = new maplibregl.Marker({ color: "#2563eb" }).setLngLat([oLng, oLat]).addTo(m);

      const bounds = new maplibregl.LngLatBounds();
      ring.forEach((pt) => bounds.extend(pt));
      m.fitBounds(bounds, { padding: 30, duration: 500 });
    };

    if (ready.current) apply();
    else m.once("load", apply);
  }, [oLat, oLng, oRadius]);

  // sync markers with the events list
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const next = new Set<string>();
    for (const ev of events) {
      if (ev.lat == null || ev.lng == null) continue;
      next.add(ev.id);
      if (markers.current.has(ev.id)) continue;
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", ev.title);
      dot.dataset.eventId = ev.id;
      dot.className = "h-4 w-4 rounded-full border-2 border-white bg-cyan-700 shadow cursor-pointer";
      dot.addEventListener("click", () => cb.current.onSelect?.(ev.id));
      markers.current.set(ev.id, new maplibregl.Marker({ element: dot }).setLngLat([ev.lng, ev.lat]).addTo(m));
    }
    markers.current.forEach((mk, id) => {
      if (!next.has(id)) {
        mk.remove();
        markers.current.delete(id);
      }
    });

    if (!freeze && next.size > 0) {
      const b = new maplibregl.LngLatBounds();
      events.forEach((ev) => ev.lat != null && ev.lng != null && b.extend([ev.lng, ev.lat]));
      m.fitBounds(b, { padding: 50, maxZoom: 10, duration: 400 });
    }
  }, [events, freeze]);

  // highlight selection
  useEffect(() => {
    markers.current.forEach((mk, id) => {
      const on = id === selectedId;
      const e = mk.getElement();
      e.className = `rounded-full border-2 border-white shadow cursor-pointer ${
        on ? "h-6 w-6 bg-amber-500 z-10" : "h-4 w-4 bg-cyan-700"
      }`;
    });
    const sel = events.find((e) => e.id === selectedId);
    if (sel?.lat != null && sel.lng != null && map.current) {
      map.current.easeTo({ center: [sel.lng, sel.lat], duration: 400 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return <div ref={el} className="h-80 w-full overflow-hidden rounded-xl shadow" />;
}
