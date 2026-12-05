import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

// Cinematic post-grade inspired by fjord-flight (ACES Filmic + shadow lift + highlight gain + vignette)
const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uSaturation: { value: 1.04 },
    uContrast: { value: 1.04 },
    uLift: { value: new THREE.Vector3(0.004, 0.008, 0.018) },
    uGain: { value: new THREE.Vector3(1.03, 1.0, 0.96) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uLift;
    uniform vec3 uGain;
    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float luma(vec3 c) {
      return dot(c, vec3(0.2126, 0.7152, 0.0722));
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb * uExposure;
      c = acesFilm(c);
      // Convert linear -> sRGB display space before gentle colourist grade
      c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));

      float lum = clamp(luma(c), 0.0, 1.0);
      float shadows = pow(1.0 - lum, 2.0);
      c = c * mix(vec3(1.0), uGain, lum) + uLift * shadows;
      c = (c - 0.5) * uContrast + 0.5;
      c = mix(vec3(luma(c)), c, uSaturation);

      // Subtle optical lens vignette
      vec2 uv = vUv * 2.0 - 1.0;
      float vig = 1.0 - dot(uv, uv) * 0.11;
      c *= clamp(vig, 0.78, 1.0);

      gl_FragColor = vec4(max(c, vec3(0.0)), tex.a);
    }
  `,
};

export function createCinematicPost(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Selective HDR bloom: only pixels > 1.15 (sun, lamps, night windows, headlights) glow softly
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.22,
    0.55,
    1.15
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(CinematicGradeShader);
  composer.addPass(gradePass);

  return {
    composer,
    bloomPass,
    gradePass,
    resize(w, h) {
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    },
    render() {
      composer.render();
    },
  };
}

// Bake our procedural atmospheric sky dome into a PMREM environment map so glass/car/water reflect the real sky!
export function createSkyEnvBaker(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  let envRT = null;

  return function bakeSkyEnv(scene, skyDome) {
    // Temporarily clone sky dome into isolated scene at origin for clean 360° env capture
    const clone = new THREE.Mesh(skyDome.geometry, skyDome.material);
    envScene.add(clone);
    const nextRT = pmrem.fromScene(envScene, 0.02);
    envScene.remove(clone);

    if (envRT) envRT.dispose();
    envRT = nextRT;
    scene.environment = envRT.texture;
  };
}
