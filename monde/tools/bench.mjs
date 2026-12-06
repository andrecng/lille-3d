// Performance check on the real machine (real GPU, Chrome installed): for each quality tier, loads the city,
// walks 12 s across the Grand'Place, flies to the Deûle, and prints FPS, frame-time percentiles and hitches.
// usage: npm run dev   (or npx vite preview)   then: node tools/bench.mjs [baseUrl] [--tiers=high,medium,low] [--w=1920 --h=1080]
import { chromium } from "playwright-core";

const base = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://localhost:5173";
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split("=")[1];
const tiers = arg("tiers", "high,medium,low").split(",");
const W = Number(arg("w", 1920));
const H = Number(arg("h", 1080));

const b = await chromium.launch({
  headless: false, // a real window: headless Chrome often has no GPU
  executablePath: process.env.CHROME_PATH || undefined,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--disable-frame-rate-limit", "--disable-gpu-vsync"],
});
const read = (p) => p.evaluate(() => ({ ...window.__perf }));
const fmt = (s) => `${s.fps.toFixed(0).padStart(4)} FPS · p95 ${s.p95.toFixed(1).padStart(5)} ms · p99 ${s.p99.toFixed(1).padStart(5)} ms · à-coups ${String(s.hitches).padStart(3)} · ${s.drawCalls} draw calls · ${(s.triangles / 1e6).toFixed(2)} M tri · ${s.chunks} zones · pr ${s.pr.toFixed(2)}`;

for (const tier of tiers) {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.goto(`${base}/?perf=1&quality=${tier}`);
  await p.waitForFunction(() => window.__lille?.chunks >= 4, null, { timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(4000); // shaders compiled, dynamic resolution settled
  await p.mouse.click(W / 2, H / 2);

  await p.waitForTimeout(3000);
  const idle = await read(p);

  await p.keyboard.down("KeyW");
  for (let i = 0; i < 12; i++) {
    await p.mouse.move(W / 2 + (i % 2 ? 120 : -120), H / 2, { steps: 10 });
    await p.waitForTimeout(1000);
  }
  await p.keyboard.up("KeyW");
  const walk = await read(p);

  await p.evaluate(() => window.__lille.ody.flyTo("deule-baignable"));
  await p.waitForFunction(() => !window.__lille.ody.flying, null, { timeout: 60000 }).catch(() => {});
  const fly = await read(p);

  console.log(`\n== ${tier} (${W}×${H})`);
  console.log(`immobile : ${fmt(idle)}`);
  console.log(`marche   : ${fmt(walk)}`);
  console.log(`vol      : ${fmt(fly)}`);
  await p.close();
}
await b.close();
console.log("\nObjectif : p95 < 20 ms et quasi aucun à-coup sur le PC de démo, en 1920×1080.");
