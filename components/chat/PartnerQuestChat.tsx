"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type {
  PartnerQuestChatResponse,
  PartnerQuestDraft,
} from "@/app/api/partner-quest-chat/route";
import { BrandLogo } from "@/components/BrandLogo";
import { OdysseyAscii } from "@/components/ascii/OdysseyAscii";
import {
  Composer,
  Message,
  RichText,
  Thinking,
  Transcript,
  conversationStyles as styles,
} from "@/components/chat/ConversationPrimitives";
import { AI_AGENTS, SCALE_META } from "@/data/quests";
import type { AgentName, CreatorAccountType, UserSession } from "@/lib/types";

interface PartnerChatMsg {
  id: string;
  role: "user" | "agent";
  agentRole?: AgentName;
  content: string;
  draft?: PartnerQuestDraft | null;
  suggestions?: string[];
  live?: boolean;
}

interface PartnerQuestChatProps {
  partner: UserSession;
  onPublishDraft: (draft: PartnerQuestDraft) => void;
  onEditInForm: (draft: PartnerQuestDraft) => void;
}

const STARTERS_BY_TYPE: Record<CreatorAccountType, string[]> = {
  mairie: [
    "Créer un îlot de fraîcheur piéton Place Rihour sans bloquer les commerces",
    "Transformer une cour d'école bitumée à Fives en espace partagé",
    "Réaménager un quai de la Deûle pour les piétons et la biodiversité",
  ],
  association: [
    "Relier Wazemmes à la Citadelle par une trame verte citoyenne",
    "Créer une cantine solidaire anti-gaspillage dans le quartier",
    "Protéger les pollinisateurs dans les parcs de Lille avec les écoles",
  ],
  institution: [
    "Associer les lycéens au plan mobilités douces de la métropole",
    "Adapter un bourg des Hauts-de-France aux vagues de chaleur à +4 °C",
    "Partager un tiers-lieu éducatif entre collèges et habitants",
  ],
  entreprise: [
    "Remplacer les livraisons diesel des cantines de Lille par du vélo-cargo",
    "Ouvrir un atelier de reconditionnement informatique géré par les élèves",
    "Récupérer la chaleur fatale des serveurs d'EuraTechnologies pour une serre",
  ],
};

let partnerMsgSeq = 0;
function nextPartnerMsgId(prefix: string): string {
  partnerMsgSeq += 1;
  return `${prefix}-${partnerMsgSeq}`;
}

function getAgentDisplayName(role?: AgentName) {
  if (!role) return "Vous";
  const found = AI_AGENTS.find((a) => a.role === role);
  return found ? `${found.name} · ${found.role}` : role;
}

export function PartnerQuestChat({
  partner,
  onPublishDraft,
  onEditInForm,
}: PartnerQuestChatProps) {
  const [messages, setMessages] = useState<PartnerChatMsg[]>([]);
  const [currentDraft, setCurrentDraft] = useState<PartnerQuestDraft | null>(
    null
  );
  const [publishedTitle, setPublishedTitle] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [follow, setFollow] = useState(0);
  const sending = useRef(false);

  const accountType: CreatorAccountType =
    partner.accountType === "eleve" ? "association" : partner.accountType;
  const starters = STARTERS_BY_TYPE[accountType];

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending.current) return;

    sending.current = true;
    setBusy(true);
    setError(null);
    setPublishedTitle(null);
    setInput("");

    const userMsg: PartnerChatMsg = {
      id: nextPartnerMsgId("pu"),
      role: "user",
      content,
      live: true,
    };

    const nextHistory = [...messages, userMsg].slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setFollow((n) => n + 1);

    try {
      const res = await fetch("/api/partner-quest-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          history: nextHistory,
          partner: {
            displayName: partner.displayName,
            organization: partner.organization,
            accountType,
            roleLabel: partner.roleLabel,
          },
          currentDraft,
        }),
      });

      const json = (await res.json()) as {
        data?: PartnerQuestChatResponse;
        error?: string;
      };

      if (!res.ok || !json.data) {
        throw new Error(json.error || "Impossible de joindre l'équipe IA");
      }

      if (json.data.draft) {
        setCurrentDraft(json.data.draft);
      }

      const agentMsg: PartnerChatMsg = {
        id: nextPartnerMsgId("pa"),
        role: "agent",
        agentRole: json.data.agent,
        content: json.data.reply,
        draft: json.data.draft ?? null,
        suggestions: json.data.suggestions,
        live: true,
      };

      setMessages((prev) => [...prev, agentMsg]);
      setFollow((n) => n + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "La réponse n'a pas pu arriver. Réessayez."
      );
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }

  function handlePublish(draft: PartnerQuestDraft) {
    onPublishDraft(draft);
    setPublishedTitle(draft.title);
  }

  function handleReset() {
    setMessages([]);
    setCurrentDraft(null);
    setPublishedTitle(null);
    setError(null);
    setInput("");
  }

  return (
    <div
      className={`${styles.root} ${styles.room} ${styles.chat} ${styles.panel} h-[620px] overflow-hidden rounded-[22px] border border-[#ecf7f1]/10 bg-[#011412]/80`}
    >
      {/* Compact studio header */}
      <header className="relative z-10 flex items-center justify-between gap-2 border-b border-[#ecf7f1]/8 px-4 py-3">
        <div className="inline-flex min-w-0 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#b0edc4]" />
          <span className="truncate text-xs font-semibold text-[#ecf7f1]">
            Co-créer avec les agents IA
          </span>
          <span className="hidden rounded-full border border-[#b0edc4]/25 bg-[#b0edc4]/10 px-2 py-0.5 font-mono text-[10px] text-[#b0edc4] sm:inline-flex">
            Voix ou texte
          </span>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#ecf7f1]/10 bg-[#ecf7f1]/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#8ca8a3] transition hover:border-[#b0edc4]/40 hover:text-[#ecf7f1]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Recommencer</span>
          </button>
        )}
      </header>

      <Transcript
        follow={follow}
        empty={
          !busy &&
          messages.length === 0 && (
            <div className="mx-auto flex min-h-[410px] max-w-md flex-col items-center justify-center px-2 py-6 text-center">
              <div className={styles.emptyMark}>
                <OdysseyAscii
                  mode="field"
                  palette="aurora"
                  cellSize={[6, 9]}
                  speed={0.35}
                  className={styles.emptyAura}
                />
                <BrandLogo
                  variant="menthe"
                  size="md"
                  showWordmark={false}
                  className="relative z-10"
                />
              </div>

              <h2 className="font-display text-xl font-semibold tracking-tight text-[#ecf7f1]">
                Décrivez votre défi, l&apos;IA prépare la quête
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#8ca8a3]">
                Parlez librement de votre projet pour{" "}
                <span className="font-medium text-[#ecf7f1]">
                  {partner.organization}
                </span>
                . Les agents structurent le lieu, le contexte et le dilemme du
                Conseil en direct — sans formulaire à remplir.
              </p>

              <div
                className="mt-5 flex flex-wrap justify-center gap-2"
                role="group"
                aria-label="Idées de départ"
              >
                {starters.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className={styles.reply}
                    onClick={() => void send(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )
        }
        thinking={
          busy && (
            <Thinking>
              Les agents structurent votre quête territoriale…
            </Thinking>
          )
        }
      >
        {messages.map((message, index) => {
          const isAgent = message.role === "agent";
          const previous = messages[index - 1];
          const showAuthor =
            isAgent &&
            !(
              previous?.role === "agent" &&
              previous.agentRole === message.agentRole
            );
          const isLastAgent =
            isAgent && index === messages.length - 1 && !busy;

          const draft = message.draft;
          const isPublishedThisDraft =
            Boolean(draft) && publishedTitle === draft?.title;

          const attachments = isAgent ? (
            <>
              {draft && (
                <div className="mt-3.5 rounded-2xl border border-[#b0edc4]/28 bg-[#031a17]/95 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          SCALE_META[draft.scale].badgeClass
                        }`}
                      >
                        {SCALE_META[draft.scale].label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#8ca8a3]">
                        <MapPin className="h-3 w-3 text-[#78e4e0]" />
                        {draft.locationLabel}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                        draft.charterOk
                          ? "border-[#b0edc4]/35 bg-[#b0edc4]/12 text-[#b0edc4]"
                          : "border-amber-400/40 bg-amber-400/12 text-amber-200"
                      }`}
                    >
                      {draft.charterOk ? (
                        <>
                          <ShieldCheck className="h-3 w-3" />
                          Charte OK
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-3 w-3" />À recadrer
                        </>
                      )}
                    </span>
                  </div>

                  <h3 className="mt-2.5 font-display text-sm font-semibold leading-snug text-[#ecf7f1]">
                    {draft.title}
                  </h3>

                  <p className="mt-1.5 text-xs leading-relaxed text-[#c5dad4]">
                    {draft.context}
                  </p>

                  <div className="mt-2.5 rounded-xl border border-[#ecf7f1]/8 bg-[#011412]/70 px-3 py-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#78e4e0]">
                      Dilemme pour le Conseil des élèves
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-[#ecf7f1]">
                      « {draft.councilQuestion} »
                    </p>
                  </div>

                  {draft.charterNote && !draft.charterOk && (
                    <p className="mt-2 text-[11px] text-amber-200/90">
                      {draft.charterNote}
                    </p>
                  )}

                  <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    {isPublishedThisDraft ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#b0edc4]/45 bg-[#b0edc4]/18 px-3.5 py-1.5 text-xs font-semibold text-[#b0edc4]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Publiée sur la carte Odyssée
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!draft.charterOk}
                        onClick={() => handlePublish(draft)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#b0edc4] px-4 py-1.5 text-xs font-semibold text-[#011412] transition hover:bg-[#ccf9dc] disabled:opacity-45"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        Publier sur la carte
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditInForm(draft)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#ecf7f1]/15 bg-[#011412]/70 px-3.5 py-1.5 text-xs font-medium text-[#d6e7e1] transition hover:border-[#b0edc4]/45 hover:text-[#b0edc4]"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Ajuster dans le formulaire
                    </button>
                  </div>
                </div>
              )}

              {isLastAgent && Boolean(message.suggestions?.length) && (
                <div
                  className={styles.replies}
                  role="group"
                  aria-label="Affiner avec l'IA"
                >
                  <div className={styles.repliesList}>
                    {message.suggestions!.slice(0, 3).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className={styles.reply}
                        onClick={() => void send(suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null;

          return (
            <Message
              key={message.id}
              agentRole={message.agentRole}
              author={getAgentDisplayName(message.agentRole)}
              animate={message.live}
              showAuthor={showAuthor}
              after={attachments}
            >
              {isAgent ? (
                <RichText text={message.content} />
              ) : (
                <p className="whitespace-pre-wrap">{message.content}</p>
              )}
            </Message>
          );
        })}
      </Transcript>

      <div className={styles.dock}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <Composer
          label="Décrire ou affiner votre quête avec l'IA"
          placeholder={
            currentDraft
              ? "Affinez un détail (lieu, budget, dilemme)…"
              : "Racontez votre défi territorial ou dictez-le…"
          }
          value={input}
          onChange={setInput}
          onSend={(value) => void send(value)}
          busy={busy}
          enableVoice
        />
      </div>
    </div>
  );
}
