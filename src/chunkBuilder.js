import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { latLonToXZ } from "./coords.js";
import { buildHippedRoof, roofsReady } from "./roofs.js";

export { roofsReady };

const LEVEL = 3.2; // metres per storey

function num(v) {
  if (v == null) return NaN;
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

function hash01(id, salt = 0) {
  let h = (Number(id) * 2654435761 + salt * 974711) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// Fallback eave height (m) when OSM gives neither height nor levels: Lille's centre is 3-4 storeys.
function estimateEave(tags, id) {
  const b = tags.building || tags["building:part"];
  if (b === "cathedral" || b === "church") return 24;
  if (b === "commercial" || b === "office") return 15 + (id % 4) * 3;
  if (b === "apartments") return 13 + (id % 3) * 3;
  if (b === "house" || b === "detached" || b === "terrace") return 7 + (id % 3) * 1.5;
  if (b === "garage" || b === "garages" || b === "shed" || b === "roof") return 3.2;
  return 10 + (id % 4) * LEVEL * 0.75;
}

const FLAT_TYPES = new Set([
  "commercial", "office", "industrial", "warehouse", "garage", "garages", "shed", "roof",
  "construction", "ruins", "parking", "supermarket", "train_station", "transportation", "service",
]);
const PITCH = { hipped: 46, gabled: 46, pyramidal: 52, dome: 58, onion: 62, mansard: 62, gambrel: 58 };

/**
 * Splits a building into walls and roof the way OSM means it: `height` includes the roof, `building:levels`
 * does not. Returns { minH, eave, shape: "flat"|"pitched", pitch (rad), cap (max roof rise), roofMat }.
 */
function buildingVolume(tags, id, area) {
  const height = num(tags.height);
  const levels = num(tags["building:levels"]);
  const minLevel = num(tags["building:min_level"]);
  const minH = Number.isFinite(num(tags.min_height)) ? num(tags.min_height) : Number.isFinite(minLevel) ? minLevel * LEVEL : 0;
  const roofLevels = num(tags["roof:levels"]);
  const roofHeight = num(tags["roof:height"]);
  const type = tags.building || tags["building:part"];

  let shape = tags["roof:shape"];
  if (!shape && tags["building:part"]) shape = "flat"; // OSM default for stacked parts (towers, storeys)
  if (!shape) {
    if (FLAT_TYPES.has(type) || area > 5000 || levels > 9) shape = "flat";
    else if (type === "retail" && area > 2500) shape = "flat";
    else shape = "hipped";
  }
  const flat = shape === "flat" || shape === "skillion";

  let cap;
  if (Number.isFinite(roofHeight)) cap = roofHeight;
  else if (Number.isFinite(roofLevels)) cap = roofLevels > 0 ? roofLevels * 2.9 + 0.8 : 1.2;
  else cap = 4.6 + hash01(id, 3) * 2.2; // one or two storeys of slate or tile under the ridge

  let eave;
  if (Number.isFinite(height)) eave = flat ? height : height - cap;
  else if (Number.isFinite(levels)) eave = levels * LEVEL + 0.4;
  else eave = estimateEave(tags, id);
  eave = Math.max(eave, minH + 2.4);

  const material = tags["roof:material"];
  let roofMat;
  if (material === "slate") roofMat = "slate";
  else if (material === "roof_tiles" || material === "tile" || material === "tiles") roofMat = "tile";
  else if (material === "metal" || material === "copper" || material === "zinc") roofMat = "slate";
  else roofMat = hash01(id, 7) < (eave > 13 ? 0.82 : 0.55) ? "slate" : "tile";

  const pitchDeg = PITCH[shape] ?? 48;
  return { minH, eave, flat, pitch: (pitchDeg * Math.PI) / 180, cap, roofMat };
}

function classifyBuildingStyle(tags, height, id) {
  if (height >= 24 || tags.building === "office") {
    return id % 3 === 0 ? "stone" : "glass";
  }
  if (tags["building:material"] === "glass") return "glass";
  if (tags["building:material"] === "stone" || tags.building === "church" || tags.building === "cathedral") {
    return "stone";
  }
  const m = id % 5;
  if (m === 0 || m === 1) return "brick";
  if (m === 2 || m === 3) return "stone";
  return "ochre";
}

function roadWidth(highway) {
  switch (highway) {
    case "motorway":
    case "trunk":
      return 12;
    case "primary":
      return 10;
    case "secondary":
      return 8.5;
    case "tertiary":
      return 7;
    case "residential":
    case "unclassified":
    case "living_street":
      return 5.8;
    case "pedestrian":
      return 6.2;
    case "service":
      return 4;
    case "cycleway":
    case "footway":
    case "path":
      return 2.4;
    default:
      return 4.5;
  }
}

// meta = { seed, eave, shop } switches to the procedural façade: UVs in metres (u runs on around the ring) and
// per-building attributes. Without meta, UVs are in texture tiles (glass towers, parapets).
function buildWallBand(pts, yBottom, yTop, tileW, tileH, meta = null) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vCount = 0;
  let along = 0;

  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const nx = -dz / len;
    const nz = dx / len;
    const uLen = len / tileW;
    const v0 = yBottom / tileH;
    const v1 = yTop / tileH;

    positions.push(
      a.x, yBottom, a.z,
      b.x, yBottom, b.z,
      b.x, yTop, b.z,
      a.x, yTop, a.z
    );
    for (let k = 0; k < 4; k++) normals.push(nx, 0, nz);
    if (meta) {
      uvs.push(along, yBottom, along + len, yBottom, along + len, yTop, along, yTop);
      along += len;
    } else {
      uvs.push(0, v0, uLen, v0, uLen, v1, 0, v1);
    }
    indices.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
    vCount += 4;
  }

  if (vCount === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  if (meta) {
    const n = vCount;
    geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(new Float32Array(n).fill(meta.seed), 1));
    geo.setAttribute("aEave", new THREE.Float32BufferAttribute(new Float32Array(n).fill(meta.eave), 1));
    geo.setAttribute("aShop", new THREE.Float32BufferAttribute(new Float32Array(n).fill(meta.shop), 1));
  }
  geo.setIndex(indices);
  return geo;
}

function cleanRing(pointsXZ) {
  const pts = pointsXZ.slice();
  if (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 0.05) pts.pop();
  // Drop repeated points: the skeleton rejects zero-length edges.
  const out = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p.x - q.x, p.z - q.z) > 0.05) out.push(p);
  }
  return out;
}

function ringArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  return area / 2;
}

function pointInPts(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * One building volume: walls from minH to the eave (outer ring facing out, courtyards facing in), then a
 * pitched roof (straight skeleton) or a flat roof with a parapet.
 */
function buildBuildingParts(outerXZ, holesXZ, vol, style) {
  const pts = cleanRing(outerXZ);
  if (pts.length < 3) return null;
  // Walls want the outer ring clockwise in x/z (normals out), holes counter-clockwise (normals into the yard).
  if (ringArea(pts) > 0) pts.reverse();
  const holes = holesXZ.map(cleanRing).filter((h) => h.length >= 3);
  for (const h of holes) if (ringArea(h) < 0) h.reverse();

  const { minH, eave } = vol;
  const wallGeos = [];
  const shopGeo = null;
  const rings = [pts, ...holes];
  for (const ring of rings) {
    const meta = style === "glass" ? null : { ...vol.meta, shop: ring === pts ? vol.meta.shop : 0 };
    wallGeos.push(buildWallBand(ring, minH, eave, 10.5, 6.6, meta));
  }

  let roofGeo = null;
  let slopeGeo = null;
  let extras = null;
  let parapetGeo = null;
  if (!vol.flat) {
    const roof = buildHippedRoof(pts, holes, eave, vol.pitch, vol.cap, {
      seed: vol.meta.seed,
      dormers: eave >= 7 && vol.pitch >= 0.75,
      chimneys: eave >= 5,
    });
    if (roof) {
      slopeGeo = roof.slopes;
      roofGeo = roof.flats;
      extras = roof;
    }
  }
  if (!slopeGeo) {
    // Flat roof with holes, plus a 0.6 m parapet lip
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
    for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.z))));
    roofGeo = new THREE.ShapeGeometry(shape);
    roofGeo.rotateX(-Math.PI / 2);
    roofGeo.translate(0, eave + 0.05, 0);
    parapetGeo = buildWallBand(pts, eave, eave + 0.6, 6.0, 2.0);
  }

  return { shopGeo, wallGeos, roofGeo, slopeGeo, parapetGeo, pts, extras };
}

function buildRoadRibbon(pointsXZ, width, yOffset) {
  if (pointsXZ.length < 2) return null;
  const half = width * 0.5;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vIdx = 0;

  for (let i = 0; i < pointsXZ.length - 1; i++) {
    const a = pointsXZ[i];
    const b = pointsXZ[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const px = (-dz / len) * half;
    const pz = (dx / len) * half;

    positions.push(
      a.x - px, yOffset, a.z - pz,
      a.x + px, yOffset, a.z + pz,
      b.x + px, yOffset, b.z + pz,
      b.x - px, yOffset, b.z - pz
    );
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
    uvs.push(0, 0, 1, 0, 1, len / 7.5, 0, len / 7.5);
    indices.push(vIdx, vIdx + 1, vIdx + 2, vIdx, vIdx + 2, vIdx + 3);
    vIdx += 4;
  }

  if (vIdx === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildFlatPolygon(pointsXZ, yOffset) {
  if (pointsXZ.length < 3) return null;
  const shape = new THREE.Shape(pointsXZ.map((p) => new THREE.Vector2(p.x, -p.z)));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yOffset, 0);
  return geo;
}

function safeMerge(geos) {
  const valid = geos.filter(Boolean);
  if (!valid.length) return null;
  const clean = valid.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(clean, false);
  for (const g of valid) g.dispose();
  for (const g of clean) g.dispose();
  return merged;
}

// Shared geometries for instanced urban props
const sharedTrunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.4, 7);
sharedTrunkGeo.translate(0, 1.2, 0);
const sharedFoliageGeo = new THREE.DodecahedronGeometry(1.75, 1);
sharedFoliageGeo.translate(0, 3.6, 0);

// Lille street lantern: tapered cast-iron post, square glass lantern with a little pyramid roof.
const sharedPoleGeo = (() => {
  const base = new THREE.CylinderGeometry(0.13, 0.17, 0.7, 8);
  base.translate(0, 0.35, 0);
  const post = new THREE.CylinderGeometry(0.05, 0.085, 3.6, 8);
  post.translate(0, 2.5, 0);
  const collar = new THREE.CylinderGeometry(0.11, 0.07, 0.2, 8);
  collar.translate(0, 4.35, 0);
  const roof = new THREE.ConeGeometry(0.32, 0.32, 4, 1);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 5.2, 0);
  const finial = new THREE.SphereGeometry(0.05, 6, 4);
  finial.translate(0, 5.4, 0);
  return mergeGeometries([base, post, collar, roof, finial].map((g) => g.toNonIndexed()));
})();
const sharedBulbGeo = (() => {
  const g = new THREE.CylinderGeometry(0.25, 0.15, 0.6, 4, 1);
  g.rotateY(Math.PI / 4);
  g.translate(0, 4.75, 0);
  return g;
})();
// Cast-iron bollard (potelet) with a rounded head
const sharedBollardGeo = (() => {
  const body = new THREE.CylinderGeometry(0.075, 0.09, 0.85, 10);
  body.translate(0, 0.425, 0);
  const head = new THREE.SphereGeometry(0.085, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  head.translate(0, 0.85, 0);
  const ring = new THREE.TorusGeometry(0.085, 0.015, 4, 12);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.7, 0);
  return mergeGeometries([body, head, ring].map((g) => g.toNonIndexed()));
})();
// Pool of lamplight on the ground (additive, only at night)
const sharedGlowGeo = (() => {
  const g = new THREE.PlaneGeometry(11, 11);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.2, 0);
  return g;
})();

// Kerb along one side of a road: a 22 cm granite strip 14 cm above the carriageway, with its upright face.
// Cut short near junctions so it never runs across a side street.
function buildKerbs(pointsXZ, width, yRoad, nearJunction) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const H = 0.15, W = 0.22;
  for (const side of [-1, 1]) {
    for (let i = 0; i < pointsXZ.length - 1; i++) {
      const a = pointsXZ[i], b = pointsXZ[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.3) continue;
      const ux = dx / len, uz = dz / len;
      const nx = -uz * side, nz = ux * side; // outward, away from the road centre
      let t0 = 0, t1 = len;
      if (nearJunction(a)) t0 = Math.min(len, width * 0.5 + 2.5);
      if (nearJunction(b)) t1 = Math.max(0, len - width * 0.5 - 2.5);
      if (t1 - t0 < 0.5) continue;
      const off = width * 0.5;
      const P = (t, o, y) => [a.x + ux * t + nx * o, y, a.z + uz * t + nz * o];
      const quad = (p, q, r, s2, n, uvq) => {
        // p,q,r,s2 counter-clockwise seen from n
        for (const v of [p, q, r, p, r, s2]) positions.push(...v);
        for (let k = 0; k < 6; k++) normals.push(...n);
        uvs.push(...uvq[0], ...uvq[1], ...uvq[2], ...uvq[0], ...uvq[2], ...uvq[3]);
      };
      const yTop = yRoad + H;
      const top = [P(t0, off, yTop), P(t0, off + W, yTop), P(t1, off + W, yTop), P(t1, off, yTop)];
      const face = [P(t0, off, yRoad), P(t0, off, yTop), P(t1, off, yTop), P(t1, off, yRoad)];
      const L = t1 - t0;
      // keep winding consistent whatever the side
      if (side > 0) {
        quad(top[0], top[3], top[2], top[1], [0, 1, 0], [[0, 0], [L, 0], [L, W], [0, W]]);
        quad(face[0], face[3], face[2], face[1], [-nx, 0, -nz], [[0, 0], [L, 0], [L, H], [0, H]]);
      } else {
        quad(top[0], top[1], top[2], top[3], [0, 1, 0], [[0, 0], [0, W], [L, W], [L, 0]]);
        quad(face[0], face[1], face[2], face[3], [-nx, 0, -nz], [[0, 0], [0, H], [L, H], [L, 0]]);
      }
    }
  }
  if (!positions.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}


// --- Landmarks of the Grand'Place, drawn by hand where OSM only gives a footprint ---
// La Colonne de la Déesse: a pedestal with cornice, a slender fluted column, a capital and the gilded goddess.
function buildGoddessColumn(pts, stoneOut, goldOut) {
  let cx = 0, cz = 0;
  for (const p of pts) { cx += p.x; cz += p.z; }
  cx /= pts.length; cz /= pts.length;
  let r = 0;
  for (const p of pts) r = Math.max(r, Math.hypot(p.x - cx, p.z - cz));
  const ped = Math.min(Math.max(r * 0.9, 1.6), 2.2); // half-width of the pedestal
  const stone = [];
  const add = (geo, x, y, z, arr = stone) => { geo.translate(cx + x, y, cz + z); arr.push(geo.toNonIndexed()); };
  add(new THREE.BoxGeometry(ped * 2 + 0.6, 0.5, ped * 2 + 0.6), 0, 0.25, 0); // plinth
  add(new THREE.BoxGeometry(ped * 2, 3.2, ped * 2), 0, 2.1, 0); // die
  add(new THREE.BoxGeometry(ped * 2 + 0.4, 0.35, ped * 2 + 0.4), 0, 3.85, 0); // cornice
  add(new THREE.CylinderGeometry(0.85, 1.0, 0.6, 24), 0, 4.3, 0); // base of the column
  // Fluted shaft: a 24-sided column whose radius ripples between flutes.
  const shaft = new THREE.CylinderGeometry(0.5, 0.58, 11, 48, 8);
  const pos = shaft.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 - 0.06 * Math.max(0, Math.cos(a * 24));
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  shaft.computeVertexNormals();
  add(shaft, 0, 4.6 + 5.5, 0);
  add(new THREE.CylinderGeometry(0.85, 0.55, 0.7, 24), 0, 15.45, 0); // capital
  add(new THREE.BoxGeometry(1.5, 0.3, 1.5), 0, 15.95, 0); // abacus
  add(new THREE.CylinderGeometry(0.45, 0.55, 0.6, 16), 0, 16.4, 0); // statue base
  stoneOut.push(...stone);
  // The goddess, gilded: robe, torso, head with her crown, raised right arm holding the linstock.
  const gold = [];
  const g = (geo, x, y, z) => { geo.translate(cx + x, y, cz + z); gold.push(geo.toNonIndexed()); };
  g(new THREE.CylinderGeometry(0.22, 0.48, 1.7, 14), 0, 17.55, 0);
  g(new THREE.CylinderGeometry(0.2, 0.24, 0.7, 12), 0, 18.75, 0);
  g(new THREE.SphereGeometry(0.17, 14, 10), 0, 19.27, 0);
  g(new THREE.CylinderGeometry(0.19, 0.15, 0.12, 12), 0, 19.45, 0);
  const arm = new THREE.CylinderGeometry(0.06, 0.07, 0.9, 8);
  arm.rotateZ(-0.5);
  g(arm, 0.32, 19.25, 0);
  const staff = new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6);
  staff.rotateZ(-0.25);
  g(staff, 0.62, 19.75, 0);
  goldOut.push(...gold);
}


// La Voix du Nord: a stepped Flemish gable on the façade that faces the square, crowned by the gilded Three Graces.
const GRAND_PLACE = latLonToXZ(50.6366, 3.0631);
function buildSteppedGable(pts, eave, stoneOut, goldOut) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 8) continue;
    const d = Math.hypot((a.x + b.x) / 2 - GRAND_PLACE.x, (a.z + b.z) / 2 - GRAND_PLACE.z);
    if (!best || d < best.d) best = { a, b, len, d };
  }
  if (!best) return;
  const { a, b, len } = best;
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
  const angle = Math.atan2(-uz, ux);
  // Central stepped gable rising above the façade, about a third of its width (as on the real building).
  const steps = 6, rise = 16, width = Math.min(len * 0.42, 18);
  for (let s = 0; s < steps; s++) {
    const w = width * (1 - (s / steps) * 0.8);
    const h = rise / steps;
    const box = new THREE.BoxGeometry(w, h, 0.9);
    box.rotateY(angle);
    box.translate((a.x + b.x) / 2, eave + h * (s + 0.5), (a.z + b.z) / 2);
    stoneOut.push(box.toNonIndexed());
    const cap = new THREE.BoxGeometry(w + 0.3, 0.25, 1.1); // coping on each step
    cap.rotateY(angle);
    cap.translate((a.x + b.x) / 2, eave + h * (s + 1), (a.z + b.z) / 2);
    stoneOut.push(cap.toNonIndexed());
  }
  // Three Graces: three gilded figures back to back on a drum.
  const top = eave + rise;
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  const drum = new THREE.CylinderGeometry(0.9, 1.0, 0.8, 16);
  drum.translate(mx, top + 0.4, mz);
  stoneOut.push(drum.toNonIndexed());
  for (let k = 0; k < 3; k++) {
    const t = (k / 3) * Math.PI * 2;
    const ox = Math.cos(t) * 0.35, oz = Math.sin(t) * 0.35;
    const robe = new THREE.CylinderGeometry(0.16, 0.34, 2.0, 12);
    robe.translate(mx + ox, top + 1.8, mz + oz);
    const head = new THREE.SphereGeometry(0.16, 12, 8);
    head.translate(mx + ox, top + 3.0, mz + oz);
    const arm = new THREE.CylinderGeometry(0.05, 0.06, 1.0, 6);
    arm.rotateZ(0.35);
    arm.rotateY(t);
    arm.translate(mx + ox * 0.6, top + 3.2, mz + oz * 0.6);
    goldOut.push(robe.toNonIndexed(), head.toNonIndexed(), arm.toNonIndexed());
  }
  const star = new THREE.SphereGeometry(0.35, 12, 8); // the star the Graces lift
  star.translate(mx, top + 3.75, mz);
  goldOut.push(star.toNonIndexed());
}

// Built a slice at a time: after `budgetMs` of work it hands the frame back to the renderer, so streaming a new
// part of the city never freezes the game.
export async function buildChunkMesh(osmData, materials, claimIds = null, budgetMs = 6) {
  let sliceStart = performance.now();
  const breathe = async () => {
    if (performance.now() - sliceStart < budgetMs) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
    sliceStart = performance.now();
  };
  const group = new THREE.Group();
  const colliders = [];
  const minimapBuildings = [];
  const minimapRoads = [];
  const streetLabels = []; // { name, x, z, angle, isMajor }
  const trafficPaths = []; // array of point arrays for drivable streets

  const brickWalls = [];
  const stoneWalls = [];
  const ochreWalls = [];
  const glassWalls = [];
  const shopWalls = [];
  const facadeWalls = [];
  const roofs = [];
  const slateRoofs = [];
  const tileRoofs = [];
  const claimedIds = [];
  const dormerFronts = [];
  const chimneys = [];
  const carRoads = [];
  const pedRoads = [];
  const parkGeos = [];
  const waterGeos = [];
  const plazaGeos = [];
  const monumentStone = [];
  const monumentGold = [];

  const treePositions = [];
  const lampPositions = [];
  const seenStreetNames = new Set();

  // Volumes: building:part entries replace the outline they sit in (towers, domes, upper storeys).
  const toXZ = (coords) => coords.map(([lat, lon]) => latLonToXZ(lat, lon));
  const partVols = (osmData.parts || []).map((p) => ({ src: p, pts: toXZ(p.coords), isPart: true }));
  const partCentroids = partVols.map(({ pts }) => {
    let x = 0, z = 0;
    for (const q of pts) { x += q.x; z += q.z; }
    return { x: x / pts.length, z: z / pts.length };
  });
  const volumes = [];
  for (const b of osmData.buildings) {
    const pts = toXZ(b.coords);
    const hasParts = partCentroids.some((c) => pointInPts(c.x, c.z, pts));
    volumes.push({ src: b, pts, isPart: false, hidden: hasParts });
  }
  volumes.push(...partVols);
  // Parts (towers, wings) inherit the name of the landmark they belong to, so its look applies to all of it.
  const landmarkOutlines = volumes.filter((v) => !v.isPart && /Vieille Bourse|Chambre de Commerce/i.test(v.src.tags.name || ""));
  partVols.forEach((v, i) => {
    const c = partCentroids[i];
    const owner = landmarkOutlines.find((o) => pointInPts(c.x, c.z, o.pts));
    if (owner) v.landmark = owner.src.tags.name;
  });

  for (const v of volumes) {
    await breathe();
    const b = v.src;
    // Ways and multipolygons overlap between chunks: build each one once.
    if (claimIds) {
      if (claimIds.has(b.id)) continue;
      claimIds.add(b.id);
      claimedIds.push(b.id);
    }
    const ptsXZ = v.pts;
    const holesXZ = (b.holes || []).map(toXZ);
    const area = Math.abs(ringArea(ptsXZ));

    // Collision and minimap still use the outline even when parts draw it.
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of ptsXZ) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    if (!v.isPart) {
      colliders.push({ minX, maxX, minZ, maxZ, pts: ptsXZ });
      minimapBuildings.push(ptsXZ);
    }
    if (v.hidden) continue;

    const landmark = b.tags.name || v.landmark || "";
    if (/Colonne de la D[ée]esse/i.test(landmark)) {
      buildGoddessColumn(ptsXZ, monumentStone, monumentGold);
      continue;
    }

    const vol = buildingVolume(b.tags, b.id, area);
    let style = classifyBuildingStyle(b.tags, vol.eave, b.id);
    // Lille's centre is masonry: glass curtain walls only where OSM says so, or for real office towers.
    const mat = b.tags["building:material"];
    if (style === "glass" && !(mat === "glass" || (vol.eave > 40 && (b.tags.building === "office" || b.tags.building === "commercial")))) style = "stone";
    const brickTagged = mat === "brick";
    // Columns, kiosks, monuments: plain dressed stone, no windows, flat top.
    const monument = area < 40 && (b.tags.historic || b.tags.memorial || b.tags.artwork_type);
    vol.meta = {
      // seeds above 5/7 pick the brick palettes in facade.js
      seed: monument ? 0.6 : brickTagged ? 0.72 + hash01(b.id, 11) * 0.27 : hash01(b.id, 11),
      eave: monument ? 0 : vol.eave,
      shop: !monument && vol.minH < 0.5 && vol.eave >= 7 && (b.tags.building === "retail" || b.tags.shop || hash01(b.id, 5) < 0.8) ? 1 : 0,
    };
    if (monument) vol.flat = true;
    // Flemish brick and carved stone with slate roofs: the Vieille Bourse and the Chamber of Commerce.
    if (/Vieille Bourse|Chambre de Commerce/i.test(landmark)) {
      vol.meta.seed = 0.74 + hash01(b.id, 3) * 0.09; // red Flemish brick
      vol.roofMat = "slate";
    }
    if (/Voix du Nord/i.test(landmark) && !v.isPart) {
      vol.meta.seed = 0.5; // white stone
      buildSteppedGable(ptsXZ, vol.eave, monumentStone, monumentGold);
    }
    const built = buildBuildingParts(ptsXZ, holesXZ, vol, style);
    if (!built) continue;

    if (built.shopGeo) shopWalls.push(built.shopGeo);
    for (const g of built.wallGeos) {
      if (!g) continue;
      if (style === "glass") glassWalls.push(g);
      else facadeWalls.push(g);
    }
    if (built.slopeGeo) (vol.roofMat === "tile" ? tileRoofs : slateRoofs).push(built.slopeGeo);
    if (built.roofGeo) (built.slopeGeo ? (vol.roofMat === "tile" ? tileRoofs : slateRoofs) : roofs).push(built.roofGeo);
    if (built.parapetGeo) roofs.push(built.parapetGeo);
    if (built.extras) {
      if (built.extras.dormerFronts) dormerFronts.push(built.extras.dormerFronts);
      if (built.extras.dormerShells) (vol.roofMat === "tile" ? tileRoofs : slateRoofs).push(built.extras.dormerShells);
      if (built.extras.chimneys) chimneys.push(built.extras.chimneys);
    }
  }

  // Road junctions: any vertex shared by two ways (kerbs stop short of them)
  const vertexUse = new Map();
  const vkey = (p) => `${Math.round(p.x * 2)},${Math.round(p.z * 2)}`;
  const roadPts = osmData.roads.map((r) => r.coords.map(([lat, lon]) => latLonToXZ(lat, lon)));
  for (const pts of roadPts) {
    const seen = new Set();
    for (const p of pts) {
      const k = vkey(p);
      if (seen.has(k)) continue;
      seen.add(k);
      vertexUse.set(k, (vertexUse.get(k) || 0) + 1);
    }
  }
  const nearJunction = (p) => (vertexUse.get(vkey(p)) || 0) > 1;
  const kerbs = [];
  const bollardPositions = [];

  for (let ri = 0; ri < osmData.roads.length; ri++) {
    if (ri % 8 === 0) await breathe();
    const r = osmData.roads[ri];
    const ptsXZ = roadPts[ri];
    const hw = r.tags.highway;
    const isPed =
      hw === "pedestrian" || hw === "footway" || hw === "path" || hw === "steps" || hw === "cycleway";
    const isMajor =
      hw === "primary" || hw === "secondary" || hw === "tertiary" || hw === "residential" || hw === "pedestrian";
    const w = roadWidth(hw);
    const geo = buildRoadRibbon(ptsXZ, w, isPed ? 0.09 : 0.14);
    if (!geo) continue;

    if (isPed) pedRoads.push(geo);
    else carRoads.push(geo);
    if (!isPed && hw !== "service" && w >= 5) {
      const k = buildKerbs(ptsXZ, w, 0.14, nearJunction);
      if (k) kerbs.push(k);
    }
    // Bollards line the edges of the pedestrian and shared streets of the old town
    if ((hw === "pedestrian" || hw === "living_street") && bollardPositions.length < 420) {
      for (let i = 0; i < ptsXZ.length - 1; i++) {
        const a = ptsXZ[i], b = ptsXZ[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 2) continue;
        const nx = -dz / len, nz = dx / len;
        for (let t = 1.2; t < len - 1.2 && bollardPositions.length < 420; t += 1.7) {
          if ((nearJunction(a) && t < 4) || (nearJunction(b) && t > len - 4)) continue;
          for (const side of [-1, 1]) {
            bollardPositions.push({ x: a.x + (dx / len) * t + nx * side * (w * 0.5 - 0.25), z: a.z + (dz / len) * t + nz * side * (w * 0.5 - 0.25) });
          }
        }
      }
    }

    const name = r.tags.name || "";
    minimapRoads.push({ pts: ptsXZ, isPed, width: w, name });

    // Collect street label at midpoint of named roads
    if (name && ptsXZ.length >= 2) {
      const midIdx = Math.floor((ptsXZ.length - 1) / 2);
      const a = ptsXZ[midIdx];
      const b = ptsXZ[midIdx + 1];
      const labelKey = `${name}:${Math.round(a.x / 90)},${Math.round(a.z / 90)}`;
      if (!seenStreetNames.has(labelKey)) {
        seenStreetNames.add(labelKey);
        streetLabels.push({
          name,
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          isMajor,
        });
      }
    }

    // Drivable paths for AI traffic
    if (!isPed && (hw === "primary" || hw === "secondary" || hw === "tertiary" || hw === "residential") && ptsXZ.length >= 2) {
      trafficPaths.push(ptsXZ);
    }

    // Place streetlamps & boulevard trees along roads (lightweight cap per chunk)
    if (isMajor && ptsXZ.length >= 2 && lampPositions.length < 70) {
      let accum = 0;
      for (let i = 0; i < ptsXZ.length - 1; i++) {
        const a = ptsXZ[i];
        const b = ptsXZ[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1) continue;
        const nx = -dz / len;
        const nz = dx / len;
        let dist = 28 - accum;
        while (dist < len && lampPositions.length < 70) {
          const t = dist / len;
          const px = a.x + dx * t + nx * (w * 0.5 + 0.65);
          const pz = a.z + dz * t + nz * (w * 0.5 + 0.65);
          lampPositions.push({ x: px, z: pz });
          // Occasional boulevard tree on wider roads
          if (w >= 8 && treePositions.length < 65 && lampPositions.length % 2 === 0) {
            treePositions.push({
              x: a.x + dx * t - nx * (w * 0.5 + 1.4),
              z: a.z + dz * t - nz * (w * 0.5 + 1.4),
              scale: 0.85 + ((Math.abs(px * 13) % 10) / 25),
            });
          }
          dist += 30;
        }
        accum = (accum + len) % 30;
      }
    }
  }

  for (const p of osmData.parks) {
    const ptsXZ = p.coords.map(([lat, lon]) => latLonToXZ(lat, lon));
    const geo = buildFlatPolygon(ptsXZ, 0.04);
    if (geo) parkGeos.push(geo);

    // Scatter a few trees inside parks
    if (ptsXZ.length >= 3 && treePositions.length < 85) {
      let cx = 0, cz = 0;
      for (const pt of ptsXZ) {
        cx += pt.x;
        cz += pt.z;
      }
      cx /= ptsXZ.length;
      cz /= ptsXZ.length;
      treePositions.push({ x: cx, z: cz, scale: 1.15 });
      if (ptsXZ.length >= 4) {
        treePositions.push({
          x: (cx + ptsXZ[0].x) * 0.5,
          z: (cz + ptsXZ[0].z) * 0.5,
          scale: 0.95,
        });
      }
    }
  }

  for (const pz of osmData.plazas || []) {
    const pts = cleanRing(pz.coords.map(([lat, lon]) => latLonToXZ(lat, lon)));
    if (pts.length < 3) continue;
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
    for (const h of pz.holes || []) {
      const hp = cleanRing(h.map(([lat, lon]) => latLonToXZ(lat, lon)));
      if (hp.length >= 3) shape.holes.push(new THREE.Path(hp.map((p) => new THREE.Vector2(p.x, -p.z))));
    }
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.07, 0);
    // UVs in metres for the paving
    const pos = geo.attributes.position;
    const uvA = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvA[i * 2] = pos.getX(i) / 7.5;
      uvA[i * 2 + 1] = pos.getZ(i) / 7.5;
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uvA, 2));
    plazaGeos.push(geo.toNonIndexed());
  }

  for (const w of osmData.waters) {
    const ptsXZ = cleanRing(w.coords.map(([lat, lon]) => latLonToXZ(lat, lon)));
    const area = Math.abs(ringArea(ptsXZ));
    // Small waters in town are fountain basins: water raised in a 45 cm stone rim.
    const basin = area < 3000 && (osmData.plazas || []).length > 0;
    const geo = buildFlatPolygon(ptsXZ, basin ? 0.34 : 0.06);
    if (geo) waterGeos.push(geo);
    if (basin) {
      // the basin blocks walkers and cars like a wall
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of ptsXZ) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
      }
      colliders.push({ minX, maxX, minZ, maxZ, pts: ptsXZ });
      // Fountain basin in the same pale dressed stone as the monuments, not street kerb.
      const rim = buildWallBand(ptsXZ, 0, 0.45, 1, 1);
      if (rim) monumentStone.push(rim);
      const lip = buildKerbs([...ptsXZ, ptsXZ[0]], 0, 0.3, () => false);
      if (lip) monumentStone.push(lip);
    }
  }

  await breathe();
  const addMerged = (geos, mat, castShadow = false, receiveShadow = true) => {
    const merged = safeMerge(geos);
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
  };

  addMerged(facadeWalls, materials.facadeMat, true, true);
  addMerged(brickWalls, materials.brickMat, true, true);
  addMerged(stoneWalls, materials.stoneMat, true, true);
  addMerged(ochreWalls, materials.ochreMat, true, true);
  addMerged(glassWalls, materials.glassMat, true, true);
  addMerged(shopWalls, materials.shopMat, true, true);
  addMerged(roofs, materials.roofMat, true, true);
  addMerged(slateRoofs, materials.slateMat, true, true);
  addMerged(tileRoofs, materials.tileMat, true, true);
  addMerged(dormerFronts, materials.dormerMat, true, true);
  addMerged(chimneys, materials.chimneyMat, true, true);
  addMerged(carRoads, materials.roadMat, false, true);
  addMerged(pedRoads, materials.pedestrianMat, false, true);
  addMerged(plazaGeos, materials.plazaMat, false, true);
  addMerged(monumentStone, materials.monumentStoneMat, true, true);
  addMerged(monumentGold, materials.goldMat, true, false);
  addMerged(parkGeos, materials.parkMat, false, true);
  addMerged(waterGeos, materials.waterMat, false, false);

  // GPU-instanced Trees (2 draw calls total per chunk!)
  const dummy = new THREE.Object3D();
  if (treePositions.length > 0) {
    const trunks = new THREE.InstancedMesh(sharedTrunkGeo, materials.trunkMat, treePositions.length);
    const foliages = new THREE.InstancedMesh(sharedFoliageGeo, materials.foliageMat, treePositions.length);
    trunks.castShadow = true;
    foliages.castShadow = true;
    foliages.receiveShadow = true;
    treePositions.forEach((tp, idx) => {
      dummy.position.set(tp.x, 0, tp.z);
      dummy.rotation.set(0, (idx * 1.7) % 6.28, 0);
      dummy.scale.setScalar(tp.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      foliages.setMatrixAt(idx, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    foliages.instanceMatrix.needsUpdate = true;
    group.add(trunks, foliages);
  }

  addMerged(kerbs, materials.kerbMat, false, true);

  if (bollardPositions.length > 0) {
    const bollards = new THREE.InstancedMesh(sharedBollardGeo, materials.bollardMat, bollardPositions.length);
    bollards.castShadow = true;
    bollardPositions.forEach((bp, idx) => {
      dummy.position.set(bp.x, 0.07, bp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bollards.setMatrixAt(idx, dummy.matrix);
    });
    bollards.instanceMatrix.needsUpdate = true;
    group.add(bollards);
  }

  // GPU-instanced Streetlamps (2 draw calls total per chunk!)
  if (lampPositions.length > 0) {
    const poles = new THREE.InstancedMesh(sharedPoleGeo, materials.lampPoleMat, lampPositions.length);
    const bulbs = new THREE.InstancedMesh(sharedBulbGeo, materials.lampBulbMat, lampPositions.length);
    lampPositions.forEach((lp, idx) => {
      dummy.position.set(lp.x, 0, lp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);
      bulbs.setMatrixAt(idx, dummy.matrix);
    });
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    poles.castShadow = true;
    const glows = new THREE.InstancedMesh(sharedGlowGeo, materials.lampGlowMat, lampPositions.length);
    lampPositions.forEach((lp, idx) => {
      dummy.position.set(lp.x, 0, lp.z);
      dummy.updateMatrix();
      glows.setMatrixAt(idx, dummy.matrix);
    });
    glows.instanceMatrix.needsUpdate = true;
    glows.renderOrder = 2;
    group.add(poles, bulbs, glows);
  }

  return { group, colliders, minimapBuildings, minimapRoads, streetLabels, trafficPaths, claimedIds };
}

export function disposeChunkGroup(group) {
  group.traverse((obj) => {
    if (obj.isMesh && !obj.isInstancedMesh && obj.geometry) {
      obj.geometry.dispose();
    }
  });
}
