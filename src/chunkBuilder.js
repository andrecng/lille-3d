import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { latLonToXZ } from "./coords.js";

function estimateHeight(tags, id) {
  if (tags.height) {
    const h = parseFloat(String(tags.height).replace(",", "."));
    if (!Number.isNaN(h) && h > 2 && h < 200) return h;
  }
  if (tags["building:levels"]) {
    const lvl = parseFloat(tags["building:levels"]);
    if (!Number.isNaN(lvl) && lvl > 0 && lvl < 60) return lvl * 3.3 + 1.5;
  }
  const b = tags.building;
  if (b === "cathedral" || b === "church") return 28;
  if (b === "commercial" || b === "office") return 16 + (id % 5) * 3;
  if (b === "apartments") return 13 + (id % 4) * 2.5;
  if (b === "house" || b === "detached") return 7.5 + (id % 3) * 1.5;
  if (b === "garage" || b === "shed" || b === "roof") return 3.5;
  return 11 + (id % 5) * 2.2;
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

function buildWallBand(pts, yBottom, yTop, tileW, tileH) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const bandH = yTop - yBottom;
  let vCount = 0;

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
    const vLen = bandH / tileH;

    positions.push(
      a.x, yBottom, a.z,
      b.x, yBottom, b.z,
      b.x, yTop, b.z,
      a.x, yTop, a.z
    );
    for (let k = 0; k < 4; k++) normals.push(nx, 0, nz);
    uvs.push(0, 0, uLen, 0, uLen, vLen, 0, vLen);
    indices.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
    vCount += 4;
  }

  if (vCount === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildBuildingParts(pointsXZ, height, style) {
  const pts = pointsXZ.slice();
  if (
    pts.length > 2 &&
    Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 0.05
  ) {
    pts.pop();
  }
  if (pts.length < 3) return null;

  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  if (area > 0) pts.reverse();

  // Ground-floor storefront band (3.6m) for taller non-glass buildings
  let shopGeo = null;
  let upperGeo = null;
  if (height >= 8.5 && style !== "glass") {
    shopGeo = buildWallBand(pts, 0, 3.6, 11.0, 3.6);
    upperGeo = buildWallBand(pts, 3.6, height, 10.5, 6.6);
  } else {
    upperGeo = buildWallBand(pts, 0, height, 10.5, 6.6);
  }

  // Flat roof + subtle mansard/parapet lip (0.55m dark slate rim)
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
  const roofGeo = new THREE.ShapeGeometry(shape);
  roofGeo.rotateX(-Math.PI / 2);
  roofGeo.translate(0, height + 0.55, 0);
  const parapetGeo = buildWallBand(pts, height, height + 0.55, 6.0, 2.0);

  return { shopGeo, upperGeo, roofGeo, parapetGeo, pts };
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

const sharedPoleGeo = new THREE.CylinderGeometry(0.06, 0.09, 5.2, 6);
sharedPoleGeo.translate(0, 2.6, 0);
const sharedBulbGeo = new THREE.SphereGeometry(0.2, 8, 6);
sharedBulbGeo.translate(0, 5.25, 0);

export function buildChunkMesh(osmData, materials) {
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
  const roofs = [];
  const carRoads = [];
  const pedRoads = [];
  const parkGeos = [];
  const waterGeos = [];

  const treePositions = [];
  const lampPositions = [];
  const seenStreetNames = new Set();

  for (const b of osmData.buildings) {
    const ptsXZ = b.coords.map(([lat, lon]) => latLonToXZ(lat, lon));
    const h = estimateHeight(b.tags, b.id);
    const style = classifyBuildingStyle(b.tags, h, b.id);
    const built = buildBuildingParts(ptsXZ, h, style);
    if (!built) continue;

    if (built.shopGeo) shopWalls.push(built.shopGeo);
    if (built.upperGeo) {
      if (style === "brick") brickWalls.push(built.upperGeo);
      else if (style === "stone") stoneWalls.push(built.upperGeo);
      else if (style === "ochre") ochreWalls.push(built.upperGeo);
      else glassWalls.push(built.upperGeo);
    }
    if (built.roofGeo) roofs.push(built.roofGeo);
    if (built.parapetGeo) roofs.push(built.parapetGeo);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of built.pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    colliders.push({ minX, maxX, minZ, maxZ, pts: built.pts });
    minimapBuildings.push(built.pts);
  }

  for (const r of osmData.roads) {
    const ptsXZ = r.coords.map(([lat, lon]) => latLonToXZ(lat, lon));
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

  for (const w of osmData.waters) {
    const ptsXZ = w.coords.map(([lat, lon]) => latLonToXZ(lat, lon));
    const geo = buildFlatPolygon(ptsXZ, 0.06);
    if (geo) waterGeos.push(geo);
  }

  const addMerged = (geos, mat, castShadow = false, receiveShadow = true) => {
    const merged = safeMerge(geos);
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
  };

  addMerged(brickWalls, materials.brickMat, true, true);
  addMerged(stoneWalls, materials.stoneMat, true, true);
  addMerged(ochreWalls, materials.ochreMat, true, true);
  addMerged(glassWalls, materials.glassMat, true, true);
  addMerged(shopWalls, materials.shopMat, true, true);
  addMerged(roofs, materials.roofMat, false, true);
  addMerged(carRoads, materials.roadMat, false, true);
  addMerged(pedRoads, materials.pedestrianMat, false, true);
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
    group.add(poles, bulbs);
  }

  return { group, colliders, minimapBuildings, minimapRoads, streetLabels, trafficPaths };
}

export function disposeChunkGroup(group) {
  group.traverse((obj) => {
    if (obj.isMesh && !obj.isInstancedMesh && obj.geometry) {
      obj.geometry.dispose();
    }
  });
}
