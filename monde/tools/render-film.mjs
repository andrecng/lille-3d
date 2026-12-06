// Renders the film's 3D plates (tools/film-shots.json) frame by frame, without interface, for the
// motion-design edit. Deterministic and smooth whatever the GPU; on the UpCloud RTX Pro 6000 it is fast.
// usage: node tools/render-film.mjs http://localhost:4173 [--w=3840 --h=2160 --fps=60 --only=04-deule-agents --software]
// output: captures/film/<shot>.mp4 (H.264 CRF 14) + captures/film/<shot>/*.png
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const base = process.argv[2] || "http://localhost:4173";
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split("=")[1];
const W = Number(arg("w", 3840)), H = Number(arg("h", 2160)), FPS = Number(arg("fps", 60));
const only = arg("only", "");
// --part=k/n : ce processus ne rend qu'une image sur n (décalage k) — pour répartir un plan sur plusieurs Chrome.
const [PART_K, PART_N] = arg("part", "0/1").split("/").map(Number);
// --segment=i/m : ce serveur ne rend que la i-ème tranche continue (sur m) de chaque plan — plusieurs serveurs par plan.
const [SEG_I, SEG_M] = arg("segment", "0/1").split("/").map(Number);
const SOFTWARE = process.argv.includes("--software");
const { shots } = JSON.parse(fs.readFileSync(process.env.FILM_SHOTS || new URL("./film-shots.json", import.meta.url)));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  headless: process.env.HEADFUL ? false : true,
  // CHROME_ARGS (séparés par des espaces) remplace les options GPU, ex. sur Colab ; --no-sandbox quand on est root.
  args: [...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), ...(process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(" ") : SOFTWARE
    ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    : ["--enable-unsafe-webgpu", "--enable-features=Vulkan,VulkanFromANGLE", "--use-angle=vulkan", "--ignore-gpu-blocklist"])],
});

for (const shot of shots) {
  if (only && !only.split(",").includes(shot.id)) continue;
  const dir = `captures/film/${shot.id}`;
  if (PART_N === 1 && SEG_M === 1) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  p.on("pageerror", (e) => console.log("pageerror:", e.message));
  await p.goto(`${base}/?render=1&hud=0&quality=high&stream=3&time=${shot.time}`);
  await p.waitForFunction(() => window.__lille?.ready, null, { timeout: 300000 });
  const gpu = await p.evaluate(() => (navigator.gpu ? "WebGPU" : "WebGL2"));
  await p.evaluate(([w, h]) => window.__lille.setSize(w, h), [W, H]);
  await p.evaluate((s) => window.__lille.ody.setBeacons(!!s.beacons), shot);

  // Camera path in world coordinates (the page converts lat/lon).
  const frames = Math.round(shot.seconds * FPS);
  const path = await p.evaluate(async ({ shot, frames }) => {
    const { latLonToXZ } = await import("/src/coords.js").catch(() => ({}));
    const toXZ = latLonToXZ || ((lat, lon) => ({ x: (lon - 3.0635) * 111320 * Math.cos((50.6369 * Math.PI) / 180), z: -(lat - 50.6369) * 111320 }));
    let center = null;
    if (shot.stage) center = window.__lille.ody.stage(shot.stage.quest, shot.stage);
    const out = [];
    for (let f = 0; f < frames; f++) {
      const t = f / Math.max(1, frames - 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      if (shot.orbit) {
        const c = center || { x: 0, z: 0 };
        const a = ((shot.orbit.fromDeg + (shot.orbit.toDeg - shot.orbit.fromDeg) * e) * Math.PI) / 180;
        out.push({ eye: [c.x + Math.cos(a) * shot.orbit.radius, shot.orbit.height, c.z + Math.sin(a) * shot.orbit.radius], look: [c.x, 2, c.z], fov: shot.orbit.fov });
      } else {
        const L = (k, i) => shot.from[k][i] + (shot.to[k][i] - shot.from[k][i]) * e;
        const ep = toXZ(L("eye", 0), L("eye", 1)), lp = toXZ(L("look", 0), L("look", 1));
        out.push({ eye: [ep.x, L("eye", 2), ep.z], look: [lp.x, L("look", 2), lp.z], fov: shot.from.fov + (shot.to.fov - shot.from.fov) * e });
      }
    }
    return out;
  }, { shot, frames });

  const settle = async (ms) => {
    let lastChunks = -1, lastGain = Date.now();
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const { pending, chunks } = await p.evaluate(() => { window.__lille.step(0); return { pending: window.__lille.pending, chunks: window.__lille.chunks }; });
    // Stop waiting when nothing new has loaded for 8 s (unreachable zones must not freeze the render).
    if (chunks !== lastChunks) { lastChunks = chunks; lastGain = Date.now(); } else if (Date.now() - lastGain > 8000) break;
      if (!pending) return;
      await p.waitForTimeout(150);
    }
  };
  // Put the player under the camera so the city streams there, then let it load.
  const go = async (c) => p.evaluate((c) => { window.__lille.cam = c; window.__lille.teleport(c.look[0], c.look[2]); }, c);
  await go(path[Math.floor((frames * SEG_I) / SEG_M)]);
  for (let i = 0; i < 20; i++) await p.evaluate(() => window.__lille.step(1 / 60));
  await settle(240000);

  const t0 = Date.now();
  const segStart = Math.floor((frames * SEG_I) / SEG_M);
  const segEnd = Math.floor((frames * (SEG_I + 1)) / SEG_M);
  for (let f = segStart + PART_K; f < segEnd; f += PART_N) {
    await go(path[f]);
    await p.evaluate((dt) => window.__lille.step(dt), 1 / FPS);
    await settle(30000);
    await p.evaluate(() => window.__lille.step(0));
    await p.screenshot({ path: `${dir}/${String(f).padStart(5, "0")}.png`, timeout: 0, caret: "initial" });
    if (f % 60 === 0) console.log(`${shot.id} [${gpu}] ${f}/${frames} · ${((Date.now() - t0) / 1000 / (f + 1)).toFixed(2)} s/image`);
  }
  await p.close();
  if (PART_N > 1 || SEG_M > 1) continue; // l'encodage se fait une fois toutes les parties finies (ops/upcloud/render-cpu.sh)
  try {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${dir}/%05d.png`, "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-pix_fmt", "yuv420p", `captures/film/${shot.id}.mp4`]);
    console.log(`ok captures/film/${shot.id}.mp4`);
  } catch {
    console.log(`ffmpeg absent : images dans ${dir}`);
  }
}
await b.close();
