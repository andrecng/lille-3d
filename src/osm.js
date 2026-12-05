import { chunkBoundsLatLon, chunkKey } from "./coords.js";

const OVERPASS_ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

const memoryCache = new Map();
const inFlight = new Map();

function buildOsmApiUrl(bounds) {
  return `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bounds.west.toFixed(5)},${bounds.south.toFixed(5)},${bounds.east.toFixed(5)},${bounds.north.toFixed(5)}`;
}

function buildOverpassQuery(bounds) {
  const b = `${bounds.south.toFixed(5)},${bounds.west.toFixed(5)},${bounds.north.toFixed(5)},${bounds.east.toFixed(5)}`;
  return `[out:json][timeout:14];(way["building"](${b});way["highway"](${b});way["leisure"~"park|garden|pitch"](${b});way["landuse"~"grass|meadow|forest|recreation_ground"](${b});way["natural"="water"](${b});way["waterway"="riverbank"](${b}););(._;>;);out body;`;
}

export function parseOsmResponse(json) {
  const nodes = new Map();
  const buildings = [];
  const roads = [];
  const parks = [];
  const waters = [];

  for (const el of json.elements || []) {
    if (el.type === "node") {
      nodes.set(el.id, [el.lat, el.lon]);
    }
  }

  for (const el of json.elements || []) {
    if (el.type !== "way" || !el.nodes || el.nodes.length < 2 || !el.tags) continue;
    const coords = [];
    for (const nid of el.nodes) {
      const n = nodes.get(nid);
      if (n) coords.push(n);
    }
    if (coords.length < 2) continue;

    const t = el.tags;
    if (t.building && coords.length >= 4) {
      buildings.push({ id: el.id, coords, tags: t });
    } else if (t.highway) {
      roads.push({ id: el.id, coords, tags: t });
    } else if (
      t.natural === "water" ||
      t.waterway === "riverbank"
    ) {
      if (coords.length >= 4) waters.push({ id: el.id, coords, tags: t });
    } else if (
      t.leisure === "park" ||
      t.leisure === "garden" ||
      t.leisure === "pitch" ||
      t.landuse === "grass" ||
      t.landuse === "meadow" ||
      t.landuse === "forest" ||
      t.landuse === "recreation_ground"
    ) {
      if (coords.length >= 4) parks.push({ id: el.id, coords, tags: t });
    }
  }

  return { buildings, roads, parks, waters };
}

export async function fetchChunkOsm(cx, cz) {
  const key = chunkKey(cx, cz);
  if (memoryCache.has(key)) return memoryCache.get(key);
  if (inFlight.has(key)) return inFlight.get(key);

  const promise = (async () => {
    // Instant local seed for Grand'Place (0,0) if pre-fetched
    if (cx === 0 && cz === 0) {
      try {
        const seedRes = await fetch("/seed_0_0.json");
        if (seedRes.ok) {
          const json = await seedRes.json();
          if (json.elements && json.elements.length > 0) {
            const parsed = parseOsmResponse(json);
            memoryCache.set(key, parsed);
            return parsed;
          }
        }
      } catch {
        // Fall through to live Overpass
      }
    }

    const bounds = chunkBoundsLatLon(cx, cz);

    // 1. Primary: Official OpenStreetMap map.json API (fast, reliable, CORS-enabled)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const res = await fetch(buildOsmApiUrl(bounds), {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("json")) {
        const json = await res.json();
        const parsed = parseOsmResponse(json);
        memoryCache.set(key, parsed);
        return parsed;
      }
    } catch {
      // Fall through to Overpass mirrors
    }

    // 2. Fallback: Overpass mirrors
    const query = buildOverpassQuery(bounds);
    let lastErr = null;
    for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
      const url = OVERPASS_ENDPOINTS[i];
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 16000);
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            Accept: "application/json",
          },
          body: "data=" + encodeURIComponent(query),
          signal: controller.signal,
        });
        clearTimeout(timer);
        const ct = res.headers.get("content-type") || "";
        if (!res.ok || !ct.includes("json")) {
          lastErr = new Error(`HTTP ${res.status}`);
          continue;
        }
        const json = await res.json();
        const parsed = parseOsmResponse(json);
        memoryCache.set(key, parsed);
        return parsed;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("OSM API unavailable");
  })();

  inFlight.set(key, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(key);
  }
}
