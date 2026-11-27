// MapLibre runs GeoJSON processing in a web worker. Bundlers rewrite the worker's URL and break it,
// so we serve the worker as a plain static file instead (see src/components/EventMap.tsx).
// Copying it from node_modules keeps it in step with the installed MapLibre version.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const from = resolve(root, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
const to = resolve(root, "public/maplibre-gl-worker.mjs");

if (!existsSync(from)) {
  console.warn("copy-maplibre-worker: maplibre-gl is not installed yet; skipping");
} else {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}
