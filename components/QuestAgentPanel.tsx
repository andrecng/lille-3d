"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, ChevronDown, MessageCircle, Plus, SlidersHorizontal, Users } from "lucide-react";
import { useOdyssey } from "@/lib/odyssey-store";
import {
  AgentConsultationSchema,
  AgentQuestionSchema,
  QUEST_AGENTS,
  QuestAgentSchema,
  SUGGESTED_QUEST_TEAMS,
  type CouncilBrief,
  type QuestAgentId,
} from "@/lib/quest-agents";
import type { Quest } from "@/lib/types";

type DraftBrief = Omit<CouncilBrief, "authorId" | "authorName">;

export function QuestAgentPanel({ quest }: { quest: Quest }) {
  const { currentUser, questTeams, councilBriefs, setQuestTeam, shareCouncilBrief } = useOdyssey();
  const suggestedTeam = SUGGESTED_QUEST_TEAMS[quest.scale];
  const team = questTeams[quest.id]?.[currentUser.id] ?? suggestedTeam;
  const suggested = team.length === suggestedTeam.length && team.every((id) => suggestedTeam.includes(id));
  const [editing, setEditing] = useState(false);
  const [chosenAgent, setChosenAgent] = useState<QuestAgentId>();
  const [question, setQuestion] = useState("");
  // Qui, dans l'équipe humaine, pose la question : l'IA répond, les élèves jugent.
  const [asker, setAsker] = useState(quest.team[0] ?? currentUser.displayName);
  const [draft, setDraft] = useState<DraftBrief | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const agentId = chosenAgent ?? team[0] ?? suggestedTeam[0];
  const availableAgents = QuestAgentSchema.options.filter((id) => !team.includes(id));
  const published = draft && councilBriefs[quest.id]?.some((brief) => brief.id === draft.id);

  useEffect(() => () => request.current?.abort(), []);

  function toggleAgent(id: QuestAgentId) {
    setQuestTeam(quest.id, team.includes(id) ? team.filter((item) => item !== id) : [...team, id]);
  }

  async function consult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const parsedQuestion = AgentQuestionSchema.safeParse(question);
    if (!parsedQuestion.success) {
      setError("Écris une question d’au moins trois caractères.");
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/quest-consultation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          questId: quest.id,
          title: quest.title.slice(0, 180),
          context: quest.context.slice(0, 1500),
          previousDecisions: quest.pastDecisions.slice(0, 4).map(({ chosenTitle, summary }) => ({
            chosenTitle: chosenTitle.slice(0, 250),
            summary: summary.slice(0, 400),
          })),
          question: parsedQuestion.data,
          agentId,
        }),
      });
      if (!response.ok) throw new Error("Consultation indisponible");
      const result = AgentConsultationSchema.parse(await response.json());
      if (result.agentId !== agentId) throw new Error("Réponse attribuée au mauvais agent");
      if (!controller.signal.aborted) {
        setDraft({ ...result, id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"), question: `${asker} : ${parsedQuestion.data}` });
      }
    } catch {
      if (!controller.signal.aborted) setError("La consultation a échoué. Tu peux renvoyer ta question.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setPending(false);
      }
    }
  }

  return (
    <section className="board-card scroll-mt-4 rounded-2xl border-2 !border-[#f5c96b]/45 p-5 shadow-[0_0_40px_rgba(245,201,107,0.08)] sm:p-6" id="equipe-personnelle" aria-labelledby="quest-agent-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#f5c96b]">
            <Users className="h-4 w-4" aria-hidden="true" />
            Le travail d’équipe
          </div>
          <h2 className="mt-1.5 flex items-center gap-2 font-display text-2xl font-bold text-[#ecf7f1]" id="quest-agent-title">
            <MessageCircle className="h-5 w-5 text-[#f5c96b]" aria-hidden="true" />
            Vos questions aux agents
          </h2>
          <p className="mt-1 max-w-xl text-sm text-[#adc5bf]">
            {quest.team.join(", ")} interrogent les agents. L’IA cherche et répond ; c’est l’équipe qui juge la réponse et l’apporte au Conseil.
          </p>
        </div>
        <button
          type="button"
          aria-expanded={editing}
          aria-controls="quest-agent-catalog"
          onClick={() => setEditing(!editing)}
          className="inline-flex items-center gap-2 rounded-full border border-[#315158] px-3 py-1.5 text-xs font-medium text-[#c8d6ff] transition hover:border-[#8ba6f7]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          {editing ? "Terminer" : "Composer mon équipe"}
        </button>
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Agents consultés">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#8ca8a3]">Agents consultés {suggested ? "" : "(choisis par l’équipe)"}</span>
        {team.map((id) => (
          <button key={id} type="button" aria-pressed={id === agentId} onClick={() => setChosenAgent(id)} disabled={pending}
            className="inline-flex items-center gap-2 rounded-full border border-[#315158] bg-[#011412] px-3 py-1.5 text-xs text-[#ecf7f1] aria-pressed:border-[#b0edc4] aria-pressed:bg-[#b0edc4]/10 disabled:opacity-65">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: QUEST_AGENTS[id].accent }} aria-hidden="true" />
            {QUEST_AGENTS[id].name}
          </button>
        ))}
        {team.length === 0 && <p className="text-xs text-[#8ca8a3]">Ton équipe est vide. Tu peux quand même consulter le catalogue.</p>}
      </div>

      <div id="quest-agent-catalog" hidden={!editing} className="mt-4 border-t border-[#315158]/60 pt-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {QuestAgentSchema.options.map((id) => {
            const agent = QUEST_AGENTS[id];
            const included = team.includes(id);
            const StatusIcon = included ? Check : Plus;
            return (
              <button key={id} type="button" aria-pressed={included} onClick={() => toggleAgent(id)}
                className="flex items-center gap-2 rounded-xl border border-[#315158]/75 px-2.5 py-2 text-left transition hover:border-[#7791c6] aria-pressed:border-[#b0edc4]/60 aria-pressed:bg-[#b0edc4]/8">
                <span className="inline-grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[#315158] font-mono text-[10px]" style={{ color: agent.accent }} aria-hidden="true">{agent.initials}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-[#ecf7f1]">{agent.name}</span>
                  <span className="block text-[11px] leading-tight text-[#8ca8a3]">{agent.specialty}</span>
                </span>
                <StatusIcon className="h-3.5 w-3.5 shrink-0 text-[#b0edc4]" aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => { setQuestTeam(quest.id, suggestedTeam); setChosenAgent(undefined); }}
          className="mt-2 text-xs text-[#b0edc4] underline underline-offset-4">Reprendre l’équipe proposée</button>
      </div>

      <form className="mt-4 space-y-3" onSubmit={consult} aria-busy={pending}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Qui pose la question ?">
            <span className="mr-1 text-sm font-semibold text-[#ecf7f1]">Qui demande ?</span>
            {quest.team.map((name) => (
              <button key={name} type="button" aria-pressed={asker === name} onClick={() => setAsker(name)}
                className="rounded-full border border-[#315158] px-3 py-1 text-sm text-[#ecf7f1] transition hover:border-[#f5c96b]/60 aria-pressed:border-[#f5c96b] aria-pressed:bg-[#f5c96b]/15 aria-pressed:font-semibold aria-pressed:text-[#f5c96b]">
                {name}
              </button>
            ))}
          </div>
          <div className="relative max-w-full">
            <select id="quest-agent-recipient" aria-label="Agent à consulter" value={agentId} disabled={pending}
              onChange={(event) => setChosenAgent(QuestAgentSchema.parse(event.target.value))}
              className="max-w-full appearance-none rounded-lg border border-[#315158] bg-[#011412] py-1.5 pr-8 pl-2.5 text-xs text-[#ecf7f1]">
              <optgroup label="Mon équipe">
                {team.map((id) => <option key={id} value={id}>{QUEST_AGENTS[id].name} · {QUEST_AGENTS[id].specialty}</option>)}
              </optgroup>
              <optgroup label="Autres agents">
                {availableAgents.map((id) => <option key={id} value={id}>{QUEST_AGENTS[id].name} · {QUEST_AGENTS[id].specialty}</option>)}
              </optgroup>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#b0edc4]" aria-hidden="true" />
          </div>
        </div>
        <label htmlFor="quest-agent-question" className="sr-only">La question de {asker}</label>
        <textarea id="quest-agent-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} required rows={3}
          placeholder={`${asker}, quelle question poses-tu à l’équipe d’agents ?`}
          className="block w-full resize-y rounded-2xl border-2 border-[#f5c96b]/40 bg-[#011412] px-4 py-3 text-base text-[#ecf7f1] outline-none placeholder:text-[#8ca8a3] focus:border-[#f5c96b]" />
        <div className="flex flex-wrap gap-1.5" aria-label="Idées de questions">
          {["Quelles données nous manquent ?", "Qui sera gêné par ce projet ?", "Quel est le point faible de ce plan ?"].map((idea) => (
            <button key={idea} type="button" onClick={() => setQuestion(idea)}
              className="rounded-full border border-[#315158] bg-[#011412]/70 px-3 py-1 text-xs text-[#adc5bf] transition hover:border-[#f5c96b]/50 hover:text-[#ecf7f1]">
              {idea}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="text-xs text-[#fda4af]">{error}</p>}
        <button type="submit" disabled={pending || question.trim().length < 3}
          className="inline-flex items-center gap-2 rounded-full bg-[#f5c96b] px-5 py-2.5 text-sm font-bold text-[#011412] transition hover:bg-[#ffe0a0] disabled:opacity-50">
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          {pending ? "L’agent cherche…" : `Envoyer la question de ${asker} à ${QUEST_AGENTS[agentId].name}`}
        </button>
      </form>

      {draft && (
        <article className="mt-4 rounded-xl border border-[#7791c6]/45 bg-[#011412]/70 p-3.5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h3 className="text-sm font-semibold" style={{ color: QUEST_AGENTS[draft.agentId].accent }}>{QUEST_AGENTS[draft.agentId].name}</h3>
            {draft.mode === "demo" && <span className="text-xs text-[#8ca8a3]">Piste de démo</span>}
          </div>
          <p className="mt-2 text-xs text-[#8ca8a3]">{draft.question}</p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#ecf7f1]">{draft.analysis}</p>
          <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#c8d6ff]"><strong>À vérifier</strong> · {draft.check}</p>
          <button type="button" disabled={Boolean(published)} onClick={() => shareCouncilBrief(quest.id, draft)}
            className="mt-3 rounded-full border border-[#b0edc4]/55 px-3 py-1.5 text-xs font-semibold text-[#b0edc4] transition enabled:hover:bg-[#b0edc4]/10 disabled:opacity-65">
            {published ? "Ajoutée au Conseil" : "L’équipe valide : apporter cette réponse au Conseil"}
          </button>
        </article>
      )}
    </section>
  );
}
