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
export function buildHippedRoof(outer, holes, base, pitch, maxRise) {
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

  const make = (pos, nor, uv) => {
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
  };
  return { slopes: make(sPos, sNor, sUv), flats: make(fPos, fNor, fUv), rise };
}
