const EARTH_RADIUS_MI = 3958.8;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export type Origin = { lat: number; lng: number; label: string };

/** Great-circle distance in miles (haversine). */
export function distanceMi(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Ring of [lng, lat] points around a center, for drawing a radius on the map. */
export function circleRing(center: { lat: number; lng: number }, miles: number, steps = 72): [number, number][] {
  const d = miles / EARTH_RADIUS_MI; // angular distance
  const lat1 = rad(center.lat);
  const lng1 = rad(center.lng);
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const bearing = (2 * Math.PI * i) / steps;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearing));
    const lng2 =
      lng1 + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
    ring.push([deg(((lng2 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI), deg(lat2)]); // normalise lng to [-180, 180]
  }
  return ring;
}

export const RADII_MI = [10, 25, 50, 100, 250] as const;
