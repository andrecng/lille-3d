import * as THREE from "three/webgpu";
import { Fn, abs, cos, float, floor, fract, fwidth, hash, max, mix, normalView, normalize,
  positionWorld, sin, smoothstep, texture, time, transformNormalToView, vec2, vec3 } from "three/tsl";

const color = (hex) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};

export function createGranite(noiseTexture) {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.83 });
  mat.colorNode = Fn(() => {
    const { x, z } = positionWorld;
    const p = vec2(x.mul(0.62).add(z.mul(0.78)), z.mul(0.62).sub(x.mul(0.78))).toVar();
    const noise = texture(noiseTexture);
    const patch = noise.sample(p.mul(0.026)).r.toVar();
    const grain = noise.sample(p.mul(1.47)).g.toVar();
    const course = p.y.div(0.133).toVar();
    const row = floor(course).toVar();
    const column = p.x.div(0.198).add(fract(row.mul(0.5))).add(hash(row.add(32000)).mul(0.32)).toVar();
    const block = hash(floor(column).add(row.add(32000).mul(481))).toVar();
    const px = max(fwidth(column), fwidth(course)).toVar();
    const inset = max(abs(fract(column).sub(0.5)).mul(1.0), abs(fract(course).sub(0.5))).toVar();
    const seam = smoothstep(float(0.474).sub(px), float(0.5).add(px), inset).mul(smoothstep(0.16, 0.82, px).oneMinus());
    const irregular = mix(0.74, 1.22, block).mul(mix(0.82, 1.14, patch)).mul(mix(0.91, 1.1, grain));
    const warmGranite = mix(color(0x918b82), color(0xb2aba0), patch);
    const stone = mix(warmGranite.mul(irregular), warmGranite, smoothstep(0.38, 1.07, px));
    return mix(stone, color(0x5d5a55), seam.mul(0.69));
  })();
  return mat;
}

export function createBasinWater() {
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x233d38, roughness: 0.14, metalness: 0.48 });
  mat.normalNode = Fn(() => {
    const { x, z } = positionWorld;
    const a = x.mul(4.5).add(z.mul(1.1)).add(time.mul(1.7));
    const b = z.mul(5.2).sub(x.mul(0.97)).sub(time.mul(1.12));
    const ripples = transformNormalToView(normalize(vec3(cos(a).mul(0.038), 1, sin(b).mul(0.042))));
    return normalize(mix(normalView, ripples, 0.7));
  })();
  return mat;
}
