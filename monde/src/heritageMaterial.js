import * as THREE from "three/webgpu";
import {
  Fn, abs, attribute, cross, dFdx, dFdy, dot, float, floor, fract, hash, length, max, min, mix,
  normalView, normalize, positionView, smoothstep, step, struct, texture, uv, vec2, vec3,
} from "three/tsl";

const color = (hex) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};

// Signed masks in a single bay. The screen-space feather keeps the tracery steady at a distance.
function edge(distance, pixel) {
  const feather = float(pixel);
  return smoothstep(feather.negate(), feather, distance).oneMinus();
}

function band(y, a, b, pixel) {
  return edge(max(float(a).sub(y), y.sub(b)), pixel);
}

function arch(x, y, w, spring, base, pixel) {
  const lintel = max(y.sub(spring), 0).div(w.mul(0.82));
  const d = length(vec2(x.div(w), lintel)).sub(1).mul(w);
  return edge(max(float(base).sub(y), d), pixel);
}

function ellipse(x, y, rx, ry, pixel) {
  return edge(length(vec2(x.div(rx), y.div(ry))).sub(1).mul(rx), pixel);
}

const HeritageSurface = struct({ diffuse: "vec3", glass: "float", relief: "float" });

export function createHeritageMaterial(noiseTexture) {
  const material = new THREE.MeshStandardNodeMaterial();
  const details = Fn(() => {
    const u = uv().x.toVar(), y = uv().y.toVar();
    const bayX = fract(u).sub(0.5).toVar();
    const px = abs(bayX).toVar();
    const heritage = attribute("aHeritage", "float");
    const voix = step(1.5, heritage).toVar();
    const court = band(heritage, 0.5, 1.5, 0.02);
    const centre = edge(abs(u.sub(attribute("aMiddleBay", "float"))).sub(0.49), 0.015).mul(court.oneMinus());
    const pixel = max(0.005, max(abs(dFdx(u)).add(abs(dFdy(u))), abs(dFdx(y)).add(abs(dFdy(y))).mul(0.32))).mul(0.65).toVar();
    const tone = texture(noiseTexture);
    const broad = tone.sample(vec2(u.mul(0.079), y.mul(0.074))).r.toVar();
    const grain = tone.sample(vec2(u.mul(0.47), y.mul(0.23))).g.toVar();
    const wear = mix(0.81, 1.07, broad).mul(mix(0.89, 1.08, grain)).toVar();
    const damp = mix(0.73, 1, smoothstep(0.12, 1.15, y)).toVar();

    const brickRow = floor(y.div(0.076)).toVar();
    const brickU = u.mul(12).add(fract(brickRow.mul(0.5))).toVar();
    const mortar = max(step(0.96, fract(brickU)), step(0.87, fract(y.div(0.076)))).toVar();
    const brickTint = mix(0.79, 1.17, hash(floor(brickU).add(brickRow.mul(195))));
    const brick = mix(color(0x9a4933).mul(brickTint), color(0xa38872), mortar.mul(0.46));
    const ashlar = max(step(0.985, fract(u.mul(3).add(fract(floor(y.mul(1.65)).mul(0.5))))), step(0.976, fract(y.mul(1.65))));
    const buff = color(0xdbbf8f).mul(wear);
    const baseStone = mix(color(0x747267), color(0x58574d), ashlar).mul(wear);
    const limestone = mix(color(0xdcd5c6), color(0xaba598), ashlar.mul(0.56)).mul(wear);
    const glass = mix(color(0x101b22), color(0x4d635e), smoothstep(0.22, 0.84, broad)).toVar();

    // Vieille Bourse: shop arches, rusticated piers, two floors of tall leaded windows.
    const street = band(y, 0, 3.7, pixel.mul(2));
    const sill = mix(4.05, 7.03, step(6.65, y)).toVar();
    const floorY = y.sub(sill).toVar();
    const winW = mix(float(0.217), float(0.28), centre).toVar();
    const window = arch(bayX, floorY, winW, 2.01, 0, pixel).toVar();
    const casing = arch(bayX, floorY, winW.add(0.062), 2.19, -0.15, pixel);
    const sillMask = edge(max(px.sub(winW.add(0.083)), abs(floorY.add(0.045)).sub(0.052)), pixel);
    const pier = edge(float(0.427).sub(px), pixel).mul(street.oneMinus());
    const pierBevel = edge(abs(px.sub(0.432)).sub(0.022), pixel).mul(street.oneMinus());
    const aisleW = mix(float(0.338), float(0.37), centre).toVar();
    const arcade = arch(bayX, y, aisleW, 2.05, 0.39, pixel).mul(street).toVar();
    const voussoir = arch(bayX, y, aisleW.add(0.052), 2.17, 0.3, pixel).mul(arcade.oneMinus()).mul(street);

    const garlandY = floorY.sub(2.42).sub(bayX.mul(bayX).mul(2.8)).toVar();
    const swag = edge(abs(garlandY).sub(0.055), pixel).mul(band(px, 0.095, 0.433, pixel));
    const cartouche = ellipse(bayX, floorY.sub(2.63), 0.087, 0.205, pixel);
    const reliefX = px.sub(0.403).toVar();
    const figure = max(ellipse(reliefX, floorY.sub(2.57), 0.045, 0.105, pixel),
      max(ellipse(reliefX, floorY.sub(2.32), 0.062, 0.18, pixel), ellipse(reliefX, floorY.sub(2.04), 0.033, 0.25, pixel)));
    const carving = max(max(swag, cartouche), figure).mul(court.oneMinus());
    const drip = edge(px.sub(winW.mul(0.76)), pixel).mul(smoothstep(-0.74, -0.07, floorY)).mul(step(floorY, -0.08));
    const framework = max(max(casing, pier), sillMask);
    let bourse = mix(brick.mul(wear), buff, framework);
    bourse = mix(bourse, buff.mul(0.66), pierBevel.mul(0.7));
    bourse = mix(bourse, buff.mul(mix(0.72, 1.24, grain)), carving);
    bourse = bourse.mul(drip.mul(broad).mul(-0.28).add(1));
    bourse = mix(bourse, mix(baseStone, buff.mul(0.73), voussoir), street);

    const crossBar = edge(abs(bayX).sub(0.019), pixel);
    const lead = max(edge(abs(fract(bayX.mul(9)).sub(0.5)).sub(0.025), pixel),
      edge(abs(fract(floorY.mul(2.45)).sub(0.5)).sub(0.036), pixel));
    const glazing = mix(glass, color(0x777a72).mul(wear), max(crossBar, lead.mul(0.84)));
    const arcGlass = mix(glass.mul(0.72), color(0x9b9580), band(y, 2.26, 2.98, pixel)).toVar();
    bourse = mix(bourse, glazing, window.mul(street.oneMinus()));
    bourse = mix(bourse, mix(arcGlass, color(0x212523), centre.mul(0.82)), arcade);

    // La Voix du Nord: seven continuous piers, stacked glazing and a coat of arms in the gable.
    const vy = fract(y.sub(3.92).div(3.18)).mul(3.18).toVar();
    const vertical = band(y, 3.8, 16.91, pixel);
    const voiceWindow = arch(bayX, vy, float(0.323), 1.99, 0.1, pixel).mul(vertical).toVar();
    const voiceFrame = arch(bayX, vy, float(0.351), 2.08, 0.01, pixel).mul(vertical);
    const voiceBars = max(edge(abs(bayX).sub(0.019), pixel), band(vy, 1.49, 1.59, pixel));
    const shield = ellipse(bayX, vy.sub(2.69), 0.082, 0.22, pixel).mul(vertical);
    const upperArches = arch(bayX, y, float(0.325), 18.6, 17.12, pixel).mul(edge(abs(u.sub(3.5)).sub(1.5), pixel)).toVar();
    const grandWindow = arch(u.sub(3.5), y, float(0.48), 22.06, 19.86, pixel);
    const armorialX = u.sub(3.5).toVar();
    const crest = max(ellipse(armorialX, y.sub(23.61), 0.53, 0.7, pixel),
      ellipse(abs(armorialX).sub(0.82), y.sub(22.28), 0.30, 1.31, pixel));
    const streetGlazing = band(y, 0.15, 3.09, pixel).mul(edge(px.sub(0.447), pixel));
    const voiceOpenings = max(max(voiceWindow, upperArches), max(grandWindow, streetGlazing)).toVar();
    let vdn = mix(limestone, limestone.mul(0.69), voiceFrame);
    vdn = mix(vdn, color(0xdfd5c2).mul(mix(0.6, 1.18, grain)), max(shield, crest));
    vdn = mix(vdn, mix(glass, color(0x594a39), voiceBars), voiceOpenings);

    const glazingMask = mix(max(window.mul(street.oneMinus()), arcade), voiceOpenings, voix);
    const depth = mix(max(framework.mul(0.28), carving.mul(0.75)).add(voussoir.mul(0.25)), max(shield, crest).mul(0.46), voix);
    const relief = depth.sub(glazingMask.mul(0.27)).mul(0.16);
    return HeritageSurface(mix(bourse, vdn, voix).mul(damp), glazingMask, relief);
  });

  const surface = details().toVar();
  material.colorNode = surface.get("diffuse");
  material.roughnessNode = mix(0.87, 0.27, surface.get("glass"));
  material.normalNode = Fn(() => {
    const sx = dFdx(positionView), sy = dFdy(positionView);
    const rx = cross(sy, normalView), ry = cross(normalView, sx);
    const det = dot(sx, rx);
    const gradient = rx.mul(dFdx(surface.get("relief"))).add(ry.mul(dFdy(surface.get("relief"))));
    return normalize(normalView.mul(max(abs(det), 1e-5)).sub(gradient.mul(det.sign())));
  })();
  return material;
}
