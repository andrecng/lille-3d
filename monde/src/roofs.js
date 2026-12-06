// Pitched roofs from any OSM footprint, holes (courtyards) included.
//
// The straight skeleton of the footprint gives, for every wall edge, the roof face that rises from it at one
// pitch (a hipped roof on any shape). Big footprints would rise into absurd pyramids, so the roof is cut at a
// maximum height and closed with a flat top: the broken-top slate roof of Lille's large blocks.
// Faces are clipped exactly against that plane (no triangle is bent through it).
import * as THREE from "three/webgpu";
import { SkeletonBuilder } from "straight-skeleton";

export const roofsReady = SkeletonBuilder.init();

function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.z - q.x * p.z;
  }
  return a / 2;
}

/** Ring of {x,z} → closed [[x, y], ...] in the orientation the skeleton wants. */
function ringFor(pts, ccw) {
  const ring = pts.map((p) => [p.x, p.z]);
  const isCcw = signedArea(pts) > 0;
  if (isCcw !== ccw) ring.reverse();
  ring.push(ring[0].slice());
  return ring;
}

// Clips a convex-or-not planar polygon (array of [x, z, h]) to h <= cap (keepBelow) or h >= cap.
function clipByHeight(poly, cap, keepBelow) {
  const out = [];
  const inside = (p) => (keepBelow ? p[2] <= cap : p[2] >= cap);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (cap - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, cap]);
    }
  }
  return out.length >= 3 ? out : null;
}

function triangulate(poly2d) {
  const contour = poly2d.map((p) => new THREE.Vector2(p[0], p[1]));
  return THREE.ShapeUtils.triangulateShape(contour, []);
}

/**
 * @param outer   footprint [{x, z}], any orientation, not closed
 * @param holes   courtyard rings [[{x, z}]]
 * @param base    eave height (m)
 * @param pitch   roof pitch (radians)
 * @param maxRise height where the roof is cut flat (m)
 * @returns { slopes: BufferGeometry, flats: BufferGeometry|null, rise } or null if the skeleton failed
 */
export function buildHippedRoof(outer, holes, base, pitch, maxRise, opts = {}) {
  let skeleton = null;
  try {
    const rings = [ringFor(outer, true), ...holes.map((h) => ringFor(h, false))];
    skeleton = SkeletonBuilder.buildFromPolygon(rings);
  } catch (e) {
    skeleton = null;
  }
  if (!skeleton) return null;

  const k = Math.tan(pitch);
  const slopeLen = 1 / Math.sin(pitch); // metres of roof per metre of rise
  const verts = skeleton.vertices;
  const sPos = [], sNor = [], sUv = [];
  const fPos = [], fNor = [], fUv = [];
  let rise = 0;
  const extras = new RoofExtras();
  const rand = mulberry(opts.seed ?? 1);
  let ridgeTop = null;

  for (const face of skeleton.polygons) {
    const poly = face.map((i) => [verts[i][0], verts[i][1], verts[i][2] * k]);
    if (poly.length < 3) continue;
    for (const p of poly) rise = Math.max(rise, Math.min(p[2], maxRise));

    // The face's eave edge: the two vertices at time 0. Its direction lays the tile rows.
    let e0 = null, e1 = null;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (a[2] < 1e-6 && b[2] < 1e-6) { e0 = a; e1 = b; break; }
    }
    if (!e0) continue;
    const ex = e1[0] - e0[0], ez = e1[1] - e0[1];
    const el = Math.hypot(ex, ez) || 1;
    const ux = ex / el, uz = ez / el;

    // the inward horizontal direction of this face (from the eave toward the ridge)
    let cx = 0, cz = 0;
    for (const p of poly) { cx += p[0]; cz += p[1]; }
    cx /= poly.length; cz /= poly.length;
    let ix = -uz, iz = ux;
    if ((cx - (e0[0] + e1[0]) / 2) * ix + (cz - (e0[1] + e1[1]) / 2) * iz < 0) { ix = -ix; iz = -iz; }
    for (const p of poly) if (!ridgeTop || p[2] > ridgeTop[2]) ridgeTop = p;

    // Dormers: one per ~2.8 m of eave on long faces of tall roofs, kept clear of the hips.
    if (opts.dormers && el > 4.2 && Math.min(maxRise, poly.reduce((m, p) => Math.max(m, p[2]), 0)) > 2.6) {
      const count = Math.floor((el - 2.4) / 2.8);
      const start = (el - (count - 1) * 2.8) / 2;
      for (let i = 0; i < count; i++) {
        if (!opts.formalDormers && rand() < 0.15) continue;
        extras.dormer(e0[0] + ux * (start + i * 2.8), e0[1] + uz * (start + i * 2.8), ux, uz, ix, iz, base, k, opts.formalDormers);
      }
    }

    const below = clipByHeight(poly, maxRise, true);
    if (below) {
      // Plane normal from the eave direction and the up-slope direction.
      // Face normal by Newell's method (robust for any planar polygon), in world axes (x, y=height, z).
      const n = new THREE.Vector3();
      for (let i = 0; i < below.length; i++) {
        const p = below[i], q = below[(i + 1) % below.length];
        // p = [x, z, h] → world (x, h, z)
        n.x += (p[2] - q[2]) * (p[1] + q[1]);
        n.y += (p[1] - q[1]) * (p[0] + q[0]);
        n.z += (p[0] - q[0]) * (p[2] + q[2]);
      }
      n.normalize();
      if (n.y < 0) n.negate();
      const tris = triangulate(below.map((p) => [p[0], p[1]]));
      for (const t of tris) {
        // Keep counter-clockwise when seen from above (+y): check the 2D winding in x/z.
        const [i0, i1, i2] = t;
        const A = below[i0], B = below[i1], C = below[i2];
        const cross = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        const order = cross < 0 ? [A, B, C] : [A, C, B];
        for (const p of order) {
          sPos.push(p[0], base + p[2], p[1]);
          sNor.push(n.x, n.y, n.z);
          // u along the eave, v up the slope (both in metres)
          sUv.push((p[0] - e0[0]) * ux + (p[1] - e0[1]) * uz, p[2] * slopeLen);
        }
      }
    }
    const above = clipByHeight(poly, maxRise, false);
    if (above) {
      const tris = triangulate(above.map((p) => [p[0], p[1]]));
      for (const t of tris) {
        const [A, B, C] = t.map((i) => above[i]);
        const cross = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        const order = cross < 0 ? [A, B, C] : [A, C, B];
        for (const p of order) {
          fPos.push(p[0], base + maxRise, p[1]);
          fNor.push(0, 1, 0);
          fUv.push(p[0] * 0.25, p[1] * 0.25);
        }
      }
    }
  }

  // One or two chimney stacks on the ridge
  if (opts.chimneys && ridgeTop && rise > 1.5) {
    const top = base + Math.min(ridgeTop[2], maxRise);
    extras.chimney(ridgeTop[0] + (rand() - 0.5) * 1.5, ridgeTop[1] + (rand() - 0.5) * 1.5, top - 0.4, 1.5 + rand() * 0.8);
    if (rand() < 0.5) {
      const o = outer[Math.floor(rand() * outer.length)];
      const x = o.x + (ridgeTop[0] - o.x) * 0.6, z = o.z + (ridgeTop[1] - o.z) * 0.6;
      extras.chimney(x, z, top - 0.6 - rise * 0.3, 1.8 + rand() * 0.6);
    }
  }

  const make = (pos, nor, uv) => {
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
  };
  return { slopes: make(sPos, sNor, sUv), flats: make(fPos, fNor, fUv), rise, ...extras.build(make) };
}

function mulberry(seed) {
  let a = (seed * 4294967296) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Dormers and chimneys, gathered into three meshes per roof: dormer fronts (window), shells (slate cheeks and
// little gable roofs) and chimneys (brick). Triangles are oriented by an outward hint, so normals are right.
class RoofExtras {
  constructor() {
    this.parts = { front: [[], [], []], shell: [[], [], []], chimney: [[], [], []] };
  }

  tri(kind, a, b, c, out, uvs) {
    const [P, N, U] = this.parts[kind];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const len = Math.hypot(...n) || 1;
    n = n.map((x) => x / len);
    let order = [a, b, c];
    let uvo = uvs;
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) {
      n = n.map((x) => -x);
      order = [a, c, b];
      uvo = [uvs[0], uvs[2], uvs[1]];
    }
    for (let i = 0; i < 3; i++) {
      P.push(...order[i]);
      N.push(...n);
      U.push(...uvo[i]);
    }
  }

  quad(kind, a, b, c, d, out, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    this.tri(kind, a, b, c, out, [uvs[0], uvs[1], uvs[2]]);
    this.tri(kind, a, c, d, out, [uvs[0], uvs[2], uvs[3]]);
  }

  /** (x, z) on the eave line, (ux, uz) along the eave, (ix, iz) inward; k = tan(pitch). */
  dormer(x, z, ux, uz, ix, iz, base, k, formal) {
    const w = formal ? 0.57 : 0.68, s = formal ? 0.68 : 0.45;
    const hf = formal ? 1.80 : 1.55, ridge = formal ? 0.72 : 0.62, over = 0.12;
    const zr = s * k; // roof height at the dormer front
    const zt = zr + hf;
    const dt = zt / k; // depth where the cheek tops meet the roof
    const dr = (zt + ridge) / k;
    const P = (along, inward, h) => [x + ux * along + ix * inward, base + h, z + uz * along + iz * inward];
    const outF = [-ix, 0, -iz];
    // front with its window (u across 0..1, v up 0..1)
    this.quad("front", P(-w, s, zr), P(w, s, zr), P(w, s, zt), P(-w, s, zt), outF);
    // cheeks
    this.tri("shell", P(-w, s, zr), P(-w, s, zt), P(-w, dt, zt), [-ux, 0, -uz], [[0, 0], [0, 1], [1, 1]]);
    this.tri("shell", P(w, s, zr), P(w, s, zt), P(w, dt, zt), [ux, 0, uz], [[0, 0], [0, 1], [1, 1]]);
    // little gable on the front, above the window
    this.tri("front", P(-w - over, s - over, zt), P(w + over, s - over, zt), P(0, s - over, zt + ridge), outF, [[0, 1], [1, 1], [0.5, 1]]);
    // two roof planes, from the front overhang back into the main roof
    const metres = (a, b) => [[0, 0], [Math.hypot(w + over, ridge), 0], [Math.hypot(w + over, ridge), dr - s + over], [0, dt - s + over]];
    this.quad("shell", P(-w - over, s - over, zt), P(0, s - over, zt + ridge), P(0, dr, zt + ridge), P(-w - over, dt, zt),
      [-ux * 0.6, 0.8, -uz * 0.6], metres());
    this.quad("shell", P(w + over, s - over, zt), P(0, s - over, zt + ridge), P(0, dr, zt + ridge), P(w + over, dt, zt),
      [ux * 0.6, 0.8, uz * 0.6], metres());
  }

  chimney(x, z, y0, h) {
    const a = 0.38, b = 0.55;
    const c = (dx, dy, dz) => [x + dx, y0 + dy, z + dz];
    const faces = [
      [[-a, 0, -b], [a, 0, -b], [a, h, -b], [-a, h, -b], [0, 0, -1], 2 * a],
      [[a, 0, b], [-a, 0, b], [-a, h, b], [a, h, b], [0, 0, 1], 2 * a],
      [[-a, 0, b], [-a, 0, -b], [-a, h, -b], [-a, h, b], [-1, 0, 0], 2 * b],
      [[a, 0, -b], [a, 0, b], [a, h, b], [a, h, -b], [1, 0, 0], 2 * b],
    ];
    for (const [p, q, r, t, out, wdt] of faces) {
      this.quad("chimney", c(...p), c(...q), c(...r), c(...t), out, [[0, 0], [wdt, 0], [wdt, h], [0, h]]);
    }
    // stone cap
    const t = h + 0.12, e = 0.08;
    this.quad("chimney", c(-a - e, t, -b - e), c(a + e, t, -b - e), c(a + e, t, b + e), c(-a - e, t, b + e), [0, 1, 0],
      [[0, 0], [0.3, 0], [0.3, 0.3], [0, 0.3]]);
    for (const [p, q, out] of [
      [[-a - e, -b - e], [a + e, -b - e], [0, 0, -1]], [[a + e, b + e], [-a - e, b + e], [0, 0, 1]],
      [[-a - e, b + e], [-a - e, -b - e], [-1, 0, 0]], [[a + e, -b - e], [a + e, b + e], [1, 0, 0]],
    ]) {
      this.quad("chimney", c(p[0], h, p[1]), c(q[0], h, q[1]), c(q[0], t, q[1]), c(p[0], t, p[1]), out,
        [[0, 0], [0.3, 0], [0.3, 0.05], [0, 0.05]]);
    }
  }

  build(make) {
    const out = {};
    for (const [name, [P, N, U]] of Object.entries(this.parts)) out[name] = make(P, N, U);
    return { dormerFronts: out.front, dormerShells: out.shell, chimneys: out.chimney };
  }
}
