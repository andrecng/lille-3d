"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MapFocusTarget, Quest } from "@/lib/types";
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

export function Lille3DWorld({
  quests,
  selectedQuestId,
  focusTarget = null,
  deuleTransformed,
  hideRightHud = false,
  onSelectQuest,
  onResumeMission,
}: Lille3DWorldProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);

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

  // Messages du monde : prêt, entrée dans la zone d'une quête, clic sur « Quête à proximité »
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const m = e.data as { type?: string; id?: string };
      if (!m || typeof m.type !== "string") return;
      if (m.type === "odyssee:ready") {
        setReady(true);
        sendQuests();
        frameRef.current?.focus();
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

  // La décision du Conseil sur la Deûle se voit dans la ville
  useEffect(() => {
    if (ready && deuleTransformed) send({ type: "odyssee:consequence", id: DEULE_ID, option: "A" });
  }, [ready, deuleTransformed, send]);

  return (
    <div className="absolute inset-0 bg-[#011412]">
      <iframe
        ref={frameRef}
        src="/monde/index.html?embed=1"
        title="Lille en 3D"
        className="absolute inset-0 h-full w-full border-0"
        allow="fullscreen; xr-spatial-tracking"
        onLoad={() => frameRef.current?.focus()}
      />
      {!ready && (
        <div className="pointer-events-none absolute inset-0 z-20">
          <OdysseySplashScreen statusText="Chargement de Lille 3D…" progress={60} />
        </div>
      )}
    </div>
  );
}
