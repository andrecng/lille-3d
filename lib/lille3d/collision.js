// Fast 2D circle-vs-building-polygon collision + camera wall raycast

function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return { x: ax, z: az };
  let t = ((px - ax) * dx + (pz - az) * dz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return { x: ax + t * dx, z: az + t * dz };
}

function pointInPolygon(px, pz, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, zi = pts[i].z;
    const xj = pts[j].x, zj = pts[j].z;
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentIntersectionT(p0x, p0z, p1x, p1z, q0x, q0z, q1x, q1z) {
  const rx = p1x - p0x;
  const rz = p1z - p0z;
  const sx = q1x - q0x;
  const sz = q1z - q0z;
  const denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-8) return null;
  const qpx = q0x - p0x;
  const qpz = q0z - p0z;
  const t = (qpx * sz - qpz * sx) / denom;
  const u = (qpx * rz - qpz * rx) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return t;
  return null;
}

export function resolveBuildingCollisions(x, z, radius, loadedChunks) {
  let nx = x;
  let nz = z;
  let hit = false;

  for (const chunk of loadedChunks.values()) {
    if (!chunk.colliders) continue;
    for (const c of chunk.colliders) {
      if (
        nx + radius < c.minX ||
        nx - radius > c.maxX ||
        nz + radius < c.minZ ||
        nz - radius > c.maxZ
      ) {
        continue;
      }

      const pts = c.pts;
      let minDistSq = Infinity;
      let bestX = nx;
      let bestZ = nz;

      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const cp = closestPointOnSegment(nx, nz, a.x, a.z, b.x, b.z);
        const dx = nx - cp.x;
        const dz = nz - cp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) {
          minDistSq = dSq;
          bestX = cp.x;
          bestZ = cp.z;
        }
      }

      const inside = pointInPolygon(nx, nz, pts);
      if (inside) {
        const dx = bestX - nx;
        const dz = bestZ - nz;
        const d = Math.hypot(dx, dz) || 1;
        nx = bestX + (dx / d) * radius;
        nz = bestZ + (dz / d) * radius;
        hit = true;
      } else if (minDistSq < radius * radius) {
        const d = Math.sqrt(minDistSq) || 0.0001;
        const push = radius - d;
        nx += ((nx - bestX) / d) * push;
        nz += ((nz - bestZ) / d) * push;
        hit = true;
      }
    }
  }

  return { x: nx, z: nz, hit };
}

// Pull camera forward if a building wall sits between target and desired camera position
export function resolveCameraWallCollision(fromX, fromZ, toX, toZ, loadedChunks) {
  const minX = Math.min(fromX, toX) - 1;
  const maxX = Math.max(fromX, toX) + 1;
  const minZ = Math.min(fromZ, toZ) - 1;
  const maxZ = Math.max(fromZ, toZ) + 1;

  let bestT = 1.0;

  for (const chunk of loadedChunks.values()) {
    if (!chunk.colliders) continue;
    for (const c of chunk.colliders) {
      if (c.maxX < minX || c.minX > maxX || c.maxZ < minZ || c.minZ > maxZ) continue;
      const pts = c.pts;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const t = segmentIntersectionT(fromX, fromZ, toX, toZ, a.x, a.z, b.x, b.z);
        if (t !== null && t < bestT) {
          bestT = t;
        }
      }
    }
  }

  if (bestT < 1.0) {
    const safeT = Math.max(0.18, bestT - 0.12);
    return {
      x: fromX + (toX - fromX) * safeT,
      z: fromZ + (toZ - fromZ) * safeT,
    };
  }
  return { x: toX, z: toZ };
}
