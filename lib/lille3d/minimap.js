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
  {
    scale = 0.55,
    showAllLabels = false,
    dpr = 1,
    questPoints = [],
    highlightQuestId = null,
    routePoints = [],
  } = {}
) {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  if (dpr !== 1) {
    ctx.scale(dpr, dpr);
  }

  const w = width / dpr;
  const h = height / dpr;
  const cx = w / 2;
  const cy = h / 2;

  // Deep Odyssée night-slate background
  ctx.fillStyle = "#0b161d";
  ctx.fillRect(0, 0, w, h);

  const toMapX = (wx) => cx + (wx - centerPos.x) * scale;
  const toMapY = (wz) => cy + (wz - centerPos.z) * scale;

  // Buildings with crisp slate fill & subtle edge
  ctx.fillStyle = "#17252f";
  ctx.strokeStyle = "#223442";
  ctx.lineWidth = 0.6;
  for (const chunk of loadedChunks.values()) {
    if (!chunk.minimapBuildings) continue;
    for (const pts of chunk.minimapBuildings) {
      if (pts.length < 3) continue;
      const sx0 = toMapX(pts[0].x);
      const sy0 = toMapY(pts[0].z);
      if (sx0 < -50 || sx0 > w + 50 || sy0 < -50 || sy0 > h + 50) continue;

      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(toMapX(pts[i].x), toMapY(pts[i].z));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Smooth roads with visual hierarchy
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const chunk of loadedChunks.values()) {
    if (!chunk.minimapRoads) continue;
    for (const road of chunk.minimapRoads) {
      if (road.pts.length < 2) continue;
      if (road.isPed) {
        ctx.strokeStyle = "rgba(140, 168, 163, 0.22)";
      } else if (road.width >= 8) {
        ctx.strokeStyle = "rgba(214, 168, 110, 0.68)";
      } else {
        ctx.strokeStyle = "rgba(190, 210, 218, 0.45)";
      }
      ctx.lineWidth = Math.max(0.9, road.width * scale * 0.46);
      ctx.beginPath();
      ctx.moveTo(toMapX(road.pts[0].x), toMapY(road.pts[0].z));
      for (let i = 1; i < road.pts.length; i++) {
        ctx.lineTo(toMapX(road.pts[i].x), toMapY(road.pts[i].z));
      }
      ctx.stroke();
    }
  }

  // Street names only in expanded full map (never cluttered in compact minimap)
  if (showAllLabels) {
    const placed = [];
    const minDist = 56;
    ctx.font = "500 10.5px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const seenNames = new Set();
    for (const chunk of loadedChunks.values()) {
      if (!chunk.streetLabels) continue;
      for (const lbl of chunk.streetLabels) {
        const sx = toMapX(lbl.x);
        const sy = toMapY(lbl.z);
        if (sx < 24 || sx > w - 24 || sy < 18 || sy > h - 18) continue;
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

        const shortName =
          lbl.name.length > 22 ? lbl.name.slice(0, 20) + "…" : lbl.name;
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#0b161d";
        ctx.strokeText(shortName, sx, sy);
        ctx.fillStyle = "#d6e7e1";
        ctx.fillText(shortName, sx, sy);
      }
    }
  }

  // Local Odyssée quest beacons
  for (const qp of questPoints) {
    const qx = toMapX(qp.x);
    const qy = toMapY(qp.z);
    if (qx < -10 || qx > w + 10 || qy < -10 || qy > h + 10) continue;

    const highlighted = highlightQuestId && qp.quest?.id === highlightQuestId;
    if (highlighted) {
      ctx.fillStyle = "rgba(176, 237, 196, 0.22)";
      ctx.beginPath();
      ctx.arc(qx, qy, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = highlighted ? "#b0edc4" : "rgba(120, 228, 224, 0.55)";
    ctx.beginPath();
    ctx.arc(qx, qy, highlighted ? 3.5 : 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0b161d";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Active Lille street route path & arrival ring (sober GTA-style GPS line)
  if (routePoints.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = "rgba(9, 20, 26, 0.78)";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(toMapX(routePoints[0].x), toMapY(routePoints[0].z));
    for (let i = 1; i < routePoints.length; i++) {
      ctx.lineTo(toMapX(routePoints[i].x), toMapY(routePoints[i].z));
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(78, 168, 145, 0.88)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(toMapX(routePoints[0].x), toMapY(routePoints[0].z));
    for (let i = 1; i < routePoints.length; i++) {
      ctx.lineTo(toMapX(routePoints[i].x), toMapY(routePoints[i].z));
    }
    ctx.stroke();

    const dest = routePoints[routePoints.length - 1];
    const dx = toMapX(dest.x);
    const dy = toMapY(dest.z);
    ctx.fillStyle = "rgba(78, 168, 145, 0.22)";
    ctx.beginPath();
    ctx.arc(dx, dy, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#4ea891";
    ctx.beginPath();
    ctx.arc(dx, dy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0b161d";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // Discreet periwinkle car marker
  const carMX = toMapX(carPos.x);
  const carMY = toMapY(carPos.z);
  if (carMX >= 4 && carMX <= w - 4 && carMY >= 4 && carMY <= h - 4) {
    ctx.fillStyle = "#8ba6f7";
    ctx.beginPath();
    ctx.arc(carMX, carMY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0b161d";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Apple Maps / Odyssée style player marker with soft mint vision cone
  const pMX = toMapX(playerPos.x);
  const pMY = toMapY(playerPos.z);
  ctx.save();
  ctx.translate(pMX, pMY);
  ctx.rotate(-playerYaw + Math.PI);

  const coneRadius = 26;
  const coneSpread = (26 * Math.PI) / 180;
  const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coneRadius);
  coneGrad.addColorStop(0, "rgba(176, 237, 196, 0.34)");
  coneGrad.addColorStop(1, "rgba(176, 237, 196, 0)");
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(
    0,
    0,
    coneRadius,
    -Math.PI / 2 - coneSpread,
    -Math.PI / 2 + coneSpread
  );
  ctx.closePath();
  ctx.fill();

  // Player dot halo & crisp center
  ctx.fillStyle = "rgba(176, 237, 196, 0.28)";
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#b0edc4";
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#011412";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // Subtle edge vignette on compact minimap
  if (!showAllLabels) {
    const vig = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(w, h) * 0.36,
      cx,
      cy,
      Math.max(w, h) * 0.72
    );
    vig.addColorStop(0, "rgba(1, 20, 18, 0)");
    vig.addColorStop(1, "rgba(1, 20, 18, 0.55)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}
