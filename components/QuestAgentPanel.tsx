"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Check, Loader2, MessageCircle, X } from "lucide-react";
import { useOdyssey } from "@/lib/odyssey-store";
import {
  AgentConsultationSchema,
  AgentQuestionSchema,
  QUEST_AGENTS,
  SUGGESTED_QUEST_TEAMS,
  type CouncilBrief,
} from "@/lib/quest-agents";
import type { Quest } from "@/lib/types";

type DraftBrief = Omit<CouncilBrief, "authorId" | "authorName">;

export function QuestAgentPanel({ quest }: { quest: Quest }) {
  const { currentUser, questTeams, councilBriefs, shareCouncilBrief } = useOdyssey();
  const suggestedTeam = SUGGESTED_QUEST_TEAMS[quest.scale];
  const team = questTeams[quest.id]?.[currentUser.id] ?? suggestedTeam;
  const agentId = team[0] ?? suggestedTeam[0];

  const [question, setQuestion] = useState("");
  const [draft, setDraft] = useState<DraftBrief | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);

  const published = Boolean(
    draft && councilBriefs[quest.id]?.some((brief) => brief.id === draft.id)
  );

  useEffect(() => () => request.current?.abort(), []);

  async function consult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const parsedQuestion = AgentQuestionSchema.safeParse(question);
    if (!parsedQuestion.success) {
      setError("Écris au moins 3 caractères.");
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
      if (!controller.signal.aborted) {
        setDraft({
          ...result,
          id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
          question: parsedQuestion.data,
        });
        setQuestion("");
      }
    } catch {
      if (!controller.signal.aborted) {
        setError("Impossible d'obtenir une réponse. Réessaie.");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setPending(false);
      }
    }
  }

  return (
    <section id="equipe-personnelle" aria-label="Poser une question à l'IA" className="space-y-2.5">
      <form
        onSubmit={consult}
        aria-busy={pending}
        className="flex items-center gap-2 rounded-2xl border border-[#b0edc4]/40 bg-[#031a17]/95 p-2 shadow-[0_8px_28px_rgba(0,0,0,0.35)] transition focus-within:border-[#b0edc4]"
      >
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#b0edc4]/12 text-[#b0edc4]">
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
        </span>
        <label htmlFor="quest-agent-question" className="sr-only">
          Poser une question à l&apos;IA
        </label>
        <input
          id="quest-agent-question"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          placeholder="Poser une question à l’IA sur cette quête…"
          className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm text-[#ecf7f1] outline-none placeholder:text-[#8ca8a3]"
        />
        <button
          type="submit"
          disabled={pending || question.trim().length < 3}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#b0edc4] px-4 py-2 text-xs font-bold text-[#011412] transition hover:bg-[#ccf9dc] disabled:opacity-40"
        >
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <>
              <span>Demander</span>
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      {error && (
        <p role="alert" className="px-2 text-xs text-[#fda4af]">
          {error}
        </p>
      )}

      {draft && (
        <article
          className="rounded-2xl border border-[#b0edc4]/25 bg-[#031a17]/90 p-4"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8ca8a3]">
                &laquo; {draft.question} &raquo;
              </p>
              <span
                className="mt-0.5 inline-block font-mono text-[11px] font-semibold"
                style={{ color: QUEST_AGENTS[draft.agentId].accent }}
              >
                {QUEST_AGENTS[draft.agentId].name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDraft(null)}
              aria-label="Fermer la réponse"
              className="rounded-lg p-1 text-[#8ca8a3] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#ecf7f1]">
            {draft.analysis}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ecf7f1]/10 pt-2.5">
            <span className="text-xs text-[#8ca8a3]">
              <strong className="text-[#c8d6ff]">À vérifier :</strong> {draft.check}
            </span>
            <button
              type="button"
              disabled={published}
              onClick={() => shareCouncilBrief(quest.id, draft)}
              className="inline-flex items-center gap-1 rounded-full border border-[#b0edc4]/45 px-3 py-1 text-[11px] font-semibold text-[#b0edc4] transition enabled:hover:bg-[#b0edc4]/10 disabled:opacity-60"
            >
              {published && <Check className="h-3 w-3" />}
              {published ? "Ajouté au Conseil" : "Garder pour le Conseil"}
            </button>
          </div>
        </article>
      )}
    </section>
  );
}
