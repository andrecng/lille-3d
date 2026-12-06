"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  Briefcase,
  Globe2,
  Lock,
  History,
  MapPin,
  Orbit,
  Users,
  Waves,
  X,
} from "lucide-react";
import type { QuestProposal } from "@/app/api/quest-chat/route";
import { BrandLogo } from "@/components/BrandLogo";
import { OdysseySplashScreen } from "@/components/OdysseySplashScreen";
import {
  GameHub,
  GameHubLauncher,
  QuestAccessCard,
  useQuestAccess,
  type HubTab,
} from "@/components/GameHub";
import { TopBar } from "@/components/TopBar";
import { QuestLearning } from "@/components/QuestLearning";
import { OdysseyAscii } from "@/components/ascii/OdysseyAscii";
import { getProposalKey, QuestChatView } from "@/components/chat/QuestChatView";
import { SCALE_META, SCALE_ORDER } from "@/data/quests";
import { ACCOUNT_TYPE_META, useOdyssey } from "@/lib/odyssey-store";
import { LilleRoute, MapFocusTarget, Quest, ScaleLevel } from "@/lib/types";

// La ville 3D vient du dossier monde/ (dépôt lille-3d), servie sous /monde et intégrée en iframe.
const Lille3DCanvas = dynamic(
  () =>
    import("@/components/Lille3DWorld").then((mod) => mod.Lille3DWorld),
  {
    ssr: false,
    loading: () => (
      <OdysseySplashScreen
        statusText="Chargement de Lille 3D…"
        progress={30}
      />
    ),
  }
);

const LocalMapCanvas = dynamic(
  () =>
    import("@/components/LocalMapCanvas").then((mod) => mod.LocalMapCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#0c1727]">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#b0edc4]/30 border-t-[#b0edc4]" />
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#b0edc4]/80">
            Chargement de la carte…
          </p>
        </div>
      </div>
    ),
  }
);

const WorldCanvas = dynamic(
  () => import("@/components/WorldCanvas").then((mod) => mod.WorldCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#011412]">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-2 border-[#b0edc4]/30 border-t-[#b0edc4]" />
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#b0edc4]/80">
            Chargement du monde…
          </p>
        </div>
      </div>
    ),
  }
);

// La mission en cours de l'élève de démo : la touche P y ramène depuis n'importe où.
const CURRENT_MISSION_ID = "serre-mars";

function QuestMapLink({ onLocate }: { onLocate: (id: string) => boolean }) {
  const search = useSearchParams();
  const questId = search.get("quete");
  useEffect(() => {
    if (!questId || !onLocate(questId)) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("quete");
    window.history.replaceState(null, "", url);
  }, [questId, onLocate]);
  return null;
}

export default function WorldPage() {
  const { currentUser, quests, handmadeObjects } = useOdyssey();
  const questAccess = useQuestAccess();
  const [scale, setScale] = useState<ScaleLevel>("QUARTIER");
  const [spaceFocus, setSpaceFocus] = useState<"overview" | "moon" | "mars">(
    "overview"
  );
  const [selectedQuestId, setSelectedQuestId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const [activeRoute, setActiveRoute] = useState<LilleRoute | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<HubTab>("parcours");

  const isLille3D = scale === "QUARTIER";
  const isPaysMap = scale === "PAYS";
  const isLocalMap = isLille3D || isPaysMap;

  const selectedQuest = useMemo(
    () => quests.find((q) => q.id === selectedQuestId) ?? null,
    [quests, selectedQuestId]
  );

  // Detect whether the main Lille Deûle quest has a new Promo 2026 decision or handmade ponton
  const selectedAccess =
    questAccess.isStudent && selectedQuest
      ? questAccess.access.get(selectedQuest.id)
      : undefined;

  const deuleQuest = useMemo(
    () => quests.find((q) => q.id === "deule-baignable"),
    [quests]
  );
  const deulePontonCount = useMemo(
    () => handmadeObjects.filter((o) => o.questId === "deule-baignable").length,
    [handmadeObjects]
  );
  const deuleTransformed = useMemo(() => {
    const hasNewDecision =
      deuleQuest?.pastDecisions.some((d) => d.promo === "Promo 2026") ?? false;
    return hasNewDecision || deulePontonCount > 0;
  }, [deuleQuest, deulePontonCount]);

  const moonQuestCount = useMemo(
    () => quests.filter((q) => q.planet === "moon").length,
    [quests]
  );
  const marsQuestCount = useMemo(
    () => quests.filter((q) => q.planet === "mars").length,
    [quests]
  );

  const handleScaleChange = useCallback((nextScale: ScaleLevel) => {
    setFocusTarget(null);
    setScale(nextScale);
    if (nextScale !== "ESPACE") {
      setSpaceFocus("overview");
    }
  }, []);



  const handleSelectQuest = useCallback((quest: Quest) => {
    setChatOpen(false);
    setFocusTarget(null);
    setSelectedQuestId(quest.id);
    setScale(quest.scale);
    if (quest.planet === "mars") {
      setSpaceFocus("mars");
    } else if (quest.planet === "moon") {
      setSpaceFocus("moon");
    } else {
      setSpaceFocus("overview");
    }
  }, []);

  // Touche P : survoler jusqu'à la mission sur laquelle l'élève travaillait (la serre sur Mars).
  const resumeMission = useCallback(() => {
    const quest = quests.find((q) => q.id === CURRENT_MISSION_ID);
    if (!quest) return;
    setChatOpen(false);
    setHubOpen(false);
    setSelectedQuestId(null);
    setScale(quest.scale);
    setSpaceFocus(quest.planet === "mars" ? "mars" : quest.planet === "moon" ? "moon" : "overview");
    setFocusTarget({
      key: `mission-${quest.id}`,
      questId: quest.id,
      flight: true,
      title: quest.title,
      scale: quest.scale,
      planet: quest.planet,
      locationLabel: quest.locationLabel,
      coordinates: quest.coordinates,
      nonce: Date.now(),
    });
  }, [quests]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyP") resumeMission();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resumeMission]);

  const handleSelectLocalMapQuest = useCallback((quest: Quest) => {
    setChatOpen(false);
    setFocusTarget(null);
    setSelectedQuestId(quest.id);
    setSpaceFocus("overview");
  }, []);

  const handleLocateFeedQuest = useCallback((id: string) => {
    const quest = quests.find((item) => item.id === id && item.scale === "QUARTIER");
    if (!quest) return false;
    setChatOpen(false);
    setHubOpen(false);
    setSelectedQuestId(null);
    setScale("QUARTIER");
    setFocusTarget({
      key: quest.id,
      questId: quest.id,
      flight: true,
      title: quest.title,
      scale: quest.scale,
      planet: quest.planet,
      locationLabel: quest.locationLabel,
      coordinates: quest.coordinates,
      nonce: Date.now(),
    });
    return true;
  }, [quests]);

  const handleToggleChat = useCallback(() => {
    setChatOpen((prev) => {
      const next = !prev;
      if (next) {
        setSelectedQuestId(null);
      } else {
        setFocusTarget(null);
      }
      return next;
    });
  }, []);

  const handleLocateProposal = useCallback(
    (proposal: QuestProposal) => {
      const existingMatch = proposal.existingQuestId
        ? quests.find((q) => q.id === proposal.existingQuestId)
        : undefined;

      const planet: "earth" | "moon" | "mars" =
        existingMatch?.planet ??
        (proposal.scale === "ESPACE"
          ? /lune|lunaire|shackleton|tycho/i.test(
              `${proposal.locationLabel} ${proposal.title}`
            )
            ? "moon"
            : "mars"
          : "earth");

      const coordinates = existingMatch?.coordinates ??
        proposal.coordinates ?? { lat: 50.6338, lng: 3.0215 };

      let targetScale: ScaleLevel = proposal.scale;
      let nextSpaceFocus: "overview" | "moon" | "mars" = "overview";

      if (planet === "moon" || planet === "mars") {
        targetScale = "ESPACE";
        nextSpaceFocus = planet;
      } else if (proposal.scale === "PLANETE") {
        targetScale = "PLANETE";
      } else if (proposal.scale === "PAYS") {
        targetScale = "PAYS";
      } else {
        const isInLille =
          Math.abs(coordinates.lat - 50.635) <= 0.04 &&
          Math.abs(coordinates.lng - 3.06) <= 0.06;
        targetScale = isInLille ? "QUARTIER" : "PAYS";
      }

      setSelectedQuestId(null);
      setSpaceFocus(nextSpaceFocus);
      setScale(targetScale);
      setFocusTarget({
        key: getProposalKey(proposal),
        questId: existingMatch?.id,
        title: proposal.title,
        scale: proposal.scale,
        planet,
        locationLabel: existingMatch?.locationLabel ?? proposal.locationLabel,
        coordinates,
        nonce: Date.now(),
      });
    },
    [quests]
  );

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#011412] transition-colors duration-500">
      <Suspense fallback={null}><QuestMapLink onLocate={handleLocateFeedQuest} /></Suspense>
      <TopBar
        onToggleChat={handleToggleChat}
        chatOpen={chatOpen}
        onLogoClick={() => {
          setChatOpen(false);
          setHubOpen(false);
          setSelectedQuestId(null);
          setFocusTarget(null);
          setSpaceFocus("overview");
          setScale("QUARTIER");
        }}
        centerSlot={
          <GameHubLauncher
            onOpen={(tab) => {
              setHubTab(tab ?? "parcours");
              setHubOpen(true);
            }}
          />
        }
      />

      {/* Main Viewport: Crossfade between Lille 3D / 2.5D MapLibre and 3D Globe */}
      <main
        className="relative flex-1 overflow-hidden"
      >
        <AnimatePresence mode="wait">
          {isLille3D ? (
            <motion.div
              key="lille-3d"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="absolute inset-0"
            >
              <Lille3DCanvas
                quests={quests}
                selectedQuestId={selectedQuestId}
                focusTarget={focusTarget}
                deuleTransformed={deuleTransformed}
                hideRightHud={chatOpen}
                onSelectQuest={handleSelectQuest}
                onResumeMission={resumeMission}
              />
            </motion.div>
          ) : isPaysMap ? (
            <motion.div
              key="local-map"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="absolute inset-0"
            >
              <LocalMapCanvas
                quests={quests}
                selectedQuestId={selectedQuestId}
                focusTarget={focusTarget}
                rightPanelOpen={chatOpen || Boolean(selectedQuestId)}
                scale={scale}
                deuleTransformed={deuleTransformed}
                deulePontonCount={deulePontonCount}
                activeRoute={activeRoute}
                onRouteChange={setActiveRoute}
                onFollowRouteIn3D={() => setScale("QUARTIER")}
                onSelectQuest={handleSelectLocalMapQuest}
              />
            </motion.div>
          ) : (
            <motion.div
              key="globe-3d"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="absolute inset-0"
            >
              <WorldCanvas
                quests={quests}
                selectedQuestId={selectedQuestId}
                focusTarget={focusTarget}
                scale={scale}
                spaceFocus={spaceFocus}
                handmadeObjects={handmadeObjects}
                onSelectQuest={handleSelectQuest}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Live Deûle Transformation Toast on Lille Map */}
        {isLocalMap && deuleTransformed && !focusTarget && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 ${
              isPaysMap ? "top-32" : "top-4"
            }`}
          >
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[#b0edc4]/60 bg-[#011412]/92 px-5 py-2 text-sm font-semibold text-[#b0edc4] shadow-[0_12px_34px_rgba(1,20,18,0.55)] backdrop-blur-md">
              <Waves className="h-4 w-4 text-[#b0edc4]" />
              <span>
                Trace active sur Lille : la Deûle devient baignable · Ponton
                flottant posé
              </span>
            </div>
          </motion.div>
        )}

        {/* Active AI Map Focus Banner */}
        <AnimatePresence>
          {focusTarget && !selectedQuest && (
            <motion.div
              key={focusTarget.nonce}
              initial={{ opacity: 0, y: -10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
              className={`pointer-events-none absolute right-0 left-0 z-20 flex justify-center px-4 ${
                chatOpen ? "md:pr-[26rem]" : ""
              } ${isPaysMap ? "top-28" : "top-4"}`}
            >
              <div className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full border border-[#b0edc4]/40 bg-[#011412]/88 py-1.5 pr-2 pl-3 text-xs font-medium text-[#ecf7f1] shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-xl">
                <MapPin className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#b0edc4]" />
                <span className="truncate">
                  <strong className="font-mono text-[10.5px] uppercase tracking-wider text-[#b0edc4]">
                    {SCALE_META[focusTarget.scale].label}
                  </strong>
                  {" · "}
                  {focusTarget.title} · {focusTarget.locationLabel}
                </span>
                {focusTarget.questId && questAccess.access.get(focusTarget.questId)?.status !== "locked" && (
                  <Link href={`/quete/${focusTarget.questId}`} className="shrink-0 rounded px-1 text-[#b0edc4] hover:underline">
                    Ouvrir la quête
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setFocusTarget(null)}
                  aria-label="Effacer le repère"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#7f9a95] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom 4-Scale Selector Bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex flex-col items-center gap-2.5 px-4">
          {scale === "ESPACE" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="pointer-events-auto flex items-center gap-1 rounded-full border border-[#ecf7f1]/12 bg-[#011412]/82 p-1 shadow-lg backdrop-blur-xl"
            >
              {(
                [
                  { id: "overview", label: "Vue globale" },
                  { id: "moon", label: `Lune (${moonQuestCount})` },
                  { id: "mars", label: `Mars (${marsQuestCount})` },
                ] as const
              ).map((item) => {
                const active = spaceFocus === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSpaceFocus(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#b0edc4]/18 text-[#ecf7f1] ring-1 ring-[#b0edc4]/50"
                        : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                    }`}
                  >
                    {item.id === "overview" && (
                      <Orbit className="h-3.5 w-3.5 text-[#b0edc4]" />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </motion.div>
          )}

          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#ecf7f1]/12 bg-[#011412]/82 p-1.5 shadow-[0_14px_36px_rgba(1,20,18,0.55)] backdrop-blur-xl">
            {SCALE_ORDER.map((lvl) => {
              const active = scale === lvl;
              const meta = SCALE_META[lvl];
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => handleScaleChange(lvl)}
                  className={`relative flex items-center gap-2 rounded-full px-3.5 py-2 text-left transition sm:px-4 ${
                    active
                      ? "bg-[#b0edc4]/18 text-[#ecf7f1] ring-1 ring-[#b0edc4]/75 shadow-[0_0_24px_rgba(176,237,196,0.16)]"
                      : "text-[#8ca8a3] hover:bg-[#082622]/75 hover:text-[#ecf7f1]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider sm:text-sm">
                    <span>{meta.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Gamification : panneau Parcours / Classement / Quêtes / Amis (ouvert depuis la barre du haut) */}
        <GameHub
          open={hubOpen}
          tab={hubTab}
          onTabChange={setHubTab}
          onClose={() => setHubOpen(false)}
          onOpenQuest={(quest) => {
            setHubOpen(false);
            handleSelectQuest(quest);
          }}
        />

        {/* Right Floating AI Chat Pill (collapsed) — réservé aux explorateurs */}
        <AnimatePresence>
          {!chatOpen && !selectedQuest && currentUser.accountType === "eleve" && (
            <motion.button
              key="ai-chat-pill"
              type="button"
              onClick={handleToggleChat}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="group pointer-events-auto absolute right-5 bottom-5 z-30 inline-flex items-center gap-4 rounded-full border-2 border-[#ecf7f1]/30 bg-[#b0edc4] py-3 pr-3 pl-4 text-left text-[#011412] shadow-[0_0_0_6px_rgba(176,237,196,0.18),0_18px_44px_-10px_rgba(176,237,196,0.55)] transition hover:scale-[1.03] hover:bg-[#ccf9dc]"
            >
              {/* Halo qui pulse pour attirer l'œil dès l'arrivée */}
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[#b0edc4]/30 [animation-duration:2.4s]" />
              <span className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#011412]">
                <BrandLogo variant="menthe" size="sm" showWordmark={false} />
              </span>
              <span className="relative flex flex-col pr-1">
                <span className="font-display text-lg font-bold leading-tight sm:text-xl">
                  Trouver une quête
                </span>
                <span className="text-xs font-medium text-[#011412]/75 sm:text-sm">
                  Rejoins une vraie mission avec ton équipe
                </span>
              </span>
              <span className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#011412] text-[#b0edc4] transition group-hover:-translate-y-0.5">
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
              </span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Right Floating AI Chat Panel (expanded) */}
        <AnimatePresence>
          {chatOpen && !selectedQuest && (
            <motion.aside
              key="ai-chat-panel"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.98 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="pointer-events-auto absolute top-4 right-4 bottom-24 z-30 flex w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-[26px] border border-[#ecf7f1]/12 bg-[#011412]/90 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.78)] backdrop-blur-2xl sm:top-5 sm:right-5"
            >
              <QuestChatView
                variant="panel"
                onLocateProposal={handleLocateProposal}
                activeLocatedKey={focusTarget?.key ?? null}
                onClose={() => {
                  setChatOpen(false);
                  setFocusTarget(null);
                }}
              />
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Right Side Panel: Fiche de quête */}
        <AnimatePresence>
          {selectedQuest && (
            <motion.aside
              key={selectedQuest.id}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="board-card pointer-events-auto absolute top-5 right-5 bottom-24 z-30 flex w-[calc(100vw-2.5rem)] max-w-md flex-col overflow-hidden rounded-2xl"
            >
              {/* Emhance Aurora Header with Encre Ink & subtle ASCII texture */}
              <div className="ody-aurora-surface relative overflow-hidden border-b border-[#315158]/30 p-5">
                <OdysseyAscii
                  mode="organic"
                  palette="ink-on-mint"
                  cellSize={[8, 12]}
                  className="pointer-events-none absolute inset-0 opacity-18 mix-blend-multiply"
                />

                <div className="relative z-10 flex items-start justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[#011412]/25 bg-[#011412]/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#b0edc4]">
                        {SCALE_META[selectedQuest.scale].label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#ecf7f1]/65 px-2.5 py-0.5 text-xs font-medium text-[#011412] backdrop-blur-sm">
                        <MapPin className="h-3.5 w-3.5 text-[#011412]" />
                        {selectedQuest.locationLabel}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-bold leading-tight text-[#011412]">
                      {selectedQuest.title}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedQuestId(null)}
                    aria-label="Fermer la fiche de quête"
                    className="rounded-xl border border-[#011412]/20 bg-[#011412]/12 p-1.5 text-[#011412] transition hover:bg-[#011412] hover:text-[#ecf7f1]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable content */}
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                <p className="text-sm leading-relaxed text-[#ecf7f1]/90">
                  {selectedQuest.context}
                </p>

                {/* Sponsor & Business Vision */}
                <div className="rounded-xl border border-[#7791c6]/35 bg-[#7791c6]/10 p-3.5 text-xs text-[#ecf7f1]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#8ba6f7]">
                      Porteur de quête
                    </span>
                    {selectedQuest.sponsorType && (
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          ACCOUNT_TYPE_META[selectedQuest.sponsorType].badgeClass
                        }`}
                      >
                        {ACCOUNT_TYPE_META[selectedQuest.sponsorType].shortLabel}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 font-medium">
                    {selectedQuest.sponsor}
                  </div>
                  {selectedQuest.sponsorType === "entreprise" && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#b0edc4]/30 bg-[#011412]/70 px-2.5 py-1 font-mono text-[10px] text-[#b0edc4]">
                      <Briefcase className="h-3 w-3" />
                      <span>Modèle Odyssée : quête sponsorisée · charte 0 pub</span>
                    </div>
                  )}
                </div>

                {/* Accès réseau : niveau requis / amis sur la quête */}
                <QuestLearning questId={selectedQuest.id} />

                {questAccess.isStudent && questAccess.access.get(selectedQuest.id) && (
                  <QuestAccessCard
                    access={questAccess.access.get(selectedQuest.id)!}
                    level={questAccess.stats.level}
                    xp={questAccess.stats.xp}
                    onOpenFriends={() => {
                      setHubTab("amis");
                      setHubOpen(true);
                    }}
                  />
                )}

                {/* Team & Progress */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#315158]/55 bg-[#051d1a]/80 p-3.5">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#8ca8a3]">
                      <Users className="h-3.5 w-3.5 text-[#b0edc4]" />
                      <span>{selectedQuest.teamName}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedQuest.team.map((member) => (
                        <Link
                          key={member}
                          href={`/profil/${member
                            .toLowerCase()
                            .normalize("NFD")
                            .replace(/[\u0300-\u036f]/g, "")}`}
                          className="rounded-md border border-[#b0edc4]/30 bg-[#b0edc4]/10 px-2 py-0.5 text-xs font-medium text-[#b0edc4] transition hover:border-[#b0edc4] hover:bg-[#b0edc4]/20"
                        >
                          {member}
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#315158]/55 bg-[#051d1a]/80 p-3.5">
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#8ca8a3]">
                      <span className="inline-flex items-center gap-1">
                        <Globe2 className="h-3.5 w-3.5 text-[#8ba6f7]" />
                        Avancement
                      </span>
                      <span className="font-bold text-[#b0edc4]">
                        {selectedQuest.progress}%
                      </span>
                    </div>
                    <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#011412]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#7791c6] via-[#78e4e0] to-[#b0edc4] transition-all duration-500"
                        style={{ width: `${selectedQuest.progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Past decisions (Traces) */}
                <div>
                  <div className="mb-2.5 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#b0edc4]">
                    <History className="h-4 w-4" />
                    <span>
                      Traces déjà gravées ({selectedQuest.pastDecisions.length})
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {selectedQuest.pastDecisions.map((dec) => (
                      <div
                        key={dec.id}
                        className="rounded-xl border border-[#315158]/55 bg-[#051d1a]/75 p-3.5"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px] text-[#7791c6]">
                          <span>
                            {dec.promo} · {dec.teamName}
                          </span>
                          <span>{dec.date}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[#ecf7f1]">
                          {dec.chosenTitle}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#8ca8a3]">
                          {dec.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer CTA */}
              <div className="border-t border-[#315158]/50 bg-[#011412]/90 p-4">
                {selectedAccess?.status === "locked" ? (
                  <div className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#ecf7f1]/18 bg-[#051d1a] px-5 py-3.5 text-sm font-bold text-[#8ca8a3]">
                    <Lock className="h-4 w-4" />
                    <span>Verrouillée · niveau {selectedAccess.requiredLevel} requis</span>
                  </div>
                ) : (
                  <Link
                    href={`/quete/${selectedQuest.id}`}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#b0edc4] px-5 py-3.5 text-base font-bold text-[#011412] shadow-[0_12px_30px_rgba(176,237,196,0.22)] transition hover:bg-[#ccf9dc]"
                  >
                    <span>
                      {selectedAccess?.status === "invite" && selectedAccess.inviter
                        ? `Rejoindre avec ${selectedAccess.inviter.name}`
                        : "Entrer dans la quête"}
                    </span>
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
