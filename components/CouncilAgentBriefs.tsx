"use client";

import { MessagesSquare } from "lucide-react";
import { useOdyssey } from "@/lib/odyssey-store";
import { QUEST_AGENTS } from "@/lib/quest-agents";

export function CouncilAgentBriefs({ questId }: { questId: string }) {
  const { currentUser, councilBriefs, removeCouncilBrief } = useOdyssey();
  const briefs = councilBriefs[questId] ?? [];
  if (briefs.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[#315158] bg-[#051d1a]/85 p-4 sm:p-5" aria-labelledby="council-briefs-title">
      <h3 id="council-briefs-title" className="flex items-center gap-2 font-display text-base font-semibold text-[#ecf7f1]">
        <MessagesSquare className="h-4 w-4 text-[#b0edc4]" aria-hidden="true" />
        Contributions des élèves
      </h3>
      <ul className="mt-3 grid gap-2 md:grid-cols-2">
        {briefs.map((brief) => {
          const agent = QUEST_AGENTS[brief.agentId];
          return (
            <li key={brief.id} className="min-w-0 rounded-xl border border-[#315158]/70 bg-[#011412]/75 p-3">
              <details>
                <summary className="cursor-pointer text-sm font-medium text-[#ecf7f1]">
                  <span className="font-semibold">{brief.authorName}</span>
                  <span className="ml-2" style={{ color: agent.accent }}>{agent.name}</span>
                  {brief.mode === "demo" && <span className="ml-2 text-xs text-[#8ca8a3]">Piste de démo</span>}
                  <span className="mt-1 block break-words text-xs font-normal text-[#8ca8a3]">{brief.question}</span>
                </summary>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#ecf7f1]">{brief.analysis}</p>
                <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#c8d6ff]"><strong>À vérifier</strong> · {brief.check}</p>
                {brief.authorId === currentUser.id && (
                  <button type="button" onClick={() => removeCouncilBrief(questId, brief.id)}
                    className="mt-3 text-xs text-[#b0edc4] underline underline-offset-4">Retirer ma contribution</button>
                )}
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
