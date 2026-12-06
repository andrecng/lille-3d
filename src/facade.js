// One procedural façade material for every masonry building in Lille.
//
// Walls carry their UVs in metres (u along the wall, v = height) and per-building attributes:
//   aSeed  0..1, picks the palette, the window rhythm and the shopfront colours
//   aEave  height of the eave, where the cornice runs (0 = monument: dressed stone, no openings)
//   aShop  1 when the ground floor is a shop
//   aHistoric  1 on houses around the Grand'Place
//
// Openings are not painted on: each window is a box cut 16 cm into the wall (parallax), with the glass at the
// back of the reveal, and behind the glass a room 4 m deep (interior mapping: back wall, side walls, floor,
// ceiling). By day the rooms are dim and the glass mirrors the sky; at night about half of them are lit.
// The look is studied on Street View stills of the Grand'Place and the Vieux-Lille.
import * as THREE from "three/webgpu";
import {
  attribute, uv, vec2, vec3, float, floor, fract, abs, step, smoothstep, mix, hash, texture, max, min,
  uniform, dot, normalize, cameraPosition, positionWorld, normalWorld, select, exp, fwidth,
} from "three/tsl";

const lin = (hex) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};
// t in 0..1 → one of the list's colours
const pickFrom = (list, t) => {
  const i = t.mul(list.length).floor();
  let out = list[0];
  for (let k = 1; k < list.length; k++) out = mix(out, list[k], step(k - 0.5, i));
  return out;
};

const GROUND = 3.6; // ground floor height
const FLOOR = 3.1; // upper storeys
const REVEAL = 0.16; // depth of a window reveal
const ROOM = 4.2; // depth of the rooms behind

export function createFacadeMaterial({ noiseTexture, interiors = true }) {
  const lamps = uniform(0);
  const seed = attribute("aSeed", "float");
  const eave = attribute("aEave", "float");
  const shop = attribute("aShop", "float");
  const historic = attribute("aHistoric", "float");
  const u = uv().x;
  const v = uv().y;
  const noise = texture(noiseTexture);

  // --- per building --------------------------------------------------------------------------------------------
  const s2 = fract(seed.mul(7.31));
  const s3 = fract(seed.mul(13.17));
  const wallPal = [
    lin(0xe3d6bd), // cream render
    lin(0xd9b9a5), // pale pink
    lin(0xd2ae7c), // ochre
    lin(0xe9e3d7), // white stone
    lin(0xcbc2b1), // grey limestone
    lin(0x93503b), // Flemish brick
    lin(0x86432f), // dark brick
  ];
  const pick = seed.mul(wallPal.length).floor();
  const wall = pickFrom(wallPal, seed);
  const isBrick = step(4.5, pick);
  const trim = mix(lin(0xe6dfd1), lin(0xf0ebe2), s3);
  const frameCol = mix(lin(0xeeebe4), lin(0x2a3832), step(0.84, s2));
  const shopCol = pickFrom([lin(0x1d2a24), lin(0x3a1c1f), lin(0x1f2633), lin(0x2a2724), lin(0x5e4e3b)], s3);
  const bay = mix(float(2.35), float(3.05), s2);
  const hw = mix(float(0.49), float(0.67), s3);
  const ground = mix(GROUND, mix(3.2, 4.12, s3), historic);
  const storeys = max(1, eave.sub(ground).div(FLOOR).round());
  const floorH = mix(FLOOR, eave.sub(ground).div(storeys).clamp(2.55, 3.8), historic);
  const apex = mix(2.9, mix(2.52, 2.92, s2), historic);
  const spring = apex.sub(historic.mul(mix(0.05, 0.27, s3)));
  const iron = lin(0x282925);
  const isMonument = step(eave, 4.0);

  // --- where the openings are, for any (uu, vv) on the wall plane -------------------------------------------------
  const openings = (uu, vv) => {
    const bx = fract(uu.div(bay)).sub(0.5).mul(bay);
    const fy = fract(vv.sub(ground).div(floorH)).mul(FLOOR);
    const upper = step(ground, vv).mul(step(vv, eave.sub(0.62)));
    const span = abs(bx).div(hw);
    const arch = apex.sub(span.mul(span).mul(apex.sub(spring)));
    const win = step(abs(bx), hw).mul(step(0.75, fy)).mul(step(fy, arch)).mul(upper);
    const low = step(vv, ground).mul(isMonument.oneMinus());
    const shopWin = step(abs(bx), bay.mul(0.4)).mul(step(0.35, vv)).mul(step(vv, ground.sub(0.68))).mul(shop).mul(low);
    const gWin = step(abs(bx), hw).mul(step(1.0, vv)).mul(step(vv, 3.1)).mul(shop.oneMinus()).mul(low);
    return { bx, fy, upper, win, shopWin, gWin, any: max(max(win, shopWin), gWin) };
  };

  // --- view ray in wall space: t along the wall, b up, n out of it ------------------------------------------------
  const V = normalize(cameraPosition.sub(positionWorld));
  const n = normalWorld;
  const tDir = vec3(n.z, 0, n.x.negate());
  const vt = dot(V, tDir);
  const vb = V.y;
  const vn = max(dot(V, n), 0.06);

  const surf = openings(u, v);
  // the glass at the back of the reveal
  // Without interiors (phones) the glass sits flush: no parallax, a plain dim room colour.
  const gu = interiors ? u.sub(vt.div(vn).mul(REVEAL)) : u;
  const gv = interiors ? v.sub(vb.div(vn).mul(REVEAL)) : v;
  const back = openings(gu, gv);
  const seeGlass = surf.any.mul(back.any);
  const seeReveal = surf.any.mul(back.any.oneMinus());

  // --- the room behind the glass (interior mapping) --------------------------------------------------------------
  const isLow = step(gv, ground);
  const cellU0 = floor(gu.div(bay)).mul(bay);
  const cellV0 = mix(floor(gv.sub(ground).div(floorH)).mul(floorH).add(ground), float(0), isLow);
  const cellH = mix(floorH, ground, isLow);
  const px = gu.sub(cellU0);
  const py = gv.sub(cellV0);
  const rx = vt.negate();
  const ry = vb.negate();
  const rxs = select(abs(rx).lessThan(1e-4), float(1e-4), rx);
  const rys = select(abs(ry).lessThan(1e-4), float(1e-4), ry);
  const tu = select(rxs.greaterThan(0), bay.sub(px), px.negate()).div(rxs);
  const tv = select(rys.greaterThan(0), cellH.sub(py), py.negate()).div(rys);
  const tz = float(ROOM).div(vn);
  const tHit = min(min(tu, tv), tz);
  const hx = px.add(rxs.mul(tHit));
  const hy = py.add(rys.mul(tHit));
  const hz = vn.mul(tHit);
  const hitBack = step(tz, min(tu, tv));
  const hitSide = step(tu, tv).mul(hitBack.oneMinus());
  const hitFloor = hitBack.oneMinus().mul(hitSide.oneMinus()).mul(step(rys, 0));
  const hitCeil = hitBack.oneMinus().mul(hitSide.oneMinus()).mul(step(0, rys));
  const roomId = floor(gu.div(bay)).add(floor(gv.div(FLOOR)).mul(131)).add(seed.mul(7919));
  const rh = hash(roomId);
  const wallIn = pickFrom([lin(0xd8cbb4), lin(0xb9c2c4), lin(0xc9b49a), lin(0xe2dccf), lin(0x9f8f7a)], rh);
  const boards = select(fract(hx.add(hz).mul(5.5)).lessThan(0.06), float(0.75), float(1));
  const floorCol = lin(0x6b4a33).mul(boards);
  let room = wallIn;
  room = mix(room, wallIn.mul(0.78), hitSide);
  room = mix(room, floorCol, hitFloor);
  room = mix(room, lin(0xe7e2d8), hitCeil);
  // furniture against the back wall, the room darkening with depth
  const furniture = hitBack.mul(step(fract(hx.mul(0.7).add(rh.mul(3))), 0.45)).mul(step(hy, 0.9));
  room = mix(room, lin(0x3a2f28), furniture.mul(0.85));
  room = room.mul(exp(hz.mul(-0.16)));
  const shopRoom = mix(room, lin(0xd9c7a8), 0.25); // shops: warmer

  const curtained = step(rh, 0.35).mul(back.win);
  const lit = step(0.48, hash(roomId.add(17))).mul(back.win.add(back.gWin)).add(back.shopWin.mul(step(0.3, rh)).mul(0.55));

  // --- masonry ---------------------------------------------------------------------------------------------------
  const row = floor(v.div(0.075));
  const bk = u.add(fract(row.mul(0.5)).mul(0.22)).div(0.22);
  const brickV = v.div(0.075);
  const footprint = max(fwidth(bk), fwidth(brickV));
  const mortar = max(step(0.93, fract(bk)), step(0.86, fract(brickV)))
    .mul(smoothstep(0.20, 1.0, footprint).oneMinus());
  const brickTint = hash(floor(bk).add(row.mul(57)).add(seed.mul(911))).sub(0.5).mul(0.22).add(1);
  const brickCol = mix(wall.mul(brickTint), lin(0xb6aa98), mortar.mul(0.85));
  const masonry = mix(wall, brickCol, isBrick);

  const fy = surf.fy;
  const band = step(fy, 0.16).mul(surf.upper).mul(step(0.5, isBrick.add(s2.mul(0.8))));
  const surround = step(abs(surf.bx), hw.add(0.14)).mul(step(0.62, fy)).mul(step(fy, 3.04)).mul(surf.upper).mul(surf.win.oneMinus());
  const fascia = step(ground.sub(0.59), v).mul(step(v, ground.sub(0.1))).mul(shop).mul(isMonument.oneMinus());
  const pilaster = shop.mul(step(v, ground)).mul(isMonument.oneMinus()).mul(fascia.oneMinus());
  const cornice = step(eave.sub(0.5), v);

  let col = masonry;
  col = mix(col, trim.mul(0.92), band);
  col = mix(col, trim, cornice);
  col = mix(col, col.mul(0.6), step(eave.sub(0.58), v).mul(step(v, eave.sub(0.5))));
  col = mix(col, trim, surround.mul(mix(float(0.65), float(1), isBrick)));
  col = mix(col, mix(trim, masonry, 0.4), pilaster.mul(0.7));
  col = mix(col, shopCol, fascia);

  // weathering
  const n1 = noise.sample(vec2(u.mul(0.031), v.mul(0.047)).add(seed)).r;
  const n2 = noise.sample(vec2(u.mul(0.21), v.mul(0.09)).add(seed.mul(3.1))).g;
  const grime = mix(float(0.86), float(1.08), n1).mul(mix(float(0.94), float(1.04), n2));
  const splash = mix(float(0.76), float(1), smoothstep(0.0, 1.1, v));
  const underSill = step(abs(surf.bx), hw).mul(step(fy, 0.75)).mul(surf.upper).mul(smoothstep(0.0, 0.75, fy));
  col = col.mul(grime).mul(splash).mul(mix(float(1), float(0.88), underSill.mul(n2)));

  // reveal: the soffit in shade, the jambs half lit, the sill catching the sky
  const lookingUp = smoothstep(-0.25, 0.25, vb.negate());
  const revealCol = mix(trim, masonry, 0.5)
    .mul(mix(float(0.78), float(0.42), lookingUp))
    .mul(mix(float(0.9), float(0.75), abs(vt)));

  // glass, frame and glazing bars sit at the back of the reveal
  const glazed = back.win.add(back.gWin);
  const mullionV = step(abs(back.bx), 0.035).mul(glazed);
  const mullionH = step(abs(gv.sub(cellV0).sub(mix(float(2.2), float(2.25), isLow))), 0.03).mul(glazed);
  const frameEdge = step(hw.sub(0.06), abs(back.bx)).mul(glazed);
  const shopFrame = step(bay.mul(0.4).sub(0.07), abs(back.bx)).add(step(abs(gv.sub(2.3)), 0.04)).mul(back.shopWin);
  const bars = min(mullionV.add(mullionH).add(frameEdge).add(shopFrame), 1);
  const curtainCol = lin(0xcfc6b6);

  const glassBase = lin(0x0b0e12);
  let diffuse = col;
  diffuse = mix(diffuse, revealCol, seeReveal);
  diffuse = mix(diffuse, mix(glassBase, curtainCol.mul(0.55), curtained.mul(0.7)), seeGlass);
  diffuse = mix(diffuse, mix(frameCol, shopCol, back.shopWin), bars.mul(seeGlass));
  const guard = step(0.55, s2).mul(historic).mul(surf.upper).mul(step(abs(surf.bx), hw.add(0.09)))
    .mul(step(0.68, fy)).mul(step(fy, 1.23));
  const railLine = max(step(0.94, fract(surf.bx.mul(9))), step(1.16, fy));
  const railLod = smoothstep(0.03, 0.15, fwidth(u)).oneMinus();
  diffuse = mix(diffuse, iron, guard.mul(railLine).mul(railLod));

  // Light from inside: dim daylight rooms, lit rooms at night.
  const dayIn = lamps.oneMinus().mul(0.16).add(0.015);
  const nightIn = lamps.mul(lit).mul(1.5);
  const interior = interiors ? mix(room, shopRoom, back.shopWin) : mix(lin(0x6b6158), lin(0xcdb995), back.shopWin);
  const warm = vec3(1.0, 0.78, 0.52);
  const inLight = interior.mul(dayIn).add(interior.mul(warm).mul(nightIn));
  const throughCurtain = mix(float(1), float(0.45), curtained);
  const emissive = inLight.mul(throughCurtain).mul(seeGlass).mul(bars.oneMinus());

  const m = new THREE.MeshStandardNodeMaterial();
  m.colorNode = diffuse;
  m.emissiveNode = emissive;
  m.roughnessNode = mix(float(0.88), float(0.05), seeGlass.mul(bars.oneMinus()));
  m.metalnessNode = float(0);
  return { material: m, lamps };
}
