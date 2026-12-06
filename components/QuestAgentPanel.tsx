"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, ChevronDown, MessageCircle, Plus, SlidersHorizontal } from "lucide-react";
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
        setDraft({ ...result, id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"), question: parsedQuestion.data });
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
    <section className="board-card scroll-mt-4 rounded-2xl p-4 sm:p-5" id="equipe-personnelle" aria-labelledby="quest-agent-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#ecf7f1]" id="quest-agent-title">
            <MessageCircle className="h-4 w-4 text-[#b0edc4]" aria-hidden="true" />
            Mon équipe d’agents
          </h2>
          <p className="mt-1 text-xs text-[#8ca8a3]">{currentUser.displayName} · {suggested ? "Équipe proposée pour cette quête" : "Équipe personnalisée"}</p>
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

      <div className="mt-3 flex flex-wrap gap-2" aria-label="Agents de mon équipe">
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
          <label htmlFor="quest-agent-question" className="text-sm font-semibold text-[#ecf7f1]">Ta question</label>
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
        <textarea id="quest-agent-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} required rows={2}
          placeholder="Ex. Quelles données nous manquent pour comparer ces deux options ?"
          className="block w-full resize-y rounded-xl border border-[#315158] bg-[#011412] px-3 py-2.5 text-sm text-[#ecf7f1] outline-none placeholder:text-[#8ca8a3] focus:border-[#b0edc4]" />
        {error && <p role="alert" className="text-xs text-[#fda4af]">{error}</p>}
        <button type="submit" disabled={pending || question.trim().length < 3}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#b0edc4] px-3.5 py-2 text-xs font-bold text-[#011412] transition hover:bg-[#ccf9dc] disabled:opacity-50">
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          {pending ? "Consultation en cours…" : `Demander à ${QUEST_AGENTS[agentId].name}`}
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
            {published ? "Ajoutée au Conseil" : "Apporter cette réponse au Conseil"}
          </button>
        </article>
      )}
    </section>
  );
}
