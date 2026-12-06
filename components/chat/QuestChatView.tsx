"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, MapPin, RotateCcw, X } from "lucide-react";
import type {
  QuestChatResponse,
  QuestProposal,
} from "@/app/api/quest-chat/route";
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
import { useOdyssey } from "@/lib/odyssey-store";
import type { AgentName, Quest } from "@/lib/types";

interface ChatMsg {
  id: string;
  role: "user" | "agent";
  agentRole?: AgentName;
  content: string;
  proposals?: QuestProposal[];
  suggestions?: string[];
  live?: boolean;
}

const STARTER_SHORTCUTS = [
  "Quels types de quêtes proposer ?",
  "Quêtes locales à Lille",
  "Écologie & alimentation",
  "Créer une quête vélo sur mesure",
];

function getAgentDisplayName(role?: AgentName) {
  if (!role) return "Toi";
  const found = AI_AGENTS.find((a) => a.role === role);
  return found ? `${found.name} · ${found.role}` : role;
}

export function getProposalKey(proposal: QuestProposal): string {
  return proposal.existingQuestId || `${proposal.scale}:${proposal.title}`;
}

interface QuestChatViewProps {
  variant?: "page" | "panel";
  onClose?: () => void;
  onLocateProposal?: (proposal: QuestProposal) => void;
  activeLocatedKey?: string | null;
}

export function QuestChatView({
  variant = "page",
  onClose,
  onLocateProposal,
  activeLocatedKey = null,
}: QuestChatViewProps = {}) {
  const router = useRouter();
  const { quests, currentUser, createQuest } = useOdyssey();

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [follow, setFollow] = useState(0);
  const sending = useRef(false);

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending.current) return;

    sending.current = true;
    setBusy(true);
    setError(null);
    setInput("");

    const userMsg: ChatMsg = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      content,
      live: true,
    };

    const nextHistory = [...messages, userMsg].slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setFollow((n) => n + 1);

    try {
      const res = await fetch("/api/quest-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          history: nextHistory,
          userRole: currentUser.roleLabel,
        }),
      });

      const json = (await res.json()) as {
        data?: QuestChatResponse;
        error?: string;
      };

      if (!res.ok || !json.data) {
        throw new Error(json.error || "Impossible de joindre l'équipe IA");
      }

      const agentMsg: ChatMsg = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "agent",
        agentRole: json.data.agent,
        content: json.data.reply,
        proposals: json.data.proposals,
        suggestions: json.data.suggestions,
        live: true,
      };

      setMessages((prev) => [...prev, agentMsg]);
      setFollow((n) => n + 1);

      if (onLocateProposal && json.data.proposals?.length) {
        onLocateProposal(json.data.proposals[0]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "La réponse n'a pas pu arriver. Réessaie."
      );
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }

  function handleLaunchCustomProposal(proposal: QuestProposal) {
    if (proposal.existingQuestId) {
      const exists = quests.some((q) => q.id === proposal.existingQuestId);
      if (exists) {
        router.push(`/quete/${proposal.existingQuestId}`);
        return;
      }
    }

    const isMoonProposal =
      proposal.scale === "ESPACE" &&
      /lune|lunaire|shackleton|tycho/i.test(
        `${proposal.locationLabel} ${proposal.title}`
      );

    const partnerAccountType =
      currentUser.canCreateQuests && currentUser.accountType !== "eleve"
        ? currentUser.accountType
        : undefined;
    const isPartner = Boolean(partnerAccountType);
    const newId = `quete-ia-${Date.now().toString(36)}`;
    const newQuest: Quest = {
      id: newId,
      title: proposal.title,
      scale: proposal.scale,
      locationLabel: proposal.locationLabel,
      planet:
        proposal.scale === "ESPACE"
          ? isMoonProposal
            ? "moon"
            : "mars"
          : "earth",
      coordinates: proposal.coordinates ?? { lat: 50.6338, lng: 3.0215 },
      sponsor: isPartner ? currentUser.organization : proposal.sponsor,
      sponsorType: partnerAccountType,
      createdByUserId: isPartner ? currentUser.id : undefined,
      isUserCreated: true,
      isFictionalDemo: !isPartner,
      team: ["Maëlle", "Léo", "Samira", "Noah"],
      teamName: "Équipe Éclaireurs",
      progress: 12,
      context: proposal.context,
      pastDecisions: [
        {
          id: `dec-init-${Date.now()}`,
          promo: "Promo 2025",
          question: proposal.councilQuestion,
          chosenTitle: "Cahier des charges co-ouvert avec l'IA",
          teamName: "Équipe Éclaireurs",
          summary:
            "Piste initialisée depuis la discussion avec les agents Odyssée, prête pour le débat au Conseil.",
          date: "Transmis",
        },
      ],
      baselineMetrics: {
        qualiteVie: 54,
        environnement: 52,
        budget: 58,
        inegalites: 49,
      },
    };

    createQuest(newQuest);
    router.push(`/quete/${newId}`);
  }

  return (
    <div
      className={`${styles.root} ${styles.room} ${styles.chat} ${
        variant === "panel" ? styles.panel : ""
      }`}
    >
      {variant === "panel" ? (
        <header className={styles.roomHeader}>
          <div className="inline-flex items-center gap-2">
            <BrandLogo variant="menthe" size="sm" showWordmark={false} />
            <span className="font-display text-sm font-semibold tracking-tight text-[#ecf7f1]">
              Odyssée
            </span>
            <span className={styles.headerDivider} aria-hidden="true">
              /
            </span>
            <span className={styles.headerTag}>IA</span>
          </div>

          <div className={styles.headerActions}>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                title="Nouvelle discussion"
                aria-label="Nouvelle discussion"
                className={styles.iconBtn}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Réduire le chat IA"
                className={styles.iconBtn}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>
      ) : (
        <header className={styles.roomHeader}>
          <Link href="/" className={styles.backLink}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Carte</span>
          </Link>

          <div className={styles.headerCenter}>
            <Link href="/" className="inline-flex items-center transition-opacity hover:opacity-90">
              <BrandLogo variant="menthe" size="sm" showWordmark />
            </Link>
            <span className={styles.headerDivider} aria-hidden="true">
              /
            </span>
            <span className={styles.headerTag}>IA</span>
          </div>

          {messages.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className={styles.ghostAction}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nouveau</span>
            </button>
          ) : (
            <span />
          )}
        </header>
      )}

      <Transcript
        follow={follow}
        empty={
          !busy &&
          messages.length === 0 && (
            <div className={styles.empty}>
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

              <h1>Quelle quête explorer ?</h1>
              <p>
                Pose une question ou décris une idée — nos agents te guident.
              </p>

              <div
                className={styles.shortcuts}
                role="group"
                aria-label="Demandes rapides"
              >
                {STARTER_SHORTCUTS.map((prompt) => (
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
              L&apos;équipe IA prépare des propositions…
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

          const attachments = isAgent ? (
            <>
              {Boolean(message.proposals?.length) && (
                <div
                  className={styles.questList}
                  role="group"
                  aria-label="Quêtes proposées"
                >
                  {message.proposals!.map((proposal, pIdx) => {
                    const meta = SCALE_META[proposal.scale];
                    const existingMatch = proposal.existingQuestId
                      ? quests.find((q) => q.id === proposal.existingQuestId)
                      : undefined;
                    const pitch = proposal.councilQuestion
                      ? `« ${proposal.councilQuestion} »`
                      : proposal.context;
                    const proposalKey = getProposalKey(proposal);
                    const isLocated = activeLocatedKey === proposalKey;

                    if (onLocateProposal) {
                      return (
                        <div
                          key={`${proposal.title}-${pIdx}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => onLocateProposal(proposal)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onLocateProposal(proposal);
                            }
                          }}
                          className={`${styles.questRow} ${
                            isLocated ? styles.questRowActive : ""
                          }`}
                          style={{ cursor: "pointer" }}
                        >
                          <div className={styles.questRowTop}>
                            <span className={styles.questMeta}>
                              <span className={styles.questScale}>
                                {meta.label}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className={styles.questPlace}>
                                {proposal.locationLabel}
                              </span>
                            </span>

                            <div className={styles.questRowActions}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onLocateProposal(proposal);
                                }}
                                className={`${styles.questLocateBtn} ${
                                  isLocated ? styles.questLocateBtnActive : ""
                                }`}
                              >
                                <MapPin
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                <span>
                                  {isLocated ? "Sur la carte" : "Carte"}
                                </span>
                              </button>

                              {existingMatch ? (
                                <Link
                                  href={`/quete/${existingMatch.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className={styles.questAction}
                                >
                                  <span>Ouvrir</span>
                                  <ArrowRight
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleLaunchCustomProposal(proposal);
                                  }}
                                  className={styles.questAction}
                                >
                                  <span>Créer</span>
                                  <ArrowRight
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                              )}
                            </div>
                          </div>
                          <h3 className={styles.questTitle}>{proposal.title}</h3>
                          <p className={styles.questPitch}>{pitch}</p>
                        </div>
                      );
                    }

                    const inner = (
                      <>
                        <div className={styles.questRowTop}>
                          <span className={styles.questMeta}>
                            <span className={styles.questScale}>
                              {meta.label}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={styles.questPlace}>
                              {proposal.locationLabel}
                            </span>
                          </span>
                          <span className={styles.questAction}>
                            {existingMatch ? "Ouvrir" : "Créer & lancer"}
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </span>
                        </div>
                        <h3 className={styles.questTitle}>{proposal.title}</h3>
                        <p className={styles.questPitch}>{pitch}</p>
                      </>
                    );

                    return existingMatch ? (
                      <Link
                        key={`${proposal.title}-${pIdx}`}
                        href={`/quete/${existingMatch.id}`}
                        className={styles.questRow}
                      >
                        {inner}
                      </Link>
                    ) : (
                      <button
                        key={`${proposal.title}-${pIdx}`}
                        type="button"
                        onClick={() => handleLaunchCustomProposal(proposal)}
                        className={styles.questRow}
                      >
                        {inner}
                      </button>
                    );
                  })}
                </div>
              )}

              {isLastAgent && Boolean(message.suggestions?.length) && (
                <div
                  className={styles.replies}
                  role="group"
                  aria-label="Suites proposées"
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
          label="Message aux agents Odyssée"
          placeholder={
            currentUser.canCreateQuests
              ? `Décris une quête à déposer pour ${currentUser.organization}…`
              : "Décris ton idée ou demande une quête…"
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
