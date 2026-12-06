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
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  Compass,
  Hand,
  History,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Users,
  User,
} from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { CouncilOverlay } from "@/components/CouncilOverlay";
import { QuestAgentPanel } from "@/components/QuestAgentPanel";
import { QuestLearning } from "@/components/QuestLearning";
import { HandmadeModal } from "@/components/HandmadeModal";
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
  Sketch3DObject,
} from "@/lib/types";

const PrimitiveObject3D = dynamic(
  () =>
    import("@/components/PrimitiveObject3D").then(
      (mod) => mod.PrimitiveObject3D
    ),
  { ssr: false }
);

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

type StepReview = { kind: "valide" | "revu"; by: string; role: string };

function QuestWorkspaceContent() {
  const params = useParams<{ id: string }>();
  const questId = params?.id || "deule-baignable";

  const {
    quests,
    currentUser,
    handmadeObjects,
    roleRotationOffset,
    recordDecision,
    addHandmadeObject,
    rotateRoles,
  } = useOdyssey();

  const quest = useMemo(
    () => quests.find((q) => q.id === questId) ?? quests[quests.length - 1],
    [quests, questId]
  );

  const questObjects = useMemo(
    () => handmadeObjects.filter((o) => o.questId === quest.id),
    [handmadeObjects, quest.id]
  );

  const [cap, setCap] = useState<CapId | null>(null);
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
  const [handmadeOpen, setHandmadeOpen] = useState(false);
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
    if (!capOption) return;
    setLoadingPlan(true);
    setAgentPlan(null);
    setVisibleStepsCount(0);
    setReviews({});
    setReworked({});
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

    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questId: quest.id,
          contexte: `${quest.context}\nCap fixé par l'équipe humaine : ${capOption.label} (${capOption.detail}).`.slice(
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
      start(getDemoAgentResponse(quest.id), "fallback_demo");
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

  const handleValidate = useCallback(() => {
    if (!lastStep || !awaitingValidation) return;
    const pilot = pilotFor(lastIdx);
    setReviews((prev) => ({
      ...prev,
      [lastStep.id]: {
        kind: "valide",
        by: pilot?.studentName ?? "L'équipe",
        role: pilot?.name ?? "Équipe",
      },
    }));
    advance();
  }, [lastStep, awaitingValidation, pilotFor, lastIdx, advance]);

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
      if (e.key !== "Enter" || councilOpen || handmadeOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      if (awaitingValidation) {
        e.preventDefault();
        handleValidate();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [awaitingValidation, councilOpen, handmadeOpen, handleValidate]);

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

  const handlePlaceObject = (obj: Sketch3DObject) => {
    addHandmadeObject(quest.id, obj);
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
      <section className="relative overflow-hidden border-b border-[#315158]/50 bg-[#051d1a]/82 px-5 py-5 backdrop-blur-md">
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
                Mes agents
              </a>
            )}
            <button
              type="button"
              onClick={() => setHandmadeOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#7791c6]/50 bg-[#011412]/75 px-4 py-3 text-sm font-semibold text-[#c8d6ff] backdrop-blur transition hover:border-[#b0edc4]/60 hover:text-[#ecf7f1]"
            >
              <Hand className="h-4 w-4 text-[#8ba6f7]" />
              <span>Ajouter avec mes mains</span>
            </button>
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
          {currentUser.accountType === "eleve" && (
            <QuestAgentPanel
              key={JSON.stringify([quest.id, currentUser.id])}
              quest={quest}
            />
          )}
          <div className="board-card flex min-h-[580px] flex-col rounded-2xl p-5">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#315158]/45 pb-4">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#f5c96b]">
                  <Compass className="h-4 w-4" />
                  <span>Carnet de bord</span>
                </div>
                <p className="mt-1 text-xs text-[#8ca8a3]">
                  Chaque étape : un ordre humain, l&apos;exécution par l&apos;IA,
                  puis un feu vert humain.
                </p>
              </div>
              {planMode && (
                <span className="rounded-full border border-[#315158]/60 bg-[#011412] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#8ca8a3]">
                  {planMode === "live" ? "Claude API" : "Scénario démo"}
                </span>
              )}
            </div>

            {/* 1. Le briefing : rien ne bouge tant que les humains n'ont pas fixé le cap */}
            {!agentPlan && !loadingPlan && (
              <div className="ody-aurora-surface relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl p-7 sm:p-8">
                <OdysseyAscii
                  mode="organic"
                  palette="ink-on-mint"
                  cellSize={[9, 13]}
                  className="pointer-events-none absolute inset-0 opacity-16 mix-blend-multiply [mask-image:radial-gradient(ellipse_at_75%_35%,#000_18%,transparent_78%)]"
                />

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="rounded-full border border-[#011412]/20 bg-[#ecf7f1]/60 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#011412] backdrop-blur-sm">
                    BRIEFING · AVANT TOUTE ACTION DE L&apos;IA
                  </span>
                </div>

                <div className="relative z-10 my-6 space-y-4">
                  <h2 className="font-display text-2xl font-semibold leading-[1.2] tracking-[-0.03em] text-[#011412] sm:text-[32px]">
                    C&apos;est{" "}
                    <span className="ody-pill-highlight">vous</span> qui
                    pilotez. L&apos;IA attend vos ordres.
                  </h2>
                  <p className="max-w-md text-sm leading-relaxed text-[#011412]/80">
                    {captain.studentName}, capitaine, fixe le cap de «
                    {quest.title} ». Ensuite, chaque étape exécutée par
                    l&apos;IA attend le feu vert d&apos;un élève.
                  </p>

                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#011412]/75">
                    1 · Fixez le cap
                  </div>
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
                            : "border-[#011412]/20 bg-[#ecf7f1]/60 text-[#011412] hover:border-[#011412]/60"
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
                </div>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#011412]/15 pt-5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#011412]/75">
                    2 · Donnez l&apos;ordre
                  </div>
                  <button
                    type="button"
                    onClick={handleLaunchAgents}
                    disabled={!capOption}
                    className="inline-flex items-center gap-2.5 rounded-full bg-[#011412] px-6 py-3.5 text-sm font-bold text-[#ecf7f1] shadow-[0_14px_30px_rgba(1,20,18,0.28)] transition hover:scale-[1.02] hover:bg-[#082622] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
                  >
                    <Compass className="h-4 w-4 text-[#f5c96b]" />
                    <span>
                      {capOption
                        ? "Donner l'ordre à l'équipe IA"
                        : "Choisissez d'abord un cap"}
                    </span>
                    <ArrowRight className="h-4 w-4 text-[#f5c96b]" />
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

                      {/* Le contrôle humain */}
                      {waitingHere && (
                        <div className="mt-3 rounded-xl border border-[#f5c96b]/70 bg-[#011412]/90 p-3">
                          <div className="text-sm font-bold text-[#f5c96b]">
                            L&apos;IA s&apos;arrête. {pilot?.studentName} (
                            {pilot?.name}), c&apos;est votre feu vert ?
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={handleValidate}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#f5c96b] px-4 py-2 text-sm font-bold text-[#011412] transition hover:bg-[#ffe0a0]"
                            >
                              <Check className="h-4 w-4" />
                              Valider
                              <kbd className="ml-1 rounded bg-[#011412]/15 px-1.5 font-mono text-[10px]">
                                Entrée
                              </kbd>
                            </button>
                            <button
                              type="button"
                              onClick={handleRework}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#f5c96b]/50 px-4 py-2 text-sm font-semibold text-[#f5c96b] transition hover:bg-[#f5c96b]/10"
                            >
                              <RotateCcw className="h-4 w-4" />
                              Exiger une autre piste
                            </button>
                          </div>
                        </div>
                      )}

                      {review?.kind === "valide" && (
                        <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#f5c96b]">
                          <Check className="h-4 w-4" />
                          Validé par {review.by} · {review.role}
                          {version ? ` (après ${version - 1} refus)` : ""}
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
        </section>

        {/* DROITE : l'exécution — l'équipe IA, aux ordres des élèves */}
        <aside className="space-y-4 lg:col-span-3">
          <QuestLearning questId={quest.id} />
          <div className="board-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#8ca8a3]">
                <Bot className="h-4 w-4" />
                <span>Exécution · IA</span>
              </div>
              <span className="rounded-full border border-[#315158]/60 bg-[#011412]/70 px-2 py-0.5 font-mono text-[10px] uppercase text-[#8ca8a3]">
                Aux ordres
              </span>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-[#8ca8a3]">
              Les agents cherchent, calculent, dessinent et rédigent. Ils ne
              fixent pas le cap, ne valident rien et ne tranchent jamais.
            </p>

            <div className="space-y-2.5">
              {AI_AGENTS.map((agent) => {
                const status = agentStatuses[agent.role];
                const asciiCfg = AGENT_ASCII_CONFIG[agent.role];
                return (
                  <div
                    key={agent.role}
                    className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${
                      status === "working"
                        ? "border-[#78e4e0]/60 bg-[#78e4e0]/8"
                        : "border-[#315158]/55 bg-[#011412]/75"
                    }`}
                  >
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#315158]/80">
                      <OdysseyAscii
                        mode={asciiCfg.mode}
                        palette={asciiCfg.palette}
                        cellSize={[6, 9]}
                        speed={status === "working" ? 1.1 : 0.35}
                        className="absolute inset-0 h-full w-full"
                      />
                      <span
                        className="relative z-10 flex h-full w-full items-end justify-end p-0.5 font-mono text-[9px] font-bold"
                        style={{ color: agent.accent }}
                      >
                        <span className="rounded bg-[#011412]/80 px-0.5">
                          {agent.avatarInitials}
                        </span>
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#ecf7f1]/90">
                        {agent.role}
                      </div>
                      <div className="font-mono text-[10px]">
                        {status === "working" && (
                          <span className="inline-flex items-center gap-1 text-[#78e4e0]">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            exécute…
                          </span>
                        )}
                        {status === "waiting" && (
                          <span className="text-[#f5c96b]">
                            attend votre feu vert
                          </span>
                        )}
                        {status === "done" && (
                          <span className="text-[#8ca8a3]">livré</span>
                        )}
                        {status === "idle" && (
                          <span className="text-[#8ca8a3]/65">
                            attend un ordre
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {questObjects.length > 0 && (
            <div className="board-card rounded-2xl p-4">
              <div className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#b0edc4]">
                <Sparkles className="h-4 w-4" />
                <span>Posé avec vos mains ({questObjects.length})</span>
              </div>
              <PrimitiveObject3D
                object={questObjects[0]}
                planet={quest.planet}
                heightClass="h-44"
              />
              <div className="mt-2.5">
                <div className="text-sm font-bold text-[#ecf7f1]">
                  {questObjects[0].name}
                </div>
                <p className="mt-0.5 text-xs text-[#8ca8a3]">
                  {questObjects[0].description}
                </p>
              </div>
            </div>
          )}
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

      <AnimatePresence>
        {handmadeOpen && (
          <HandmadeModal
            quest={quest}
            onClose={() => setHandmadeOpen(false)}
            onPlaceObject={handlePlaceObject}
          />
        )}
      </AnimatePresence>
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
