// Everything Odyssée draws on screen. Placeholder look (to be redone from the mockups); the structure is
// the simplified one: one screen asks one thing, the 4-step bar is always visible during a quest.
import { REACTIONS, studentExchanges, summarizeDiscussion } from "./discussion.js";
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
    <button class="ody-feed-toggle" id="ody-feed-toggle" type="button" aria-controls="ody-feed-panel" aria-expanded="false">Le Fil <span class="ody-feed-dot" hidden aria-label="Nouvelle publication"></span></button>
    <aside class="ody-feed-panel" id="ody-feed-panel" aria-labelledby="ody-feed-title" hidden>
      <header class="ody-feed-header">
        <div><h2 id="ody-feed-title">Le Fil</h2><p>Les quêtes des classes de la métropole</p></div>
        <button type="button" data-act="closeFeed" aria-label="Fermer Le Fil">Fermer</button>
      </header>
      <div class="ody-feed-scroll" id="ody-feed-scroll">
        <ol class="ody-publications" id="ody-publications"></ol>
      </div>
    </aside>
    <div class="ody-hint" id="ody-hint">Marche vers une lumière pour découvrir une quête · <kbd>P</kbd> vol jusqu'à la Deûle</div>`;
  document.body.appendChild(root);

  const $ = (id) => root.querySelector(`#${id}`);
  const panel = $("ody-panel");
  const steps = $("ody-steps");
  const typeOf = (q) => data.types[q.type];
  const agent = (id) => data.agents.find((a) => a.id === id);
  const student = (id) => data.students.find((person) => person.id === id);
  const roleFor = (person) => data.roles.find((role) => role.id === person.role);
  let lastPhase;
  let councilState;
  let displayedPosts;
  const feedToggle = $("ody-feed-toggle");
  const feedPanel = $("ody-feed-panel");
  const postList = $("ody-publications");

  feedToggle.addEventListener("click", () => actions.toggleFeed());
  feedPanel.addEventListener("click", (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    if (button.dataset.act === "closeFeed") actions.toggleFeed(false);
    else if (button.dataset.act === "goTo") actions.goTo(button.dataset.id);
    else if (button.dataset.act === "postReaction") actions.reactToPost(button.dataset.id, button.dataset.reaction);
  });

  function publication(post) {
    const quest = data.quests.find(({ id }) => id === post.questId);
    const type = {
      completed: "A terminé une quête",
      help: "Cherche de l’aide",
      changed: "A changé d’avis",
      proposed: "Nouvelle quête proposée par",
    }[post.type];
    return `<li class="ody-publication${post.own ? " ody-publication-own" : ""}" data-post="${esc(post.id)}">
      <div class="ody-post-meta"><strong>${esc(post.className)}</strong><span>${esc(post.time)}</span></div>
      <p class="ody-school">${esc(post.school)}</p>
      <p class="ody-post-type">${esc(type)}${post.sponsor ? ` ${esc(post.sponsor)}` : ""}</p>
      <h3>${esc(quest.title)}</h3>
      ${post.title ? `<strong>${esc(post.title)}</strong>` : ""}
      ${post.speaker ? `<blockquote>« ${esc(post.text)} » <cite>— ${esc(post.speaker)}</cite></blockquote>` : `<p class="ody-post-text">${esc(post.text)}</p>`}
      <div class="ody-post-actions">
        ${Object.entries(REACTIONS).map(([id, reaction]) => `<button type="button" data-act="postReaction" data-id="${esc(post.id)}" data-reaction="${id}">${reaction.icon} <span></span></button>`).join("")}
        <span>${post.replies} réponse${post.replies > 1 ? "s" : ""}</span>
      </div>
      <button type="button" class="ody-post-location" data-act="goTo" data-id="${esc(quest.id)}" aria-label="Voir dans Lille · ${esc(quest.title)}">Voir dans Lille <span aria-hidden="true">↗</span></button>
    </li>`;
  }

  function renderFeed(s) {
    const wasOpen = !feedPanel.hidden;
    feedPanel.hidden = !s.feedOpen;
    feedToggle.setAttribute("aria-expanded", String(s.feedOpen));
    feedToggle.querySelector(".ody-feed-dot").hidden = !s.freshPost;
    if (!s.feedOpen) {
      if (wasOpen && feedPanel.contains(document.activeElement)) feedToggle.focus();
      return;
    }
    if (displayedPosts !== s.posts) {
      displayedPosts = s.posts;
      postList.innerHTML = s.posts.map(publication).join("");
      $("ody-feed-scroll").scrollTop = 0;
    }
    const posts = new Map(s.posts.map((post) => [post.id, post]));
    for (const button of postList.querySelectorAll("[data-act=postReaction]")) {
      const { id, reaction } = button.dataset;
      const active = Boolean(s.postReactions.get(id)?.has(reaction));
      const count = posts.get(id).reactions[reaction] + Number(active);
      button.querySelector("span").textContent = count;
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", `${REACTIONS[reaction].label} (${count})`);
      button.title = REACTIONS[reaction].label;
    }
    if (!wasOpen) feedPanel.querySelector("[data-act=closeFeed]").focus();
  }

  // Les raccourcis de conduite ne doivent pas recevoir les touches du formulaire.
  root.addEventListener("keydown", (event) => {
    if (event.target.closest("form")) event.stopPropagation();
  });

  function updateReactionButtons() {
    const author = $("ody-author")?.value;
    for (const button of panel.querySelectorAll("[data-act=react]")) {
      const message = councilState.discussion.messages.find(({ id }) => id === button.dataset.id);
      const authors = message.reactions[button.dataset.reaction] ?? [];
      const label = REACTIONS[button.dataset.reaction].label;
      const names = authors.map((id) => student(id).name).join(", ");
      button.querySelector("span").textContent = authors.length;
      button.setAttribute("aria-pressed", String(authors.includes(author)));
      button.setAttribute("aria-label", `${label} (${authors.length})`);
      button.title = names ? `${label} · ${names}` : label;
    }
  }

  function setReply(id) {
    const message = councilState.discussion.messages.find((item) => item.id === id);
    const form = $("ody-composer");
    form.dataset.replyTo = message?.id ?? "";
    $("ody-reply-context").hidden = !message;
    $("ody-reply-name").textContent = message ? student(message.student).name : "";
    if (message) $("ody-message").focus();
  }

  panel.addEventListener("submit", (event) => {
    if (event.target.id !== "ody-composer") return;
    event.preventDefault();
    const form = event.target;
    const sent = actions.addMessage({
      student: $("ody-author").value,
      text: $("ody-message").value,
      option: $("ody-citation").value,
      replyTo: form.dataset.replyTo,
    });
    if (sent) {
      $("ody-message").value = "";
      $("ody-citation").value = "";
      setReply(null);
      $("ody-message").focus();
    }
  });
  panel.addEventListener("change", (event) => {
    if (event.target.id === "ody-author") updateReactionButtons();
  });

  panel.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "react") actions.react(b.dataset.id, b.dataset.reaction, $("ody-author").value);
    else if (act === "reply") setReply(b.dataset.id);
    else if (act === "cancelReply") setReply(null);
    else if (act === "goTo") actions.goTo(b.dataset.id);
    else if (act === "showStudent") {
      const id = b.dataset.id;
      actions.showStudent(id);
      panel.querySelector(`[data-act=showStudent][data-id="${CSS.escape(id)}"]`).focus({ preventScroll: true });
    }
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
    const decision = s.plan.decision;
    return `
      <section class="ody-council-dialog" aria-labelledby="ody-council-question">
        <header class="ody-council-header">
          <p class="ody-kicker">Le Conseil</p>
          <h1 id="ody-council-question">${esc(decision.question)}</h1>
        </header>
        <div class="ody-council-grid">
          <section class="ody-options" aria-label="Options à discuter">
            ${decision.options.map((o) => `
              <article class="ody-option">
                <h2><span class="ody-key">${esc(o.id)}</span> ${esc(o.title)}</h2>
                <p>${esc(o.description)}</p>
              </article>`).join("")}
          </section>
          <section class="ody-conversation" aria-label="Discussion du Conseil">
            <div class="ody-thread-scroll" id="ody-thread-scroll" tabindex="0" aria-label="Messages du Conseil">
              <ol class="ody-thread" id="ody-thread" aria-live="polite"></ol>
              <p class="ody-typing" id="ody-typing" role="status" hidden></p>
              <section class="ody-synthesis" id="ody-synthesis" aria-label="Synthèse du Conseil" hidden></section>
            </div>
            <form class="ody-composer" id="ody-composer">
              <div class="ody-compose-meta">
                <label for="ody-author">Rôle</label>
                <select id="ody-author" name="student">
                  ${data.students.map((person) => `<option value="${esc(person.id)}">${esc(person.name)} · ${esc(roleFor(person).name)}</option>`).join("")}
                </select>
                <label for="ody-citation">Option citée</label>
                <select id="ody-citation" name="option">
                  <option value="">Aucune</option>
                  ${decision.options.map(({ id }) => `<option value="${esc(id)}">${esc(id)}</option>`).join("")}
                </select>
              </div>
              <p class="ody-reply-context" id="ody-reply-context" hidden>En réponse à <b id="ody-reply-name"></b> <button type="button" class="ody-text-button" data-act="cancelReply">Annuler</button></p>
              <div class="ody-compose-entry">
                <textarea id="ody-message" name="message" aria-label="Ajouter un message" placeholder="Ajouter un message" maxlength="360" rows="2" required></textarea>
                <button type="submit">Ajouter</button>
              </div>
            </form>
          </section>
        </div>
      </section>`;
  }

  function messageCard(message, byId) {
    const person = student(message.student);
    const role = roleFor(person);
    const parent = byId.get(message.replyTo);
    return `<li class="ody-message${parent ? " ody-message-reply" : ""}" data-message="${esc(message.id)}" style="--role:${role.color}">
      <span class="ody-avatar" aria-hidden="true">${esc(person.name[0])}</span>
      <div class="ody-message-body">
        <div class="ody-message-meta"><strong>${esc(person.name)}</strong><span class="ody-role">${esc(role.name)}</span>${message.option ? `<span class="ody-cited">Option ${esc(message.option)}</span>` : ""}</div>
        ${parent ? `<div class="ody-reply-quote">↳ En réponse à ${esc(student(parent.student).name)}</div>` : ""}
        <p>${esc(message.text)}</p>
        <div class="ody-message-actions">
          ${Object.entries(REACTIONS).map(([id, reaction]) => `<button type="button" data-act="react" data-id="${esc(message.id)}" data-reaction="${id}">${reaction.icon} <span></span></button>`).join("")}
          <button type="button" class="ody-text-button" data-act="reply" data-id="${esc(message.id)}">Répondre</button>
        </div>
      </div>
    </li>`;
  }

  function updateCouncil(s) {
    const list = $("ody-thread");
    const scroll = $("ody-thread-scroll");
    const atBottom = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 48;
    const thread = s.discussion;
    const byId = new Map(thread.messages.map((message) => [message.id, message]));
    for (const message of thread.messages.slice(list.children.length)) {
      list.insertAdjacentHTML("beforeend", messageCard(message, byId));
    }
    updateReactionButtons();
    const next = thread.script[thread.next];
    const typing = $("ody-typing");
    const nextLabel = next ? `${student(next.student).name} écrit…` : "";
    if (typing.textContent !== nextLabel) typing.textContent = nextLabel;
    typing.hidden = !next;
    if (!next) {
      const target = $("ody-synthesis");
      const { choice, lines } = summarizeDiscussion(s.plan, thread.messages);
      const content = lines.join("\n");
      if (target.dataset.content !== content) {
        target.dataset.content = content;
        target.innerHTML = `
          <ol class="ody-plan"><li>
            <b>${esc(agent("synthese").role)}</b>
            <strong>${esc(agent("synthese").name)} du Conseil</strong>
            <ul>${lines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>
          </li></ol>
          <div class="ody-engage"><span>Option ${esc(choice.id)} · ${esc(choice.title)}</span><button type="button" class="ody-primary" data-act="engage">On s’engage sur cette voie</button></div>`;
      }
      target.hidden = false;
    }
    if (atBottom) scroll.scrollTop = scroll.scrollHeight;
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
    const person = student(s.studentId);
    const role = roleFor(person);
    const exchanges = studentExchanges(s.archives.values(), person.id);
    return `
      <section class="ody-card ody-student-profile" aria-labelledby="ody-student-name">
        <header class="ody-profile-header" style="--role:${role.color}">
          <div class="ody-profile-identity">
            <span class="ody-avatar" aria-hidden="true">${esc(person.name[0])}</span>
            <div><h1 id="ody-student-name">${esc(person.name)}</h1><span class="ody-role">${esc(role.name)}</span></div>
          </div>
          <div class="ody-profile-tabs" aria-label="Profils de l’équipe">
            ${data.students.map((other) => `<button type="button" data-act="showStudent" data-id="${esc(other.id)}" aria-pressed="${other.id === person.id}">${esc(other.name)}</button>`).join("")}
          </div>
        </header>
        <div class="ody-profile-grid">
          <section aria-labelledby="ody-exchanges-title" class="ody-exchanges">
            <h2 id="ody-exchanges-title">Ses échanges</h2>
            <h3>Ses arguments les plus appréciés</h3>
            ${exchanges.best.length ? `<ol class="ody-best-arguments">${exchanges.best.map((message) => `
              <li><blockquote>« ${esc(message.text)} »</blockquote><span aria-label="${message.reactions.idea.length} réactions Bon argument">💡 ${message.reactions.idea.length}</span></li>`).join("")}</ol>` : `<p>Aucun argument n’a encore reçu de 💡.</p>`}
            <h3>Quand ${esc(person.name)} a changé d’avis</h3>
            ${exchanges.changes.length ? `<ul class="ody-profile-changes">${exchanges.changes.map(({ argument, answer }) => `
              <li><span>🔄 Après un argument de ${esc(student(argument.student).name)}</span>
              <blockquote>« ${esc(answer?.text ?? argument.text)} »</blockquote></li>`).join("")}</ul>` : `<p>Aucun changement d’avis exprimé dans ce Conseil.</p>`}
          </section>
          <section class="ody-profile-aside" aria-label="Relations et compétences">
            <h3>Avec qui ${esc(person.name)} a le plus échangé</h3>
            ${exchanges.partners.length ? `<ul class="ody-profile-partners">${exchanges.partners.map(([id, count]) => {
              const partner = student(id);
              return `<li style="--role:${roleFor(partner).color}"><span class="ody-avatar" aria-hidden="true">${esc(partner.name[0])}</span><b>${esc(partner.name)}</b><span>${count} échange${count > 1 ? "s" : ""}</span></li>`;
            }).join("")}</ul>` : `<p>Aucune réponse échangée pour l’instant.</p>`}
            <h3>Ce que la quête fait travailler</h3>
            <svg viewBox="0 0 240 240" class="ody-constellation" role="img" aria-label="Compétences travaillées dans les quêtes de l’équipe">
              <polygon points="${pts.map((p) => `${p[0]},${p[1]}`).join(" ")}"/>
              ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="5"/><text x="${p[2]}" y="${p[3]}">${SKILLS[i]}</text>`).join("")}
            </svg>
          </section>
        </div>
        <div class="ody-actions"><button class="ody-primary" data-act="close">Retour à Lille</button></div>
      </section>`;
  }

  return {
    renderFeed,
    render(s, { done }) {
      renderFeed(s);
      root.dataset.phase = s.phase;
      const phaseChanged = lastPhase !== s.phase;
      lastPhase = s.phase;
      if (phaseChanged) renderSteps(s.phase);
      $("ody-hint").hidden = s.phase !== "world";
      if (s.phase === "world") {
        panel.hidden = true;
        panel.innerHTML = "";
        return;
      }
      panel.hidden = false;
      panel.className = `ody-panel ody-${s.phase}`;
      if (s.phase === "council") {
        councilState = s;
        if (phaseChanged) panel.innerHTML = council(s);
        updateCouncil(s);
        return;
      }
      councilState = null;
      panel.innerHTML = s.phase === "card" ? card(s)
        : s.phase === "agents" ? agents(s)
        : s.phase === "consequence" ? consequence(s)
        : profile(s, done);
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
