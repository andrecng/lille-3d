import * as THREE from "three";
import "./style.css";
import {
  LILLE_LANDMARKS,
  chunkKey,
  latLonToXZ,
  worldToChunk,
  xzToLatLon,
} from "./coords.js";
import { createCityMaterials, createSkyDome } from "./textures.js";
import { fetchChunkOsm } from "./osm.js";
import { buildChunkMesh, disposeChunkGroup } from "./chunkBuilder.js";
import { createCarMesh, createCharacterMesh } from "./entities.js";
import { resolveBuildingCollisions, resolveCameraWallCollision } from "./collision.js";
import { drawMapCanvas, findNearestStreetName } from "./minimap.js";
import { TrafficManager } from "./traffic.js";
import { createCinematicPost, createSkyEnvBaker } from "./post.js";

// --- Renderer & Scene ---
const canvas = document.getElementById("app-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Tone mapping is handled in our HDR cinematic post pass
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 1200);
const post = createCinematicPost(renderer, scene, camera);
const bakeSkyEnv = createSkyEnvBaker(renderer);

// --- Sky Dome & Infinite Ground ---
const skyDome = createSkyDome();
scene.add(skyDome);

const materials = createCityMaterials();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(18000, 18000), materials.groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// --- Lights & Time-of-Day Presets ---
const hemiLight = new THREE.HemisphereLight(0xcfe8ff, 0x4b4640, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 360;
const shadowRange = 135;
sunLight.shadow.camera.left = -shadowRange;
sunLight.shadow.camera.right = shadowRange;
sunLight.shadow.camera.top = shadowRange;
sunLight.shadow.camera.bottom = -shadowRange;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

const TIME_PRESETS = [
  {
    name: "Coucher de soleil",
    skyZenith: 0x1e3864,
    skyMid: 0x52739e,
    skyHorizonSun: 0xf2a167,
    skyHorizonAway: 0x7b92b0,
    groundBounce: 0x3b312a,
    cloudLit: 0xffdfc2,
    cloudShade: 0x5c6a80,
    sunColor: 0xffc684,
    fogColor: 0xc99374,
    fogDensity: 0.00145,
    sunIntensity: 2.8,
    sunOffset: new THREE.Vector3(120, 44, 85),
    hemiSky: 0xffd6b0,
    hemiGround: 0x3b2f38,
    hemiIntensity: 0.72,
    envIntensity: 0.85,
    glowStrength: 1.15,
    nightEmissive: 0.22,
    headlights: 2.2,
    lift: [0.005, 0.009, 0.02],
    gain: [1.04, 1.0, 0.95],
  },
  {
    name: "Jour",
    skyZenith: 0x1e4ea8,
    skyMid: 0x6298d8,
    skyHorizonSun: 0xd8ebff,
    skyHorizonAway: 0xa6c8e8,
    groundBounce: 0x55524c,
    cloudLit: 0xffffff,
    cloudShade: 0x8ea4bd,
    sunColor: 0xfff8ea,
    fogColor: 0xb7d4ee,
    fogDensity: 0.00105,
    sunIntensity: 3.1,
    sunOffset: new THREE.Vector3(85, 155, 70),
    hemiSky: 0xdbeafe,
    hemiGround: 0x6b635b,
    hemiIntensity: 0.88,
    envIntensity: 0.95,
    glowStrength: 0.75,
    nightEmissive: 0.0,
    headlights: 0.0,
    lift: [0.003, 0.006, 0.012],
    gain: [1.01, 1.0, 0.99],
  },
  {
    name: "Nuit",
    skyZenith: 0x050914,
    skyMid: 0x0f1a30,
    skyHorizonSun: 0x1b2d4d,
    skyHorizonAway: 0x121d33,
    groundBounce: 0x0a0d14,
    cloudLit: 0x2c4266,
    cloudShade: 0x0c1322,
    sunColor: 0x80a8e6,
    fogColor: 0x0d1628,
    fogDensity: 0.0022,
    sunIntensity: 0.75,
    sunOffset: new THREE.Vector3(-60, 110, -80),
    hemiSky: 0x283a5c,
    hemiGround: 0x10141f,
    hemiIntensity: 0.55,
    envIntensity: 0.55,
    glowStrength: 0.4,
    nightEmissive: 1.65,
    headlights: 7.5,
    lift: [0.006, 0.01, 0.024],
    gain: [1.02, 1.0, 0.98],
  },
];
let timeIndex = 0;

// --- Entities & AI Traffic ---
const character = createCharacterMesh();
scene.add(character.root);

const car = createCarMesh();
scene.add(car.root);

const traffic = new TrafficManager(scene, 16);

const player = {
  x: 0,
  y: 0,
  z: 0,
  vy: 0,
  yaw: 0,
  walkPhase: 0,
  inCar: false,
};

const carState = {
  x: 5.5,
  z: -6.0,
  yaw: Math.PI * 0.15,
  speed: 0,
  steer: 0,
};

function applyTimePreset(idx) {
  timeIndex = idx % TIME_PRESETS.length;
  const p = TIME_PRESETS[timeIndex];
  const u = skyDome.material.uniforms;
  u.uZenithColor.value.setHex(p.skyZenith);
  u.uMidColor.value.setHex(p.skyMid);
  u.uHorizonSun.value.setHex(p.skyHorizonSun);
  u.uHorizonAway.value.setHex(p.skyHorizonAway);
  u.uGroundBounce.value.setHex(p.groundBounce);
  u.uCloudLit.value.setHex(p.cloudLit);
  u.uCloudShade.value.setHex(p.cloudShade);
  u.uSunColor.value.setHex(p.sunColor);
  u.uSunDir.value.copy(p.sunOffset).normalize();
  u.uGlowStrength.value = p.glowStrength;

  // Bake PMREM environment map directly from the atmospheric sky!
  bakeSkyEnv(scene, skyDome);
  scene.environmentIntensity = p.envIntensity;

  // Exponential aerial-perspective fog
  scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);
  sunLight.color.setHex(p.sunColor);
  sunLight.intensity = p.sunIntensity;
  hemiLight.color.setHex(p.hemiSky);
  hemiLight.groundColor.setHex(p.hemiGround);
  hemiLight.intensity = p.hemiIntensity;
  materials.setNightEmissive(p.nightEmissive);
  car.setHeadlights(p.headlights);

  post.gradePass.uniforms.uLift.value.set(...p.lift);
  post.gradePass.uniforms.uGain.value.set(...p.gain);

  document.getElementById("time-btn").textContent = p.name;
}
applyTimePreset(0);

// --- Chunk Streaming Manager ---
const loadedChunks = new Map();
const pendingChunks = new Set();
const failedChunks = new Map();
const STREAM_RADIUS = 1;
const UNLOAD_RADIUS = 2;
const MAX_CONCURRENT_FETCHES = 2;
let activeFetches = 0;
let currentChunkKey = "";

const streamStatusEl = document.getElementById("stream-status");

function updateStreamStatus() {
  const loaded = loadedChunks.size;
  const pending = pendingChunks.size;
  if (pending > 0) {
    streamStatusEl.textContent = `${loaded} zones chargées · streaming ${pending} zone(s) OSM…`;
  } else {
    streamStatusEl.textContent = `${loaded} zones OpenStreetMap actives (tout Lille)`;
  }
}

function requestChunk(cx, cz) {
  const key = chunkKey(cx, cz);
  if (loadedChunks.has(key) || pendingChunks.has(key)) return;
  const retryAt = failedChunks.get(key);
  if (retryAt && performance.now() < retryAt) return;
  if (activeFetches >= MAX_CONCURRENT_FETCHES) return;

  pendingChunks.add(key);
  activeFetches++;
  updateStreamStatus();

  fetchChunkOsm(cx, cz)
    .then((osmData) => {
      const built = buildChunkMesh(osmData, materials);
      scene.add(built.group);
      loadedChunks.set(key, { cx, cz, ...built });
      failedChunks.delete(key);
    })
    .catch(() => {
      failedChunks.set(key, performance.now() + 6000);
    })
    .finally(() => {
      pendingChunks.delete(key);
      activeFetches--;
      updateStreamStatus();
      pumpChunkStreaming(true);
    });
}

function pumpChunkStreaming(force = false) {
  const { cx, cz } = worldToChunk(player.x, player.z);
  const key = chunkKey(cx, cz);
  if (!force && key === currentChunkKey && activeFetches === 0) {
    let missing = false;
    for (let dx = -STREAM_RADIUS; dx <= STREAM_RADIUS; dx++) {
      for (let dz = -STREAM_RADIUS; dz <= STREAM_RADIUS; dz++) {
        if (!loadedChunks.has(chunkKey(cx + dx, cz + dz))) missing = true;
      }
    }
    if (!missing) return;
  }
  currentChunkKey = key;

  for (const [k, chunk] of loadedChunks.entries()) {
    if (Math.abs(chunk.cx - cx) > UNLOAD_RADIUS || Math.abs(chunk.cz - cz) > UNLOAD_RADIUS) {
      scene.remove(chunk.group);
      disposeChunkGroup(chunk.group);
      loadedChunks.delete(k);
    }
  }

  const wanted = [];
  for (let dx = -STREAM_RADIUS; dx <= STREAM_RADIUS; dx++) {
    for (let dz = -STREAM_RADIUS; dz <= STREAM_RADIUS; dz++) {
      wanted.push({ cx: cx + dx, cz: cz + dz, dist: dx * dx + dz * dz });
    }
  }
  wanted.sort((a, b) => a.dist - b.dist);

  for (const w of wanted) {
    if (activeFetches >= MAX_CONCURRENT_FETCHES) break;
    requestChunk(w.cx, w.cz);
  }
}

// --- Camera Modes (V key) ---
const CAMERA_MODES = [
  { id: "third", label: "Cam : 3e pers." },
  { id: "shoulder", label: "Cam : Épaule GTA" },
  { id: "first", label: "Cam : 1re pers." },
  { id: "drone", label: "Cam : Drone" },
];
let camModeIndex = 0;

const camState = {
  yaw: 0,
  pitch: 0.28,
  dist: 7.2,
  dragging: false,
  lastX: 0,
  lastY: 0,
  smoothPos: new THREE.Vector3(0, 4, 8),
  smoothLook: new THREE.Vector3(0, 1.5, 0),
};

function cycleCameraMode() {
  camModeIndex = (camModeIndex + 1) % CAMERA_MODES.length;
  document.getElementById("cam-btn").textContent = CAMERA_MODES[camModeIndex].label;
}

// --- Input ---
const keys = new Set();
let mapModalOpen = false;
const mapModalEl = document.getElementById("map-modal");
const fullmapCanvas = document.getElementById("fullmap");
const fullmapCtx = fullmapCanvas.getContext("2d");

function setMapModal(open) {
  mapModalOpen = open;
  mapModalEl.style.display = open ? "flex" : "none";
  if (open && document.pointerLockElement === canvas) {
    document.exitPointerLock?.();
  }
}

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;
  if (e.code === "KeyM") {
    setMapModal(!mapModalOpen);
    return;
  }
  if (mapModalOpen) {
    if (e.code === "Escape") setMapModal(false);
    return;
  }
  keys.add(e.code);

  if (e.code === "KeyF" || e.code === "KeyE") {
    toggleCar();
  } else if (e.code === "KeyT") {
    applyTimePreset(timeIndex + 1);
  } else if (e.code === "KeyR") {
    summonCar();
  } else if (e.code === "KeyV") {
    cycleCameraMode();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

canvas.addEventListener("mousedown", (e) => {
  if (mapModalOpen) return;
  camState.dragging = true;
  camState.lastX = e.clientX;
  camState.lastY = e.clientY;
});

window.addEventListener("mouseup", () => {
  camState.dragging = false;
});

window.addEventListener("mousemove", (e) => {
  if (mapModalOpen) return;
  if (document.pointerLockElement === canvas) {
    camState.yaw -= e.movementX * 0.0026;
    camState.pitch = THREE.MathUtils.clamp(camState.pitch + e.movementY * 0.0022, -0.35, 1.25);
  } else if (camState.dragging) {
    const dx = e.clientX - camState.lastX;
    const dy = e.clientY - camState.lastY;
    camState.lastX = e.clientX;
    camState.lastY = e.clientY;
    camState.yaw -= dx * 0.0048;
    camState.pitch = THREE.MathUtils.clamp(camState.pitch + dy * 0.0038, -0.35, 1.25);
  }
});

canvas.addEventListener("dblclick", () => {
  if (!mapModalOpen && document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.();
  }
});

canvas.addEventListener(
  "wheel",
  (e) => {
    if (mapModalOpen) return;
    camState.dist = THREE.MathUtils.clamp(camState.dist + e.deltaY * 0.008, 3.2, 26);
  },
  { passive: true }
);

function isForward() {
  return keys.has("KeyW") || keys.has("ArrowUp");
}
function isBackward() {
  return keys.has("KeyS") || keys.has("ArrowDown");
}
function isLeft() {
  return keys.has("KeyA") || keys.has("ArrowLeft");
}
function isRight() {
  return keys.has("KeyD") || keys.has("ArrowRight");
}

function toggleCar() {
  if (player.inCar) {
    player.inCar = false;
    player.x = carState.x - Math.cos(carState.yaw) * 2.3;
    player.z = carState.z + Math.sin(carState.yaw) * 2.3;
    player.y = 0;
    player.vy = 0;
    character.root.visible = true;
    updateModeUI();
  } else {
    const dist = Math.hypot(player.x - carState.x, player.z - carState.z);
    if (dist < 4.8) {
      player.inCar = true;
      character.root.visible = false;
      updateModeUI();
    }
  }
}

function summonCar() {
  if (player.inCar) return;
  carState.x = player.x - Math.sin(camState.yaw) * 5.2;
  carState.z = player.z - Math.cos(camState.yaw) * 5.2;
  carState.yaw = player.yaw;
  carState.speed = 0;
}

function teleportToXZ(x, z, label = null) {
  player.x = x;
  player.z = z;
  player.y = 0;
  player.vy = 0;
  carState.x = x + 5;
  carState.z = z - 4;
  carState.speed = 0;
  if (label) document.getElementById("location-label").textContent = label;
  pumpChunkStreaming(true);
}

function teleportTo(landmarkKey) {
  const lm = LILLE_LANDMARKS[landmarkKey];
  if (!lm) return;
  const pos = latLonToXZ(lm.lat, lm.lon);
  teleportToXZ(pos.x, pos.z, lm.name);
}

// Click on full map to teleport anywhere in loaded Lille
fullmapCanvas.addEventListener("click", (e) => {
  const rect = fullmapCanvas.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * fullmapCanvas.width;
  const py = ((e.clientY - rect.top) / rect.height) * fullmapCanvas.height;
  const fullScale = 0.85;
  const wx = player.x + (px - fullmapCanvas.width / 2) / fullScale;
  const wz = player.z + (py - fullmapCanvas.height / 2) / fullScale;
  teleportToXZ(wx, wz, "Lille · Position personnalisée");
  setMapModal(false);
});

// --- HUD Wiring ---
const modePillEl = document.getElementById("mode-pill");
const speedCardEl = document.getElementById("speed-card");
const speedValEl = document.getElementById("speed-val");
const promptBannerEl = document.getElementById("prompt-banner");
const coordsPillEl = document.getElementById("coords-pill");
const streetLabelEl = document.getElementById("street-label");
const fpsBadgeEl = document.getElementById("fps-badge");
const minimapCanvas = document.getElementById("minimap");
const minimapCtx = minimapCanvas.getContext("2d");

function updateModeUI() {
  if (player.inCar) {
    modePillEl.textContent = "EN VOITURE";
    modePillEl.classList.add("driving");
    speedCardEl.style.display = "flex";
  } else {
    modePillEl.textContent = "À PIED";
    modePillEl.classList.remove("driving");
    speedCardEl.style.display = "none";
  }
}

document.getElementById("teleport-select").addEventListener("change", (e) => {
  teleportTo(e.target.value);
  e.target.blur();
});
document.getElementById("cam-btn").addEventListener("click", (e) => {
  cycleCameraMode();
  e.target.blur();
});
document.getElementById("time-btn").addEventListener("click", (e) => {
  applyTimePreset(timeIndex + 1);
  e.target.blur();
});
document.getElementById("car-btn").addEventListener("click", (e) => {
  summonCar();
  e.target.blur();
});
document.getElementById("map-btn").addEventListener("click", (e) => {
  setMapModal(!mapModalOpen);
  e.target.blur();
});
document.getElementById("minimap-wrap").addEventListener("click", () => {
  setMapModal(true);
});
document.getElementById("map-close-btn").addEventListener("click", () => {
  setMapModal(false);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.resize(window.innerWidth, window.innerHeight);
});

// Initial chunk stream
pumpChunkStreaming(true);
setInterval(() => pumpChunkStreaming(false), 1200);

// --- Main Loop ---
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;
let streetTimer = 0;
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    fpsBadgeEl.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  // Update AI Traffic
  traffic.update(dt, loadedChunks, player.x, player.z);

  if (player.inCar) {
    const accel = 25;
    const brake = 36;
    const maxSpeed = 36;
    const maxRev = -11;

    if (isForward()) {
      carState.speed += (carState.speed < 0 ? brake : accel) * dt;
    } else if (isBackward()) {
      carState.speed -= (carState.speed > 0 ? brake : accel * 0.7) * dt;
    } else {
      carState.speed *= Math.pow(0.32, dt);
      if (Math.abs(carState.speed) < 0.15) carState.speed = 0;
    }

    if (keys.has("Space")) {
      carState.speed *= Math.pow(0.08, dt);
    }

    carState.speed = THREE.MathUtils.clamp(carState.speed, maxRev, maxSpeed);

    const steerInput = (isLeft() ? 1 : 0) - (isRight() ? 1 : 0);
    carState.steer = THREE.MathUtils.lerp(carState.steer, steerInput, Math.min(1, dt * 10));

    const speedFactor = Math.min(1, Math.abs(carState.speed) / 4.5);
    const dirSign = carState.speed >= 0 ? 1 : -1;
    carState.yaw += carState.steer * 2.15 * speedFactor * dirSign * dt;

    const nextX = carState.x + Math.sin(carState.yaw) * carState.speed * dt;
    const nextZ = carState.z + Math.cos(carState.yaw) * carState.speed * dt;
    const res = resolveBuildingCollisions(nextX, nextZ, 1.35, loadedChunks);
    carState.x = res.x;
    carState.z = res.z;
    if (res.hit) carState.speed *= 0.45;

    player.x = carState.x;
    player.z = carState.z;
    player.yaw = carState.yaw;

    if (!camState.dragging && document.pointerLockElement !== canvas) {
      const targetCamYaw = carState.yaw + Math.PI;
      let diff = ((targetCamYaw - camState.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      camState.yaw += diff * Math.min(1, dt * 3.5);
    }

    speedValEl.textContent = String(Math.round(Math.abs(carState.speed) * 3.6));
    promptBannerEl.style.display = "none";
  } else {
    const moveFwd = (isForward() ? 1 : 0) - (isBackward() ? 1 : 0);
    const moveRight = (isRight() ? 1 : 0) - (isLeft() ? 1 : 0);
    const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const moveSpeed = sprint ? 11.5 : 5.8;

    let speedRatio = 0;
    if (moveFwd !== 0 || moveRight !== 0) {
      const len = Math.hypot(moveFwd, moveRight);
      const nf = moveFwd / len;
      const nr = moveRight / len;

      const fx = -Math.sin(camState.yaw);
      const fz = -Math.cos(camState.yaw);
      const rx = Math.cos(camState.yaw);
      const rz = -Math.sin(camState.yaw);

      const vx = (fx * nf + rx * nr) * moveSpeed;
      const vz = (fz * nf + rz * nr) * moveSpeed;

      const res = resolveBuildingCollisions(
        player.x + vx * dt,
        player.z + vz * dt,
        0.55,
        loadedChunks
      );
      player.x = res.x;
      player.z = res.z;

      const targetYaw = Math.atan2(vx, vz);
      let diff = ((targetYaw - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      player.yaw += diff * Math.min(1, dt * 12);
      speedRatio = sprint ? 1.5 : 0.9;
    }

    if (keys.has("Space") && player.y <= 0.001) {
      player.vy = 6.8;
    }
    player.vy -= 19.5 * dt;
    player.y = Math.max(0, player.y + player.vy * dt);
    if (player.y === 0) player.vy = 0;

    character.root.position.set(player.x, player.y, player.z);
    character.root.rotation.y = player.yaw;
    character.animate(speedRatio, dt, player);

    carState.speed *= Math.pow(0.15, dt);
    if (Math.abs(carState.speed) > 0.05) {
      const res = resolveBuildingCollisions(
        carState.x + Math.sin(carState.yaw) * carState.speed * dt,
        carState.z + Math.cos(carState.yaw) * carState.speed * dt,
        1.35,
        loadedChunks
      );
      carState.x = res.x;
      carState.z = res.z;
    }

    const distToCar = Math.hypot(player.x - carState.x, player.z - carState.z);
    promptBannerEl.style.display = distToCar < 4.8 ? "block" : "none";
  }

  // Update car transform
  car.root.position.set(carState.x, 0, carState.z);
  car.root.rotation.y = carState.yaw;
  car.updateVisuals(carState.steer, carState.speed, dt);

  // Drift clouds gently & keep sky dome centered on player
  skyDome.material.uniforms.uTime.value = now * 0.001;
  skyDome.position.set(player.x, 0, player.z);
  const preset = TIME_PRESETS[timeIndex];
  sunLight.position.set(
    player.x + preset.sunOffset.x,
    preset.sunOffset.y,
    player.z + preset.sunOffset.z
  );
  sunLight.target.position.set(player.x, 0, player.z);

  // --- GTA Multi-Mode Camera + Wall Collision ---
  const mode = CAMERA_MODES[camModeIndex].id;
  character.root.visible = !player.inCar && mode !== "first";

  if (mode === "first") {
    const eyeY = player.inCar ? 1.28 : player.y + 1.68;
    const fwdX = player.inCar ? Math.sin(carState.yaw) : -Math.sin(camState.yaw);
    const fwdZ = player.inCar ? Math.cos(carState.yaw) : -Math.cos(camState.yaw);
    const hoodOff = player.inCar ? 0.45 : 0.15;
    desiredCamPos.set(player.x + fwdX * hoodOff, eyeY, player.z + fwdZ * hoodOff);
    const lookPitch = player.inCar ? -0.05 : -camState.pitch;
    desiredLookAt.set(
      desiredCamPos.x + fwdX * 18,
      eyeY + Math.sin(lookPitch) * 18,
      desiredCamPos.z + fwdZ * 18
    );
    camera.position.copy(desiredCamPos);
    camera.lookAt(desiredLookAt);
  } else if (mode === "drone") {
    const droneDist = 52;
    const pitch = 0.85;
    desiredLookAt.set(player.x, 2, player.z);
    desiredCamPos.set(
      player.x + Math.sin(camState.yaw) * Math.cos(pitch) * droneDist,
      Math.sin(pitch) * droneDist,
      player.z + Math.cos(camState.yaw) * Math.cos(pitch) * droneDist
    );
    camState.smoothPos.lerp(desiredCamPos, Math.min(1, dt * 6));
    camState.smoothLook.lerp(desiredLookAt, Math.min(1, dt * 8));
    camera.position.copy(camState.smoothPos);
    camera.lookAt(camState.smoothLook);
  } else {
    // 3rd person or GTA over-the-shoulder
    const isShoulder = mode === "shoulder";
    const pitch = THREE.MathUtils.clamp(camState.pitch, 0.05, 1.15);
    const dist = isShoulder
      ? player.inCar
        ? 5.8
        : 3.6
      : player.inCar
        ? Math.max(camState.dist, 8.2)
        : camState.dist;
    const targetH = player.inCar ? 1.65 : isShoulder ? 1.62 : 1.55;

    // Slight right shoulder offset in GTA shoulder mode
    const sideOff = isShoulder && !player.inCar ? 0.65 : 0;
    const rightX = Math.cos(camState.yaw) * sideOff;
    const rightZ = -Math.sin(camState.yaw) * sideOff;

    desiredLookAt.set(player.x + rightX, player.y + targetH, player.z + rightZ);

    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist;
    const rawX = desiredLookAt.x + Math.sin(camState.yaw) * horiz;
    const rawZ = desiredLookAt.z + Math.cos(camState.yaw) * horiz;

    const safe = resolveCameraWallCollision(desiredLookAt.x, desiredLookAt.z, rawX, rawZ, loadedChunks);
    desiredCamPos.set(safe.x, Math.max(0.85, desiredLookAt.y + vert), safe.z);

    camState.smoothPos.lerp(desiredCamPos, Math.min(1, dt * 11));
    camState.smoothLook.lerp(desiredLookAt, Math.min(1, dt * 14));
    camera.position.copy(camState.smoothPos);
    camera.lookAt(camState.smoothLook);
  }

  // Update street name every 0.35s
  streetTimer += dt;
  if (streetTimer >= 0.35) {
    streetTimer = 0;
    const nearest = findNearestStreetName(player.x, player.z, loadedChunks);
    if (nearest) streetLabelEl.textContent = nearest;
  }

  // Coords HUD & Minimap
  const ll = xzToLatLon(player.x, player.z);
  coordsPillEl.textContent = `${ll.lat.toFixed(4)}, ${ll.lon.toFixed(4)}`;
  drawMapCanvas(
    minimapCtx,
    minimapCanvas.width,
    minimapCanvas.height,
    player,
    player,
    player.yaw,
    carState,
    loadedChunks,
    { scale: 0.6, showAllLabels: false }
  );

  if (mapModalOpen) {
    drawMapCanvas(
      fullmapCtx,
      fullmapCanvas.width,
      fullmapCanvas.height,
      player,
      player,
      player.yaw,
      carState,
      loadedChunks,
      { scale: 0.85, showAllLabels: true }
    );
  }

  post.render();
}

requestAnimationFrame(tick);
