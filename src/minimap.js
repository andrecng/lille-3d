export function findNearestStreetName(x, z, loadedChunks) {
  let bestDistSq = 32 * 32;
  let bestName = "";

  for (const chunk of loadedChunks.values()) {
    if (!chunk.minimapRoads) continue;
    for (const r of chunk.minimapRoads) {
      if (!r.name || r.pts.length < 2) continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i];
        const b = r.pts[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lenSq = dx * dx + dz * dz || 1;
        let t = ((x - a.x) * dx + (z - a.z) * dz) / lenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const cx = a.x + dx * t;
        const cz = a.z + dz * t;
        const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestName = r.name;
        }
      }
    }
  }
  return bestName;
}

export function drawMapCanvas(
  ctx,
  width,
  height,
  centerPos,
  playerPos,
  playerYaw,
  carPos,
  loadedChunks,
  { scale = 0.55, showAllLabels = false } = {}
) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0f1522";
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;

  const toMapX = (wx) => cx + (wx - centerPos.x) * scale;
  const toMapY = (wz) => cy + (wz - centerPos.z) * scale;

  // Buildings
  ctx.fillStyle = "rgba(148, 163, 184, 0.3)";
  for (const chunk of loadedChunks.values()) {
    if (!chunk.minimapBuildings) continue;
    for (const pts of chunk.minimapBuildings) {
      if (pts.length < 3) continue;
      const sx0 = toMapX(pts[0].x);
      const sy0 = toMapY(pts[0].z);
      if (sx0 < -50 || sx0 > width + 50 || sy0 < -50 || sy0 > height + 50) continue;

      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(toMapX(pts[i].x), toMapY(pts[i].z));
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  // Roads
  for (const chunk of loadedChunks.values()) {
    if (!chunk.minimapRoads) continue;
    for (const road of chunk.minimapRoads) {
      if (road.pts.length < 2) continue;
      ctx.strokeStyle = road.isPed ? "rgba(226, 232, 240, 0.24)" : "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = Math.max(1, road.width * scale * 0.52);
      ctx.beginPath();
      ctx.moveTo(toMapX(road.pts[0].x), toMapY(road.pts[0].z));
      for (let i = 1; i < road.pts.length; i++) {
        ctx.lineTo(toMapX(road.pts[i].x), toMapY(road.pts[i].z));
      }
      ctx.stroke();
    }
  }

  // Street names with anti-overlap grid
  const placed = [];
  const minDist = showAllLabels ? 56 : 44;
  ctx.font = showAllLabels
    ? "600 11px -apple-system, BlinkMacSystemFont, sans-serif"
    : "600 9px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const seenNames = new Set();
  for (const chunk of loadedChunks.values()) {
    if (!chunk.streetLabels) continue;
    for (const lbl of chunk.streetLabels) {
      if (!showAllLabels && !lbl.isMajor) continue;
      const sx = toMapX(lbl.x);
      const sy = toMapY(lbl.z);
      if (sx < 24 || sx > width - 24 || sy < 18 || sy > height - 18) continue;
      if (seenNames.has(lbl.name)) continue;

      let tooClose = false;
      for (const p of placed) {
        if (Math.hypot(p.x - sx, p.y - sy) < minDist) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      seenNames.add(lbl.name);
      placed.push({ x: sx, y: sy });

      const shortName = lbl.name.length > 22 ? lbl.name.slice(0, 20) + "…" : lbl.name;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(10, 14, 22, 0.9)";
      ctx.strokeText(shortName, sx, sy);
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(shortName, sx, sy);
    }
  }

  // Car marker
  const carMX = toMapX(carPos.x);
  const carMY = toMapY(carPos.z);
  if (carMX >= 4 && carMX <= width - 4 && carMY >= 4 && carMY <= height - 4) {
    ctx.fillStyle = "#3b82f6";
    ctx.beginPath();
    ctx.arc(carMX, carMY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Player directional arrow
  const pMX = toMapX(playerPos.x);
  const pMY = toMapY(playerPos.z);
  ctx.save();
  ctx.translate(pMX, pMY);
  ctx.rotate(-playerYaw + Math.PI);
  ctx.fillStyle = "#ff6b35";
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}
