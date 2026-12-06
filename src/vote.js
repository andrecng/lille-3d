// Phone page of the Council: pick a role, pick an option, one sentence of argument, vote.
import DATA from "./odyssee/quests.json";
import { castVote } from "./odyssee/votes.js";
import "./vote.css";

const app = document.getElementById("app");
const questId = new URLSearchParams(location.search).get("q") || "deule-baignable";
const quest = DATA.quests.find((q) => q.id === questId && q.scenario);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const state = { role: null, option: null };

function render() {
  if (!quest) {
    app.innerHTML = `<h1>Quête introuvable</h1><p>Scannez à nouveau le QR code affiché à l'écran.</p>`;
    return;
  }
  const d = quest.scenario.decision;
  app.innerHTML = `
    <p class="kicker">Le Conseil · ${esc(quest.title)}</p>
    <h1>${esc(d.question)}</h1>
    <h2>1. Ton rôle</h2>
    <div class="grid">${DATA.roles.map((r) => `<button class="pick ${state.role === r.id ? "on" : ""}" data-role="${r.id}"><b>${esc(r.name)}</b><span>${esc(r.mission)}</span></button>`).join("")}</div>
    <h2>2. Ton choix</h2>
    <div class="list">${d.options.map((o) => `<button class="pick ${state.option === o.id ? "on" : ""}" data-option="${o.id}"><b>${esc(o.title)}</b><span>${esc(o.description)}</span></button>`).join("")}</div>
    <h2>3. Pourquoi ? <small>(une phrase)</small></h2>
    <textarea id="arg" maxlength="160" rows="2" placeholder="Parce que…"></textarea>
    <button id="send" class="send" ${state.role && state.option ? "" : "disabled"}>Voter</button>
    <p id="msg" class="msg"></p>`;
}

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.role || b.dataset.option) {
    const arg = document.getElementById("arg")?.value ?? "";
    if (b.dataset.role) state.role = b.dataset.role;
    if (b.dataset.option) state.option = b.dataset.option;
    render();
    document.getElementById("arg").value = arg;
    return;
  }
  if (b.id === "send") {
    b.disabled = true;
    try {
      await castVote({ questId: quest.id, roleId: state.role, optionId: state.option, argument: document.getElementById("arg").value });
      app.innerHTML = `<div class="done"><p class="kicker">Vote reçu</p><h1>Merci !</h1><p>Regarde l'écran : ta voix compte dans la décision.</p></div>`;
    } catch (err) {
      document.getElementById("msg").textContent = err.message || "Le vote n'est pas passé, réessaie.";
      b.disabled = false;
    }
  }
});

render();
