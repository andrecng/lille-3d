// Captures the fixed shots (?shot=...) to compare with reference photos.
// usage: node tools/capture.mjs http://localhost:5173 captures avant grandplace bourse rue drone --time=0
// usage: node capture.mjs <baseUrl> <outDir> <tag> [shots...] [--time=N]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [base, out, tag, ...rest] = process.argv.slice(2);
const time = (rest.find(a => a.startsWith('--time=')) || '--time=1').split('=')[1];
const shots = rest.filter(a => !a.startsWith('--'));
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, channel: process.env.CHROME_PATH ? undefined : 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const s of shots) {
  const p = await b.newPage({ viewport: { width: 1024, height: 768 } });
  const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  p.on('requestfailed', r => { if (!/openstreetmap|overpass/.test(r.url())) logs.push('reqfail ' + r.url()); });
  p.on('response', r => { if (r.status() >= 400) logs.push(r.status() + ' ' + r.url()); });
  p.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await p.goto(`${base}/?shot=${s}&hud=0&time=${time}`);
  const t0 = Date.now();
  try {
    await p.waitForFunction(() => window.__lille && window.__lille.chunks >= 1, null, { timeout: 120000 });
    const f0 = await p.evaluate(() => window.__lille.frames);
    await p.waitForFunction(f => window.__lille.frames > f + 8, f0, { timeout: 180000 });
  } catch (e) { logs.push('timeout: ' + e.message.split('\n')[0]); }
  await p.screenshot({ path: `${out}/${tag}_${s}.png` });
  console.log(s, ((Date.now() - t0) / 1000).toFixed(1) + 's', logs.slice(0, 6).join(' | '));
  await p.close();
}
await b.close();
