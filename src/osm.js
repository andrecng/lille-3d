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
  const parts = []; // building:part volumes (towers, upper storeys, domes) that replace their outline
  const roads = [];
  const parks = [];
  const waters = [];
  const plazas = []; // paved squares (Grand'Place, place du Théâtre…)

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
    if (t["building:part"] && t["building:part"] !== "no" && coords.length >= 4) {
      parts.push({ id: el.id, coords, holes: [], tags: t });
    } else if (t.building && coords.length >= 4) {
      buildings.push({ id: el.id, coords, tags: t });
    } else if (t.highway && t.area === "yes" && coords.length >= 4) {
      plazas.push({ id: el.id, coords, holes: [], tags: t });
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

  // Multipolygon relations: big landmarks (Vieille Bourse, CCI, Opéra) and courtyard buildings live here
  const waysById = new Map();
  for (const el of json.elements || []) {
    if (el.type === "way" && el.nodes) waysById.set(el.id, el);
  }
  for (const el of json.elements || []) {
    if (el.type !== "relation" || !el.tags || el.tags.type !== "multipolygon") continue;
    const t = el.tags;
    const outers = assembleRings(el.members, "outer", waysById, nodes);
    const inners = assembleRings(el.members, "inner", waysById, nodes);
    if (!outers.length) continue;
    for (let i = 0; i < outers.length; i++) {
      const coords = outers[i];
      const holes = inners.filter((r) => pointInRing(r[0], coords));
      const entry = { id: el.id * 10 + i, coords, holes, tags: t };
      if (t["building:part"] && t["building:part"] !== "no") parts.push(entry);
      else if (t.building) buildings.push(entry);
      else if (t.natural === "water" || t.waterway === "riverbank") waters.push(entry);
      else if (t.highway === "pedestrian" || t.place === "square") plazas.push(entry);
      else if (t.leisure === "park" || t.leisure === "garden" || t.landuse === "grass") parks.push(entry);
    }
  }

  return { buildings, parts, roads, parks, waters, plazas };
}

// Joins the member ways of one role into closed rings of [lat, lon]; open leftovers are dropped.
function assembleRings(members, role, waysById, nodes) {
  const segs = [];
  for (const m of members || []) {
    if (m.type !== "way" || (m.role || "outer") !== role) continue;
    const w = waysById.get(m.ref);
    if (!w || !w.nodes || w.nodes.length < 2) continue;
    segs.push(w.nodes.slice());
  }
  const rings = [];
  while (segs.length) {
    let ring = segs.shift();
    let grown = true;
    while (ring[0] !== ring[ring.length - 1] && grown) {
      grown = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const end = ring[ring.length - 1];
        if (s[0] === end) ring = ring.concat(s.slice(1));
        else if (s[s.length - 1] === end) ring = ring.concat(s.slice(0, -1).reverse());
        else continue;
        segs.splice(i, 1);
        grown = true;
        break;
      }
    }
    if (ring[0] !== ring[ring.length - 1] || ring.length < 4) continue;
    const coords = ring.map((id) => nodes.get(id)).filter(Boolean);
    if (coords.length === ring.length) rings.push(coords);
  }
  return rings;
}

function pointInRing([lat, lon], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i];
    const [yj, xj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Chunks pre-downloaded by tools/bake-osm.mjs into public/osm/ load from our own server first:
// the demo never depends on OpenStreetMap or on the venue's wifi.
// BASE_URL: "/" on its own, "/monde/" once served under the Odyssée app.
const BASE = import.meta.env.BASE_URL || "/";
let bakedIndex = null;
function loadBakedIndex() {
  bakedIndex ??= fetch(`${BASE}osm/index.json`)
    .then((r) => (r.ok ? r.json() : { chunks: [] }))
    .then((j) => new Set(j.chunks || []))
    .catch(() => new Set());
  return bakedIndex;
}

async function fetchBaked(cx, cz) {
  const index = await loadBakedIndex();
  const name = `${cx}_${cz}`;
  if (!index.has(name)) return null;
  try {
    const res = await fetch(`${BASE}osm/${name}.json`);
    if (!res.ok) return null;
    const json = await res.json();
    return json.elements?.length ? parseOsmResponse(json) : null;
  } catch {
    return null;
  }
}

export async function fetchChunkOsm(cx, cz) {
  const key = chunkKey(cx, cz);
  if (memoryCache.has(key)) return memoryCache.get(key);
  if (inFlight.has(key)) return inFlight.get(key);

  const promise = (async () => {
    const baked = await fetchBaked(cx, cz);
    if (baked) {
      memoryCache.set(key, baked);
      return baked;
    }

    // Instant local seed for Grand'Place (0,0) if pre-fetched
    if (cx === 0 && cz === 0) {
      try {
        const seedRes = await fetch(`${BASE}seed_0_0.json`);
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
