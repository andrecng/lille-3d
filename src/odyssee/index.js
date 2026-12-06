// Odyssée on top of Lille 3D: quests in the city, the 4-step loop (Comprendre → Décider → Construire →
// Conséquence), the agents, the Council discussion, and the consequence in the world.
// The flow lives here; everything drawn on screen lives in hud.js so the UI can be redone from the mockups
// without touching the logic.
import DATA from "./quests.json";
import FEED from "./feed.json";
import { createBeacons } from "./beacons.js";
import { createQuestWorld } from "./world.js";
import { createFlight } from "./flight.js";
import { REACTIONS, revealMessage, startDiscussion, summarizeDiscussion, toggleReaction } from "./discussion.js";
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
    discussion: null,
    choice: null,
    feedOpen: false,
    freshPost: false,
    posts: FEED,
    postReactions: new Map(),
    archives: new Map(),
    studentId: DATA.students[0].id,
  };

  const hud = createHud({
    data: DATA,
    actions: {
      launch: () => launch(),
      close: () => backToWorld(),
      goTo: (id) => flyTo(id),
      council: () => openCouncil(),
      engage: () => engage(),
      addMessage: (message) => addMessage(message),
      react: (messageId, reaction, studentId) => react(messageId, reaction, studentId),
      profile: () => setPhase("profile"),
      showStudent: (id) => {
        if (DATA.students.some((student) => student.id === id)) {
          s.studentId = id;
          hud.render(s, { done });
        }
      },
      toggleFeed: (open) => toggleFeed(open),
      reactToPost: (id, reaction) => reactToPost(id, reaction),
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
    s.discussion = null;
    const pos = beacons.position(q.id);
    if (pos) world.setSite(pos);
    setPhase("card");
  }

  function launch() {
    if (s.phase !== "card" || !s.quest?.playable) return;
    s.plan = s.quest.scenario;
    s.revealed = 1;
    s.revealTimer = 0;
    world.showAgents(true);
    world.setWorking(s.plan.steps[1]?.agent);
    setPhase("agents");
  }

  function pausedOnDecision() {
    const step = s.plan?.steps[s.revealed - 1];
    return step?.decision_required && !s.choice;
  }

  function openCouncil() {
    if (s.phase !== "agents" || !pausedOnDecision()) return;
    document.exitPointerLock?.();
    world.setWorking(null);
    s.discussion = startDiscussion(s.plan.discussion, performance.now());
    setPhase("council");
  }

  function addMessage({ student, text, option, replyTo }) {
    if (s.phase !== "council" || !DATA.students.some(({ id }) => id === student)) return false;
    text = text.trim().slice(0, 360);
    if (!text) return false;
    const thread = s.discussion;
    thread.messages.push({
      id: `live-${++thread.lastId}`,
      student,
      text,
      option: s.plan.decision.options.some(({ id }) => id === option) ? option : null,
      replyTo: thread.messages.some(({ id }) => id === replyTo) ? replyTo : null,
      reactions: {},
    });
    hud.render(s, { done });
    return true;
  }

  function react(messageId, reaction, studentId) {
    if (s.phase !== "council" || !Object.hasOwn(REACTIONS, reaction) || !DATA.students.some(({ id }) => id === studentId)) return;
    const message = s.discussion.messages.find(({ id }) => id === messageId);
    if (!message) return;
    toggleReaction(message, reaction, studentId);
    hud.render(s, { done });
  }

  function engage() {
    if (s.phase !== "council" || s.discussion.next < s.discussion.script.length) return;
    decide(summarizeDiscussion(s.plan, s.discussion.messages).choice.id);
  }

  function decide(optionId) {
    if (s.phase !== "council") return;
    s.choice = s.plan.decision.options.find((o) => o.id === optionId);
    if (!s.choice) return;
    world.applyConsequence(s.choice.id);
    world.showAgents(true);
    s.revealed = s.plan.steps.length; // the agents finish the work once humans have decided
    world.setWorking(null);
    s.archives.set(s.quest.id, s.discussion.messages);
    publishConsequence();
    done.add(s.quest.id);
    setPhase("consequence");
  }

  function publishConsequence() {
    const id = `equipe-${s.quest.id}`;
    s.posts = [{
      id,
      type: "completed",
      className: "Équipe Deûle · 3e",
      school: "Collège des Quais-Vivants",
      questId: s.quest.id,
      time: "À l’instant",
      title: s.choice.title,
      text: s.choice.story,
      reactions: { idea: 0, unsure: 0, changed: 0 },
      replies: 0,
      own: true,
    }, ...s.posts.filter((post) => post.id !== id)];
    s.freshPost = true;
  }

  function toggleFeed(open = !s.feedOpen) {
    s.feedOpen = open;
    if (open) {
      document.exitPointerLock?.();
      s.freshPost = false;
    }
    hud.renderFeed(s);
  }

  function reactToPost(id, reaction) {
    const active = s.postReactions.get(id) ?? new Set();
    if (active.has(reaction)) active.delete(reaction);
    else active.add(reaction);
    s.postReactions.set(id, active);
    hud.renderFeed(s);
  }

  function backToWorld() {
    world.showAgents(false);
    s.quest = null;
    setPhase("world");
  }

  function flyTo(id, { duration } = {}) {
    const q = DATA.quests.find((x) => x.id === id);
    const to = beacons.position(id);
    if (!q || !to) return;
    toggleFeed(false);
    backToWorld();
    onFlightChange?.(true);
    flight.start({ x: player.x, z: player.z }, to, {
      duration,
      onArrive: (p) => {
        const site = beacons.position(id) ?? p;
        player.x = site.x - 6;
        player.z = site.z + 6;
        teleportToXZ(player.x, player.z);
        onFlightChange?.(false);
        beacons.clearCurrent();
        arrived = true;
        openCard(q);
      },
    });
  }

  window.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, textarea, select")) return;
    if (e.code === "KeyP") flyTo("deule-baignable");
    else if (e.code === "Escape" && s.feedOpen) toggleFeed(false);
    else if (e.code === "Escape" && s.phase !== "world") backToWorld();
    else if (e.code === "Enter" && s.phase === "card" && !e.target.closest?.("button")) launch();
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

      if (s.phase === "council" && revealMessage(s.discussion, performance.now())) {
        hud.render(s, { done });
      }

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
        hud.compass(near, player, camera, s.phase === "world" && !flight.active && !s.feedOpen);
      }
      return ground;
    },
  };
}
