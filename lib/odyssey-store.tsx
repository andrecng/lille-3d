"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { QUESTS } from "@/data/quests";
import { CouncilArchivesSchema, type CouncilArchives, type CouncilMessage } from "@/lib/council-discussion";
import {
  CouncilBriefsSchema,
  QuestTeamsSchema,
  type CouncilBrief,
  type QuestAgentId,
} from "@/lib/quest-agents";
import {
  AccountType,
  PastDecision,
  Quest,
  ScaleLevel,
  Sketch3DObject,
  UserSession,
} from "@/lib/types";

export const ACCOUNT_TYPE_META: Record<
  AccountType,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    accentHex: string;
  }
> = {
  eleve: {
    label: "Élève",
    shortLabel: "Élève",
    description: "Explore la carte, échange au Conseil et crée des maquettes 3D.",
    badgeClass: "border-[#b0edc4]/40 bg-[#b0edc4]/14 text-[#b0edc4]",
    accentHex: "#b0edc4",
  },
  mairie: {
    label: "Mairie / Collectivité",
    shortLabel: "Mairie",
    description: "Publie des quêtes citoyennes locales (quartiers, mobilité, climat, écoles).",
    badgeClass: "border-[#78e4e0]/40 bg-[#78e4e0]/14 text-[#78e4e0]",
    accentHex: "#78e4e0",
  },
  association: {
    label: "Association",
    shortLabel: "Association",
    description: "Soumet des défis de terrain (écologie, solidarité, culture, biodiversité).",
    badgeClass: "border-[#b0edc4]/45 bg-[#082622] text-[#ccf9dc]",
    accentHex: "#b0edc4",
  },
  institution: {
    label: "Institution publique",
    shortLabel: "Institution",
    description: "Co-construit des quêtes territoriales (MEL, académies, agences publiques).",
    badgeClass: "border-[#7791c6]/45 bg-[#7791c6]/18 text-[#c8d6ff]",
    accentHex: "#8ba6f7",
  },
  entreprise: {
    label: "Entreprise à mission",
    shortLabel: "Entreprise",
    description: "Propose des défis RSE & transition encadrés par la charte éducative (sans pub).",
    badgeClass: "border-[#a78bfa]/40 bg-[#2e1f84]/35 text-[#ddd6fe]",
    accentHex: "#a78bfa",
  },
};

export const DEMO_ACCOUNTS: UserSession[] = [
  {
    id: "user-eleve-maelle",
    accountType: "eleve",
    displayName: "Maëlle",
    organization: "Promo 2026 · Équipe Deûle",
    roleLabel: "Élève · Capitaine",
    email: "maelle@ecole-odyssee.fr",
    verified: true,
    canCreateQuests: false,
    studentSlug: "maelle",
  },
  {
    id: "user-eleve-leo",
    accountType: "eleve",
    displayName: "Léo",
    organization: "Promo 2026 · Équipe Deûle",
    roleLabel: "Élève · Sceptique",
    email: "leo@ecole-odyssee.fr",
    verified: true,
    canCreateQuests: false,
    studentSlug: "leo",
  },
  {
    id: "user-eleve-samira",
    accountType: "eleve",
    displayName: "Samira",
    organization: "Promo 2026 · Équipe Deûle",
    roleLabel: "Élève · Voix des habitants",
    email: "samira@ecole-odyssee.fr",
    verified: true,
    canCreateQuests: false,
    studentSlug: "samira",
  },
  {
    id: "user-eleve-noah",
    accountType: "eleve",
    displayName: "Noah",
    organization: "Promo 2026 · Équipe Deûle",
    roleLabel: "Élève · Gardien du futur",
    email: "noah@ecole-odyssee.fr",
    verified: true,
    canCreateQuests: false,
    studentSlug: "noah",
  },
  {
    id: "user-diagngrow",
    accountType: "entreprise",
    displayName: "Équipe Diag n'Grow",
    organization: "Diag n'Grow",
    roleLabel: "Évaluation des actifs immatériels · EuraTechnologies",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-mairie-lille",
    accountType: "mairie",
    displayName: "Claire Moreau",
    organization: "Mairie de Lille",
    roleLabel: "Direction Transition & Espaces Publics",
    email: "transition@mairie-lille.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-asso-deule",
    accountType: "association",
    displayName: "Karim Benali",
    organization: "Collectif Eau & Deûle",
    roleLabel: "Coordinateur · Association loi 1901",
    email: "contact@eau-et-deule.org",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-inst-mel",
    accountType: "institution",
    displayName: "Sophie Laurent",
    organization: "Métropole Européenne de Lille (MEL)",
    roleLabel: "Mission Jeunesse & Territoires",
    email: "jeunesse@lillemetropole.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-circulaire",
    accountType: "entreprise",
    displayName: "Thomas Delacroix",
    organization: "Atelier Circulaire Nord",
    roleLabel: "Réemploi & éco-conception locale · Entreprise à mission",
    email: "impact@atelier-circulaire.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-decathlon",
    accountType: "entreprise",
    displayName: "Nadia Benkhelifa",
    organization: "Decathlon Demain",
    roleLabel: "Mobilité douce & sport circulaire · Entreprise à mission",
    email: "demain@decathlon.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-leroy-merlin",
    accountType: "entreprise",
    displayName: "Julien Carpentier",
    organization: "Leroy Merlin Habitat Sobre",
    roleLabel: "Rénovation thermique & matériaux biosourcés",
    email: "habitat-sobre@leroymerlin.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-ovhcloud",
    accountType: "entreprise",
    displayName: "Camille Vermeer",
    organization: "OVHcloud Green Compute",
    roleLabel: "Numérique sobre & chaleur fatale · Entreprise à mission",
    email: "green-compute@ovhcloud.com",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-bonduelle",
    accountType: "entreprise",
    displayName: "Hugo Marchand",
    organization: "Bonduelle Sols Vivants",
    roleLabel: "Agriculture régénérative & cantines végétales",
    email: "sols-vivants@bonduelle.com",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-sncf",
    accountType: "entreprise",
    displayName: "Léa Fontaine",
    organization: "SNCF Territoires",
    roleLabel: "Petites lignes & intermodalité bas-carbone",
    email: "territoires@sncf.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-veolia",
    accountType: "entreprise",
    displayName: "Mehdi Haddad",
    organization: "Veolia Eau Circulaire",
    roleLabel: "Qualité de l'eau & rivières urbaines",
    email: "eau-circulaire@veolia.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-edf",
    accountType: "entreprise",
    displayName: "Claire-Lise Garnier",
    organization: "EDF Hydro & Solaire",
    roleLabel: "Micro-réseaux solaires & stockage citoyen",
    email: "microgrids@edf.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-backmarket",
    accountType: "entreprise",
    displayName: "Sofiane Khelifi",
    organization: "Back Market Éducation",
    roleLabel: "Reconditionnement & ateliers réparation lycées",
    email: "education@backmarket.fr",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-roquette",
    accountType: "entreprise",
    displayName: "Pauline Delmas",
    organization: "Roquette Bio-Matériaux",
    roleLabel: "Chimie végétale & emballages sans plastique",
    email: "biomat@roquette.com",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-schneider",
    accountType: "entreprise",
    displayName: "Romain Lefèvre",
    organization: "Schneider Énergie Écoles",
    roleLabel: "Pilotage énergétique sobre des bâtiments",
    email: "ecoles@se.com",
    verified: true,
    canCreateQuests: true,
  },
  {
    id: "user-ent-airbus-lunar",
    accountType: "entreprise",
    displayName: "Antoine Vasseur",
    organization: "Airbus & Venturi Lunar",
    roleLabel: "Habitats circulaires Lune & Mars",
    email: "lunar-habitats@airbus-venturi.eu",
    verified: true,
    canCreateQuests: true,
  },
];

interface OdysseyState {
  quests: Quest[];
  inheritedDecisionsCount: number;
  handmadeObjects: Sketch3DObject[];
  roleRotationOffset: number;
  unlockedScales: ScaleLevel[];
  currentUser: UserSession;
  questTeams: Record<string, Record<string, QuestAgentId[]>>;
  councilBriefs: Record<string, CouncilBrief[]>;
  councilArchives: CouncilArchives;
}

interface OdysseyContextValue extends OdysseyState {
  recordDecision: (questId: string, decision: PastDecision, messages: CouncilMessage[]) => void;
  addHandmadeObject: (questId: string, obj: Sketch3DObject) => void;
  setQuestTeam: (questId: string, team: QuestAgentId[]) => void;
  shareCouncilBrief: (questId: string, brief: Omit<CouncilBrief, "authorId" | "authorName">) => void;
  removeCouncilBrief: (questId: string, briefId: string) => void;
  rotateRoles: () => void;
  setCurrentUser: (user: UserSession) => void;
  createQuest: (quest: Quest) => void;
  deleteQuest: (questId: string) => void;
  resetDemoState: () => void;
}

const STORAGE_KEY = "odyssee_world_state_v4";

const DEFAULT_STATE: OdysseyState = {
  quests: QUESTS,
  inheritedDecisionsCount: 12,
  handmadeObjects: [],
  roleRotationOffset: 0,
  unlockedScales: ["QUARTIER", "PAYS", "PLANETE", "ESPACE"],
  currentUser: DEMO_ACCOUNTS[0],
  questTeams: {},
  councilBriefs: {},
  councilArchives: {},
};

const OdysseyContext = createContext<OdysseyContextValue | null>(null);

export function OdysseyProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<OdysseyState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<OdysseyState>;
          if (parsed && Array.isArray(parsed.quests)) {
            const catalogById = new Map(QUESTS.map((q) => [q.id, q]));
            const hydratedQuests = parsed.quests.map((q) => {
              const catalogMatch = catalogById.get(q.id);
              return catalogMatch && !q.sponsorType
                ? { ...q, sponsorType: catalogMatch.sponsorType }
                : q;
            });
            const existingIds = new Set(hydratedQuests.map((q) => q.id));
            const newCatalogQuests = QUESTS.filter((q) => !existingIds.has(q.id));

            setState({
              quests: [...hydratedQuests, ...newCatalogQuests],
              inheritedDecisionsCount:
                typeof parsed.inheritedDecisionsCount === "number"
                  ? parsed.inheritedDecisionsCount
                  : 12,
              handmadeObjects: Array.isArray(parsed.handmadeObjects)
                ? parsed.handmadeObjects
                : [],
              roleRotationOffset:
                typeof parsed.roleRotationOffset === "number"
                  ? parsed.roleRotationOffset
                  : 0,
              unlockedScales: Array.isArray(parsed.unlockedScales)
                ? parsed.unlockedScales
                : DEFAULT_STATE.unlockedScales,
              questTeams: QuestTeamsSchema.safeParse(parsed.questTeams).data ?? {},
              councilBriefs: CouncilBriefsSchema.safeParse(parsed.councilBriefs).data ?? {},
              councilArchives: CouncilArchivesSchema.safeParse(parsed.councilArchives).data ?? {},
              currentUser:
                parsed.currentUser && parsed.currentUser.id
                  ? parsed.currentUser
                  : DEFAULT_STATE.currentUser,
            });
          }
        }
      } catch {
        // Ignore malformed storage
      } finally {
        setHydrated(true);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state, hydrated]);

  const recordDecision = useCallback(
    (questId: string, decision: PastDecision, messages: CouncilMessage[]) => {
      setState((prev) => ({
        ...prev,
        inheritedDecisionsCount: prev.inheritedDecisionsCount + 1,
        councilArchives: {
          ...prev.councilArchives,
          [questId]: { decisionId: decision.id, messages },
        },
        quests: prev.quests.map((q) => {
          if (q.id !== questId) return q;
          return {
            ...q,
            progress: Math.min(100, q.progress + 18),
            pastDecisions: [decision, ...q.pastDecisions],
          };
        }),
      }));
    },
    []
  );

  const addHandmadeObject = useCallback(
    (questId: string, obj: Sketch3DObject) => {
      const enriched: Sketch3DObject = {
        ...obj,
        id: obj.id ?? `obj-${Date.now()}`,
        questId,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        handmadeObjects: [enriched, ...prev.handmadeObjects],
      }));
    },
    []
  );

  const setQuestTeam = useCallback((questId: string, team: QuestAgentId[]) => {
    setState((prev) => ({
      ...prev,
      questTeams: {
        ...prev.questTeams,
        [questId]: { ...prev.questTeams[questId], [prev.currentUser.id]: [...new Set(team)] },
      },
    }));
  }, []);

  const shareCouncilBrief = useCallback(
    (questId: string, brief: Omit<CouncilBrief, "authorId" | "authorName">) => {
      setState((prev) => {
        const existing = prev.councilBriefs[questId] ?? [];
        if (existing.some((item) => item.id === brief.id)) return prev;
        const published = {
          ...brief,
          authorId: prev.currentUser.id,
          authorName: prev.currentUser.displayName,
        };
        return {
          ...prev,
          councilBriefs: { ...prev.councilBriefs, [questId]: [published, ...existing] },
        };
      });
    },
    []
  );

  const removeCouncilBrief = useCallback((questId: string, briefId: string) => {
    setState((prev) => {
      const existing = prev.councilBriefs[questId] ?? [];
      const remaining = existing.filter((brief) =>
        brief.id !== briefId || brief.authorId !== prev.currentUser.id
      );
      if (remaining.length === existing.length) return prev;
      return { ...prev, councilBriefs: { ...prev.councilBriefs, [questId]: remaining } };
    });
  }, []);

  const rotateRoles = useCallback(() => {
    setState((prev) => ({
      ...prev,
      roleRotationOffset: (prev.roleRotationOffset + 1) % 4,
    }));
  }, []);

  const setCurrentUser = useCallback((user: UserSession) => {
    setState((prev) => ({
      ...prev,
      currentUser: user,
    }));
  }, []);

  const createQuest = useCallback((quest: Quest) => {
    setState((prev) => ({
      ...prev,
      quests: [quest, ...prev.quests],
    }));
  }, []);

  const deleteQuest = useCallback((questId: string) => {
    setState((prev) => ({
      ...prev,
      quests: prev.quests.filter((q) => q.id !== questId),
    }));
  }, []);

  const resetDemoState = useCallback(() => {
    setState(DEFAULT_STATE);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<OdysseyContextValue>(
    () => ({
      ...state,
      recordDecision,
      addHandmadeObject,
      setQuestTeam,
      shareCouncilBrief,
      removeCouncilBrief,
      rotateRoles,
      setCurrentUser,
      createQuest,
      deleteQuest,
      resetDemoState,
    }),
    [
      state,
      recordDecision,
      addHandmadeObject,
      setQuestTeam,
      shareCouncilBrief,
      removeCouncilBrief,
      rotateRoles,
      setCurrentUser,
      createQuest,
      deleteQuest,
      resetDemoState,
    ]
  );

  return (
    <OdysseyContext.Provider value={value}>{children}</OdysseyContext.Provider>
  );
}

export function useOdyssey() {
  const ctx = useContext(OdysseyContext);
  if (!ctx) {
    throw new Error("useOdyssey must be used inside OdysseyProvider");
  }
  return ctx;
}
