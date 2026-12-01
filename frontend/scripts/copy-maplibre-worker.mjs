/**
 * Copies the MapLibre GL web worker into /public so the browser can load it.
 * MapLibre resolves its worker relative to its own module URL, which no longer
 * exists once Turbopack bundles the library. Runs before `dev` and `build`,
 * so the worker always matches the installed maplibre-gl version.
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const maplibreDir = dirname(require.resolve("maplibre-gl/package.json"));
const targetDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "vendor");

mkdirSync(targetDir, { recursive: true });
copyFileSync(join(maplibreDir, "dist", "maplibre-gl-worker.mjs"), join(targetDir, "maplibre-gl-worker.mjs"));
