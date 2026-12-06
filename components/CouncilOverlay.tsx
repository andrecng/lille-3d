"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowRight, Bot, Reply, Send } from "lucide-react";
import { CouncilAgentBriefs } from "@/components/CouncilAgentBriefs";
import {
  COUNCIL_REACTIONS,
  DEULE_DISCUSSION,
  DEULE_QUEST_ID,
  councilStudentId,
  summarizeCouncil,
  type CouncilMessage,
  type CouncilReaction,
} from "@/lib/council-discussion";
import type { DecisionData, DecisionOption, HumanRole, Quest } from "@/lib/types";

interface CouncilOverlayProps {
  quest: Quest;
  decision: DecisionData;
  roles: HumanRole[];
  open: boolean;
  onBack: () => void;
  onComplete: (choice: DecisionOption, messages: CouncilMessage[]) => void;
}

const fieldClass = "rounded-xl border border-[#315158] bg-[#011412] px-3 py-2 text-base text-[#ecf7f1] focus-visible:outline-2 focus-visible:outline-[#b0edc4]";
const reactionEntries = Object.entries(COUNCIL_REACTIONS) as [CouncilReaction, (typeof COUNCIL_REACTIONS)[CouncilReaction]][];

export function CouncilOverlay({ quest, decision, roles, open, onBack, onComplete }: CouncilOverlayProps) {
  const script = quest.id === DEULE_QUEST_ID ? DEULE_DISCUSSION : [];
  const [nextIndex, setNextIndex] = useState(0);
  const [messages, setMessages] = useState<CouncilMessage[]>([]);
  const [author, setAuthor] = useState(() => councilStudentId(roles[0].studentName));
  const [citation, setCitation] = useState("");
  const [replyTo, setReplyTo] = useState<string>();
  const [draft, setDraft] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const next = script[nextIndex];

  const people = new Map(roles.map((role) => [councilStudentId(role.studentName), role]));
  const byId = new Map(messages.map((message) => [message.id, message]));
  const synthesis = next ? null : summarizeCouncil(quest.id, decision, messages);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open || !next) return;
    const reveal = window.setTimeout(() => {
      setMessages((current) => [...current, next]);
      setNextIndex((index) => index + 1);
    }, nextIndex === 0 ? 650 : 1500);
    return () => window.clearTimeout(reveal);
  }, [open, next, nextIndex]);

  useEffect(() => {
    if (!open || !stickToBottom.current) return;
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [messages.length, open]);

  function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !people.has(author)) return;
    const id = crypto.randomUUID();
    stickToBottom.current = true;
    setMessages((current) => [...current, {
      id, student: author, text, option: citation || undefined, replyTo, reactions: {},
    }]);
    setDraft("");
    setReplyTo(undefined);
    setCitation("");
  }

  function react(messageId: string, reaction: CouncilReaction) {
    setMessages((current) => current.map((message) => {
      if (message.id !== messageId) return message;
      const authors = message.reactions[reaction] ?? [];
      return {
        ...message,
        reactions: {
          ...message.reactions,
          [reaction]: authors.includes(author) ? authors.filter((id) => id !== author) : [...authors, author],
        },
      };
    }));
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="council-title"
      onCancel={(event) => { event.preventDefault(); onBack(); }}
      className="ody-aurora-ambient fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto overscroll-contain text-[#ecf7f1] backdrop:bg-[#011412]/85"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-7 sm:py-6">
        <header className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-widest text-[#b0edc4]">
              <AlertTriangle size={17} aria-hidden="true" /> Le Conseil · Décision requise
            </p>
            <button type="button" onClick={onBack} className="rounded-full border border-[#315158] px-4 py-2 text-base transition hover:border-[#b0edc4]">
              Retour à la quête
            </button>
          </div>
          <h1 id="council-title" className="mt-2 font-display text-3xl font-bold leading-tight sm:text-5xl">
            {decision.question}
          </h1>
        </header>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(285px,1fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-3">
            <section aria-label="Pistes à discuter" className="space-y-2">
              {decision.options.map((option) => (
                <article key={option.id} className="board-card rounded-2xl p-4">
                  <h2 className="flex items-start gap-2.5 font-display text-lg font-bold">
                    <span className="min-w-7 shrink-0 rounded-lg bg-[#b0edc4] px-1 text-center font-mono text-[#011412]">{option.id}</span>
                    {option.title}
                  </h2>
                  <p className="mt-2 text-lg leading-snug text-[#c3d9d3]">{option.description}</p>
                </article>
              ))}
            </section>
            <CouncilAgentBriefs questId={quest.id} />
          </div>

          <section aria-label="Discussion du Conseil" className="board-card min-w-0 rounded-3xl p-3 sm:p-4">
            <div
              ref={threadRef}
              onScroll={(event) => {
                const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
                stickToBottom.current = scrollHeight - scrollTop - clientHeight < 45;
              }}
              className="max-h-[365px] min-h-32 overflow-y-auto overscroll-contain pr-2"
            >
              <ol className="grid gap-2.5" aria-label="Messages du Conseil">
                {messages.map((message) => {
                  const person = people.get(message.student);
                  const name = person?.studentName ?? message.student;
                  const parent = message.replyTo ? byId.get(message.replyTo) : undefined;
                  const parentName = parent ? people.get(parent.student)?.studentName ?? parent.student : undefined;
                  return (
                    <li key={message.id} className={`rounded-xl border border-[#315158]/70 bg-[#ecf7f1]/[0.045] p-3 ${parent ? "ml-4 border-l-2 border-l-[#78e4e0]/50" : ""}`}>
                      <div className="flex items-start gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full border border-current bg-[#011412] font-semibold" style={{ color: person?.accentHex }} aria-hidden="true">{name[0]?.toUpperCase()}</span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-lg">{name}</strong>
                            {person && <span className="rounded-md bg-white/7 px-1.5 py-0.5 text-sm" style={{ color: person.accentHex }}>{person.name}</span>}
                            {message.option && <span className="rounded-md bg-[#b0edc4]/10 px-1.5 py-0.5 text-sm text-[#b0edc4]">Option {message.option}</span>}
                          </div>
                          {parentName && <p className="mt-0.5 text-sm text-[#adc5bf]">↳ En réponse à {parentName}</p>}
                          <p className="my-1.5 text-lg leading-snug wrap-break-word whitespace-pre-wrap">{message.text}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {reactionEntries.map(([reaction, meta]) => {
                              const authors = message.reactions[reaction] ?? [];
                              return <button key={reaction} type="button" onClick={() => react(message.id, reaction)} title={meta.label} aria-label={`${meta.label} (${authors.length})`} aria-pressed={authors.includes(author)} className="rounded-md border border-[#315158] px-2 py-0.5 text-sm hover:border-[#b0edc4] aria-pressed:border-[#b0edc4] aria-pressed:bg-[#b0edc4]/15">{meta.icon} {authors.length}</button>;
                            })}
                            <button type="button" className="inline-flex items-center gap-1 rounded-md px-2 text-sm font-semibold text-[#b0edc4] hover:bg-[#b0edc4]/10" onClick={() => { setReplyTo(message.id); inputRef.current?.focus(); }}>
                              <Reply size={14} aria-hidden="true" /> Répondre
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {next && <p role="status" className="mt-2 px-2 text-base italic text-[#adc5bf]">{people.get(next.student)?.studentName ?? next.student} écrit…</p>}
              {!next && !messages.length && <p className="px-2 pt-2 text-lg text-[#adc5bf]">Partagez un argument et citez une piste pour commencer le Conseil.</p>}
            </div>

            <form onSubmit={submitMessage} className="mt-3 grid gap-2 border-t border-[#315158]/70 pt-3">
              {replyTo && <p className="text-base text-[#adc5bf]">En réponse à {people.get(byId.get(replyTo)?.student ?? "")?.studentName ?? "ce message"} <button type="button" onClick={() => setReplyTo(undefined)} className="ml-1 text-[#b0edc4] underline">Annuler</button></p>}
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex flex-wrap items-center gap-2 text-base">Rôle
                  <select value={author} onChange={(event) => setAuthor(event.target.value)} className={fieldClass}>
                    {[...people].map(([id, person]) => <option key={id} value={id}>{person.studentName} · {person.name}</option>)}
                  </select>
                </label>
                <label className="inline-flex items-center gap-2 text-base">Option citée
                  <select value={citation} onChange={(event) => setCitation(event.target.value)} className={fieldClass}>
                    <option value="">Aucune</option>
                    {decision.options.map(({ id }) => <option key={id} value={id}>{id}</option>)}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <textarea ref={inputRef} aria-label="Ajouter un message" placeholder="Ajouter un message" value={draft} maxLength={360} rows={2} onChange={(event) => setDraft(event.target.value)} className={`${fieldClass} min-w-[180px] flex-1 text-lg`} />
                <button type="submit" disabled={!draft.trim()} className="inline-flex items-center gap-2 rounded-xl bg-[#b0edc4]/12 px-3 py-2 text-base font-semibold text-[#b0edc4] hover:bg-[#b0edc4]/20 disabled:opacity-40"><Send size={16} aria-hidden="true" /> Ajouter</button>
              </div>
            </form>

            {synthesis && (
              <section aria-label="Synthèse du Conseil" className="board-card-cyan mt-3 rounded-2xl p-4">
                <div className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-[#b0edc4]">
                  <Bot size={19} aria-hidden="true" /> Agent Synthèse
                </div>
                <ul className="mt-2 grid gap-1 text-lg leading-snug">
                  {synthesis.lines.map((line) => <li key={line}>{line}</li>)}
                </ul>
                <button type="button" onClick={() => onComplete(synthesis.choice, messages)} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#b0edc4] px-4 py-2.5 text-lg font-bold text-[#011412] hover:bg-[#ccf9dc]">
                  On s’engage sur cette voie <ArrowRight size={19} aria-hidden="true" />
                </button>
              </section>
            )}
          </section>
        </div>
      </div>
    </dialog>
  );
}
