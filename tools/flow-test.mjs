import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = new URL(process.argv[2] ?? "http://localhost:3000");
const captures = process.env.ODYSSEE_FLOW_CAPTURES ?? join(tmpdir(), "odyssee-social-flow");
mkdirSync(captures, { recursive: true });

const executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch({
  channel: executablePath ? undefined : "chrome",
  executablePath,
  args: [
    "--enable-unsafe-webgpu", "--ignore-gpu-blocklist",
    ...(process.platform === "linux" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : []),
  ],
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  const onlineCalls = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.context().route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (/^\/api\/(agents|votes)(\/|$)/.test(url.pathname)) {
      onlineCalls.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const shot = (name) => page.screenshot({ path: join(captures, name + ".png"), animations: "disabled" });

  await page.goto(new URL("/quete/deule-baignable", base).href);
  await page.getByRole("heading", { name: "Ce que tu vas apprendre" }).waitFor();
  await page.getByRole("button", { name: /lancer le plan de la quête/i }).first().click();
  const council = page.getByRole("dialog", { name: /Comment ouvrir la baignade/ });
  await council.waitFor();
  assert.equal(await council.getByRole("article").count(), 3);
  assert.equal(await council.getByText(/QR code|Simuler 4 votes/i).count(), 0);
  await council.getByText(/écrit…/).waitFor();
  const change = council.getByText(/J’ai changé d’avis\. Je voulais ouvrir vite/);
  await change.waitFor({ timeout: 30000 });
  await shot("01-conseil-discussion");

  await council.getByRole("listitem").filter({ has: change }).getByRole("button", { name: "Répondre" }).click();
  await council.getByLabel("Rôle", { exact: true }).selectOption("noah");
  await council.getByLabel("Option citée").selectOption("B");
  const liveText = "On transmet aussi les dates des mesures à la prochaine classe.";
  await council.getByLabel("Ajouter un message").fill(liveText);
  await council.getByRole("button", { name: "Ajouter", exact: true }).click();
  const message = council.getByRole("listitem").filter({ hasText: liveText });
  assert.match(await message.innerText(), /Noah.*Option B.*En réponse à Maëlle/s);
  await message.getByRole("button", { name: "Bon argument (0)" }).click();
  assert.equal(await message.getByRole("button", { name: "Bon argument (1)" }).getAttribute("aria-pressed"), "true");
  const synthesis = council.getByRole("region", { name: "Synthèse du Conseil" });
  await synthesis.waitFor({ timeout: 30000 });
  assert.equal(await synthesis.getByRole("listitem").count(), 3);
  assert.match(await synthesis.innerText(), /Piste discutée · B/);
  const commit = synthesis.getByRole("button", { name: /^On s’engage/ });
  await commit.scrollIntoViewIfNeeded();
  await shot("02-conseil-synthese");
  await commit.click();
  await page.getByText(/la biodiversité aquatique de la Deûle a triplé/).waitFor();
  console.log("OK Conseil, réponse, réactions, synthèse et conséquence.");

  await page.getByRole("link", { name: /Profil d[’']Maëlle/ }).click();
  const profile = page.getByRole("region", { name: "Ses échanges" });
  await profile.getByText("Après un argument de Samira").waitFor();
  await profile.getByRole("link", { name: "Léo" }).waitFor();
  await profile.scrollIntoViewIfNeeded();
  await shot("03-profil");
  console.log("OK arguments, changement d’avis et interlocuteurs du profil.");

  await page.getByRole("button", { name: /^Le Fil/ }).click();
  const feed = page.getByRole("dialog", { name: "Le Fil" });
  await feed.waitFor();
  assert.equal(await feed.getByRole("heading", { level: 3 }).count(), 13);
  assert.match(await feed.getByRole("listitem").first().innerText(), /Équipe Deûle.*biodiversité aquatique de la Deûle a triplé/s);
  await shot("04-fil");
  await feed.getByRole("link", { name: /Voir dans Lille.*trame noire/ }).click();
  await page.getByRole("button", { name: /Effacer le repère/ }).waitFor();
  await page.getByRole("button", { name: /Quête à proximité.*trame noire/i }).waitFor({ timeout: 90000 });
  await shot("05-mini-carte");
  console.log("OK Fil, publication de l’équipe, repère de quête et mini-carte.");

  await page.getByTitle("Ouvrir mon parcours, le classement, mes quêtes et mes amis").click();
  await page.getByRole("button", { name: "Amis", exact: true }).click();
  await page.getByRole("button", { name: "Écrire à Léo" }).click();
  await page.getByText("J’ai relu le dossier de la Deûle. Les mesures après la pluie ne racontent pas la même chose.", { exact: true }).waitFor();
  const newMessage = "Tu passes au quai avant le Conseil ?";
  await page.getByLabel("Écrire un message").fill(newMessage);
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await page.getByText(newMessage, { exact: true }).waitFor();
  await page.getByText("Je joue le sceptique : quel est le risque ?", { exact: true }).waitFor();
  await shot("06-message-ami");
  console.log("OK historique des amis, message sortant et réponse simulée.");

  assert.deepEqual(onlineCalls, [], "La démo ne doit appeler ni les agents distants ni les votes.");
  assert.deepEqual(errors, [], "Erreurs JavaScript : " + errors.join(" · "));
  console.log("Parcours Social validé sans erreur JavaScript ni réseau extérieur.");
} finally {
  await browser.close();
}
