// Plays the game in an emulated phone (landscape, touch): joystick walk, look drag, car button.
// usage: node tools/mobile-test.mjs [http://localhost:5173]   (screenshots in captures/)
import fs from 'node:fs';
fs.mkdirSync('captures', { recursive: true });
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, channel: process.env.CHROME_PATH ? undefined : 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
const p = await ctx.newPage();
const logs = [];
p.on('console', m => { if (/quality|error|Error/.test(m.text())) logs.push(m.text().slice(0, 160)); });
p.on('pageerror', e => logs.push('pageerror ' + e.message));
await p.goto((process.argv[2] || 'http://localhost:5173') + '/?time=0');
await p.waitForFunction(() => window.__lille && window.__lille.chunks >= 1, null, { timeout: 120000 });
await p.waitForTimeout(3000);
await p.screenshot({ path: 'captures/mobile_idle.png' });
const before = await p.evaluate(() => window.__lille.pos);
// joystick: press at left, drag up
const fire = (type, id, x, y) => p.evaluate(([type, id, x, y]) => {
  const c = document.getElementById('app-canvas');
  c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
}, [type, id, x, y]);
await fire('pointerdown', 7, 150, 280);
for (let i = 1; i <= 6; i++) await fire('pointermove', 7, 150, 280 - i * 10);
await p.waitForTimeout(400);
await p.screenshot({ path: 'captures/mobile_joy.png' });
await p.waitForTimeout(2500);
await fire('pointerup', 7, 150, 220);
const after = await p.evaluate(() => window.__lille.pos);
// look drag on the right
await fire('pointerdown', 8, 600, 200);
for (let i = 1; i <= 8; i++) await fire('pointermove', 8, 600 - i * 15, 200);
await fire('pointerup', 8, 480, 200);
// car button
await p.tap('#t-car');
await p.waitForTimeout(800);
const car = await p.evaluate(() => window.__lille.pos);
await p.tap('#t-car');
await p.waitForTimeout(800);
const car2 = await p.evaluate(() => window.__lille.pos);
await p.screenshot({ path: 'captures/mobile_after.png' });
console.log({ before, after, car, car2, pr: await p.evaluate(() => window.__lille.pr), logs });
await b.close();
