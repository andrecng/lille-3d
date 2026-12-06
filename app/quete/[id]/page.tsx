"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  Compass,
  History,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Users,
  User,
} from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { CouncilOverlay } from "@/components/CouncilOverlay";
import { QuestAgentPanel } from "@/components/QuestAgentPanel";
import { QuestLearning } from "@/components/QuestLearning";
import { OdysseyAscii } from "@/components/ascii/OdysseyAscii";
import type { AsciiMode, AsciiPalette } from "@/components/ascii/ascii-shaders";
import { AI_AGENTS, HUMAN_ROLES, SCALE_META, getDemoAgentResponse } from "@/data/quests";
import { DEULE_QUEST_ID, type CouncilMessage } from "@/lib/council-discussion";
import { useOdyssey } from "@/lib/odyssey-store";
import {
  AgentName,
  AgentsResponse,
  DecisionOption,
  HumanRoleId,
} from "@/lib/types";


type AgentStatus = "idle" | "working" | "waiting" | "done";

const AGENT_ASCII_CONFIG: Record<
  AgentName,
  { mode: AsciiMode; palette: AsciiPalette }
> = {
  Ingénieure: { mode: "ring", palette: "aurora" },
  Chercheur: { mode: "field", palette: "mint" },
  Designer: { mode: "organic", palette: "periwinkle" },
  Juriste: { mode: "progress", palette: "aurora" },
};

/** Le cap que l'équipe humaine fixe avant que l'IA ne fasse quoi que ce soit. */
const CAP_OPTIONS = [
  {
    id: "habitants",
    label: "Les habitants d'abord",
    detail: "Santé, accès, usages du quotidien",
  },
  {
    id: "vivant",
    label: "Le vivant d'abord",
    detail: "Biodiversité, eau, sols",
  },
  {
    id: "budget",
    label: "Faire simple et sobre",
    detail: "Budget serré, solutions réalistes",
  },
] as const;
type CapId = (typeof CAP_OPTIONS)[number]["id"];

/** Quel rôle humain commande puis valide chaque étape (null = le Conseil entier). */
const STEP_PILOTS: (HumanRoleId | null)[] = [
  "capitaine",
  "sceptique",
  "voix_habitants",
  null,
  "gardien_futur",
  "capitaine",
];

type StepReview = { kind: "valide" | "revu"; by: string; role: string; note?: string };

function QuestWorkspaceContent() {
  const params = useParams<{ id: string }>();
  const questId = params?.id || "deule-baignable";

  const {
    quests,
    currentUser,
    roleRotationOffset,
    recordDecision,
    rotateRoles,
  } = useOdyssey();

  const quest = useMemo(
    () => quests.find((q) => q.id === questId) ?? quests[quests.length - 1],
    [quests, questId]
  );

  const [cap, setCap] = useState<CapId | null>(null);
  const [customDirection, setCustomDirection] = useState("");
  const [stepOpinion, setStepOpinion] = useState("");
  const [agentPlan, setAgentPlan] = useState<AgentsResponse | null>(null);
  const [visibleStepsCount, setVisibleStepsCount] = useState<number>(0);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [reviews, setReviews] = useState<Record<string, StepReview>>({});
  const [reworked, setReworked] = useState<Record<string, number>>({});
  const [planMode, setPlanMode] = useState<string | null>(null);
  const [councilOpen, setCouncilOpen] = useState(false);
  const [decisionResolved, setDecisionResolved] = useState(false);
  const [resolvedChoice, setResolvedChoice] = useState<DecisionOption | null>(
    null
  );
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // Les 4 rôles humains, attribués aux élèves selon la rotation du jour
  const rotatedRoles = useMemo(() => {
    return HUMAN_ROLES.map((role, idx) => ({
      ...role,
      studentName:
        quest.team[(idx + roleRotationOffset) % quest.team.length] ??
        role.studentName,
    }));
  }, [quest.team, roleRotationOffset]);

  const pilotFor = useCallback(
    (idx: number) => {
      const roleId = STEP_PILOTS[idx % STEP_PILOTS.length];
      return roleId ? rotatedRoles.find((r) => r.id === roleId) ?? null : null;
    },
    [rotatedRoles]
  );

  const captain = rotatedRoles.find((r) => r.id === "capitaine")!;
  const capOption = CAP_OPTIONS.find((c) => c.id === cap) ?? null;

  const lastIdx = visibleStepsCount - 1;
  const lastStep = agentPlan?.steps[lastIdx];
  const awaitingCouncil = Boolean(
    lastStep?.decision_required && !decisionResolved
  );
  const awaitingValidation = Boolean(
    lastStep &&
      !lastStep.decision_required &&
      !executing &&
      reviews[lastStep.id]?.kind !== "valide"
  );
  const nextStep = agentPlan?.steps[visibleStepsCount];
  const waitingPilot = awaitingValidation ? pilotFor(lastIdx) : null;
  const planComplete = Boolean(
    agentPlan &&
      visibleStepsCount >= agentPlan.steps.length &&
      !awaitingValidation &&
      !awaitingCouncil &&
      !executing
  );

  // Le Conseil s'ouvre tout seul quand l'IA bute sur un choix qui n'est pas le sien
  useEffect(() => {
    if (!awaitingCouncil) return;
    const t = setTimeout(() => setCouncilOpen(true), 950);
    return () => clearTimeout(t);
  }, [awaitingCouncil]);

  const humanGreenLights =
    Object.values(reviews).filter((r) => r.kind === "valide").length +
    (decisionResolved ? 1 : 0);
  const aiTasks = visibleStepsCount;

  // Statut de chaque agent : il exécute, puis attend le feu vert humain
  const agentStatuses = useMemo<Record<AgentName, AgentStatus>>(() => {
    const map: Record<AgentName, AgentStatus> = {
      Ingénieure: "idle",
      Chercheur: "idle",
      Designer: "idle",
      Juriste: "idle",
    };
    if (loadingPlan && agentPlan === null) {
      map.Chercheur = "working";
      return map;
    }
    if (!agentPlan) return map;
    agentPlan.steps.slice(0, visibleStepsCount).forEach((s) => {
      map[s.agent] = "done";
    });
    if (executing && nextStep) map[nextStep.agent] = "working";
    else if (executing && lastStep) map[lastStep.agent] = "working";
    else if ((awaitingValidation || awaitingCouncil) && lastStep)
      map[lastStep.agent] = "waiting";
    return map;
  }, [
    agentPlan,
    loadingPlan,
    visibleStepsCount,
    executing,
    nextStep,
    lastStep,
    awaitingValidation,
    awaitingCouncil,
  ]);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const handleLaunchAgents = async () => {
    const trimmedDirection = customDirection.trim();
    if (!capOption && !trimmedDirection) return;
    setLoadingPlan(true);
    setAgentPlan(null);
    setVisibleStepsCount(0);
    setReviews({});
    setReworked({});
    setStepOpinion("");
    setDecisionResolved(false);
    setResolvedChoice(null);
    setCouncilOpen(false);

    // L'IA exécute le premier ordre, puis s'arrête et attend le feu vert
    const start = (plan: AgentsResponse, mode: string) => {
      setAgentPlan(plan);
      setPlanMode(mode);
      setExecuting(true);
      later(() => {
        setVisibleStepsCount(1);
        setExecuting(false);
      }, 900);
    };

    if (quest.id === DEULE_QUEST_ID) {
      start(getDemoAgentResponse(quest.id), "demo");
      setLoadingPlan(false);
      return;
    }

    const directionText = [
      capOption ? `${capOption.label} (${capOption.detail})` : "",
      trimmedDirection ? `Avis de l'équipe : ${trimmedDirection}` : "",
    ]
      .filter(Boolean)
      .join(" — ");

    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questId: quest.id,
          contexte: `${quest.context}\nDirection fixée : ${directionText}.`.slice(
            0,
            2000
          ),
          decisionsPrecedentes: quest.pastDecisions.map((d) => d.chosenTitle),
        }),
      });
      const json = (await res.json()) as {
        mode?: string;
        data?: AgentsResponse;
      };
      if (!res.ok || !json.data) throw new Error("Plan indisponible");
      start(json.data, json.mode ?? "demo");
    } catch {
      start(getDemoAgentResponse(quest.id, quest.title), "fallback_demo");
    } finally {
      setLoadingPlan(false);
    }
  };

  const advance = useCallback(() => {
    if (!agentPlan) return;
    if (visibleStepsCount >= agentPlan.steps.length) return;
    setExecuting(true);
    later(() => {
      setVisibleStepsCount((prev) => prev + 1);
      setExecuting(false);
    }, 900);
  }, [agentPlan, visibleStepsCount]);

  const handleValidate = useCallback(
    (note?: string) => {
      if (!lastStep || !awaitingValidation) return;
      const pilot = pilotFor(lastIdx);
      const cleanNote = note?.trim();
      setReviews((prev) => ({
        ...prev,
        [lastStep.id]: {
          kind: "valide",
          by: pilot?.studentName ?? "L'équipe",
          role: pilot?.name ?? "Équipe",
          note: cleanNote || undefined,
        },
      }));
      setStepOpinion("");
      advance();
    },
    [lastStep, awaitingValidation, pilotFor, lastIdx, advance]
  );

  const handleRework = () => {
    if (!lastStep || !awaitingValidation) return;
    const pilot = pilotFor(lastIdx);
    setReviews((prev) => ({
      ...prev,
      [lastStep.id]: {
        kind: "revu",
        by: pilot?.studentName ?? "L'équipe",
        role: pilot?.name ?? "Équipe",
      },
    }));
    setReworked((prev) => ({
      ...prev,
      [lastStep.id]: (prev[lastStep.id] ?? 1) + 1,
    }));
    setExecuting(true);
    later(() => setExecuting(false), 1100);
  };

  // Entrée = feu vert (pratique pendant la démo)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || councilOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      if (awaitingValidation) {
        e.preventDefault();
        handleValidate();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [awaitingValidation, councilOpen, handleValidate]);

  const handleCouncilComplete = (
    chosenOption: DecisionOption,
    messages: CouncilMessage[]
  ) => {
    setCouncilOpen(false);
    setDecisionResolved(true);
    setResolvedChoice(chosenOption);

    recordDecision(quest.id, {
      id: `dec-${Date.now()}`,
      promo: "Promo 2026",
      question: agentPlan?.decision.question ?? "Décision du Conseil",
      chosenTitle: chosenOption.title,
      teamName: quest.teamName,
      summary: chosenOption.consequences.recit,
      impact: {
        qualiteVie: chosenOption.consequences.qualiteVie,
        environnement: chosenOption.consequences.environnement,
        budget: chosenOption.consequences.budget,
        inegalites: chosenOption.consequences.inegalites,
      },
      date: "Aujourd'hui",
    }, messages);

    advance();
  };

  const scaleMeta = SCALE_META[quest.scale];
  const executingIdx = executing
    ? reviews[lastStep?.id ?? ""]?.kind === "revu" && !nextStepPending()
      ? lastIdx
      : visibleStepsCount
    : -1;

  function nextStepPending() {
    return lastStep ? reviews[lastStep.id]?.kind === "valide" || lastStep.decision_required : true;
  }

  const executingStep = agentPlan?.steps[executingIdx];
  const executingPilot = executingIdx >= 0 ? pilotFor(executingIdx) : null;

  return (
    <div className="expedition-grid flex min-h-screen flex-col bg-[#011412]">
      <TopBar backHref="/" backLabel="Retour à la carte" compact />

      {/* En-tête : la quête + le principe « vous pilotez, l'IA exécute » */}
      <section className="relative overflow-hidden border-b border-[#315158]/50 bg-[#051d1a]/82 px-5 py-3.5 backdrop-blur-md">
        <OdysseyAscii
          mode="field"
          palette="aurora"
          cellSize={[9, 13]}
          className="pointer-events-none absolute top-0 right-0 bottom-0 hidden w-[420px] opacity-35 mix-blend-screen [mask-image:linear-gradient(270deg,#000_18%,transparent_95%)] lg:block"
        />

        <div className="relative z-10 mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`rounded-full border px-3 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider ${scaleMeta.badgeClass}`}
              >
                Échelle · {scaleMeta.label}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#ecf7f1]/85">
                <MapPin className="h-3.5 w-3.5 text-[#78e4e0]" />
                {quest.locationLabel}
              </span>
              <span className="text-xs text-[#8ca8a3]">
                · {quest.teamName}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#ecf7f1] sm:text-4xl">
              {quest.title}
            </h1>
            <p className="flex flex-wrap items-center gap-2 pt-1 text-base">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5c96b] px-3 py-1 font-bold text-[#011412]">
                <Compass className="h-4 w-4" aria-hidden="true" />
                Vous pilotez
              </span>
              <span className="text-[#8ca8a3]">·</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#315158] px-3 py-1 text-sm text-[#8ca8a3]">
                <Bot className="h-4 w-4" aria-hidden="true" />
                L&apos;IA exécute
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Compteur de pilotage : qui décide, qui exécute */}
            <div className="flex items-stretch overflow-hidden rounded-xl border border-[#315158]/70 bg-[#011412]/80 font-mono">
              <div className="px-4 py-2 text-center">
                <div className="text-2xl font-bold text-[#f5c96b]">
                  {humanGreenLights}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#f5c96b]/80">
                  décisions humaines
                </div>
              </div>
              <div className="w-px bg-[#315158]/70" />
              <div className="px-4 py-2 text-center">
                <div className="text-2xl font-bold text-[#8ca8a3]">
                  {aiTasks}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#8ca8a3]/80">
                  tâches exécutées par l&apos;IA
                </div>
              </div>
            </div>

            {currentUser.accountType === "eleve" && (
              <a
                href="#equipe-personnelle"
                className="inline-flex items-center gap-2 rounded-xl border border-[#315158] px-4 py-3 text-sm font-semibold text-[#b0edc4] transition hover:border-[#b0edc4]"
              >
                <Bot className="h-4 w-4" aria-hidden="true" />
                Questions de l&apos;équipe
              </a>
            )}
            {agentPlan && (
              <button
                type="button"
                onClick={() => {
                  setAgentPlan(null);
                  setVisibleStepsCount(0);
                  setReviews({});
                  setReworked({});
                  setDecisionResolved(false);
                  setResolvedChoice(null);
                  setCap(null);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-[#315158] px-4 py-3 text-sm font-semibold text-[#8ca8a3] transition hover:border-[#f5c96b]/60 hover:text-[#f5c96b]"
              >
                <RotateCcw className="h-4 w-4" />
                Changer de cap
              </button>
            )}
          </div>
        </div>
      </section>

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-5 p-5 lg:grid-cols-12">
        {/* GAUCHE : le poste de pilotage humain */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border-2 border-[#f5c96b]/55 bg-[#f5c96b]/[0.06] p-4 shadow-[0_0_40px_rgba(245,201,107,0.08)]">
            <div className="mb-1 flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#f5c96b]">
                <Users className="h-4 w-4" />
                <span>Poste de pilotage</span>
              </div>
              <button
                type="button"
                onClick={rotateRoles}
                className="inline-flex items-center gap-1 rounded-full border border-[#f5c96b]/35 bg-[#f5c96b]/10 px-2.5 py-1 text-[11px] font-medium text-[#f5c96b] transition hover:bg-[#f5c96b]/20"
                title="Faire tourner les 4 rôles pour la séance suivante"
              >
                <RefreshCw className="h-3 w-3" />
                Tourner les rôles
              </button>
            </div>
            <p className="mb-4 text-sm leading-relaxed text-[#ecf7f1]/80">
              Les élèves donnent les ordres, contrôlent chaque livrable et
              tranchent. L&apos;IA n&apos;avance jamais sans leur feu vert.
            </p>

            {/* Le cap fixé par le capitaine */}
            <div className="mb-3 rounded-xl border border-[#f5c96b]/40 bg-[#011412]/80 p-3">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#f5c96b]/85">
                Cap de la quête
              </div>
              {capOption ? (
                <div className="mt-1">
                  <div className="text-base font-bold text-[#ecf7f1]">
                    {capOption.label}
                  </div>
                  <div className="text-xs text-[#8ca8a3]">
                    Fixé par {captain.studentName} · {captain.name}
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-sm text-[#8ca8a3]">
                  Pas encore fixé : {captain.studentName} doit donner le cap.
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {rotatedRoles.map((role) => {
                const onDuty =
                  (waitingPilot && waitingPilot.id === role.id) ||
                  awaitingCouncil ||
                  (!capOption && role.id === "capitaine");
                return (
                  <Link
                    key={role.id}
                    href={`/profil/${role.studentName
                      .toLowerCase()
                      .normalize("NFD")
                      .replace(/[̀-ͯ]/g, "")}`}
                    className={`group rounded-xl border p-3 transition ${
                      onDuty
                        ? "border-[#f5c96b] bg-[#f5c96b]/12 ring-2 ring-[#f5c96b]/25"
                        : "border-[#315158]/55 bg-[#011412]/75 hover:border-[#f5c96b]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="h-2 w-8 rounded-full"
                        style={{ backgroundColor: role.accentHex }}
                      />
                      <span className="font-mono text-xs font-semibold text-[#ecf7f1] group-hover:underline">
                        {role.studentName}
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-bold text-[#ecf7f1]">
                      {role.name}
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[#8ca8a3]">
                      {role.mission}
                    </p>
                    {onDuty && (
                      <div className="mt-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#f5c96b]">
                        ● À vous de jouer
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Journal des décisions humaines */}
          <div className="board-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#f5c96b]">
                <History className="h-4 w-4" />
                <span>Journal des décisions humaines</span>
              </div>
              <span className="font-mono text-xs text-[#8ca8a3]">
                {quest.pastDecisions.length} trace
                {quest.pastDecisions.length > 1 ? "s" : ""}
              </span>
            </div>

            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {quest.pastDecisions.map((dec) => (
                <div
                  key={dec.id}
                  className="rounded-xl border border-[#315158]/55 bg-[#011412]/75 p-3.5"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-[#7791c6]">
                    <span>
                      {dec.promo} · {dec.teamName}
                    </span>
                    <span>{dec.date}</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#ecf7f1]">
                    {dec.chosenTitle}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#8ca8a3]">
                    {dec.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTRE : le carnet de bord — ordres humains, exécution IA, feux verts */}
        <section className="space-y-4 lg:col-span-5">
          <div className="board-card flex flex-col rounded-2xl border-2 !border-[#f5c96b]/45 p-5 shadow-[0_0_40px_rgba(245,201,107,0.08)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#315158]/45 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#b0edc4]">
                <Compass className="h-4 w-4" />
                <span>Mission en cours</span>
              </div>
              {planMode === "live" && (
                <span className="rounded-full border border-[#315158]/60 bg-[#011412] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#8ca8a3]">
                  IA en direct
                </span>
              )}
            </div>

            {/* 1. Le briefing : simple et direct */}
            {!agentPlan && !loadingPlan && (
              <div className="ody-aurora-surface relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl p-6 sm:p-7">
                <OdysseyAscii
                  mode="organic"
                  palette="ink-on-mint"
                  cellSize={[9, 13]}
                  className="pointer-events-none absolute inset-0 opacity-14 mix-blend-multiply [mask-image:radial-gradient(ellipse_at_75%_35%,#000_18%,transparent_78%)]"
                />

                <div className="relative z-10 space-y-4">
                  <h2 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-[#011412] sm:text-3xl">
                    Que voulez-vous faire ?
                  </h2>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {CAP_OPTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCap(c.id)}
                        aria-pressed={cap === c.id}
                        className={`rounded-xl border-2 p-3 text-left transition ${
                          cap === c.id
                            ? "border-[#011412] bg-[#011412] text-[#ecf7f1]"
                            : "border-[#011412]/20 bg-[#ecf7f1]/70 text-[#011412] hover:border-[#011412]/60"
                        }`}
                      >
                        <div className="text-sm font-bold">{c.label}</div>
                        <div
                          className={`mt-0.5 text-xs ${
                            cap === c.id ? "text-[#ecf7f1]/75" : "text-[#011412]/70"
                          }`}
                        >
                          {c.detail}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div>
                    <label htmlFor="briefing-custom-direction" className="sr-only">
                      Ou écrivez votre avis / votre direction
                    </label>
                    <input
                      id="briefing-custom-direction"
                      type="text"
                      value={customDirection}
                      onChange={(e) => setCustomDirection(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (capOption || customDirection.trim())) {
                          e.preventDefault();
                          handleLaunchAgents();
                        }
                      }}
                      placeholder="Ou écrivez votre propre avis / direction pour l’IA…"
                      className="w-full rounded-xl border border-[#011412]/25 bg-[#ecf7f1]/85 px-4 py-2.5 text-sm text-[#011412] outline-none placeholder:text-[#011412]/55 focus:border-[#011412]"
                    />
                  </div>
                </div>

                <div className="relative z-10 mt-5 flex justify-end border-t border-[#011412]/15 pt-4">
                  <button
                    type="button"
                    onClick={handleLaunchAgents}
                    disabled={!capOption && !customDirection.trim()}
                    className="inline-flex items-center gap-2 rounded-full bg-[#011412] px-6 py-3 text-sm font-bold text-[#ecf7f1] shadow-[0_14px_30px_rgba(1,20,18,0.28)] transition hover:scale-[1.02] hover:bg-[#082622] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
                  >
                    <span>Lancer la mission</span>
                    <ArrowRight className="h-4 w-4 text-[#b0edc4]" />
                  </button>
                </div>
              </div>
            )}

            {loadingPlan && (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-[#8ca8a3]" />
                <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#8ca8a3]">
                  L&apos;IA reçoit l&apos;ordre de {captain.studentName}…
                </p>
              </div>
            )}

            {agentPlan && (
              <div className="relative space-y-4 pl-6">
                <div className="absolute top-3 bottom-3 left-2.5 w-0.5 bg-gradient-to-b from-[#f5c96b] via-[#f5c96b]/40 to-[#315158]" />

                {agentPlan.steps.slice(0, visibleStepsCount).map((step, idx) => {
                  const isBlocking = step.decision_required;
                  const pilot = pilotFor(idx);
                  const review = reviews[step.id];
                  const isLast = idx === lastIdx;
                  const waitingHere = isLast && awaitingValidation;
                  const reworkingHere =
                    isLast && executing && executingIdx === lastIdx;
                  const agentProfile = AI_AGENTS.find(
                    (a) => a.role === step.agent
                  );
                  const version = reworked[step.id];

                  return (
                    <motion.div
                      key={step.id}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45 }}
                      className={`relative rounded-2xl border p-4 ${
                        waitingHere || (isBlocking && !decisionResolved)
                          ? "border-[#f5c96b] bg-[#f5c96b]/[0.07] shadow-[0_0_30px_rgba(245,201,107,0.14)]"
                          : "border-[#315158]/60 bg-[#051d1a]/80"
                      }`}
                    >
                      <span
                        className={`absolute top-5 -left-[22px] flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#011412] ${
                          review?.kind === "valide" ||
                          (isBlocking && decisionResolved)
                            ? "bg-[#f5c96b]"
                            : waitingHere || (isBlocking && !decisionResolved)
                            ? "bg-[#f5c96b] animate-ping"
                            : "bg-[#315158]"
                        }`}
                      />

                      {/* L'ordre, donné par un humain */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs uppercase tracking-widest text-[#8ca8a3]">
                          Étape 0{idx + 1}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5c96b] px-2.5 py-0.5 text-[11px] font-bold text-[#011412]">
                          <Compass className="h-3 w-3" />
                          {isBlocking
                            ? "Question posée au Conseil"
                            : `Ordre de ${pilot?.studentName} · ${pilot?.name}`}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold text-[#ecf7f1]">
                        {step.title}
                      </h3>

                      {/* L'exécution, faite par l'IA (visuellement secondaire) */}
                      <div className="mt-2.5 rounded-xl border border-[#315158]/50 bg-[#011412]/60 px-3 py-2.5">
                        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#8ca8a3]">
                          <Bot className="h-3 w-3" />
                          {reworkingHere ? (
                            <span className="inline-flex items-center gap-1">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              {step.agent} refait sa copie…
                            </span>
                          ) : (
                            <span>
                              Exécuté par l&apos;IA ·{" "}
                              <span style={{ color: agentProfile?.accent }}>
                                {step.agent}
                              </span>
                              {version ? ` · version ${version}` : ""}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-[#ecf7f1]/70">
                          {step.summary}
                        </p>
                      </div>

                      {/* Le contrôle humain : question claire + choix + réponse libre */}
                      {waitingHere && (
                        <div className="mt-3 space-y-2.5 rounded-xl border border-[#b0edc4]/40 bg-[#011412]/90 p-3.5">
                          <div className="text-sm font-bold text-[#b0edc4]">
                            Que voulez-vous ?
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleValidate("Continuer sur cette piste")}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#b0edc4] px-3.5 py-2 text-xs font-bold text-[#011412] transition hover:bg-[#ccf9dc]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Continuer sur cette piste
                            </button>
                            <button
                              type="button"
                              onClick={() => handleValidate("Approfondir l'impact terrain")}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#b0edc4]/45 px-3.5 py-2 text-xs font-semibold text-[#ecf7f1] transition hover:bg-[#b0edc4]/10"
                            >
                              Approfondir l&apos;impact terrain
                            </button>
                            <button
                              type="button"
                              onClick={handleRework}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#315158] px-3.5 py-2 text-xs font-semibold text-[#adc5bf] transition hover:border-[#f5c96b]/60 hover:text-[#f5c96b]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Tester une autre piste
                            </button>
                          </div>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!stepOpinion.trim()) return;
                              handleValidate(stepOpinion);
                            }}
                            className="flex items-center gap-2 pt-1"
                          >
                            <input
                              type="text"
                              value={stepOpinion}
                              onChange={(e) => setStepOpinion(e.target.value)}
                              placeholder="Ou donner notre avis / consigne…"
                              className="min-w-0 flex-1 rounded-lg border border-[#315158] bg-[#051d1a] px-3 py-2 text-xs text-[#ecf7f1] outline-none placeholder:text-[#8ca8a3] focus:border-[#b0edc4]"
                            />
                            <button
                              type="submit"
                              disabled={!stepOpinion.trim()}
                              className="shrink-0 rounded-lg bg-[#ecf7f1]/12 px-3 py-2 text-xs font-semibold text-[#ecf7f1] transition hover:bg-[#b0edc4] hover:text-[#011412] disabled:opacity-40"
                            >
                              Envoyer
                            </button>
                          </form>
                        </div>
                      )}

                      {review?.kind === "valide" && (
                        <div className="mt-3 space-y-1 text-xs">
                          <div className="inline-flex items-center gap-1.5 font-semibold text-[#b0edc4]">
                            <Check className="h-3.5 w-3.5" />
                            <span>
                              Validé par {review.by}
                              {version ? ` (après ${version - 1} ajustement)` : ""}
                            </span>
                          </div>
                          {review.note && (
                            <p className="text-[#adc5bf]">
                              Notre avis : &laquo; {review.note} &raquo;
                            </p>
                          )}
                        </div>
                      )}

                      {isBlocking && !decisionResolved && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f5c96b]/70 bg-[#011412]/90 px-3.5 py-2.5">
                          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#f5c96b]">
                            <AlertTriangle className="h-4 w-4" />
                            L&apos;IA n&apos;a pas le droit de trancher ici.
                          </span>
                          <button
                            type="button"
                            onClick={() => setCouncilOpen(true)}
                            className="rounded-lg bg-[#f5c96b] px-3 py-1.5 text-xs font-bold text-[#011412] transition hover:bg-[#ffe0a0]"
                          >
                            Réunir Le Conseil →
                          </button>
                        </div>
                      )}

                      {isBlocking && decisionResolved && resolvedChoice && (
                        <div className="mt-3 rounded-xl border border-[#f5c96b]/45 bg-[#f5c96b]/10 px-3.5 py-2.5 text-sm text-[#ecf7f1]">
                          <span className="font-bold text-[#f5c96b]">
                            Tranché par les 4 élèves au Conseil :
                          </span>{" "}
                          {resolvedChoice.title}
                        </div>
                      )}
                    </motion.div>
                  );
                })}

                {/* L'IA exécute l'ordre suivant */}
                {executing && executingStep && executingIdx === visibleStepsCount && (
                  <div className="relative rounded-2xl border border-dashed border-[#315158] bg-[#011412]/50 p-4">
                    <span className="absolute top-5 -left-[22px] h-4 w-4 rounded-full border-2 border-[#011412] bg-[#315158]" />
                    <div className="flex items-center gap-2 font-mono text-xs text-[#8ca8a3]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {executingStep.agent} exécute{" "}
                      {executingStep.decision_required
                        ? "l'analyse pour le Conseil…"
                        : `l'ordre de ${executingPilot?.studentName ?? "l'équipe"}…`}
                    </div>
                  </div>
                )}

                {planComplete && decisionResolved && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="ody-aurora-surface rounded-2xl p-6 text-center"
                  >
                    <div className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-[#011412]/80">
                      Quête complétée · Trace gravée sur la carte
                    </div>
                    <p className="mt-2 font-display text-xl font-semibold text-[#011412]">
                      {humanGreenLights} décisions humaines. L&apos;IA a exécuté,
                      vous avez piloté.
                    </p>
                    {resolvedChoice && (
                      <p className="mt-3 text-lg leading-relaxed text-[#011412]">
                        {resolvedChoice.consequences.recit}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-[#011412]/80">
                      Votre choix est désormais hérité par la promo 2027.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-3">
                      <Link
                        href={quest.scale === "QUARTIER" ? `/?quete=${encodeURIComponent(quest.id)}` : "/"}
                        className="inline-flex items-center gap-2 rounded-full bg-[#011412] px-5 py-2.5 text-sm font-bold text-[#ecf7f1] transition hover:bg-[#082622]"
                      >
                        Voir la trace sur la carte →
                      </Link>
                      <Link
                        href={`/profil/${captain.studentName
                          .toLowerCase()
                          .normalize("NFD")
                          .replace(/[̀-ͯ]/g, "")}`}
                        className="inline-flex items-center gap-2 rounded-full border border-[#011412]/25 bg-[#ecf7f1]/70 px-5 py-2.5 text-sm font-semibold text-[#011412] backdrop-blur-sm transition hover:bg-[#ecf7f1]"
                      >
                        <User className="h-4 w-4" />
                        Profil de {captain.studentName}
                      </Link>
                    </div>
                  </motion.div>
                )}
              </div>
            )}
          </div>
          {currentUser.accountType === "eleve" && (
            /* Juste sous le briefing : les questions que l'équipe pose aux agents */
            <QuestAgentPanel
              key={JSON.stringify([quest.id, currentUser.id])}
              quest={quest}
            />
          )}
        </section>

        {/* DROITE : Équipe IA — vue ultra-simplifiée */}
        <aside className="space-y-4 lg:col-span-3">
          <QuestLearning questId={quest.id} />
          <div className="board-card rounded-2xl p-4">
            <div className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#8ca8a3]">
              <Bot className="h-4 w-4 text-[#b0edc4]" />
              <span>Équipe IA</span>
            </div>

            <div className="space-y-2">
              {AI_AGENTS.map((agent) => {
                const status = agentStatuses[agent.role];
                return (
                  <div
                    key={agent.role}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                      status === "working"
                        ? "border-[#78e4e0]/60 bg-[#78e4e0]/8"
                        : status === "waiting"
                        ? "border-[#b0edc4]/50 bg-[#b0edc4]/8"
                        : "border-[#315158]/45 bg-[#011412]/65"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: agent.accent }}
                      />
                      <span className="truncate font-medium text-[#ecf7f1]">
                        {agent.role}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px]">
                      {status === "working" && (
                        <span className="inline-flex items-center gap-1 text-[#78e4e0]">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          en cours
                        </span>
                      )}
                      {status === "waiting" && (
                        <span className="text-[#b0edc4]">votre choix</span>
                      )}
                      {status === "done" && (
                        <span className="text-[#8ca8a3]">ok</span>
                      )}
                      {status === "idle" && (
                        <span className="text-[#8ca8a3]/55">prêt</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

        </aside>
      </main>

      {agentPlan && awaitingCouncil && (
        <CouncilOverlay
          quest={quest}
          decision={agentPlan.decision}
          roles={rotatedRoles}
          open={councilOpen}
          onBack={() => setCouncilOpen(false)}
          onComplete={handleCouncilComplete}
        />
      )}

    </div>
  );
}

export default function QuestWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#011412] font-mono text-xs uppercase tracking-widest text-[#b0edc4]">
          Chargement de la quête…
        </div>
      }
    >
      <QuestWorkspaceContent />
    </Suspense>
  );
}
