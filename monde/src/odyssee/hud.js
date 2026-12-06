// Everything Odyssée draws on screen. Placeholder look (to be redone from the mockups); the structure is
// the simplified one: one screen asks one thing, the 4-step bar is always visible during a quest.
import QRCode from "qrcode";
import "./odyssee.css";

const STEPS = ["Comprendre", "Décider", "Construire", "Conséquence"];
const PHASE_STEP = { card: 0, agents: 0, council: 1, consequence: 3, profile: 3 };
const SKILLS = ["Questionner", "Décider", "Argumenter", "Coopérer", "Persévérer"];

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function createHud({ data, actions }) {
  const root = document.createElement("div");
  root.id = "ody";
  root.innerHTML = `
    <div class="ody-compass" id="ody-compass" hidden>
      <span class="ody-arrow" id="ody-arrow">▲</span>
      <span class="ody-dot" id="ody-dot"></span>
      <span id="ody-compass-text"></span>
    </div>
    <div class="ody-steps" id="ody-steps" hidden></div>
    <div class="ody-panel" id="ody-panel" hidden></div>
    <div class="ody-hint" id="ody-hint">Marche vers une lumière pour découvrir une quête · <kbd>P</kbd> vol jusqu'à la Deûle</div>`;
  document.body.appendChild(root);
  // Inside the app: the « Quête à proximité » card under the mini-map (filled by index.js).
  const wrap = document.querySelector(".hud-top-right");
  if (wrap && document.body.classList.contains("embed")) {
    const b = document.createElement("button");
    b.id = "ody-nearby";
    b.className = "ody-nearby";
    b.hidden = true;
    b.innerHTML = `<span>Quête à proximité</span><b></b><i></i>`;
    wrap.appendChild(b);
    root.querySelector("#ody-hint").innerHTML = "Marche vers une lumière pour découvrir une quête · <kbd>P</kbd> reprendre ta mission sur Mars";
  }

  const $ = (id) => root.querySelector(`#${id}`);
  const panel = $("ody-panel");
  const steps = $("ody-steps");
  const typeOf = (q) => data.types[q.type];
  const agent = (id) => data.agents.find((a) => a.id === id);
  let qrFor = null;
  let qrUrl = "";

  panel.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "choose") actions.choose(b.dataset.id);
    else if (act === "goTo") actions.goTo(b.dataset.id);
    else actions[act]?.();
  });

  function chip(q) {
    const t = typeOf(q);
    return `<span class="ody-chip" style="--c:${t.color}">${esc(t.label)}</span>`;
  }

  function renderSteps(phase) {
    const cur = PHASE_STEP[phase];
    steps.hidden = cur === undefined;
    if (steps.hidden) return;
    steps.innerHTML = STEPS.map((label, i) => `<span class="${i < cur ? "done" : i === cur ? "on" : ""}">${i + 1}. ${label}</span>`).join("");
  }

  function card(s) {
    const q = s.quest;
    return `
      <div class="ody-card">
        ${chip(q)}
        <h1>${esc(q.title)}</h1>
        <p class="ody-sponsor">${esc(q.sponsor)} · ${esc(q.place)} <em>(quête fictive)</em></p>
        <p class="ody-problem">${esc(q.problem)}</p>
        ${q.team ? `<p class="ody-team">Équipe : ${q.team.map(esc).join(", ")}</p>` : ""}
        <div class="ody-actions">
          ${q.playable
            ? `<button class="ody-primary" data-act="launch">Lancer la quête <kbd>Entrée</kbd></button>`
            : `<button class="ody-primary" data-act="goTo" data-id="deule-baignable">Bientôt · voir la quête de la Deûle</button>`}
          <button data-act="close">Plus tard</button>
        </div>
      </div>`;
  }

  function agents(s) {
    const q = s.quest;
    if (!s.plan) return `<div class="ody-side"><h2>Les agents se mettent au travail…</h2></div>`;
    const shown = s.plan.steps.slice(0, s.revealed);
    const last = shown[shown.length - 1];
    const paused = last?.decision_required && !s.choice;
    return `
      <div class="ody-side">
        ${chip(q)}
        <h2>${esc(q.title)}</h2>
        <ol class="ody-plan">
          ${shown.map((st) => `
            <li class="${st.decision_required ? "stop" : ""}">
              <b>${esc(agent(st.agent)?.name)} · ${esc(agent(st.agent)?.role)}</b>
              <strong>${esc(st.title)}</strong>
              <span>${esc(st.summary)}</span>
            </li>`).join("")}
        </ol>
        ${paused ? `<div class="ody-stop"><p>Les agents s'arrêtent. <b>À vous de décider.</b></p><button class="ody-primary" data-act="council">Réunir le Conseil</button></div>` : ""}
      </div>`;
  }

  function council(s) {
    const d = s.plan.decision;
    const total = s.votes.length;
    const count = (id) => s.votes.filter((v) => v.optionId === id).length;
    const role = (id) => data.roles.find((r) => r.id === id)?.name ?? id;
    return `
      <div class="ody-council">
        <p class="ody-kicker">Le Conseil</p>
        <h1>${esc(d.question)}</h1>
        <div class="ody-options">
          ${d.options.map((o, i) => `
            <button class="ody-option" data-act="choose" data-id="${o.id}">
              <span class="ody-key">${i + 1}</span>
              <strong>${esc(o.title)}</strong>
              <span>${esc(o.description)}</span>
              <span class="ody-effects">${Object.entries(o.effects).map(([k, v]) => `<i class="${v >= 0 ? "up" : "down"}">${{ qualiteVie: "Qualité de vie", environnement: "Environnement", budget: "Budget", inegalites: "Égalité" }[k]} ${v > 0 ? "+" : ""}${v}</i>`).join("")}</span>
              <span class="ody-bar"><span style="width:${total ? (count(o.id) / total) * 100 : 0}%"></span></span>
              <span class="ody-count">${count(o.id)} vote${count(o.id) > 1 ? "s" : ""}</span>
            </button>`).join("")}
        </div>
        <div class="ody-council-foot">
          <div class="ody-qr"><img id="ody-qr" alt="QR code pour voter" src="${qrFor === s.quest.id ? qrUrl : ""}"/><span>Votez depuis votre téléphone</span></div>
          <ul class="ody-feed">${s.votes.slice(-4).reverse().map((v) => `<li><b>${esc(role(v.roleId))}</b> ${v.argument ? `« ${esc(v.argument)} »` : `a voté ${esc(v.optionId)}`}</li>`).join("")}</ul>
          <button class="ody-primary" data-act="closeVote">Clore le vote</button>
        </div>
      </div>`;
  }

  function consequence(s) {
    return `
      <div class="ody-card ody-wide">
        <p class="ody-kicker">Décision du Conseil</p>
        <h1>${esc(s.choice.title)}</h1>
        <p class="ody-story">${esc(s.choice.story)}</p>
        <p class="ody-heritage">Décision héritée par la promo 2027</p>
        <div class="ody-actions"><button class="ody-primary" data-act="profile">Voir ce que j'ai appris</button><button data-act="close">Retour à Lille</button></div>
      </div>`;
  }

  function profile(s, done) {
    // No grade: a constellation of skills that grows with the types of quests led.
    const base = [0.45, 0.4, 0.35, 0.4, 0.3];
    const bump = { enqueter: 0, arbitrer: 1, rassembler: 3, construire: 4, transmettre: 2 };
    for (const id of done) {
      const q = data.quests.find((x) => x.id === id);
      if (q) base[bump[q.type]] = Math.min(1, base[bump[q.type]] + 0.35);
      base[1] = Math.min(1, base[1] + 0.25);
    }
    const pts = base.map((v, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      return [120 + Math.cos(a) * 90 * v, 120 + Math.sin(a) * 90 * v, 120 + Math.cos(a) * 104, 120 + Math.sin(a) * 104];
    });
    return `
      <div class="ody-card ody-wide">
        <p class="ody-kicker">Pas de note</p>
        <h1>Ce que tu as appris</h1>
        <svg viewBox="0 0 240 240" class="ody-constellation">
          <polygon points="${pts.map((p) => `${p[0]},${p[1]}`).join(" ")}"/>
          ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="5"/><text x="${p[2]}" y="${p[3]}">${SKILLS[i]}</text>`).join("")}
        </svg>
        <div class="ody-actions"><button class="ody-primary" data-act="close">Retour à Lille</button></div>
      </div>`;
  }

  return {
    render(s, { done }) {
      root.dataset.phase = s.phase;
      renderSteps(s.phase);
      $("ody-hint").hidden = s.phase !== "world";
      if (s.phase === "world") {
        panel.hidden = true;
        panel.innerHTML = "";
        return;
      }
      panel.hidden = false;
      panel.className = `ody-panel ody-${s.phase}`;
      panel.innerHTML =
        s.phase === "card" ? card(s) :
        s.phase === "agents" ? agents(s) :
        s.phase === "council" ? council(s) :
        s.phase === "consequence" ? consequence(s) :
        profile(s, done);
      if (s.phase === "council" && qrFor !== s.quest.id) {
        qrFor = s.quest.id;
        const url = `${location.origin}/vote.html?q=${encodeURIComponent(s.quest.id)}`;
        QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#0b1530", light: "#ffffff" } }).then((u) => {
          qrUrl = u;
          const img = root.querySelector("#ody-qr");
          if (img) img.src = u;
        });
      }
    },
    compass(near, player, camera, visible) {
      const el = $("ody-compass");
      el.hidden = !visible || !near.nearest;
      if (el.hidden) return;
      const q = near.nearest;
      const t = typeOf(q);
      $("ody-dot").style.background = t.color;
      $("ody-compass-text").textContent = `${t.label} · ${q.title} · ${Math.round(near.distance)} m`;
      // Arrow: bearing to the quest relative to where the camera looks.
      const fx = camera.matrixWorld.elements[8];
      const fz = camera.matrixWorld.elements[10];
      const camYaw = Math.atan2(-fx, -fz);
      const toYaw = Math.atan2(near.nearestPos.x - player.x, near.nearestPos.z - player.z);
      const rel = toYaw - camYaw;
      $("ody-arrow").style.transform = `rotate(${(-rel * 180) / Math.PI}deg)`;
    },
  };
}
