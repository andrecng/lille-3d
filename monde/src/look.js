// The look of Lille: one time-of-day track (day → golden hour → sunset → dusk → night) and the picture chain
// (scene → ambient occlusion → bloom on real light → ACES → gentle grade).
// The sky, haze, sun and shadows come from the world-taste kit in ./lib (MIT, from fjord-flight).
import * as THREE from "three/webgpu";
import {
  pass, uniform, vec3, vec4, float, luminance, smoothstep, mix, min, max, renderOutput, Fn, pow,
} from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { GOLDEN_TO_NIGHT } from "./lib/timeofday.js";

// Daylight over Lille: a high, slightly hazy northern sun, pale blue sky, soft blue shadows.
// Studied on Street View stills of the Grand'Place (April, early afternoon).
const DAY = {
  t: 0, sunElevation: 40, sunIntensity: 4.2, hemiIntensity: 1.15, groundFill: 0.85, fogDensity: 0.00045, valleyDensity: 0.0,
  exposure: 0.92, lamps: 0.0, cloudAmount: 0.3, glow: 0.35, stars: 0,
  sunColor: 0xfff1df, skyZenith: 0x3a69ad, skyMid: 0x86a9d2, skyHorizonSun: 0xdbe4ea, skyHorizonAway: 0xc3d2e2, skyGlow: 0xfff0d8,
  fogSun: 0xd5dce2, fogAway: 0xb9c7d5, hemiSky: 0xb3c8e6, hemiGround: 0x8c8478, cloudLit: 0xffffff, cloudShade: 0x9eabbb,
};
const AFTERNOON = {
  ...DAY, t: 0.22, sunElevation: 24, sunIntensity: 4.6, exposure: 0.95, glow: 0.55,
  sunColor: 0xffe6c4, skyHorizonSun: 0xe8dccb, skyGlow: 0xffdcae, fogSun: 0xdcd4c8, hemiGround: 0x8f8170,
};

// The kit's golden hour → night keys, squeezed into the second half of the track, with the valley mist thinned
// (the city is flat: there is no valley for it to pool in).
const EVENING = GOLDEN_TO_NIGHT.map((k) => ({
  ...k,
  t: 0.4 + k.t * 0.6,
  valleyDensity: k.valleyDensity * 0.25,
  fogDensity: k.fogDensity * 2.2,
  // city nights: darker and less blue than an open valley under the sky
  exposure: k.t >= 0.78 ? k.exposure * 0.78 : k.exposure,
  hemiIntensity: k.t >= 0.78 ? k.hemiIntensity * 0.7 : k.hemiIntensity,
}));

// Soft western sun over the square, with enough sky fill for north-facing limestone.
const GOLDEN = {
  ...EVENING[0], sunElevation: 18.5, sunIntensity: 4.65, hemiIntensity: 1.28, groundFill: 0.86,
  sunColor: 0xffd5a5, exposure: 0.94, glow: 0.73, hemiGround: 0x9b8973,
};

export const LILLE_KEYS = [DAY, AFTERNOON, GOLDEN, ...EVENING.slice(1)];

// Presets of the T key: name and position on the track.
export const TIME_STOPS = [
  { name: "Jour", t: 0 },
  { name: "Après-midi", t: 0.22 },
  { name: "Heure dorée", t: 0.4 },
  { name: "Coucher de soleil", t: 0.676 },
  { name: "Nuit", t: 1 },
];

/**
 * Picture chain. GTAO darkens the feet of walls, street canyons and window reveals: the contact shadow that
 * makes a city read as solid. Then bloom on HDR light only, ACES, and a gentle grade.
 */
export function createLillePost({ renderer, scene, camera, ao: useAo = true, bloom: useBloom = true }) {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const color = scenePass.getTextureNode("output");
  const depth = scenePass.getTextureNode("depth");

  // Phones skip the ambient occlusion and the bloom: the two most expensive passes.
  let aoPass = null;
  const aoStrength = uniform(0.9);
  let shaded = color;
  if (useAo) {
    aoPass = ao(depth, null, camera);
    aoPass.resolutionScale = 0.5;
    aoPass.radius.value = 1.6;
    aoPass.thickness.value = 1.2;
    aoPass.distanceExponent.value = 1.4;
    aoPass.scale.value = 1.15;
    aoPass.samples.value = 12;
    const occlusion = mix(float(1), aoPass.getTextureNode().r, aoStrength);
    shaded = vec4(color.rgb.mul(occlusion), color.a);
  }

  let glow = null;
  if (useBloom) {
    glow = bloom(shaded, 0.18, 0.5, 1.4);
    const cap = uniform(30);
    glow.highPassFn = ({ input, threshold, smoothWidth }) => {
      const v = luminance(input.rgb);
      const keep = min(float(1), cap.div(max(v, 1e-4)));
      return mix(vec4(0), vec4(input.rgb.mul(keep), input.a), smoothstep(threshold, threshold.add(smoothWidth), v));
    };
  }

  const grade = {
    saturation: uniform(1.02),
    contrast: uniform(1.03),
    lift: uniform(new THREE.Vector3(0.004, 0.007, 0.014)),
    gain: uniform(new THREE.Vector3(1.02, 1.0, 0.975)),
  };
  const mapped = renderOutput(glow ? shaded.add(glow) : shaded);
  const graded = Fn(() => {
    const c = mapped.rgb.toVar();
    const shadows = pow(float(1).sub(luminance(c)).clamp(0, 1), 2);
    c.assign(c.mul(mix(vec3(1), vec3(grade.gain), luminance(c).clamp(0, 1))).add(vec3(grade.lift).mul(shadows)));
    c.assign(c.sub(0.5).mul(grade.contrast).add(0.5));
    c.assign(mix(vec3(luminance(c)), c, grade.saturation));
    return vec4(c.max(0), mapped.a);
  })();
  pipeline.outputColorTransform = false;
  pipeline.outputNode = graded;

  return { pipeline, scenePass, aoPass, aoStrength, bloom: glow, grade, render: () => pipeline.render() };
}
