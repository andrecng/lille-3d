// Renders the demo flight frame by frame into a perfectly smooth video (default 3840×2160 at 60 fps).
// Each frame waits for the city around it to finish loading, however long the GPU takes: the result is
// smooth even on a slow machine; a big GPU (UpCloud L40S / RTX Pro 6000) just makes it faster.
//
// usage: npm run build && npx vite preview --port 4173 &
//        node tools/render-video.mjs http://localhost:4173 [--w=3840 --h=2160 --fps=60 --seconds=16 --time=0.3 --quest=deule-baignable]
// output: captures/video/frames/*.png then captures/video/odyssee.mp4 (needs ffmpeg in PATH)
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const base = process.argv[2] || "http://localhost:4173";
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split("=")[1];
const W = Number(arg("w", 3840));
const H = Number(arg("h", 2160));
const FPS = Number(arg("fps", 60));
const SECONDS = Number(arg("seconds", 16));
const TIME = arg("time", "0.3");
const QUEST = arg("quest", "deule-baignable");
const SOFTWARE = process.argv.includes("--software"); // no GPU: SwiftShader (slow, for testing the pipeline)

const dir = "captures/video/frames";
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });

const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  // CHROME_ARGS (séparés par des espaces) remplace les options GPU, ex. sur Colab ; --no-sandbox quand on est root.
  args: [...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), ...(process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(" ") : SOFTWARE
    ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    : ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-angle=vulkan", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])],
});
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
p.on("pageerror", (e) => console.log("pageerror:", e.message));
await p.goto(`${base}/?render=1&hud=0&quality=high&stream=3&time=${TIME}`);
await p.waitForFunction(() => window.__lille?.ready, null, { timeout: 300000 });
await p.evaluate(([w, h]) => window.__lille.setSize(w, h), [W, H]);

const settle = async (maxMs = 60000) => {
  let lastChunks = -1, lastGain = Date.now();
  const t0 = Date.now();
  // Step with dt=0 until the city around the camera has streamed in.
  while (Date.now() - t0 < maxMs) {
    const { pending, chunks } = await p.evaluate(() => { window.__lille.step(0); return { pending: window.__lille.pending, chunks: window.__lille.chunks }; });
    // Stop waiting when nothing new has loaded for 8 s (unreachable zones must not freeze the render).
    if (chunks !== lastChunks) { lastChunks = chunks; lastGain = Date.now(); } else if (Date.now() - lastGain > 8000) break;
    if (pending === 0) break;
    await p.waitForTimeout(150);
  }
};

console.log("chargement de la ville…");
for (let i = 0; i < 30; i++) await p.evaluate(() => window.__lille.step(1 / 60));
await settle(180000);

await p.evaluate(([q, s]) => window.__lille.ody.flyTo(q, { duration: s - 2 }), [QUEST, SECONDS]);
const total = Math.round(FPS * SECONDS);
const t0 = Date.now();
for (let f = 0; f < total; f++) {
  await p.evaluate((dt) => window.__lille.step(dt), 1 / FPS);
  await settle(30000);
  await p.evaluate(() => window.__lille.step(0)); // redraw with everything loaded
  await p.screenshot({ path: `${dir}/${String(f).padStart(5, "0")}.png`, timeout: 0, caret: "initial" });
  if (f % 30 === 0) {
    const el = (Date.now() - t0) / 1000;
    console.log(`image ${f}/${total} · ${(el / (f + 1)).toFixed(2)} s/image · reste ~${Math.round(((total - f) * el) / (f + 1) / 60)} min`);
  }
}
await b.close();

try {
  execFileSync("ffmpeg", ["-y", "-framerate", String(FPS), "-i", `${dir}/%05d.png`, "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "captures/video/odyssee.mp4"], { stdio: "inherit" });
  console.log("vidéo : captures/video/odyssee.mp4");
} catch {
  console.log("ffmpeg introuvable : les images sont dans", dir);
}
