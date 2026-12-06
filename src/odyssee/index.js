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

const REVEAL_EVERY = 1.7; // seconds between two agent steps

export function initOdyssee({ scene, player, teleportToXZ, onFlightChange }) {
  const beacons = createBeacons({ scene, data: DATA });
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

  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;
    if (e.code === "KeyP") flyTo("deule-baignable");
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
      return flight.active;
    },
    flyTo,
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
      const ground = flight.update(dt, camera);
      if (ground && !arrived) {
        player.x = ground.x;
        player.z = ground.z;
      }
      arrived = false;
      const near = beacons.update(dt, player.x, player.z, camera);
      if (near.entered && s.phase === "world" && !flight.active) openCard(near.entered);
      if (near.exited && s.phase === "card") backToWorld();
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
      }
      return ground;
    },
  };
}
