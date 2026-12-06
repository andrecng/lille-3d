// Pre-downloads the OpenStreetMap chunks around every quest and along the demo route into public/osm/,
// so the city loads from our own server: no dependency on OSM servers or the venue wifi during the demo.
// usage (on a machine with internet): node tools/bake-osm.mjs [--radius=1]
// Then commit public/osm/ and deploy.
import fs from "node:fs";
import { chunkBoundsLatLon, latLonToXZ, worldToChunk, LILLE_LANDMARKS } from "../src/coords.js";

const data = JSON.parse(fs.readFileSync(new URL("../src/odyssee/quests.json", import.meta.url)));
const radius = Number((process.argv.find((a) => a.startsWith("--radius=")) || "--radius=1").split("=")[1]);
const out = new URL("../public/osm/", import.meta.url);
fs.mkdirSync(out, { recursive: true });

const wanted = new Set();
const addAround = (x, z, r = radius) => {
  const { cx, cz } = worldToChunk(x, z);
  for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) wanted.add(`${cx + dx}_${cz + dz}`);
};
// Every quest, the start square, and the straight flight line Grand'Place → each quest (the flight streams under it).
const start = latLonToXZ(LILLE_LANDMARKS.grandplace.lat, LILLE_LANDMARKS.grandplace.lon);
addAround(start.x, start.z);
for (const q of data.quests) {
  if (q.lat == null) continue;
  const p = latLonToXZ(q.lat, q.lon);
  addAround(p.x, p.z);
  const steps = Math.ceil(Math.hypot(p.x - start.x, p.z - start.z) / 160);
  for (let i = 0; i <= steps; i++) addAround(start.x + ((p.x - start.x) * i) / steps, start.z + ((p.z - start.z) * i) / steps, 0);
}

// Keep only what the city builder reads: tagged ways (buildings, roads, parks, water, squares), multipolygon
// relations, and the nodes they use. Drops shops, benches, addresses… roughly halves the files.
function prune(json) {
  const keepWay = (t) => t && (t.building || t["building:part"] || t.highway || t.leisure || t.landuse || t.natural === "water" || t.waterway === "riverbank" || t.place === "square");
  const ways = json.elements.filter((e) => e.type === "way" && keepWay(e.tags));
  const rels = json.elements.filter((e) => e.type === "relation" && e.tags?.type === "multipolygon");
  const relWayIds = new Set(rels.flatMap((r) => (r.members || []).filter((m) => m.type === "way").map((m) => m.ref)));
  const allWays = json.elements.filter((e) => e.type === "way" && (keepWay(e.tags) || relWayIds.has(e.id)));
  const nodeIds = new Set(allWays.flatMap((w) => w.nodes || []));
  const nodes = json.elements.filter((e) => e.type === "node" && nodeIds.has(e.id)).map(({ type, id, lat, lon }) => ({ type, id, lat, lon }));
  return { elements: [...nodes, ...allWays, ...rels] };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = [...wanted].sort();
const done = [];
console.log(`${list.length} zones à télécharger`);
for (const name of list) {
  const file = new URL(`${name}.json`, out);
  if (fs.existsSync(file)) { done.push(name); continue; }
  const [cx, cz] = name.split("_").map(Number);
  const b = chunkBoundsLatLon(cx, cz);
  const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${b.west.toFixed(5)},${b.south.toFixed(5)},${b.east.toFixed(5)},${b.north.toFixed(5)}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "odyssee-hackathon-bake/1.0" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const pruned = prune(await res.json());
      fs.writeFileSync(file, JSON.stringify(pruned));
      done.push(name);
      console.log(`ok ${name}  ${(fs.statSync(file).size / 1e6).toFixed(2)} Mo`);
      break;
    } catch (e) {
      console.log(`… ${name} essai ${attempt}: ${e.message}`);
      await sleep(2000 * attempt);
    }
  }
  await sleep(400); // be gentle with the OSM API
}
fs.writeFileSync(new URL("index.json", out), JSON.stringify({ chunks: done.sort(), bakedAt: new Date().toISOString() }));
const total = done.reduce((s, n) => s + fs.statSync(new URL(`${n}.json`, out)).size, 0);
console.log(`\n${done.length}/${list.length} zones · ${(total / 1e6).toFixed(1)} Mo dans public/osm/`);
