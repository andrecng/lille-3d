import * as THREE from "three/webgpu";
import "./style.css";
import {
  LILLE_LANDMARKS,
  chunkKey,
  latLonToXZ,
  worldToChunk,
  xzToLatLon,
} from "./coords.js";
import { createCityMaterials } from "./textures.js";
import { fetchChunkOsm } from "./osm.js";
import { buildChunkMesh, disposeChunkGroup, roofsReady } from "./chunkBuilder.js";
import { createRenderer } from "./lib/renderer.js";
import { createAtmosphere } from "./lib/atmosphere.js";
import { createLighting } from "./lib/lighting.js";
import { createTimeOfDay } from "./lib/timeofday.js";
import { createNoiseTextures } from "./lib/noise-textures.js";
import { LILLE_KEYS, TIME_STOPS, createLillePost } from "./look.js";
import { pickQuality, createDynamicResolution } from "./quality.js";
import { createTouchControls } from "./touch.js";
import { CHARACTER_PRESETS, createCarMesh, createCharacterMesh, createPedestrianCrowd } from "./entities.js";
import { resolveBuildingCollisions, resolveCameraWallCollision } from "./collision.js";
import { drawMapCanvas, findNearestStreetName } from "./minimap.js";
import { TrafficManager } from "./traffic.js";
import { SHOTS, shotCamera } from "./shots.js";
import { createChunkClient } from "./chunkClient.js";
import { initOdyssee } from "./odyssee/index.js";
import { createPerfMonitor } from "./odyssee/perf.js";

// Capture mode: ?shot=<name> pins the camera, ?hud=0 hides the interface
const urlParams = new URLSearchParams(location.search);
const SHOT = SHOTS[urlParams.get("shot")] ? shotCamera(SHOTS[urlParams.get("shot")]) : null;
if (urlParams.get("hud") === "0") document.body.classList.add("no-hud");
// Odyssée is the default; ?libre=1 brings back the open-world toys (car, traffic, time button).
const ODYSSEE = urlParams.get("libre") !== "1";
if (ODYSSEE) document.body.classList.add("odyssee");
// ?embed=1: the world runs inside the Odyssée app (iframe). The app draws the interface; we keep the city,
// the beacons, the compass and the mini-map, and talk to the app with postMessage (see odyssee/index.js).
const EMBED = urlParams.get("embed") === "1";
if (EMBED) document.body.classList.add("embed");
// ?render=1: no animation loop, frames are stepped from outside (tools/render-video.mjs) with a fixed dt.
const RENDER_MODE = urlParams.get("render") === "1";
window.__lille = { frames: 0, chunks: 0, centralChunk: false };

// --- Renderer & Scene (three.js WebGPU, WebGL2 fallback) ---
const canvas = document.getElementById("app-canvas");
const quality = pickQuality();
console.log(`[quality] ${quality.name}${quality.isTouch ? " (touch)" : ""}`);
const renderer = await createRenderer({ canvas });
renderer.setSize(window.innerWidth, window.innerHeight);
const dynRes = createDynamicResolution({
  quality,
  apply: (pr) => {
    if (RENDER_MODE) pr = 1; // the video sets the canvas size itself
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
  },
});

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, quality.far);

// One atmosphere (sky dome, aerial haze, environment light) and one sun with cascaded shadows,
// both driven by a single time-of-day track so sky, haze, light and exposure always agree.
const noiseTextures = createNoiseTextures();
const SUN_AZIMUTH = -0.55; // sun to the south-south-west (+Z is south)
const atmosphere = createAtmosphere({ renderer, scene, textures: noiseTextures, sunAzimuth: SUN_AZIMUTH, haze: 60 });
const lighting = createLighting({
  scene, camera, renderer, atmosphere,
  splits: quality.shadowSplits, mapSize: quality.shadowMap, margin: quality.shadowMargin,
});
const startT = urlParams.has("time") ? Number(urlParams.get("time")) : SHOT ? 0.4 : 0.676;
const tod = createTimeOfDay({ keys: LILLE_KEYS, start: startT });
const post = createLillePost({ renderer, scene, camera, ao: quality.ao, bloom: quality.bloom });

const materials = createCityMaterials({ noiseTexture: noiseTextures.noise, interiors: quality.interiors });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(18000, 18000), materials.groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let timeStop = TIME_STOPS.reduce((best, s, i) => (Math.abs(s.t - startT) < Math.abs(TIME_STOPS[best].t - startT) ? i : best), 0);

// --- Entities & AI Traffic ---
let character = createCharacterMesh(CHARACTER_PRESETS.maelle);
scene.add(character.root);

function setPlayerAvatar(slug) {
  const preset = CHARACTER_PRESETS[slug] || CHARACTER_PRESETS.maelle;
  const wasVisible = character.root.visible;
  const prevPos = character.root.position.clone();
  const prevRotY = character.root.rotation.y;
  scene.remove(character.root);
  character = createCharacterMesh(preset);
  character.root.visible = wasVisible;
  character.root.position.copy(prevPos);
  character.root.rotation.y = prevRotY;
  scene.add(character.root);
}

const crowd = createPedestrianCrowd(scene, 16);

const car = createCarMesh();
scene.add(car.root);
car.root.visible = !ODYSSEE;

const traffic = new TrafficManager(scene, ODYSSEE ? 0 : 16);

const player = {
  x: SHOT ? SHOT.eye.x : -6, // start on the square, south of the fountain
  y: 0,
  z: SHOT ? SHOT.eye.z : 24,
  vy: 0,
  yaw: Math.PI,
  walkPhase: 0,
  inCar: false,
};

const carState = {
  x: 0,
  z: 27,
  yaw: Math.PI * 0.15,
  speed: 0,
  steer: 0,
};

function applyTime() {
  const p = tod.params;
  atmosphere.apply(p);
  lighting.apply(p);
  renderer.toneMappingExposure = p.exposure;
  materials.setNightEmissive(p.lamps * 1.65);
  car.setHeadlights(p.lamps * 7.5);
}

function setTimeStop(idx) {
  timeStop = (idx + TIME_STOPS.length) % TIME_STOPS.length;
  tod.set(TIME_STOPS[timeStop].t);
  applyTime();
  atmosphere.update(0, tod.params, true);
  document.getElementById("time-btn").textContent = TIME_STOPS[timeStop].name;
}
applyTime();
atmosphere.update(0, tod.params, true);
document.getElementById("time-btn").textContent = TIME_STOPS[timeStop].name;
await roofsReady;

// --- Chunk Streaming Manager ---
const loadedChunks = new Map();
const claimedBuildingIds = new Set(); // ways shared by two chunks are built once
const pendingChunks = new Set();
const failedChunks = new Map();
// ?stream=N widens the loaded area (the 4K video flies high and sees far); 1 keeps the live demo light.
const STREAM_RADIUS = Math.max(1, Math.min(4, Number(urlParams.get("stream")) || 1));
const UNLOAD_RADIUS = STREAM_RADIUS + 1;
const MAX_CONCURRENT_FETCHES = 2;
let activeFetches = 0;
let currentChunkKey = "";

const streamStatusEl = document.getElementById("stream-status");
// Chunks are built in a Web Worker (see chunkClient.js): streaming never blocks a frame.
const chunkClient = createChunkClient({ materials, claimedBuildingIds, budgetMs: quality.buildBudgetMs });
console.log(`[stream] chunks built ${chunkClient.usesWorker ? "in a worker" : "on the main thread"}`);

const INITIAL_CHUNKS_TARGET = Math.min(9, (STREAM_RADIUS * 2 + 1) ** 2);
let worldReadyPosted = false;
let worldReadyFrames = 0;

function updateStreamStatus() {
  const loaded = loadedChunks.size;
  const pending = pendingChunks.size;
  if (pending > 0) {
    streamStatusEl.textContent = `${loaded} zones chargées · streaming ${pending} zone(s) OSM…`;
  } else {
    streamStatusEl.textContent = `${loaded} zones OpenStreetMap actives (tout Lille)`;
  }
  if (EMBED && !worldReadyPosted && window.parent !== window) {
    window.parent.postMessage(
      {
        type: "odyssee:progress",
        loaded,
        total: INITIAL_CHUNKS_TARGET,
        centralReady: loadedChunks.has("0,0"),
      },
      location.origin
    );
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

  chunkClient
    .build(cx, cz)
    .then((built) => {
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
      for (const id of chunk.claimedIds || []) claimedBuildingIds.delete(id);
      chunkClient.release(chunk.claimedIds);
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
  if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key?.toLowerCase() === "m") {
    e.preventDefault();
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
    setTimeStop(timeStop + 1);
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
    // Inside the app, the wheel does nothing (it confused people): the camera distance stays fixed.
    if (mapModalOpen || EMBED) return;
    camState.dist = THREE.MathUtils.clamp(camState.dist + e.deltaY * 0.008, 3.2, 26);
  },
  { passive: true }
);

// Touch controls appear on phones and tablets (or with ?touch=1); keyboard and mouse keep working everywhere.
const touch = quality.isTouch || urlParams.get("touch") === "1"
  ? createTouchControls({
      canvas,
      onLook: (dx, dy) => {
        camState.yaw -= dx * 0.0062;
        camState.pitch = THREE.MathUtils.clamp(camState.pitch + dy * 0.0048, -0.35, 1.25);
        camState.lookHold = 1.2;
      },
      onZoom: (d) => {
        camState.dist = THREE.MathUtils.clamp(camState.dist + d, 3.2, 26);
      },
      onCar: () => {
        if (player.inCar) toggleCar();
        else if (Math.hypot(player.x - carState.x, player.z - carState.z) < 4.8) toggleCar();
        else summonCar();
      },
      onCamera: () => cycleCameraMode(),
      onTime: () => setTimeStop(timeStop + 1),
      onMap: () => setMapModal(!mapModalOpen),
    })
  : null;
if (touch) {
  promptBannerEl0().innerHTML = "Appuie sur 🚗 pour monter dans la voiture";
}
function promptBannerEl0() {
  return document.getElementById("prompt-banner");
}

// Analog input, -1..1, from the keys and the joystick together
function axisY() {
  const k = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
  return THREE.MathUtils.clamp(k + (touch ? touch.moveY : 0), -1, 1);
}
function axisX() {
  const k = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  return THREE.MathUtils.clamp(k + (touch ? touch.moveX : 0), -1, 1);
}
function isForward() {
  return axisY() > 0.25;
}
function isBackward() {
  return axisY() < -0.25;
}
function isSprint() {
  return keys.has("ShiftLeft") || keys.has("ShiftRight") || (touch ? touch.sprint : false);
}
function isJump() {
  return keys.has("Space") || (touch ? touch.jump : false);
}

function toggleCar() {
  if (ODYSSEE) return;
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
  if (player.inCar || ODYSSEE) return;
  carState.x = player.x - Math.sin(camState.yaw) * 3.6;
  carState.z = player.z - Math.cos(camState.yaw) * 3.6;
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
// Sharp mini-map on retina screens: the canvas keeps its CSS size, its pixels follow the screen.
const minimapDpr = Math.min(2, window.devicePixelRatio || 1);
minimapCanvas.width = Math.round(minimapCanvas.width * minimapDpr);
minimapCanvas.height = Math.round(minimapCanvas.height * minimapDpr);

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
  setTimeStop(timeStop + 1);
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
  dynRes.reset();
  lighting.cameraChanged();
});

// --- Odyssée: quests, agents, Council, consequences ---
const ody = initOdyssee({
  scene,
  player,
  teleportToXZ,
  onFlightChange: (on) => document.body.classList.toggle("flying", on),
  onToggleMap: () => setMapModal(!mapModalOpen),
  onPlayerPreset: setPlayerAvatar,
  onFaceTarget: (tx, tz) => {
    if (player.walkPhase > 0.05) return;
    const angle = Math.atan2(tx - player.x, tz - player.z);
    player.yaw = angle;
    character.root.rotation.y = angle;
    camState.yaw = angle + Math.PI;
  },
});
const perf = createPerfMonitor({ renderer, enabled: urlParams.get("perf") === "1" });
window.__lille.ody = ody;
window.__lille.teleport = (x, z) => teleportToXZ(x, z);
window.__lille.setTime = (t) => {
  tod.set(t);
  applyTime();
  atmosphere.update(0, tod.params, true);
};

// Initial chunk stream
pumpChunkStreaming(true);
setInterval(() => pumpChunkStreaming(false), 1200);

// --- Main Loop ---
let lastTime = performance.now();
let lastFov = camera.fov;
let lastFrameAt = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;
let streetTimer = 0;
let minimapTimer = 0;
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();

function tick(now) {
  now = now ?? performance.now();
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!RENDER_MODE) dynRes.tick((now - lastFrameAt) / 1000);
  lastFrameAt = now;
  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    fpsBadgeEl.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  // Update AI Traffic
  if (!ODYSSEE) traffic.update(dt, loadedChunks, player.x, player.z);
  crowd.update(dt, player, loadedChunks, resolveBuildingCollisions);

  if (ody.flying) {
    // The cinematic flight drives the camera (below); no walking meanwhile.
  } else if (player.inCar) {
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

    if (isJump()) {
      carState.speed *= Math.pow(0.08, dt);
    }

    carState.speed = THREE.MathUtils.clamp(carState.speed, maxRev, maxSpeed);

    const steerInput = -axisX();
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

    camState.lookHold = Math.max(0, (camState.lookHold || 0) - dt);
    if (!camState.dragging && document.pointerLockElement !== canvas && camState.lookHold <= 0) {
      const targetCamYaw = carState.yaw + Math.PI;
      let diff = ((targetCamYaw - camState.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      camState.yaw += diff * Math.min(1, dt * 3.5);
    }

    speedValEl.textContent = String(Math.round(Math.abs(carState.speed) * 3.6));
    promptBannerEl.style.display = "none";
  } else {
    const moveFwd = axisY();
    const moveRight = axisX();
    const sprint = isSprint();
    const push = Math.min(1, Math.hypot(moveFwd, moveRight)); // how far the stick is pushed
    const moveSpeed = (sprint ? 11.5 : 5.8) * Math.max(push, 0.35);

    let speedRatio = 0;
    if (push > 0.05) {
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
      speedRatio = (sprint ? 1.5 : 0.9) * Math.max(push, 0.35);
    }

    if (isJump() && player.y <= 0.001) {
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

  // Sky, haze and light follow the hour
  atmosphere.update(dt, tod.params);

  // --- GTA Multi-Mode Camera + Wall Collision ---
  const mode = CAMERA_MODES[camModeIndex].id;
  character.root.visible = !player.inCar && mode !== "first" && !ody.flying;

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

  // Odyssée after the regular camera: the flight, when active, takes the camera over.
  ody.update(dt, camera);

  // Update street name every 0.35s
  streetTimer += dt;
  if (streetTimer >= 0.35) {
    streetTimer = 0;
    const nearest = findNearestStreetName(player.x, player.z, loadedChunks);
    if (nearest) {
      streetLabelEl.textContent = nearest;
      const mmStreet = document.getElementById("minimap-street");
      if (mmStreet) mmStreet.textContent = nearest;
    }
  }

  // Coords HUD & Minimap — 10 times a second is plenty: it walks every building of every loaded chunk.
  minimapTimer -= dt;
  if (minimapTimer <= 0) {
  minimapTimer = 0.1;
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
    { scale: 0.6, showAllLabels: false, dpr: minimapDpr, questPoints: ody.questPoints(), highlightQuestId: ody.highlightId }
  );
  }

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
      { scale: 0.85, showAllLabels: true, questPoints: ody.questPoints(), highlightQuestId: ody.highlightId }
    );
  }

  if (SHOT) {
    character.root.visible = false;
    car.root.visible = false;
    camera.fov = SHOT.fov;
    camera.updateProjectionMatrix();
    camera.position.set(SHOT.eye.x, SHOT.eye.y, SHOT.eye.z);
    camera.lookAt(SHOT.look.x, SHOT.look.y, SHOT.look.z);
  }
  // Film shots (tools/render-film.mjs) pin the camera: { eye:[x,y,z], look:[x,y,z], fov }.
  const film = window.__lille.cam;
  if (film) {
    character.root.visible = false;
    if (camera.fov !== film.fov) { camera.fov = film.fov; camera.updateProjectionMatrix(); }
    camera.position.set(film.eye[0], film.eye[1], film.eye[2]);
    camera.lookAt(film.look[0], film.look[1], film.look[2]);
  }
  atmosphere.dome.position.copy(camera.position);
  if (camera.fov !== lastFov) {
    lastFov = camera.fov;
    lighting.cameraChanged();
  }
  window.__lille.frames++;
  window.__lille.chunks = loadedChunks.size;
  window.__lille.centralChunk = loadedChunks.has("0,0");
  window.__lille.pending = pendingChunks.size;
  window.__lille.pos = [player.x, player.z, player.inCar];
  window.__lille.pr = renderer.getPixelRatio();

  lighting.beforeRender();
  post.render();
  if (
    EMBED &&
    !worldReadyPosted &&
    loadedChunks.has("0,0") &&
    (loadedChunks.size >= INITIAL_CHUNKS_TARGET || (loadedChunks.size >= 5 && pendingChunks.size === 0))
  ) {
    worldReadyFrames++;
    if (worldReadyFrames >= 3) {
      worldReadyPosted = true;
      if (window.parent !== window) {
        window.parent.postMessage({ type: "odyssee:worldReady" }, location.origin);
      }
    }
  }
  perf.frame(now, loadedChunks.size);
}

if (RENDER_MODE) {
  // Deterministic stepping for the video: each call advances the world by exactly dt seconds.
  let simNow = performance.now();
  window.__lille.step = (stepDt = 1 / 60) => {
    simNow += stepDt * 1000;
    tick(simNow);
    return window.__lille.frames;
  };
  window.__lille.setSize = (w, h) => {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    lighting.cameraChanged();
  };
  window.__lille.ready = true;
  if (urlParams.get("film") === "1") import("./film.js").then((m) => m.runFilm(urlParams));
} else {
  renderer.setAnimationLoop(tick);
}
