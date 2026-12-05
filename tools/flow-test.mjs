// End-to-end test of the Odyssée loop in a real browser: world → flight → quest card → agents → Council
// (a vote from the phone page) → consequence → profile. Screenshots in captures/flow/.
// usage: dev server running, then: node tools/flow-test.mjs [baseUrl]
import { chromium } from "playwright-core";
import fs from "node:fs";

const base = process.argv[2] || "http://localhost:5173";
const out = "captures/flow";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const errors = [];
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/openstreetmap|overpass|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });

const step = async (name, fn) => {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { console.log(`FAIL ${name}: ${e.message.split("\n")[0]}`); }
  await p.screenshot({ path: `${out}/${name}.png` });
};

await step("01-monde", async () => {
  await p.goto(`${base}/?perf=1&time=0.35&quality=low`);
  await p.waitForFunction(() => window.__lille?.chunks >= 1 && window.__lille.frames > 20, null, { timeout: 180000 });
  await p.waitForSelector("#ody-compass:not([hidden])", { timeout: 20000 });
});
await step("02-vol", async () => {
  await p.evaluate(() => window.__lille.ody.flyTo("deule-baignable", { duration: 1.5 }));
  await p.waitForFunction(() => window.__lille.ody.flying, null, { timeout: 5000 });
  await p.waitForTimeout(2500);
});
await step("03-fiche-quete", async () => {
  await p.waitForFunction(() => !window.__lille.ody.flying, null, { timeout: 120000 });
  await p.waitForSelector(".ody-card [data-act=launch]", { timeout: 30000 });
});
await step("04-agents", async () => {
  await p.click("[data-act=launch]");
  await p.waitForSelector(".ody-plan li:nth-child(2)", { timeout: 30000 });
});
await step("05-pause-decision", async () => {
  await p.waitForSelector("[data-act=council]", { timeout: 60000 });
});
await step("06-conseil", async () => {
  await p.click("[data-act=council]");
  await p.waitForSelector(".ody-council", { timeout: 10000 });
  await p.waitForFunction(() => document.querySelector("#ody-qr")?.src?.startsWith("data:"), null, { timeout: 10000 });
});
await step("07-vote-telephone", async () => {
  const phone = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.goto(`${base}/vote.html?q=deule-baignable`);
  await phone.click("[data-role=voix_habitants]");
  await phone.click("[data-option=A]");
  await phone.fill("#arg", "Chaque quartier doit avoir accès à l'eau.");
  await phone.click("#send");
  await phone.waitForSelector(".done", { timeout: 10000 });
  await phone.screenshot({ path: `${out}/07b-telephone.png` });
  await phone.close();
  await p.waitForFunction(() => /1 vote/.test(document.querySelector(".ody-options")?.textContent || ""), null, { timeout: 15000 });
});
await step("08-consequence", async () => {
  await p.click("[data-act=closeVote]");
  await p.waitForSelector(".ody-heritage", { timeout: 10000 });
  await p.waitForTimeout(1500);
});
await step("09-profil", async () => {
  await p.click("[data-act=profile]");
  await p.waitForSelector(".ody-constellation", { timeout: 10000 });
});
await step("10-retour", async () => {
  await p.click("[data-act=close]");
  await p.waitForSelector("#ody-panel[hidden]", { timeout: 10000 });
});
console.log("perf", JSON.stringify(await p.evaluate(() => window.__perf)));
console.log(errors.length ? "erreurs:\n" + errors.slice(0, 10).join("\n") : "aucune erreur JS");
await b.close();
