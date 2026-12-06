// Odyssée on top of Lille 3D: quests in the city, the 4-step loop (Comprendre → Décider → Construire →
// Conséquence), the agents, the Council with phone votes, and the consequence in the world.
// The flow lives here; everything drawn on screen lives in hud.js so the UI can be redone from the mockups
// without touching the logic.
import DATA from "./quests.json";
import { createBeacons } from "./beacons.js";
import { createQuestWorld } from "./world.js";
import { createFlight } from "./flight.js";
import { listenVotes, resetVotes } from "./votes.js";
import { createHud } from "./hud.js";
import { latLonToXZ } from "../coords.js";
import * as THREE from "three/webgpu";

const REVEAL_EVERY = 1.7; // seconds between two agent steps

// ?embed=1: the world lives inside the Odyssée app (an iframe). The app owns the quests and every screen:
// it sends us its quests, we place the beacons, and we tell it when the player walks into a quest zone.
//   app → world : odyssee:quests {quests:[{id,title,lat,lng}]}, odyssee:flyTo {id} | {lat,lng},
//                 odyssee:highlight {id}, odyssee:consequence {id, option}, odyssee:minimap {visible}
//   world → app : odyssee:ready, odyssee:enter {id}, odyssee:exit {id}, odyssee:select {id}, odyssee:resume (key P)
const EMBED = new URLSearchParams(location.search).get("embed") === "1";
const post = (msg) => window.parent !== window && window.parent.postMessage(msg, location.origin);
// One colour for the app's quests: the Odyssée mint.
DATA.types.odyssee = { label: "Quête", color: "#b0edc4" };

export function initOdyssee({ scene, player, teleportToXZ, onFlightChange, onToggleMap, onPlayerPreset, onFaceTarget }) {
  // In the app, the beacons wait for the app's quest list; on its own, the world shows its own quests.
  let beacons = createBeacons({ scene, data: EMBED ? { types: DATA.types, quests: [] } : DATA });
  let highlightId = null;
  let nearbyId = null;

  // --- Cap sur Mars : la caméra quitte Lille par le haut, traverse le ciel, et l'appli prend le relais
  //     sur la vue de Mars (mars.html). Durée et courbe fixes pour un départ toujours identique.
  const ASCENT = 4.6;
  let ascent = null;
  const space = document.createElement("div");
  space.id = "ody-space";
  space.innerHTML = `<canvas></canvas><div class="ody-space-text"><span>Mission en cours</span>Cap sur Mars…</div>`;
  document.body.appendChild(space);
  {
    const c = space.querySelector("canvas");
    c.width = 1600;
    c.height = 1000;
    const g = c.getContext("2d");
    for (let i = 0; i < 900; i++) {
      const r = Math.random() < 0.94 ? Math.random() * 1.1 + 0.3 : Math.random() * 1.8 + 1;
      g.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.65})`;
      g.beginPath();
      g.arc(Math.random() * c.width, Math.random() * c.height, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  function startAscent(camera) {
    if (ascent || flight.active) return;
    backToWorld();
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    ascent = { t: 0, p0: camera.position.clone(), dir, sent: false };
    onFlightChange?.(true);
  }
  function updateAscent(dt, camera) {
    ascent.t += dt;
    const u = Math.min(1, ascent.t / ASCENT);
    const rise = Math.pow(u, 2.3);
    camera.position.set(ascent.p0.x + ascent.dir.x * 60 * u, ascent.p0.y + 2200 * rise, ascent.p0.z + ascent.dir.z * 60 * u);
    // le regard bascule doucement vers le ciel
    const pitch = THREE.MathUtils.lerp(0.05, 1.25, THREE.MathUtils.smoothstep(u, 0.15, 0.95));
    const flat = Math.hypot(ascent.dir.x, ascent.dir.z) || 1;
    camera.lookAt(
      camera.position.x + (ascent.dir.x / flat) * Math.cos(pitch) * 100,
      camera.position.y + Math.sin(pitch) * 100,
      camera.position.z + (ascent.dir.z / flat) * Math.cos(pitch) * 100
    );
    space.style.opacity = String(THREE.MathUtils.smoothstep(u, 0.45, 0.92));
    space.classList.toggle("text", u > 0.55);
    if (u >= 1 && !ascent.sent) {
      ascent.sent = true;
      post({ type: "odyssee:mars" });
    }
  }
  function endAscent() {
    if (!ascent) return;
    ascent = null;
    space.style.opacity = "0";
    space.classList.remove("text");
    onFlightChange?.(false);
    teleportToXZ(player.x, player.z);
  }
  let lastCamera = null;
  const world = createQuestWorld({ scene });
  const flight = createFlight();
  const done = new Set(); // quests finished this session (the profile grows with them)

  const s = {
    phase: "world", // world | card | agents | council | consequence | profile
    quest: null,
    plan: null,
    revealed: 0,
    revealTimer: 0,
    votes: [],
    choice: null,
    stopVotes: null,
  };

  const hud = createHud({
    data: DATA,
    actions: {
      launch: () => launch(),
      close: () => backToWorld(),
      goTo: (id) => flyTo(id),
      council: () => openCouncil(),
      choose: (optionId) => decide(optionId),
      closeVote: () => decide(majority()),
      profile: () => setPhase("profile"),
    },
  });

  function setPhase(p) {
    s.phase = p;
    hud.render(s, { done });
  }

  function openCard(q) {
    s.quest = q;
    s.plan = null;
    s.revealed = 0;
    s.choice = null;
    s.votes = [];
    const pos = beacons.position(q.id);
    if (pos) world.setSite(pos);
    setPhase("card");
  }

  async function launch() {
    if (!s.quest?.playable) return;
    setPhase("agents");
    world.showAgents(true);
    try {
      const r = await fetch("/api/agents", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questId: s.quest.id }) });
      s.plan = (await r.json()).plan;
    } catch {
      s.plan = s.quest.scenario; // offline: the written scenario ships with the app
    }
    s.revealed = 1;
    s.revealTimer = 0;
    world.setWorking(s.plan.steps[1]?.agent);
    hud.render(s, { done });
  }

  function pausedOnDecision() {
    const step = s.plan?.steps[s.revealed - 1];
    return step?.decision_required && !s.choice;
  }

  function openCouncil() {
    setPhase("council");
    world.setWorking(null);
    resetVotes(s.quest.id);
    s.stopVotes?.();
    s.stopVotes = listenVotes(s.quest.id, (v) => {
      s.votes.push(v);
      hud.render(s, { done });
    });
  }

  function majority() {
    const options = s.plan.decision.options;
    const count = (id) => s.votes.filter((v) => v.optionId === id).length;
    return options.reduce((best, o) => (count(o.id) > count(best.id) ? o : best), options[0]).id;
  }

  function decide(optionId) {
    if (s.phase !== "council") return;
    s.stopVotes?.();
    s.stopVotes = null;
    s.choice = s.plan.decision.options.find((o) => o.id === optionId) || s.plan.decision.options[0];
    world.applyConsequence(s.choice.id);
    world.showAgents(true);
    s.revealed = s.plan.steps.length; // the agents finish the work once humans have decided
    world.setWorking(null);
    done.add(s.quest.id);
    setPhase("consequence");
  }

  function backToWorld() {
    s.stopVotes?.();
    s.stopVotes = null;
    world.showAgents(false);
    s.quest = null;
    setPhase("world");
  }

  function flyTo(id, { duration } = {}) {
    const q = DATA.quests.find((x) => x.id === id);
    const to = beacons.position(id);
    if (!q || !to) return;
    backToWorld();
    onFlightChange?.(true);
    flight.start({ x: player.x, z: player.z }, to, {
      duration,
      onArrive: (p) => {
        player.x = p.x - 6;
        player.z = p.z + 6;
        teleportToXZ(player.x, player.z);
        onFlightChange?.(false);
        beacons.clearCurrent();
        arrived = true;
      },
    });
  }

  function flyToXZ(to, { duration } = {}) {
    backToWorld();
    onFlightChange?.(true);
    flight.start({ x: player.x, z: player.z }, to, {
      duration,
      onArrive: (p) => {
        player.x = p.x - 6;
        player.z = p.z + 6;
        teleportToXZ(player.x, player.z);
        onFlightChange?.(false);
        beacons.clearCurrent();
        arrived = true;
      },
    });
  }

  function setQuests(list) {
    scene.remove(beacons.group);
    const quests = list
      .filter((q) => Number.isFinite(q.lat) && Number.isFinite(q.lng))
      .map((q) => ({ id: q.id, title: q.title, lat: q.lat, lon: q.lng, type: "odyssee", snap: q.id === "deule-baignable" ? "water" : undefined }));
    beacons = createBeacons({ scene, data: { types: DATA.types, quests } });
    // Orienter le personnage vers le halo lumineux le plus proche dès le départ
    if (beacons.beacons.length > 0 && onFaceTarget) {
      let best = beacons.beacons[0];
      let bestD = Infinity;
      for (const b of beacons.beacons) {
        const d = Math.hypot(b.x - player.x, b.z - player.z);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      onFaceTarget(best.x, best.z);
    }
  }

  if (EMBED) {
    const nearbyBtn = document.getElementById("ody-nearby");
    nearbyBtn?.addEventListener("click", () => nearbyId && post({ type: "odyssee:select", id: nearbyId }));
    window.addEventListener("message", (e) => {
      if (e.origin !== location.origin || !e.data || typeof e.data.type !== "string") return;
      const m = e.data;
      if (m.type === "odyssee:quests" && Array.isArray(m.quests)) setQuests(m.quests);
      else if (m.type === "odyssee:highlight") highlightId = m.id || null;
      else if (m.type === "odyssee:ascend" && lastCamera) startAscent(lastCamera);
      else if (m.type === "odyssee:landed") endAscent();
      else if (m.type === "odyssee:minimap") document.body.classList.toggle("embed-right-hidden", !m.visible);
      else if (m.type === "odyssee:toggleMap") onToggleMap?.();
      else if (m.type === "odyssee:player" && typeof m.slug === "string") onPlayerPreset?.(m.slug);
      else if (m.type === "odyssee:flyTo") {
        const to = m.id ? beacons.position(m.id) : Number.isFinite(m.lat) ? latLonToXZ(m.lat, m.lng) : null;
        if (to) flyToXZ(to);
      } else if (m.type === "odyssee:consequence" && m.id) {
        const pos = beacons.position(m.id);
        if (pos) {
          world.setSite(pos);
          world.applyConsequence(m.option || "A");
        }
      }
    });
    post({ type: "odyssee:ready" });
  }

  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;
    // In the app, P resumes the player's current mission (the app decides where: Mars in the demo).
    if (e.code === "KeyP") EMBED ? post({ type: "odyssee:resume" }) : flyTo("deule-baignable");
    else if (e.code === "Escape" && s.phase !== "world") backToWorld();
    else if (e.code === "Enter" && s.phase === "card") launch();
    else if (s.phase === "council" && /^Digit[1-3]$/.test(e.code)) {
      const o = s.plan.decision.options[Number(e.code.slice(5)) - 1];
      if (o) decide(o.id);
    }
  });

  let hudTimer = 0;
  let arrived = false;
  setPhase("world");

  return {
    data: DATA,
    get flying() {
      return flight.active || !!ascent;
    },
    flyTo,
    /** Quest points for the mini-map: [{ x, z, quest }]. */
    questPoints() {
      return beacons.beacons.map((b) => ({ x: b.x, z: b.z, quest: b.quest }));
    },
    get highlightId() {
      return highlightId;
    },
    setBeacons(on) {
      beacons.group.visible = on;
    },
    /** For film shots: the site of a quest with its agents, and optionally a consequence already built. */
    stage(questId, { agents = false, option = null } = {}) {
      const pos = beacons.position(questId);
      if (!pos) return;
      world.setSite(pos);
      world.showAgents(agents);
      if (option) world.applyConsequence(option);
      return pos;
    },
    /** Call every frame. Returns the ground point of the flight when the flight drives the camera. */
    update(dt, camera) {
      lastCamera = camera;
      if (ascent) {
        updateAscent(dt, camera);
        return { x: player.x, z: player.z };
      }
      const ground = flight.update(dt, camera);
      if (ground && !arrived) {
        player.x = ground.x;
        player.z = ground.z;
      }
      arrived = false;
      const near = beacons.update(dt, player.x, player.z, camera);
      if (EMBED) {
        // The app opens its own quest card; we only report the zone.
        if (near.entered && !flight.active) post({ type: "odyssee:enter", id: near.entered.id });
        if (near.exited) post({ type: "odyssee:exit", id: near.exited.id });
      } else {
        if (near.entered && s.phase === "world" && !flight.active) openCard(near.entered);
        if (near.exited && s.phase === "card") backToWorld();
      }
      world.update(dt);

      if (s.phase === "agents" && s.plan && !pausedOnDecision() && s.revealed < s.plan.steps.length) {
        s.revealTimer += dt;
        if (s.revealTimer >= REVEAL_EVERY) {
          s.revealTimer = 0;
          s.revealed++;
          world.setWorking(s.plan.steps[s.revealed]?.agent ?? null);
          hud.render(s, { done });
        }
      }

      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 0.2;
        hud.compass(near, player, camera, s.phase === "world" && !flight.active);
        if (EMBED) {
          // « Quête à proximité » under the mini-map, as in the app.
          const el = document.getElementById("ody-nearby");
          const close = near.nearest && near.distance < 120 && !flight.active;
          nearbyId = close ? near.nearest.id : null;
          if (el) {
            el.hidden = !close;
            if (close) {
              el.querySelector("b").textContent = near.nearest.title;
              el.querySelector("i").textContent = near.distance < 5 ? "Sur place" : `À ${Math.round(near.distance / 5) * 5} m`;
            }
          }
        }
      }
      return ground;
    },
  };
}
