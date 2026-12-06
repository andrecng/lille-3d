import * as THREE from "three/webgpu";
import { latLonToXZ } from "./coords.js";
import { buildHippedRoof } from "./roofs.js";

export const BOURSE_EAVE = 10.1;
export const VOIX_EAVE = 17.1;
export const BOURSE_PARTS = new Set([115150400, 115150430, 211701730, 838005656, 838005657, 838005658]);

// Collapse cadastral subdivisions along a straight frontage. Material bays follow the whole side.
function streetRing(points, tolerance) {
  const ring = points.slice();
  if (ring.length > 3 && Math.hypot(ring[0].x - ring.at(-1).x, ring[0].z - ring.at(-1).z) < 0.05) ring.pop();
  for (let i = ring.length - 1; i >= 0 && ring.length > 3; i--) {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
    const dx = c.x - a.x, dz = c.z - a.z;
    if (Math.abs(dx * (b.z - a.z) - dz * (b.x - a.x)) < tolerance * Math.hypot(dx, dz)) ring.splice(i, 1);
  }
  return ring;
}

function facades(ring, courtyard = false) {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    area += a.x * b.z - a.z * b.x;
  }
  const sign = (area < 0) !== courtyard ? 1 : -1;
  return ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const width = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / width, uz = (b.z - a.z) / width;
    const nx = -uz * sign, nz = ux * sign;
    return {
      width, nx, nz, reverse: sign < 0, angle: Math.atan2(-uz, ux),
      point: (x, y, d = 0) => [a.x + ux * x + nx * d, y, a.z + uz * x + nz * d],
    };
  });
}

function translated(geometry, out, position, angle = 0) {
  geometry.rotateY(angle);
  geometry.translate(...position);
  out.push(geometry.index ? geometry.toNonIndexed() : geometry);
}

function box(out, side, x, y, d, w, h, depth, angle = 0) {
  translated(new THREE.BoxGeometry(w, h, depth), out, side.point(x, y, d), side.angle + angle);
}

// A polygon in elevation with contiguous bay coordinates, independent of cadastral edge lengths.
function elevation(side, points, bays, type, out, depth = 0) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));
  const positions = g.attributes.position;
  const uv = g.attributes.uv;
  const normal = g.attributes.normal;
  const center = new Float32Array(positions.count).fill(bays / 2);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i);
    positions.setXYZ(i, ...side.point(x, y, depth));
    uv.setXY(i, x / side.width * bays, y);
    normal.setXYZ(i, side.nx, 0, side.nz);
  }
  const index = g.index;
  if (side.reverse) {
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, b);
    }
  }
  g.setAttribute("aHeritage", new THREE.BufferAttribute(new Float32Array(positions.count).fill(type), 1));
  g.setAttribute("aMiddleBay", new THREE.BufferAttribute(center, 1));
  out.push(g.toNonIndexed());
}

const LANTERN = latLonToXZ(50.636966, 3.064109);

function bourseLantern({ stone, slate, brick, gold }) {
  const origin = (h) => [LANTERN.x, h, LANTERN.z];
  const ring = (out, top, bottom, h, y) => translated(new THREE.CylinderGeometry(top, bottom, h, 8), out, origin(y), Math.PI / 8);
  ring(brick, 1.77, 1.95, 4.1, 15.05);
  ring(stone, 1.98, 1.81, 0.25, 16.95);
  ring(stone, 1.78, 1.92, 0.24, 17.27);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    const x = LANTERN.x + Math.cos(a) * 1.42, z = LANTERN.z + Math.sin(a) * 1.42;
    translated(new THREE.BoxGeometry(0.19, 2.45, 0.19), brick, [x, 18.5, z], -a);
  }
  ring(stone, 1.66, 1.84, 0.22, 19.72);
  translated(new THREE.LatheGeometry([
    [1.71, 0], [1.51, 0.19], [1.12, 0.40], [0.81, 0.70], [0.61, 1.25], [0.5, 1.39], [0.4, 1.47],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 16), slate, origin(19.81));
  ring(stone, 0.36, 0.49, 0.2, 21.3);
  ring(slate, 0.14, 0.35, 1.18, 21.95);
  ring(stone, 0.23, 0.27, 0.19, 22.56);
  translated(new THREE.CapsuleGeometry(0.13, 0.42, 3, 8), gold, origin(22.96));
  translated(new THREE.SphereGeometry(0.13, 8, 6), gold, origin(23.34));
  const raisedArm = new THREE.CapsuleGeometry(0.046, 0.34, 2, 6);
  raisedArm.rotateZ(-0.45);
  translated(raisedArm, gold, [LANTERN.x + 0.13, 23.27, LANTERN.z]);
}

export function buildOldExchange(points, holes, meshes) {
  const outer = streetRing(points, 0.44);
  const inner = holes.map((ring) => streetRing(ring, 0.21));
  const { walls, stone, slate, dormers } = meshes;
  for (const [ring, courtyard] of [[outer, false], ...inner.map((ring) => [ring, true])]) {
    for (const side of facades(ring, courtyard)) {
      const { width } = side;
      const bays = Math.max(1, courtyard ? Math.round(width / 2.6) : 2 * Math.floor(width / 5.7) + 1);
      elevation(side, [[0, 0], [width, 0], [width, BOURSE_EAVE], [0, BOURSE_EAVE]], bays, courtyard ? 1 : 0, walls);
      for (const [y, h, d] of [[0.45, 0.24, 0.1], [3.76, 0.23, 0.18], [6.64, 0.13, 0.12], [9.97, 0.2, 0.21], [10.19, 0.18, 0.28]]) {
        box(stone, side, width / 2, y, 0, width + d, h, d * 2);
      }
      if (!courtyard) {
        for (const f of [0.22, 0.73]) {
          box(meshes.brick, side, width * f, 15.28, -5.15, 1.0, 3.45, 1.32);
          box(stone, side, width * f, 17.03, -5.15, 1.18, 0.21, 1.5);
        }
      }
    }
  }
  const roof = buildHippedRoof(outer, inner, BOURSE_EAVE + 0.18, Math.PI * 0.28, 6.1, {
    seed: 0.74, dormers: true, formalDormers: true,
  });
  if (roof) {
    for (const g of [roof.slopes, roof.flats, roof.dormerShells]) if (g) slate.push(g);
    if (roof.dormerFronts) dormers.push(roof.dormerFronts);
  }
  bourseLantern(meshes);
}

const VOIX_FRONT = latLonToXZ(50.636526, 3.064056);

export function buildVoixDuNord(points, { walls, stone, gold, dark, sign }) {
  const clearFront = facades(streetRing(points, 0.65))
    .filter((side) => side.width > 12 && side.nx < -0.3 && side.nz < -0.35)
    .sort((a, b) => distanceToVoix(a) - distanceToVoix(b))[0];
  if (!clearFront || distanceToVoix(clearFront) > 8) return;
  const side = clearFront;
  const { width } = side;
  const rise = width * 0.64;
  const n = 12;
  const step = width / (2 * n + 2);
  const middle = width / 2;
  const edge = [[0, VOIX_EAVE]];
  for (let i = 0; i < n; i++) {
    const x = step * (i + 1), y = VOIX_EAVE + rise * i / n;
    edge.push([x, y], [x, y + rise / n]);
  }
  const contour = [[0, 0], ...edge, ...edge.slice().reverse().map(([x, y]) => [width - x, y]), [width, 0]];
  elevation(side, contour, 7, 2, walls, 0.18);
  // Solid rear face and the thin copings read against the sky from the drone camera.
  for (let i = 0; i < n; i++) {
    const w = width - step * (i + 1) * 2;
    const h = rise / n;
    box(stone, side, middle, VOIX_EAVE + h * (i + 0.5), -0.19, w, h, 0.68);
    box(stone, side, middle, VOIX_EAVE + h * (i + 1), -0.12, w + 0.08, 0.11, 0.88);
  }
  for (let i = 0; i <= 7; i++) {
    const x = (0.13 + i * (width - 0.26) / 7);
    box(stone, side, x, (VOIX_EAVE + 3.55) / 2, 0.25, 0.24, VOIX_EAVE - 3.55, 0.27);
    box(stone, side, x, VOIX_EAVE - 0.18, 0.29, 0.47, 0.38, 0.35);
  }
  box(stone, side, middle, 3.52, 0.38, width, 0.86, 0.64);
  box(dark, side, middle, 3.03, 0.51, width, 0.14, 0.86);
  translated(new THREE.PlaneGeometry(width * 0.92, 0.73), sign,
    side.point(middle, 3.56, 0.705), side.angle + (side.reverse ? Math.PI : 0));
  const crown = VOIX_EAVE + rise;
  box(stone, side, middle, crown + 0.36, 0, 1.8, 0.72, 1.42);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    const x = middle + Math.cos(a) * 0.43, d = Math.sin(a) * 0.43;
    translated(new THREE.CylinderGeometry(0.16, 0.30, 1.16, 10), gold, side.point(x, crown + 1.3, d));
    translated(new THREE.CapsuleGeometry(0.16, 0.35, 3, 8), gold, side.point(x, crown + 2.01, d));
    translated(new THREE.SphereGeometry(0.13, 10, 7), gold, side.point(x, crown + 2.41, d));
    const arm = new THREE.CapsuleGeometry(0.045, 0.47, 2, 6);
    arm.rotateZ(-0.6);
    translated(arm, gold, side.point(x - 0.23, crown + 2.35, d), a);
  }
  translated(new THREE.IcosahedronGeometry(0.20), gold, side.point(middle, crown + 2.87));
}

function distanceToVoix(side) {
  const [x, , z] = side.point(side.width / 2, 0);
  return Math.hypot(x - VOIX_FRONT.x, z - VOIX_FRONT.z);
}

// The clock faces belong to the separate CCI belfry, behind the Bourse from the square.
export function buildCommerceBelfry(points, { brick, slate, stone, dark }) {
  const ring = streetRing(points, 0.19);
  const center = ring.reduce((p, q) => ({ x: p.x + q.x / ring.length, z: p.z + q.z / ring.length }), { x: 0, z: 0 });
  const at = (y) => [center.x, y, center.z];
  const shaft = Math.min(7.7, Math.max(...ring.map((p) => Math.hypot(p.x - center.x, p.z - center.z))) * 1.65);
  const edge = facades(ring).reduce((a, b) => a.width > b.width ? a : b);
  const yaw = edge.angle;
  const square = (out, w, h, y) => translated(new THREE.BoxGeometry(w, h, w), out, at(y), yaw);
  square(brick, shaft, 33, 32.5);
  for (const [w, h, y] of [[1.05, 0.45, 37.4], [1.03, 0.65, 43.8], [1.08, 0.68, 49.2], [1.1, 0.30, 55.8], [1.07, 0.43, 61.2]]) {
    square(stone, shaft * w, h, y);
  }
  square(stone, shaft * 0.99, 6.4, 52.6);
  square(brick, shaft * 0.87, 5.4, 58.6);
  const rot = (x, y, z, a) => [center.x + x * Math.cos(a) + z * Math.sin(a), y, center.z - x * Math.sin(a) + z * Math.cos(a)];
  const disc = (out, radius, depth, y, z, a) => {
    const geometry = new THREE.CylinderGeometry(radius, radius, depth, 24);
    geometry.rotateX(Math.PI / 2);
    translated(geometry, out, rot(0, y, z, a), a);
  };
  const cross = (out, w, h, d, x, y, z, a) => translated(new THREE.BoxGeometry(w, h, d), out, rot(x, y, z, a), a);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + yaw;
    for (const x of [-0.46, 0.46]) cross(stone, 0.58, 31, 0.27, shaft * x, 33.25, shaft / 2 + 0.02, a);
    disc(dark, 1.52, 0.11, 52.55, shaft * 0.5, a);
    disc(stone, 1.38, 0.13, 52.55, shaft * 0.5 + 0.06, a);
    for (let k = 0; k < 12; k++) {
      const p = k * Math.PI / 6;
      const marker = new THREE.BoxGeometry(0.095, 0.18, 0.04);
      marker.rotateZ(-p);
      translated(marker, dark, rot(Math.sin(p) * 1.13, 52.55 + Math.cos(p) * 1.13, shaft * 0.5 + 0.15, a), a);
    }
    cross(dark, 0.10, 0.94, 0.04, 0, 52.82, shaft * 0.5 + 0.17, a);
    cross(dark, 0.69, 0.13, 0.04, -0.30, 52.55, shaft * 0.5 + 0.17, a);
    for (const x of [-1.6, 0, 1.6]) {
      cross(dark, 0.98, 3.85, 0.11, x, 58.7, shaft * 0.44, a);
      cross(stone, 0.18, 4.1, 0.35, x + 0.59, 58.7, shaft * 0.45, a);
    }
  }
  const profile = [[3.8, 0], [3.7, 0.5], [2.8, 1.1], [1.95, 2.4], [1.72, 4.0], [1.18, 4.4], [0.92, 5.15], [0.6, 7.1], [0.19, 8.6]];
  translated(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16), slate, at(61.5));
  translated(new THREE.CylinderGeometry(0.05, 0.14, 3.4, 8), dark, at(71.3));
}

function ringCenter(points) {
  const ring = streetRing(points, 0.01);
  return ring.reduce((p, q) => ({ x: p.x + q.x / ring.length, z: p.z + q.z / ring.length }), { x: 0, z: 0 });
}

export function buildGoddess(points, stone, bronze) {
  const { x, z } = ringCenter(points);
  const place = (geometry, dx, y, dz, out = stone) => translated(geometry, out, [x + dx, y, z + dz]);
  const turned = (profile, sides, y, out) => place(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), 0, y, 0, out);
  turned([[1.89, 0.28], [1.89, 0.56], [1.71, 0.65], [1.62, 0.74], [1.62, 2.22], [1.53, 2.41],
    [1.42, 2.48], [1.38, 2.76], [1.04, 2.84], [1.0, 3.06], [0.83, 3.12]], 8, 0, stone);
  turned([[0.90, 0], [0.90, 0.16], [0.76, 0.27], [0.64, 0.43]], 32, 3.04, stone);
  const shaft = new THREE.CylinderGeometry(0.55, 0.63, 6.56, 80, 1, true);
  const vertices = shaft.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const px = vertices.getX(i), pz = vertices.getZ(i);
    const flute = 1 - 0.075 * Math.max(0, Math.cos(Math.atan2(pz, px) * 20));
    vertices.setX(i, px * flute);
    vertices.setZ(i, pz * flute);
  }
  shaft.computeVertexNormals();
  place(shaft, 0, 6.73, 0);
  turned([[0.56, 0], [0.64, 0.06], [0.70, 0.14], [0.70, 0.30], [0.82, 0.34], [0.85, 0.51],
    [0.85, 0.61], [0.61, 0.64]], 32, 9.91, stone);
  turned([[0.40, 0], [0.39, 0.14], [0.33, 0.19]], 20, 10.51, bronze);

  const dress = new THREE.LatheGeometry([[0.31, 0], [0.35, 0.29], [0.31, 0.76], [0.22, 1.18], [0.22, 1.45], [0.16, 1.62]]
    .map(([r, y]) => new THREE.Vector2(r, y)), 24);
  const cloth = dress.attributes.position;
  for (let i = 0; i < cloth.count; i++) {
    const px = cloth.getX(i), pz = cloth.getZ(i), y = cloth.getY(i);
    const fold = 1 + 0.12 * Math.sin(Math.atan2(pz, px) * 8 + y * 1.8);
    cloth.setX(i, px * fold);
    cloth.setZ(i, pz * fold);
  }
  dress.computeVertexNormals();
  place(dress, 0, 10.66, 0, bronze);
  const head = new THREE.SphereGeometry(0.157, 12, 8).scale(0.90, 1.19, 0.98);
  place(head, 0.032, 12.33, 0, bronze);
  turned([[0.14, 0], [0.15, 0.11], [0.13, 0.13]], 10, 12.43, bronze);

  const limb = (start, end, radius) => {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const g = new THREE.CapsuleGeometry(radius, direction.length(), 2, 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
    place(g, ...a.lerp(b, 0.5).toArray(), bronze);
  };
  limb([-0.16, 12.05, 0.015], [-0.31, 11.69, 0.085], 0.08);
  limb([-0.31, 11.69, 0.085], [-0.37, 11.44, 0.31], 0.053);
  limb([0.16, 12.04, 0], [0.35, 11.74, 0.08], 0.078);
  limb([0.35, 11.74, 0.08], [0.49, 11.48, 0.13], 0.052);
  limb([-0.46, 11.53, 0.28], [0.14, 11.29, 0.48], 0.024);
}

export function buildBasinRim(points, out) {
  const center = ringCenter(points);
  const ring = streetRing(points, 0.015);
  const vertices = [];
  const profile = [[0.10, 0.08], [0.10, 0.39], [0.04, 0.47], [-0.34, 0.47], [-0.40, 0.40], [-0.40, 0.27]];
  const offset = (p, [d, y]) => {
    const x = p.x - center.x, z = p.z - center.z, r = Math.hypot(x, z);
    return [p.x + x / r * d, y, p.z + z / r * d];
  };
  for (const side of facades(ring)) {
    const [ax, , az] = side.point(0, 0), [bx, , bz] = side.point(side.width, 0);
    const a = { x: ax, z: az }, b = { x: bx, z: bz };
    for (let i = 1; i < profile.length; i++) {
      const p = offset(a, profile[i - 1]), q = offset(b, profile[i - 1]);
      const r = offset(b, profile[i]), s = offset(a, profile[i]);
      vertices.push(...(side.reverse ? [p, r, q, p, s, r] : [p, q, r, p, r, s]).flat());
    }
  }
  const rim = new THREE.BufferGeometry();
  rim.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  rim.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(vertices.length / 3 * 2), 2));
  rim.computeVertexNormals();
  out.push(rim);
}
