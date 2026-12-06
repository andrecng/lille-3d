"use client";

import Link from "next/link";
import { MessageCircle, Repeat2 } from "lucide-react";
import { STUDENT_PROFILES } from "@/data/quests";
import { studentExchanges } from "@/lib/council-discussion";
import { useOdyssey } from "@/lib/odyssey-store";

const card = "rounded-xl border border-[#315158]/70 bg-[#011412]/55 p-3";

export function StudentExchanges({ slug, name }: { slug: string; name: string }) {
  const { councilArchives } = useOdyssey();
  const { best, changes, partners } = studentExchanges(councilArchives, slug);
  const displayName = (id: string) => STUDENT_PROFILES[id]?.name ?? id;

  return (
    <section aria-labelledby="student-exchanges" className="board-card rounded-3xl p-5 sm:p-6">
      <h2 id="student-exchanges" className="flex items-center gap-2 font-display text-3xl font-bold text-[#b0edc4]">
        <MessageCircle size={23} aria-hidden="true" /> Ses échanges
      </h2>
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(220px,1fr)]">
        <div className="space-y-5">
          <div>
            <h3 className="mb-2 font-display text-xl font-bold">Ses arguments les plus appréciés</h3>
            {best.length ? (
              <ol className="grid gap-2">
                {best.map((message) => (
                  <li key={message.id} className={`${card} flex items-start justify-between gap-3 text-lg leading-snug`}>
                    <blockquote>« {message.text} »</blockquote>
                    <span className="shrink-0 text-[#b0edc4]">💡 {message.reactions.idea?.length}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="text-lg text-[#adc5bf]">Les arguments appréciés au Conseil apparaîtront ici.</p>}
          </div>
          <div>
            <h3 className="mb-2 font-display text-xl font-bold">Quand {name} a changé d’avis</h3>
            {changes.length ? (
              <ul className="grid gap-2">
                {changes.map(({ argument, answer }) => (
                  <li key={argument.id} className={card}>
                    <p className="mb-1 flex items-center gap-1.5 text-[#b0edc4]"><Repeat2 size={16} aria-hidden="true" /> Après un argument de {displayName(argument.student)}</p>
                    <blockquote className="text-lg leading-snug">« {answer?.text ?? argument.text} »</blockquote>
                  </li>
                ))}
              </ul>
            ) : <p className="text-lg text-[#adc5bf]">Aucun changement d’avis exprimé pour l’instant.</p>}
          </div>
        </div>
        <div>
          <h3 className="mb-2 font-display text-xl font-bold">Avec qui {name} a le plus échangé</h3>
          {partners.length ? (
            <ul className="grid gap-2">
              {partners.map(([id, count]) => (
                <li key={id} className={`${card} flex flex-wrap items-center justify-between gap-x-3 text-lg`}>
                  <Link href={`/profil/${encodeURIComponent(id)}`} className="font-semibold text-[#b0edc4] hover:underline">{displayName(id)}</Link>
                  <span className="text-[#adc5bf]">{count} échange{count > 1 ? "s" : ""}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-lg text-[#adc5bf]">Aucune réponse échangée pour l’instant.</p>}
        </div>
      </div>
    </section>
  );
}
