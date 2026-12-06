"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, MessageCircle, Radio, X } from "lucide-react";
import publications from "@/data/quest-feed.json";
import { COUNCIL_REACTIONS, DEULE_QUEST_ID, type CouncilReaction } from "@/lib/council-discussion";
import { useOdyssey } from "@/lib/odyssey-store";

interface FeedPost {
  id: string;
  type: string;
  className: string;
  school: string;
  questId: string;
  time: string;
  text: string;
  reactions: Record<CouncilReaction, number>;
  replies: number;
  speaker?: string;
  sponsor?: string;
  title?: string;
}

const types: Record<string, string> = {
  completed: "A terminé une quête",
  help: "Cherche de l’aide",
  changed: "A changé d’avis",
  proposed: "Nouvelle quête proposée par",
};

const reactions = Object.keys(COUNCIL_REACTIONS) as CouncilReaction[];

export function QuestFeed() {
  const { quests, councilArchives } = useOdyssey();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string>();
  const [active, setActive] = useState<Record<string, CouncilReaction[]>>({});
  const deule = quests.find(({ id }) => id === DEULE_QUEST_ID);
  const decision = deule?.pastDecisions.find(({ id }) => id === councilArchives[DEULE_QUEST_ID]?.decisionId);
  const ownPost: FeedPost | undefined = decision && {
    id: decision.id,
    type: "completed",
    className: decision.teamName,
    school: "Collège des Quais-Vivants",
    questId: DEULE_QUEST_ID,
    time: "Cette séance",
    title: decision.chosenTitle,
    text: decision.summary,
    reactions: { idea: 0, unsure: 0, changed: 0 },
    replies: 0,
  };
  const posts: FeedPost[] = ownPost ? [ownPost, ...publications] : publications;
  const fresh = ownPost && seen !== ownPost.id;

  function openFeed() {
    dialogRef.current?.showModal();
    setOpen(true);
    setSeen(ownPost?.id);
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-controls={titleId + "-panel"} aria-expanded={open} onClick={openFeed} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#b0edc4]/35 bg-[#b0edc4]/8 px-3 py-1.5 text-sm font-semibold text-[#b0edc4] hover:bg-[#b0edc4]/18">
        <Radio size={16} aria-hidden="true" /> Le Fil
        {fresh && <span className="size-2 rounded-full bg-[#b0edc4] shadow-[0_0_10px_#b0edc4]" aria-label="Nouvelle publication" />}
      </button>
      <dialog ref={dialogRef} id={titleId + "-panel"} aria-labelledby={titleId} onClose={() => setOpen(false)} className="board-card fixed top-3 right-3 bottom-3 left-auto m-0 h-[calc(100dvh-1.5rem)] max-h-none w-[min(34rem,calc(100%-1.5rem))] max-w-none overflow-hidden rounded-3xl text-[#ecf7f1] backdrop:bg-[#011412]/60 backdrop:backdrop-blur-sm">
        <div className="flex h-full flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-[#315158] p-5">
            <div>
              <h2 id={titleId} className="font-display text-4xl font-bold">Le Fil</h2>
              <p className="mt-1 text-lg text-[#adc5bf]">Les quêtes des classes de la métropole</p>
            </div>
            <button type="button" aria-label="Fermer le Fil" onClick={() => dialogRef.current?.close()} className="rounded-full border border-[#315158] p-2 hover:border-[#b0edc4]"><X size={20} aria-hidden="true" /></button>
          </header>
          <ol className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
            {posts.map((post) => {
              const quest = quests.find(({ id }) => id === post.questId);
              if (!quest) return null;
              const selected = active[post.id] ?? [];
              return (
                <li key={post.id} className={post === ownPost ? "ody-feed-entry rounded-2xl border border-[#b0edc4]/65 bg-[#b0edc4]/8 p-4" : "rounded-2xl border border-[#315158] bg-[#011412]/60 p-4"}>
                  <div className="flex items-start justify-between gap-2">
                    <div><p className="font-semibold">{post.className}</p><p className="text-base text-[#adc5bf]">{post.school}</p></div>
                    <p className="shrink-0 text-sm text-[#adc5bf]">{post.time}</p>
                  </div>
                  <p className="mt-2 text-base text-[#b0edc4]">{types[post.type]}{post.sponsor && ` ${post.sponsor}`}</p>
                  <h3 className="mt-1 font-display text-2xl leading-tight font-bold">{quest.title}</h3>
                  {post.title && <p className="mt-1 text-lg font-semibold">{post.title}</p>}
                  <p className="mt-2 text-lg leading-snug">{post.speaker ? `« ${post.text} » — ${post.speaker}` : post.text}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {reactions.map((reaction) => {
                      const pressed = selected.includes(reaction);
                      const count = post.reactions[reaction] + Number(pressed);
                      const meta = COUNCIL_REACTIONS[reaction];
                      return <button type="button" key={reaction} title={meta.label} aria-label={`${meta.label} (${count})`} aria-pressed={pressed} onClick={() => setActive((current) => ({...current, [post.id]: pressed ? selected.filter((item) => item !== reaction) : [...selected, reaction]}))} className="rounded-md border border-[#315158] px-2 py-1 text-base hover:border-[#b0edc4] aria-pressed:border-[#b0edc4]">{meta.icon} {count}</button>;
                    })}
                    <span className="inline-flex items-center gap-1 text-base text-[#adc5bf]"><MessageCircle size={16} aria-hidden="true" /> {post.replies} réponse{post.replies > 1 ? "s" : ""}</span>
                  </div>
                  <Link onClick={() => dialogRef.current?.close()} href={`/?quete=${encodeURIComponent(quest.id)}`} aria-label={`Voir dans Lille · ${quest.title}`} className="mt-3 inline-flex items-center gap-1 rounded-lg border border-[#b0edc4]/35 px-3 py-1.5 text-base font-semibold text-[#b0edc4] hover:border-[#b0edc4]">
                    Voir dans Lille <ArrowUpRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </dialog>
    </>
  );
}
