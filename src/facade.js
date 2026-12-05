// One procedural façade material for every masonry building in Lille.
//
// Walls carry their UVs in metres (u along the wall, v = height) and three per-building attributes:
//   aSeed  0..1, picks the palette, the window rhythm and the shopfront colours
//   aEave  height of the eave, where the cornice runs
//   aShop  1 when the ground floor is a shop
// So every building gets its own colour and bays, instead of one repeated 10 m texture. The look is studied
// on Street View stills of the Grand'Place and the Vieux-Lille: cream, pale pink and ochre render, Flemish
// red brick with white stone dressings, tall narrow windows with white frames, shopfronts at street level.
import * as THREE from "three/webgpu";
import {
  Fn, attribute, uv, vec2, vec3, float, floor, fract, abs, step, smoothstep, mix, hash, texture, max, min,
  uniform, color,
} from "three/tsl";

const lin = (hex) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};

export function createFacadeMaterial({ noiseTexture }) {
  const lamps = uniform(0);
  const seed = attribute("aSeed", "float");
  const eave = attribute("aEave", "float");
  const shop = attribute("aShop", "float");
  const st = uv();
  const u = st.x;
  const v = st.y;
  const noise = texture(noiseTexture);

  const GROUND = 3.6; // ground floor height
  const FLOOR = 3.1; // upper storeys

  const shade = Fn(() => {
    // --- palette ------------------------------------------------------------------------------------------
    const s2 = fract(seed.mul(7.31));
    const s3 = fract(seed.mul(13.17));
    const wallPal = [
      lin(0xe6d9bf), // cream render
      lin(0xdcbba6), // pale pink
      lin(0xd5b07a), // ochre
      lin(0xece6da), // white stone
      lin(0xcfc6b5), // grey limestone
      lin(0x95503a), // Flemish brick
      lin(0x8a4433), // dark brick
    ];
    const pick = seed.mul(wallPal.length).floor();
    const wall = wallPal[0].toVar();
    for (let i = 1; i < wallPal.length; i++) wall.assign(mix(wall, wallPal[i], step(i - 0.5, pick)));
    const isBrick = step(4.5, pick);
    const trim = mix(lin(0xe9e2d4), lin(0xf2ede4), s3); // stone dressings, cornices
    const frame = mix(lin(0xf0ede6), lin(0x2c3a33), step(0.82, s2)); // white frames, a few dark green

    // --- brick bond -------------------------------------------------------------------------------------------
    const row = floor(v.div(0.075));
    const off = fract(row.mul(0.5)).mul(0.22);
    const bk = u.add(off).div(0.22);
    const brickId = floor(bk).add(row.mul(57.0)).add(seed.mul(911));
    const mortar = max(step(0.93, fract(bk)), step(0.86, fract(v.div(0.075))));
    const brickTint = hash(brickId).sub(0.5).mul(0.22).add(1);
    const brickCol = mix(wall.mul(brickTint), lin(0xb9ad9c), mortar.mul(0.85));
    const masonry = mix(wall, brickCol, isBrick).toVar();

    // --- rhythm: bays and storeys -------------------------------------------------------------------------------
    const bay = mix(float(2.35), float(3.05), s2);
    const bx = fract(u.div(bay)).sub(0.5).mul(bay); // metres from bay centre
    const bayId = floor(u.div(bay));
    const upper = step(GROUND, v).mul(step(v, eave.sub(0.7)));
    const fv = v.sub(GROUND).div(FLOOR);
    const fy = fract(fv).mul(FLOOR); // metres within the storey
    const storey = floor(fv);
    const cell = hash(bayId.add(storey.mul(131)).add(seed.mul(7919)));

    // upper windows: 1.05-1.25 m wide, 2.15 m tall, sill 0.75 m above the floor
    const hw = mix(float(0.52), float(0.63), s3);
    const winX = step(abs(bx), hw);
    const winY = step(0.75, fy).mul(step(fy, 2.9));
    const win = winX.mul(winY).mul(upper);
    const surround = step(abs(bx), hw.add(0.14)).mul(step(0.62, fy)).mul(step(fy, 3.04)).mul(upper).mul(win.oneMinus());

    // shopfront: a wide glazed bay, a dark fascia, stone pilasters between bays
    const isShop = shop.mul(step(v, GROUND));
    const shopWin = step(abs(bx), bay.mul(0.4)).mul(step(0.35, v)).mul(step(v, 2.85)).mul(isShop);
    const fascia = step(2.95, v).mul(step(v, 3.45)).mul(isShop);
    const shopPal = [lin(0x1d2a24), lin(0x3a1c1f), lin(0x1f2633), lin(0x2a2724), lin(0x6b5a45)];
    const sp = s3.mul(shopPal.length).floor();
    const shopCol = shopPal[0].toVar();
    for (let i = 1; i < shopPal.length; i++) shopCol.assign(mix(shopCol, shopPal[i], step(i - 0.5, sp)));

    // ground floor without shop: windows set higher, like a house
    const houseGround = shop.oneMinus().mul(step(v, GROUND)).mul(step(4.0, eave)); // eave 0 = monument, no windows
    const gWin = step(abs(bx), hw).mul(step(1.0, v)).mul(step(v, 3.1)).mul(houseGround);

    const glazing = max(max(win, shopWin), gWin);
    const winTop = mix(float(2.9), float(3.1), houseGround);
    const localTop = mix(winTop, float(2.85), isShop);
    const yIn = mix(fy, v, max(isShop, houseGround));

    // --- glass: dark interior, curtains, mullions, the shadow of the lintel ---------------------------------------
    const depthShade = smoothstep(localTop.sub(0.32), localTop, yIn).mul(0.55);
    const curtains = step(cell, 0.38).mul(step(abs(bx), hw.sub(0.08))).mul(win);
    const glass = mix(lin(0x1a1f26), lin(0x2b333d), smoothstep(3.0, 0.5, yIn)).toVar();
    glass.assign(mix(glass, lin(0x8f877b), curtains.mul(0.55)));
    glass.mulAssign(depthShade.oneMinus());
    const mullionV = step(abs(bx), 0.035).mul(win.add(gWin));
    const mullionH = step(abs(yIn.sub(mix(float(2.15), float(2.3), houseGround))), 0.03).mul(win.add(gWin));
    const frameEdge = step(abs(bx), hw).mul(step(hw.sub(0.06), abs(bx))).mul(win.add(gWin));
    const mull = min(mullionV.add(mullionH).add(frameEdge), 1);

    // --- assemble --------------------------------------------------------------------------------------------------
    const col = masonry.toVar();
    // storey bands and cornice
    const band = step(fy, 0.16).mul(upper).mul(step(0.5, isBrick.add(s2.mul(0.8))));
    col.assign(mix(col, trim.mul(0.92), band));
    const cornice = step(eave.sub(0.5), v);
    col.assign(mix(col, trim, cornice));
    col.assign(mix(col, col.mul(0.6), step(eave.sub(0.58), v).mul(step(v, eave.sub(0.5))))); // shadow under it
    col.assign(mix(col, trim, surround.mul(mix(float(0.65), float(1), isBrick))));
    col.assign(mix(col, shopCol, fascia));
    col.assign(mix(col, mix(trim, masonry, 0.4), isShop.mul(shopWin.oneMinus()).mul(fascia.oneMinus()).mul(0.7)));
    col.assign(mix(col, glass, glazing));
    col.assign(mix(col, mix(frame, shopCol, isShop), mull.mul(glazing)));

    // --- weathering: broad stains, splash zone, streaks under sills ----------------------------------------------
    const n1 = noise.sample(vec2(u.mul(0.031), v.mul(0.047)).add(seed)).r;
    const n2 = noise.sample(vec2(u.mul(0.21), v.mul(0.09)).add(seed.mul(3.1))).g;
    const grime = mix(float(0.86), float(1.08), n1).mul(mix(float(0.94), float(1.04), n2));
    const splash = mix(float(0.78), float(1), smoothstep(0.0, 1.1, v));
    const underSill = step(abs(bx), hw).mul(step(fy, 0.75)).mul(step(0.0, fy)).mul(upper).mul(smoothstep(0.0, 0.75, fy));
    const streak = mix(float(1), float(0.9), underSill.mul(n2));
    col.mulAssign(mix(float(1), grime.mul(splash).mul(streak), glazing.oneMinus()));
    return col;
  });

  const shading = shade();
  const glassMask = Fn(() => {
    const bay = mix(float(2.35), float(3.05), fract(seed.mul(7.31)));
    const bx = fract(u.div(bay)).sub(0.5).mul(bay);
    const hw = mix(float(0.52), float(0.63), fract(seed.mul(13.17)));
    const fy = fract(v.sub(GROUND).div(FLOOR)).mul(FLOOR);
    const upper = step(GROUND, v).mul(step(v, eave.sub(0.7)));
    const win = step(abs(bx), hw).mul(step(0.75, fy)).mul(step(fy, 2.9)).mul(upper);
    const shopWin = step(abs(bx), bay.mul(0.4)).mul(step(0.35, v)).mul(step(v, 2.85)).mul(shop).mul(step(v, GROUND));
    const cell = hash(floor(u.div(bay)).add(floor(v.sub(GROUND).div(FLOOR)).mul(131)).add(seed.mul(7919)));
    return vec3(win, shopWin, cell);
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.colorNode = shading;
  const glassAny = max(glassMask.x, glassMask.y);
  m.roughnessNode = mix(float(0.88), float(0.07), glassAny);
  m.metalnessNode = float(0);
  // Night: about half the rooms lit warm, every shop lit.
  const lit = step(0.5, glassMask.z).mul(glassMask.x).add(glassMask.y.mul(1.4));
  m.emissiveNode = color(0xffc27a).mul(lit).mul(lamps).mul(1.6);
  return { material: m, lamps };
}
