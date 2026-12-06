// npm run capture or node tools/capture.mjs <url> <folder> <label> [shots...] [--time=N] [--headed] [--software]
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const [base, out, tag, ...args] = process.argv.slice(2);
const time = (args.find((arg) => arg.startsWith('--time=')) ?? '--time=0.4').split('=')[1];
const shots = args.filter((arg) => !arg.startsWith('--'));
const software = args.includes('--software');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  headless: !args.includes('--headed'),
  args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', ...(software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});

try {
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text());
      if (/\[gpu\]/.test(message.text())) console.log(message.text());
    });
    try {
      const url = new URL(base);
      url.search = new URLSearchParams({ shot, hud: '0', time });
      await page.goto(url.href);
      await page.waitForFunction(() => window.__lille?.centralChunk ?? window.__lille?.chunks > 0, null, { timeout: 90000 });
      const first = await page.evaluate(() => window.__lille.frames);
      await page.waitForFunction((f) => window.__lille.frames >= f + 24, first, { timeout: 120000 });
      if (errors.length) throw new Error(errors.join('\n'));
      const image = join(out, `${tag}_${shot}.png`);
      await page.screenshot({ path: image });
      console.log(`${shot} ${image}`);
    } catch (error) {
      console.error(`${shot} ${error.message}`);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
