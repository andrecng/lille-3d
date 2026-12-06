// Quest beacons: a tall column of light per quest, coloured by quest type, plus a ring on the ground
// that marks the zone. Cheap on purpose: 3 shared geometries, one material set per type, no shadows,
// no per-frame allocation. Bloom picks up the HDR core so beacons read from across the city.
import * as THREE from "three/webgpu";
import { latLonToXZ, worldToChunk } from "../coords.js";
import { fetchChunkOsm } from "../osm.js";

const BEACON_HEIGHT = 70;
const ENTER_RADIUS = 16; // metres: the quest card opens
const EXIT_RADIUS = 24; // hysteresis so the card does not flicker at the edge
const SNAP_MAX_DIST = 350;

function gradientTexture() {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.08, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.22)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMaterials(types) {
  const fade = gradientTexture();
  const mats = {};
  for (const [id, t] of Object.entries(types)) {
    const color = new THREE.Color(t.color);
    const common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
    mats[id] = {
      column: new THREE.MeshBasicMaterial({ ...common, color: color.clone().multiplyScalar(2.2), alphaMap: fade, side: THREE.DoubleSide }),
      core: new THREE.MeshBasicMaterial({ ...common, color: color.clone().multiplyScalar(4.5), alphaMap: fade }),
      ring: new THREE.MeshBasicMaterial({ ...common, color: color.clone().multiplyScalar(1.6), opacity: 0.85, side: THREE.DoubleSide }),
    };
  }
  return mats;
}

// Nearest point on any water outline of the quest's chunk (and its neighbours) — puts the Deûle beacon on the bank.
async function nearestWaterPoint(x, z) {
  const { cx, cz } = worldToChunk(x, z);
  let best = null;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      let osm;
      try {
        osm = await fetchChunkOsm(cx + dx, cz + dz);
      } catch {
        continue;
      }
      for (const w of osm.waters || []) {
        const pts = w.coords.map(([lat, lon]) => latLonToXZ(lat, lon));
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const abx = b.x - a.x;
          const abz = b.z - a.z;
          const len2 = abx * abx + abz * abz || 1;
          const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
          const px = a.x + abx * t;
          const pz = a.z + abz * t;
          const d = Math.hypot(px - x, pz - z);
          if (d < SNAP_MAX_DIST && (!best || d < best.d)) best = { x: px, z: pz, d };
        }
      }
    }
  }
  return best;
}

export function createBeacons({ scene, data }) {
  const mats = makeMaterials(data.types);
  const columnGeo = new THREE.CylinderGeometry(2.2, 2.2, BEACON_HEIGHT, 20, 1, true);
  columnGeo.translate(0, BEACON_HEIGHT / 2, 0);
  const coreGeo = new THREE.CylinderGeometry(0.35, 0.35, BEACON_HEIGHT, 8, 1, true);
  coreGeo.translate(0, BEACON_HEIGHT / 2, 0);
  const ringGeo = new THREE.RingGeometry(ENTER_RADIUS - 0.9, ENTER_RADIUS, 64);
  ringGeo.rotateX(-Math.PI / 2);

  const group = new THREE.Group();
  group.name = "odyssee-beacons";
  scene.add(group);

  const beacons = [];
  for (const q of data.quests) {
    if (q.lat == null || q.locked) continue;
    const pos = latLonToXZ(q.lat, q.lon);
    const m = mats[q.type];
    const root = new THREE.Group();
    root.position.set(pos.x, 0, pos.z);
    const column = new THREE.Mesh(columnGeo, m.column);
    const core = new THREE.Mesh(coreGeo, m.core);
    const ring = new THREE.Mesh(ringGeo, m.ring.clone()); // own material: opacity follows this beacon's distance
    ring.position.y = 0.06;
    for (const mesh of [column, core, ring]) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = true;
      mesh.renderOrder = 10;
      root.add(mesh);
    }
    group.add(root);
    beacons.push({ quest: q, root, column, ring, x: pos.x, z: pos.z, snapped: q.snap !== "water", snapping: false, phase: Math.random() * 6.28 });
  }

  let current = null; // quest whose zone the player stands in
  let t = 0;
  let snapTimer = 0;

  function trySnap() {
    for (const b of beacons) {
      if (b.snapped || b.snapping) continue;
      b.snapping = true;
      nearestWaterPoint(b.x, b.z).then((p) => {
        b.snapping = false;
        if (!p) return; // chunk not reachable yet, retry later
        b.snapped = true;
        b.x = p.x;
        b.z = p.z;
        b.root.position.set(p.x, 0, p.z);
      });
    }
  }

  return {
    beacons,
    group,
    get current() {
      return current;
    },
    /** Forget the zone we are in (after a flight, so arriving inside a zone counts as entering it). */
    clearCurrent() {
      current = null;
    },
    position(questId) {
      const b = beacons.find((x) => x.quest.id === questId);
      return b ? { x: b.x, z: b.z } : null;
    },
    /** Returns { nearest, distance, entered, exited } — events are null unless they happened this frame. */
    update(dt, px, pz, camera) {
      t += dt;
      snapTimer -= dt;
      if (snapTimer <= 0) {
        snapTimer = 1.5;
        trySnap();
      }

      let nearest = null;
      let nearestD = Infinity;
      for (const b of beacons) {
        const d = Math.hypot(b.x - px, b.z - pz);
        if (d < nearestD) {
          nearestD = d;
          nearest = b;
        }
        // Gentle breathing; the column thins with distance so far beacons stay elegant, near ones read as a zone.
        const pulse = 0.85 + 0.15 * Math.sin(t * 1.6 + b.phase);
        const near = THREE.MathUtils.clamp(1 - d / 140, 0, 1);
        const w = 0.55 + 0.45 * (1 - near);
        b.column.scale.set(w * pulse, 1, w * pulse);
        b.ring.material.opacity = 0.35 + 0.5 * near;
        b.ring.rotation.y = t * 0.15;
      }

      let entered = null;
      let exited = null;
      if (current) {
        const b = beacons.find((x) => x.quest.id === current.id);
        if (!b || Math.hypot(b.x - px, b.z - pz) > EXIT_RADIUS) {
          exited = current;
          current = null;
        }
      }
      if (!current && nearest && nearestD < ENTER_RADIUS) {
        current = nearest.quest;
        entered = current;
      }
      return { nearest: nearest?.quest ?? null, distance: nearestD, nearestPos: nearest ? { x: nearest.x, z: nearest.z } : null, entered, exited };
    },
  };
}
