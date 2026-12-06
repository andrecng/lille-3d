// La base Odyssée sur Mars : où l'on arrive en appuyant sur P depuis Lille.
// Tout est procédural (aucun modèle ni image à télécharger) : un fond de cratère (Jezero), sa crête au loin,
// des roches, un rover à six roues qui roule, une antenne parabolique qui relaie vers la Terre, des panneaux
// solaires, des modules d'habitat et la serre sous dôme — la mission de l'élève.
// Couleurs « naturelles » : sol rouille, ciel rosé et poussiéreux (pas le ciel bleu des images retouchées).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import "./mars.css";

const EMBED = new URLSearchParams(location.search).get("embed") === "1";
const post = (msg) => window.parent !== window && window.parent.postMessage(msg, location.origin);

// ---------- Rendu ----------
const canvas = document.getElementById("mars-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const HAZE = new THREE.Color("#c9967a");
scene.fog = new THREE.FogExp2(HAZE, 0.0021);
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.3, 4000);

// ---------- Bruit (valeur, fbm) ----------
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) {
  let f = 0, amp = 0.5, fr = 1;
  for (let i = 0; i < oct; i++) {
    f += amp * noise(x * fr, y * fr);
    fr *= 2.03;
    amp *= 0.5;
  }
  return f;
}

// Hauteur du sol : plancher du cratère presque plat près de la base, crête de Jezero à ~900 m, petits cratères.
const CRATERS = [
  [140, -90, 26], [-210, 60, 38], [60, 230, 18], [-90, -260, 30], [320, 140, 45], [-30, 120, 9],
];
function groundHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = (fbm(x * 0.004, z * 0.004) - 0.5) * 18 + (fbm(x * 0.03, z * 0.03) - 0.5) * 2.2;
  // la crête du grand cratère, au loin, tout autour
  const rim = Math.exp(-Math.pow((r - 950) / 190, 2));
  h += rim * (90 + 60 * fbm(x * 0.006 + 7, z * 0.006 - 3));
  h += THREE.MathUtils.smoothstep(r, 900, 1600) * 70;
  // petits cratères d'impact
  for (const [cx, cz, cr] of CRATERS) {
    const d = Math.hypot(x - cx, z - cz) / cr;
    if (d < 1.6) h += d < 1 ? (d * d - 1) * cr * 0.22 : Math.exp(-Math.pow((d - 1) / 0.22, 2)) * cr * 0.09;
  }
  // une esplanade aplanie pour la base
  const flat = THREE.MathUtils.smoothstep(r, 34, 70);
  return h * flat + (1 - flat) * -0.4;
}

// ---------- Sol ----------
{
  const SIZE = 3600, SEG = 320;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const rust = new THREE.Color("#a4512c"), ochre = new THREE.Color("#c27b48"), dark = new THREE.Color("#5e3423"), pale = new THREE.Color("#d39a6c");
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    const n = fbm(x * 0.02 + 11, z * 0.02 - 5, 4);
    const basalt = THREE.MathUtils.smoothstep(fbm(x * 0.008 - 20, z * 0.008 + 9, 3), 0.55, 0.7);
    c.copy(rust).lerp(ochre, n).lerp(dark, basalt * 0.7).lerp(pale, THREE.MathUtils.clamp((h - 40) / 120, 0, 0.5));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 }));
  ground.receiveShadow = true;
  scene.add(ground);
}

// ---------- Ciel ----------
{
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(3000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { sunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7).normalize() } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vDir; uniform vec3 sunDir;
        void main(){
          float h = clamp(vDir.y, -0.1, 1.0);
          vec3 horizon = vec3(0.86, 0.64, 0.50);
          vec3 zenith  = vec3(0.47, 0.33, 0.30);
          vec3 col = mix(horizon, zenith, pow(max(h,0.0), 0.55));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          col += vec3(0.75, 0.80, 0.85) * pow(s, 220.0) * 2.4;   // le disque du Soleil, petit et pâle
          col += vec3(0.55, 0.62, 0.72) * pow(s, 9.0) * 0.32;    // halo bleuté autour du Soleil (vrai sur Mars)
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  scene.add(sky);
  // Phobos, petite lune irrégulière dans le ciel
  const phobos = new THREE.Mesh(new THREE.IcosahedronGeometry(14, 1), new THREE.MeshBasicMaterial({ color: "#8f7f74", fog: false }));
  phobos.scale.set(1.3, 1, 1.1);
  phobos.position.set(-900, 760, -1500);
  scene.add(phobos);
}

// ---------- Lumières ----------
const sun = new THREE.DirectionalLight("#ffe9d6", 2.6);
sun.position.set(90, 110, -140);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 400 });
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(new THREE.HemisphereLight("#e2b394", "#5a2e1d", 0.85));

// ---------- Matériaux ----------
const M = {
  white: new THREE.MeshStandardMaterial({ color: "#e7e3dc", roughness: 0.55, metalness: 0.15 }),
  grey: new THREE.MeshStandardMaterial({ color: "#8d8d8d", roughness: 0.6, metalness: 0.5 }),
  dark: new THREE.MeshStandardMaterial({ color: "#2b2b30", roughness: 0.7, metalness: 0.3 }),
  gold: new THREE.MeshStandardMaterial({ color: "#c9a25a", roughness: 0.35, metalness: 0.85 }),
  panel: new THREE.MeshStandardMaterial({ color: "#1d2c52", roughness: 0.25, metalness: 0.6, emissive: "#0b1430", emissiveIntensity: 0.3 }),
  mint: new THREE.MeshStandardMaterial({ color: "#b0edc4", roughness: 0.4, emissive: "#3d8f63", emissiveIntensity: 0.25 }),
  glass: new THREE.MeshStandardMaterial({ color: "#d9f3ff", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }),
  leaf: new THREE.MeshStandardMaterial({ color: "#3f9a4c", roughness: 0.8, emissive: "#1a4a22", emissiveIntensity: 0.35 }),
  soil: new THREE.MeshStandardMaterial({ color: "#4a2a1c", roughness: 1 }),
  red: new THREE.MeshBasicMaterial({ color: "#ff3b30" }),
};
function shadowed(o) {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
}
const place = (o, x, z, y = 0) => {
  o.position.set(x, groundHeight(x, z) + y, z);
  scene.add(o);
  return o;
};

// ---------- Roches ----------
{
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.8 + hash(i, 1) * 0.5), p.getY(i) * (0.55 + hash(i, 2) * 0.3), p.getZ(i) * (0.8 + hash(i, 3) * 0.5));
  geo.computeVertexNormals();
  const N = 700;
  const rocks = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: "#6e3b26", roughness: 0.95, flatShading: true }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
  let k = 0;
  for (let i = 0; k < N && i < N * 3; i++) {
    const a = hash(i, 9) * Math.PI * 2, r = 14 + Math.pow(hash(i, 7), 0.7) * 420;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - 18, z + 10) < 16 || Math.hypot(x + 16, z - 4) < 18) continue; // pas sur la base
    const size = 0.15 + Math.pow(hash(i, 5), 3) * (r < 60 ? 1.2 : 3.2);
    s.set(size, size, size);
    q.setFromEuler(e.set(hash(i, 4) * 3, hash(i, 6) * 6, hash(i, 8) * 3));
    m.compose(new THREE.Vector3(x, groundHeight(x, z) + size * 0.2, z), q, s);
    rocks.setMatrixAt(k++, m);
  }
  rocks.count = k;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  scene.add(rocks);
}

// ---------- La serre sous dôme (la mission) ----------
const greenhouse = new THREE.Group();
{
  const R = 9;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.4, R + 0.6, 0.8, 48), M.white);
  ring.position.y = 0.4;
  greenhouse.add(ring);
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.3, R - 0.3, 0.5, 48), M.soil);
  bed.position.y = 0.6;
  greenhouse.add(bed);
  // rangées de cultures
  for (let row = -3; row <= 3; row++) {
    for (let col = -3; col <= 3; col++) {
      const x = row * 2.1, z = col * 2.1;
      if (Math.hypot(x, z) > R - 1.4) continue;
      const plant = new THREE.Mesh(new THREE.ConeGeometry(0.55 + hash(row, col) * 0.3, 1.1 + hash(col, row) * 1.1, 7), M.leaf);
      plant.position.set(x, 1.4, z);
      greenhouse.add(plant);
    }
  }
  // armature du dôme (méridiens + parallèles)
  for (let i = 0; i < 12; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.09, 6, 40, Math.PI), M.white);
    arc.rotation.y = (i / 12) * Math.PI;
    arc.position.y = 0.8;
    greenhouse.add(arc);
  }
  for (const h of [0.35, 0.65, 0.88]) {
    const r = R * Math.cos(Math.asin(h));
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 48), M.white);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = 0.8 + R * h;
    greenhouse.add(hoop);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.glass);
  dome.position.y = 0.8;
  dome.renderOrder = 5;
  greenhouse.add(dome);
  // lumière de croissance, chaude, à l'intérieur
  const glow = new THREE.PointLight("#ffd9a8", 18, 22, 1.6);
  glow.position.y = 5;
  greenhouse.add(glow);
  shadowed(greenhouse);
  dome.castShadow = false;
  place(greenhouse, 18, -10);
}

// ---------- Modules d'habitat et tunnels ----------
const habitat = new THREE.Group();
{
  const mod = (len) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, len, 24), M.white);
    body.rotation.z = Math.PI / 2;
    body.position.y = 2.9;
    g.add(body);
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 12), M.white);
      cap.position.set((sx * len) / 2, 2.9, 0);
      g.add(cap);
    }
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.64, 2.64, 0.5, 24), M.mint);
    stripe.rotation.z = Math.PI / 2;
    stripe.position.y = 2.9;
    g.add(stripe);
    for (const sx of [-0.35, 0.35]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.2, 8), M.grey);
        leg.position.set(sx * len, 0.6, sz * 1.6);
        g.add(leg);
      }
    }
    return g;
  };
  const a = mod(10);
  habitat.add(a);
  const b = mod(7);
  b.rotation.y = Math.PI / 2;
  b.position.set(-9, 0, 6);
  habitat.add(b);
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 9, 16), M.grey);
  tunnel.rotation.z = Math.PI / 2;
  tunnel.position.set(11, 2.4, -1);
  habitat.add(tunnel);
  // hublots éclairés
  for (let i = -2; i <= 2; i++) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16), new THREE.MeshBasicMaterial({ color: "#ffe2b0" }));
    w.position.set(i * 1.8, 3.4, 2.62);
    habitat.add(w);
  }
  shadowed(habitat);
  place(habitat, -6, -8);
}

// ---------- Panneaux solaires ----------
const solar = new THREE.Group();
{
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 6), M.grey);
      post.position.y = 0.7;
      g.add(post);
      const p = new THREE.Mesh(new THREE.BoxGeometry(3, 0.08, 1.8), M.panel);
      p.position.y = 1.45;
      p.rotation.x = -0.45;
      g.add(p);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 1.9), M.grey);
      frame.position.copy(p.position).add(new THREE.Vector3(0, -0.06, 0));
      frame.rotation.x = p.rotation.x;
      g.add(frame);
      g.position.set(c * 3.6, 0, r * 3.2);
      solar.add(g);
    }
  }
  shadowed(solar);
  solar.position.set(-34, groundHeight(-28, 12) - 0.1, 8);
  scene.add(solar);
}

// ---------- Antenne parabolique relais vers la Terre ----------
const antenna = new THREE.Group();
let antennaDish, beacon;
{
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 9, 10), M.grey);
  mast.position.y = 4.5;
  antenna.add(mast);
  for (let i = 0; i < 3; i++) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), M.grey);
    const a = (i / 3) * Math.PI * 2;
    strut.position.set(Math.cos(a) * 1.4, 2.6, Math.sin(a) * 1.4);
    strut.lookAt(0, 5.6, 0);
    strut.rotateX(Math.PI / 2);
    antenna.add(strut);
  }
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const r = (i / 16) * 3.4;
    pts.push(new THREE.Vector2(r, (r * r) / 7));
  }
  antennaDish = new THREE.Group();
  const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshStandardMaterial({ color: "#efece6", roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide }));
  dish.rotation.x = Math.PI / 2;
  antennaDish.add(dish);
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), M.grey);
  feed.rotation.x = Math.PI / 2;
  feed.position.z = 1.3;
  antennaDish.add(feed);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), M.gold);
  tip.position.z = 2.6;
  antennaDish.add(tip);
  antennaDish.position.y = 9.4;
  antennaDish.rotation.x = -0.75;
  antenna.add(antennaDish);
  beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), M.red);
  beacon.position.y = 9.1;
  antenna.add(beacon);
  shadowed(antenna);
  place(antenna, 6, 22);
}

// ---------- Rover à six roues ----------
const rover = new THREE.Group();
const wheels = [];
let roverHead;
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 1.9), M.white);
  body.position.y = 1.35;
  rover.add(body);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.7), M.gold);
  deck.position.y = 1.78;
  rover.add(deck);
  // générateur à l'arrière
  const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12), M.dark);
  rtg.rotation.z = Math.PI / 2.6;
  rtg.position.set(-1.55, 1.7, 0);
  rover.add(rtg);
  // mât et tête de caméra
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), M.grey);
  mast.position.set(0.95, 2.55, 0.5);
  rover.add(mast);
  roverHead = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.7), M.white);
  roverHead.add(head);
  for (const z of [-0.18, 0.18]) {
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10), M.dark);
    eye.rotation.z = Math.PI / 2;
    eye.position.set(0.2, 0, z);
    roverHead.add(eye);
  }
  roverHead.position.set(0.95, 3.4, 0.5);
  rover.add(roverHead);
  // bras robotique replié à l'avant
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), M.grey);
  arm.position.set(1.6, 1.15, -0.4);
  arm.rotation.z = -0.4;
  rover.add(arm);
  // petite antenne du rover
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5), M.grey);
  whip.position.set(-0.7, 2.25, -0.6);
  rover.add(whip);
  // bogies + 6 roues
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.1), M.grey);
    beam.position.set(0, 0.85, side * 1.15);
    beam.rotation.z = 0.08 * side;
    rover.add(beam);
    for (const x of [-1.15, 0, 1.15]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 18), M.dark);
      w.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 10), M.grey);
      hub.rotation.x = Math.PI / 2;
      const wheel = new THREE.Group();
      wheel.add(w, hub);
      wheel.position.set(x, 0.42, side * 1.25);
      rover.add(wheel);
      wheels.push(wheel);
    }
  }
  shadowed(rover);
  scene.add(rover);
}

// ---------- Poussière ----------
let dust;
{
  const N = 900;
  const p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    p[i * 3] = (hash(i, 1) - 0.5) * 160;
    p[i * 3 + 1] = hash(i, 2) * 30;
    p[i * 3 + 2] = (hash(i, 3) - 0.5) * 160;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  dust = new THREE.Points(g, new THREE.PointsMaterial({ color: "#e8b48f", size: 0.18, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(dust);
}

// ---------- Caméra : descente depuis l'espace, puis vue sur la base ----------
const controls = new OrbitControls(camera, canvas);
controls.enableZoom = false; // la molette ne fait rien (choix produit)
controls.enablePan = false;
controls.enableDamping = true;
controls.minPolarAngle = 0.5;
controls.maxPolarAngle = 1.38;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.35;
controls.enabled = false;
const target = new THREE.Vector3(4, 3, 2);
controls.target.copy(target);
const ORBIT = new THREE.Vector3(48, 22, 46);
const START = new THREE.Vector3(300, 900, 520);
const DESCENT = 6.5; // secondes
let t = 0;
camera.position.copy(START);
camera.lookAt(target);

// ---------- Étiquettes ----------
const LABELS = [
  { obj: greenhouse, y: 12, text: "Serre habitable", sub: "ta mission", main: true },
  { obj: rover, y: 4.4, text: "Rover d'exploration" },
  { obj: antenna, y: 13.5, text: "Antenne relais Terre" },
  { obj: solar, y: 4, text: "Panneaux solaires", dx: 7, dz: 3 },
  { obj: habitat, y: 7.5, text: "Modules d'habitat" },
];
const labelsEl = document.getElementById("mars-labels");
for (const l of LABELS) {
  l.el = document.createElement("div");
  l.el.className = "mars-label" + (l.main ? " main" : "");
  l.el.innerHTML = `<b>${l.text}</b>${l.sub ? `<span>${l.sub}</span>` : ""}`;
  labelsEl.appendChild(l.el);
}
const tmp = new THREE.Vector3();
function updateLabels(alpha) {
  for (const l of LABELS) {
    l.obj.getWorldPosition(tmp);
    tmp.x += l.dx || 0;
    tmp.z += l.dz || 0;
    tmp.y += l.y;
    tmp.project(camera);
    const hidden = tmp.z > 1 || alpha <= 0;
    l.el.style.opacity = hidden ? 0 : alpha;
    l.el.style.transform = `translate(-50%, -100%) translate(${((tmp.x + 1) / 2) * window.innerWidth}px, ${((1 - tmp.y) / 2) * window.innerHeight}px)`;
  }
}

// ---------- Interface ----------
const veil = document.getElementById("mars-veil");
const card = document.getElementById("mars-card");
document.getElementById("mars-open").addEventListener("click", () => {
  if (EMBED) post({ type: "odyssee:open", id: "serre-mars" });
  else location.href = "/quete/serre-mars";
});
const back = () => (EMBED ? post({ type: "odyssee:back" }) : (location.href = "./?"));
document.getElementById("mars-back").addEventListener("click", back);
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyP" || e.code === "Escape") back();
});
// L'appli peut relancer la descente à chaque nouveau voyage
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.data?.type !== "odyssee:descend") return;
  t = 0;
  controls.enabled = false;
  camera.position.copy(START);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Boucle ----------
const clock = new THREE.Clock();
const roverPath = (u) => new THREE.Vector3(Math.cos(u) * 13 + 34, 0, Math.sin(u) * 9 + 14);
let roverU = 0.6;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  t += dt;

  // descente : de l'orbite jusqu'au-dessus de la base, en ralentissant
  if (t < DESCENT) {
    const k = 1 - Math.pow(1 - t / DESCENT, 3);
    camera.position.lerpVectors(START, ORBIT, k);
    camera.lookAt(target);
    veil.style.opacity = String(Math.max(0, 1 - t / 1.6));
  } else if (!controls.enabled) {
    controls.enabled = true;
    veil.style.opacity = "0";
  }
  if (controls.enabled) controls.update();
  card.classList.toggle("shown", t > DESCENT * 0.7);
  updateLabels(THREE.MathUtils.clamp((t - DESCENT * 0.75) / 1.2, 0, 1));

  // le rover roule lentement sur sa boucle, roues qui tournent, tête qui scanne
  roverU += dt * 0.035;
  const p = roverPath(roverU), ahead = roverPath(roverU + 0.01);
  rover.position.set(p.x, groundHeight(p.x, p.z), p.z);
  rover.lookAt(ahead.x, rover.position.y, ahead.z);
  rover.rotateY(-Math.PI / 2);
  for (const w of wheels) w.rotation.z -= dt * 1.6;
  roverHead.rotation.y = Math.sin(t * 0.6) * 0.6;

  // l'antenne suit la Terre (lentement), le feu clignote
  antennaDish.rotation.y = Math.sin(t * 0.08) * 0.5;
  beacon.visible = Math.floor(t * 1.4) % 2 === 0;

  // poussière qui dérive avec le vent
  const dp = dust.geometry.attributes.position;
  for (let i = 0; i < dp.count; i++) {
    let x = dp.getX(i) + dt * 1.8;
    if (x > 80) x -= 160;
    dp.setX(i, x);
  }
  dp.needsUpdate = true;

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
post({ type: "odyssee:mars-ready" });
