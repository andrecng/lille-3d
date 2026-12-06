"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MapFocusTarget, Quest } from "@/lib/types";
import { useOdyssey } from "@/lib/odyssey-store";
import { OdysseySplashScreen } from "@/components/OdysseySplashScreen";

/**
 * La ville 3D de Lille (dossier monde/, construit dans public/monde) affichée dans l'appli.
 * Le monde tourne dans une iframe en mode ?embed=1 : il dessine la ville, les balises, la boussole et la
 * mini-carte ; l'appli garde tout le reste (fiches de quête, Conseil, profils…).
 * Les deux se parlent par postMessage (voir monde/src/odyssee/index.js).
 */
interface Lille3DWorldProps {
  quests: Quest[];
  selectedQuestId: string | null;
  focusTarget?: MapFocusTarget | null;
  deuleTransformed: boolean;
  hideRightHud?: boolean;
  onSelectQuest: (quest: Quest) => void;
  /** Touche P dans la ville : reprendre la mission en cours. */
  onResumeMission?: () => void;
}

const DEULE_ID = "deule-baignable";
/** Durée minimale d'affichage de l'écran de chargement pour laisser le temps de lire le message. */
const MIN_SPLASH_MS = 3000;
/** Garde-fou si les tuiles mettent exceptionnellement longtemps à charger (ex. hors-ligne). */
const MAX_SPLASH_MS = 12000;

export function Lille3DWorld({
  quests,
  selectedQuestId,
  focusTarget = null,
  deuleTransformed,
  hideRightHud = false,
  onSelectQuest,
  onResumeMission,
}: Lille3DWorldProps) {
  const { currentUser } = useOdyssey();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const [buildingsReady, setBuildingsReady] = useState(false);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [chunkProgress, setChunkProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 9,
  });

  const questsRef = useRef(quests);
  const onSelectRef = useRef(onSelectQuest);
  const onResumeRef = useRef(onResumeMission);
  useEffect(() => {
    questsRef.current = quests;
    onSelectRef.current = onSelectQuest;
    onResumeRef.current = onResumeMission;
  });

  const send = useCallback((msg: Record<string, unknown>) => {
    frameRef.current?.contentWindow?.postMessage(msg, window.location.origin);
  }, []);

  const sendQuests = useCallback(() => {
    const list = questsRef.current
      .filter((q) => q.scale === "QUARTIER" && q.coordinates)
      .map((q) => ({
        id: q.id,
        title: q.title,
        lat: q.coordinates.lat,
        lng: q.coordinates.lng,
      }));
    send({ type: "odyssee:quests", quests: list });
  }, [send]);

  // Durée minimale de l'écran d'accueil + garde-fou maximum
  useEffect(() => {
    const minTimer = window.setTimeout(() => setMinTimeElapsed(true), MIN_SPLASH_MS);
    const maxTimer = window.setTimeout(() => {
      setBuildingsReady(true);
      setMinTimeElapsed(true);
    }, MAX_SPLASH_MS);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  const splashVisible = !(buildingsReady && minTimeElapsed);

  useEffect(() => {
    if (!splashVisible) {
      frameRef.current?.focus();
    }
  }, [splashVisible]);

  // Messages du monde : prêt, progression des bâtiments, entrée dans la zone d'une quête, clic sur « Quête à proximité »
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const m = e.data as { type?: string; id?: string; loaded?: number; total?: number };
      if (!m || typeof m.type !== "string") return;
      if (m.type === "odyssee:ready") {
        setReady(true);
        sendQuests();
      } else if (m.type === "odyssee:progress") {
        if (typeof m.loaded === "number" && typeof m.total === "number" && m.total > 0) {
          setChunkProgress({ loaded: m.loaded, total: m.total });
        }
      } else if (m.type === "odyssee:worldReady") {
        setBuildingsReady(true);
      } else if (m.type === "odyssee:resume") {
        onResumeRef.current?.();
      } else if (m.type === "odyssee:enter" || m.type === "odyssee:select") {
        const quest = questsRef.current.find((q) => q.id === m.id);
        if (quest) onSelectRef.current(quest);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [sendQuests]);

  // La liste des quêtes peut changer (quête créée par une mairie, une asso…)
  useEffect(() => {
    if (ready) sendQuests();
  }, [ready, quests, sendQuests]);

  useEffect(() => {
    if (ready) send({ type: "odyssee:highlight", id: selectedQuestId ?? focusTarget?.questId ?? null });
  }, [ready, selectedQuestId, focusTarget?.questId, send]);

  useEffect(() => {
    if (ready) send({ type: "odyssee:minimap", visible: !hideRightHud && !selectedQuestId });
  }, [ready, hideRightHud, selectedQuestId, send]);

  // « Voir sur la carte », recherche d'une quête… : la caméra vole jusqu'à elle
  useEffect(() => {
    if (!ready || !focusTarget || focusTarget.scale !== "QUARTIER") return;
    send({
      type: "odyssee:flyTo",
      id: focusTarget.questId,
      lat: focusTarget.coordinates.lat,
      lng: focusTarget.coordinates.lng,
    });
  }, [ready, focusTarget, send]);

  // Adapter l'avatar 3D au personnage actif (Maëlle, Samira, Léo, Noah…)
  useEffect(() => {
    if (ready) {
      send({ type: "odyssee:player", slug: currentUser.studentSlug ?? "maelle" });
    }
  }, [ready, currentUser.studentSlug, send]);

  // La décision du Conseil sur la Deûle se voit dans la ville
  useEffect(() => {
    if (ready && deuleTransformed) send({ type: "odyssee:consequence", id: DEULE_ID, option: "A" });
  }, [ready, deuleTransformed, send]);

  // Touche M (AZERTY/QWERTY) quand le focus est dans la fenêtre parente (hors iframe)
  useEffect(() => {
    if (!ready) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        send({ type: "odyssee:toggleMap" });
        frameRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ready, send]);

  const progress = buildingsReady
    ? 100
    : ready
      ? Math.min(94, 38 + Math.round((chunkProgress.loaded / Math.max(1, chunkProgress.total)) * 56))
      : 30;

  const statusText = buildingsReady
    ? "Bienvenue à Lille…"
    : ready
      ? "Chargement des bâtiments de Lille…"
      : "Chargement de Lille 3D…";

  return (
    <div className="absolute inset-0 bg-[#011412]">
      <iframe
        ref={frameRef}
        src="/monde/index.html?embed=1"
        title="Lille en 3D"
        className="absolute inset-0 h-full w-full border-0"
        allow="fullscreen; xr-spatial-tracking"
      />
      <OdysseySplashScreen
        visible={splashVisible}
        statusText={statusText}
        progress={progress}
      />
    </div>
  );
}
