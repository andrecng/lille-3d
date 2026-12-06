// Parcours de la Démo Odyssée dans Chrome. Lancer Vite, puis npm run test:flow -- [URL].
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const base = new URL(process.argv[2] || "http://localhost:5173");
const out = "captures/flow";
mkdirSync(out, { recursive: true });
const linuxChrome = "/usr/bin/google-chrome";
const executablePath = process.env.CHROME_PATH || (existsSync(linuxChrome) ? linuxChrome : undefined);
const softwareGpu = process.platform === "linux"
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : [];
const browser = await chromium.launch({
  executablePath,
  channel: executablePath ? undefined : "chrome",
  args: [
    "--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--disable-gpu-watchdog", ...softwareGpu,
  ],
});
const errors = [];
const unexpectedRequests = [];
let currentStep = "chargement";

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (error) => errors.push(`${currentStep}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !/openstreetmap|overpass|ERR_|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.context().route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (/^\/api\/(agents|votes)(\/|$)/.test(url.pathname)) {
      unexpectedRequests.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });

  const step = async (name, fn) => {
    currentStep = name;
    const started = Date.now();
    try {
      await fn();
      await page.screenshot({ path: `${out}/${name}.png`, animations: "disabled" });
      console.log(`ok   ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    } catch (error) {
      await page.screenshot({ path: `${out}/${name}-echec.png` }).catch(() => {});
      throw new Error(`${name}: ${error.message}`, { cause: error });
    }
  };
  const visible = (selector, timeout = 20000) => page.locator(selector).waitFor({ state: "visible", timeout });

  await step("01-monde", async () => {
    await page.goto(new URL("/?time=0.35&quality=low", base).href);
    await page.waitForFunction(() => window.__lille?.centralChunk && window.__lille.frames > 20, null, { timeout: 180000 });
    await visible("#ody-compass");
  });
  await step("02-vol", async () => {
    await page.evaluate(() => window.__lille.ody.flyTo("deule-baignable", { duration: 2 }));
    await page.waitForFunction(() => window.__lille.ody.flying, null, { timeout: 8000 });
  });
  await step("03-fiche-quete", async () => {
    await page.waitForFunction(() => !window.__lille.ody.flying, null, { timeout: 90000 });
    await visible(".ody-card [data-act=launch]");
  });
  await step("04-agents", async () => {
    await page.click("[data-act=launch]");
    await visible(".ody-plan > li:nth-child(2)", 40000);
  });
  await step("05-pause-decision", () => visible("[data-act=council]", 90000));
  await step("06-discussion", async () => {
    await page.click("[data-act=council]");
    await visible("#ody-council-question");
    assert.equal(await page.locator(".ody-options > article").count(), 3);
    assert.equal(await page.locator(".ody-options button, #ody-qr").count(), 0);
    await visible("#ody-typing");
    await visible('[data-message="m8"]', 45000);
    assert.match(await page.locator('[data-message="m8"]').innerText(), /J’ai changé d’avis/);
    assert.equal(await page.locator('[data-message="m8"].ody-message-reply').count(), 1);
  });
  await step("07-synthese", async () => {
    await page.click('[data-message="m8"] [data-act=reply]');
    await page.selectOption("#ody-author", "noah");
    await page.selectOption("#ody-citation", "B");
    await page.fill("#ody-message", "On laisse aussi les dates des mesures à la classe suivante.");
    await visible("#ody-synthesis", 30000);
    assert.equal(await page.locator("#ody-message").inputValue(), "On laisse aussi les dates des mesures à la classe suivante.");
    await page.click("#ody-composer button[type=submit]");
    await visible('[data-message="live-1"].ody-message-reply');
    assert.match(await page.locator('[data-message="live-1"]').innerText(), /Noah.*Option B/s);
    const react = page.locator('[data-message="live-1"] [data-reaction=idea]');
    await react.click();
    assert.equal(await react.getAttribute("aria-pressed"), "true");
    await react.click();
    assert.equal(await react.getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator("#ody-synthesis ul > li").count(), 3);
    assert.match(await page.locator(".ody-engage").innerText(), /Option B/);
    await page.locator('[data-act="engage"]').scrollIntoViewIfNeeded();
  });
  await step("08-consequence", async () => {
    await page.click("[data-act=engage]");
    await visible(".ody-heritage");
    assert.match(await page.locator(".ody-story").innerText(), /biodiversité a triplé/);
  });
  await step("09-profil", async () => {
    await page.click("[data-act=profile]");
    await visible("#ody-exchanges-title");
    assert.equal(await page.locator(".ody-best-arguments > li").count(), 3);
    assert.match(await page.locator(".ody-profile-changes").innerText(), /Samira/);
    assert.match(await page.locator(".ody-profile-partners").innerText(), /Léo/);
    await page.click('[data-act=showStudent][data-id="leo"]');
    assert.equal(await page.locator("#ody-student-name").innerText(), "Léo");
    await page.click('[data-act=showStudent][data-id="ines"]');
  });
  await step("10-fil", async () => {
    await page.click("#ody-feed-toggle");
    await visible("#ody-feed-title");
    const posts = page.locator(".ody-publications > li");
    assert.equal(await posts.count(), 13);
    assert.match(await posts.first().innerText(), /Équipe Deûle.*Dépolluer d'abord.*biodiversité a triplé/s);
    assert.equal(await posts.first().locator('[data-act="goTo"]').count(), 1);
  });
  await step("11-retour", async () => {
    await page.locator('#ody-feed-panel [data-act="goTo"][data-id="vivant-citadelle"]').click();
    await page.waitForFunction(() => window.__lille.ody.flying, null, { timeout: 8000 });
    assert.equal(await page.locator("#ody-feed-toggle").getAttribute("aria-expanded"), "false");
    await visible(".ody-card [data-id=deule-baignable]", 120000);
    assert.match(await page.locator(".ody-card h1").innerText(), /bois de Boulogne/);
    await page.click(".ody-card [data-act=close]");
    assert.equal(await page.locator("#ody-panel[hidden]").count(), 1);
  });
  assert.deepEqual(unexpectedRequests, [], "Le scénario ne doit appeler ni les agents distants ni les votes.");
  assert.deepEqual(errors, [], "Erreurs JavaScript :\n" + errors.join("\n"));
  console.log("11 étapes validées · aucune erreur JS · sans réseau extérieur");
} finally {
  await browser.close();
}
