import type { StyleSpecification } from "maplibre-gl";

/**
 * Base map. Defaults to OpenStreetMap's public tiles, which are fine for development but whose usage policy
 * forbids heavy production use. For production set NEXT_PUBLIC_TILE_URL to a tile provider's raster URL, e.g.
 *   https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=YOUR_KEY
 * and NEXT_PUBLIC_TILE_ATTRIBUTION to the text that provider requires. (NEXT_PUBLIC_ values are visible in the browser,
 * so use a key restricted to your domain.)
 */
const TILE_URL = process.env.NEXT_PUBLIC_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = process.env.NEXT_PUBLIC_TILE_ATTRIBUTION || "© OpenStreetMap contributors";

export const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: { base: { type: "raster", tiles: [TILE_URL], tileSize: 256, attribution: ATTRIBUTION } },
  layers: [{ id: "base", type: "raster", source: "base" }],
};
