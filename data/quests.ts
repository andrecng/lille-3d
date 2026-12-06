import { EXPANDED_QUESTS } from "@/data/quests-catalog";
import {
  AIAgentProfile,
  AgentsResponse,
  HumanRole,
  Quest,
  ScaleLevel,
  Sketch3DObject,
  StudentProfile,
} from "@/lib/types";

export const SCALE_ORDER: ScaleLevel[] = [
  "QUARTIER",
  "PAYS",
  "PLANETE",
  "ESPACE",
];

export const SCALE_META: Record<
  ScaleLevel,
  { label: string; subtitle: string; color: string; badgeClass: string }
> = {
  QUARTIER: {
    label: "Quartier",
    subtitle: "Lille · Deûle, Fives, Vieux-Lille",
    color: "#78e4e0",
    badgeClass: "border-[#78e4e0]/45 bg-[#78e4e0]/12 text-[#78e4e0]",
  },
  PAYS: {
    label: "Pays",
    subtitle: "Hauts-de-France · Territoires",
    color: "#b0edc4",
    badgeClass: "border-[#b0edc4]/45 bg-[#b0edc4]/12 text-[#b0edc4]",
  },
  PLANETE: {
    label: "Planète",
    subtitle: "Terre · Grands écosystèmes",
    color: "#8ba6f7",
    badgeClass: "border-[#7791c6]/50 bg-[#7791c6]/18 text-[#c8d6ff]",
  },
  ESPACE: {
    label: "Espace",
    subtitle: "Dernière frontière · Bonus",
    color: "#a78bfa",
    badgeClass: "border-[#a78bfa]/45 bg-[#2e1f84]/45 text-[#ddd6fe]",
  },
};

export const AI_AGENTS: AIAgentProfile[] = [
  {
    role: "Ingénieure",
    name: "Nora",
    specialty: "Hydraulique, énergie & infrastructures",
    avatarInitials: "NO",
    accent: "#78e4e0",
  },
  {
    role: "Chercheur",
    name: "Soren",
    specialty: "Écologie, qualité de l'eau & données terrain",
    avatarInitials: "SO",
    accent: "#b0edc4",
  },
  {
    role: "Designer",
    name: "Mila",
    specialty: "Usages citoyens, berges & espaces vécus",
    avatarInitials: "MI",
    accent: "#8ba6f7",
  },
  {
    role: "Juriste",
    name: "Thémis",
    specialty: "Gouvernance locale, accès libre & droit commun",
    avatarInitials: "TH",
    accent: "#c4b5fd",
  },
];

export const HUMAN_ROLES: HumanRole[] = [
  {
    id: "capitaine",
    name: "Capitaine",
    shortName: "Capitaine",
    mission: "Garde le cap de la quête et fait émerger un point d’accord au Conseil.",
    color: "mint",
    accentHex: "#b0edc4",
    studentName: "Maëlle",
  },
  {
    id: "sceptique",
    name: "Sceptique",
    shortName: "Sceptique",
    mission: "Cherche la faille dans les plans de l'IA et questionne chaque hypothèse.",
    color: "rose",
    accentHex: "#fda4af",
    studentName: "Léo",
  },
  {
    id: "voix_habitants",
    name: "Voix des habitants",
    shortName: "Habitants",
    mission: "Défend celles et ceux qui vivront concrètement les effets de la décision.",
    color: "aqua",
    accentHex: "#78e4e0",
    studentName: "Samira",
  },
  {
    id: "gardien_futur",
    name: "Gardien du futur",
    shortName: "Futur",
    mission: "Parle au nom de la promo suivante et des générations qui hériteront du territoire.",
    color: "periwinkle",
    accentHex: "#8ba6f7",
    studentName: "Noah",
  },
];

const CORE_QUESTS: Quest[] = [
  // 3 QUÊTES À LILLE (QUARTIER)
  {
    id: "deule-baignable",
    title: "Rendre la Deûle baignable d'ici 2030",
    scale: "QUARTIER",
    locationLabel: "Lille · Quai de la Deûle",
    planet: "earth",
    coordinates: { lat: 50.6406, lng: 3.0472 },
    sponsor: "Ville de Lille (porteur fictif · quête fictive pour la démo)",
    sponsorType: "mairie",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Deûle",
    progress: 72,
    context:
      "La Deûle traverse Lille mais reste impropre à la baignade à cause des eaux de ruissellement, du trafic fluvial et des anciens sédiments industriels. L'équipe conçoit un plan de dépollution vivante et d'accès gratuit à l'eau.",
    baselineMetrics: {
      qualiteVie: 62,
      environnement: 46,
      budget: 68,
      inegalites: 52,
    },
    pastDecisions: [
      {
        id: "dec-deule-1",
        promo: "Promo 2025",
        question: "Faut-il fermer une partie du quai aux péniches pour créer des bassins filtrants ?",
        chosenTitle: "Bassins phyto-filtrants sur berge nord + couloir fluvial maintenu",
        teamName: "Équipe Lys",
        summary: "Préserve l'activité fluviale tout en filtrant 40 % des eaux pluviales.",
        date: "Oct. 2025",
      },
      {
        id: "dec-deule-2",
        promo: "Promo 2025",
        question: "Qui gère les capteurs de qualité de l'eau ?",
        chosenTitle: "Réseau ouvert de capteurs citoyens entretenus par les écoles",
        teamName: "Équipe Lys",
        summary: "Les mesures sont affichées en direct sur les pontons.",
        date: "Nov. 2025",
      },
    ],
  },
  {
    id: "friche-fives",
    title: "Transformer la friche de Fives en lieu de vie",
    scale: "QUARTIER",
    locationLabel: "Lille · Fives Cail",
    planet: "earth",
    coordinates: { lat: 50.6318, lng: 3.0915 },
    sponsor: "Collectif Fives Demain (porteur fictif · quête fictive pour la démo)",
    sponsorType: "association",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Forge",
    progress: 54,
    context:
      "D'anciennes halles industrielles de 4 hectares attendent une nouvelle vie. Comment équilibrer logements abordables, ateliers d'artisanat, fraîcheur urbaine et mémoire ouvrière ?",
    baselineMetrics: {
      qualiteVie: 58,
      environnement: 52,
      budget: 64,
      inegalites: 49,
    },
    pastDecisions: [
      {
        id: "dec-fives-1",
        promo: "Promo 2025",
        question: "Conserver la charpente métallique ou reconstruire en bois neuf ?",
        chosenTitle: "Réemploi intégral de la nef acier + îlots intérieurs en terre crue",
        teamName: "Équipe Horizon",
        summary: "Économie de 1 800 tonnes de CO₂ et mémoire du quartier préservée.",
        date: "Déc. 2025",
      },
    ],
  },
  {
    id: "cours-ecole-vegetalisees",
    title: "Végétaliser 12 cours d'école contre les canicules",
    scale: "QUARTIER",
    locationLabel: "Lille · Vieux-Lille",
    planet: "earth",
    coordinates: { lat: 50.6429, lng: 3.0635 },
    sponsor: "Réseau Écoles Oasis (porteur fictif · quête fictive pour la démo)",
    sponsorType: "association",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Canopée",
    progress: 61,
    context:
      "Les cours bitumées atteignent 48 °C au sol en juin. Comment désimperméabiliser, planter des arbres adaptés et co-dessiner des cours fraîches avec les élèves et les enseignants ?",
    baselineMetrics: {
      qualiteVie: 64,
      environnement: 55,
      budget: 66,
      inegalites: 58,
    },
    pastDecisions: [
      {
        id: "dec-oasis-1",
        promo: "Promo 2025",
        question: "Ouvrir les cours végétalisées aux habitants du quartier le week-end ?",
        chosenTitle: "Ouverture citoyenne les samedis d'été avec médiateurs de quartier",
        teamName: "Équipe Canopée",
        summary: "Offre un îlot de fraîcheur gratuit aux familles sans jardin.",
        date: "Janv. 2026",
      },
    ],
  },

  // 2 QUÊTES EN FRANCE (PAYS)
  {
    id: "nourrir-ville-sans-pesticides",
    title: "Nourrir une ville de 100 000 habitants sans pesticides",
    scale: "PAYS",
    locationLabel: "Hauts-de-France · Bassin d'Arras",
    planet: "earth",
    coordinates: { lat: 50.291, lng: 2.7775 },
    sponsor: "Coopérative Terres Vives (porteur fictif · quête fictive pour la démo)",
    sponsorType: "entreprise",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Sillon",
    progress: 52,
    context:
      "Assurer l'autonomie maraîchère et céréalière d'une agglomération de 100 000 habitants en 8 ans sans pesticides de synthèse, sans faire exploser le prix du panier alimentaire.",
    baselineMetrics: {
      qualiteVie: 60,
      environnement: 44,
      budget: 58,
      inegalites: 46,
    },
    pastDecisions: [
      {
        id: "dec-nourrir-1",
        promo: "Promo 2025",
        question: "Comment financer la période de conversion de 3 ans des agriculteurs ?",
        chosenTitle: "Caisse alimentaire municipale + contrats de récolte garantis",
        teamName: "Équipe Racine",
        summary: "Sécurise le revenu des fermes dès la première année.",
        date: "Janv. 2026",
      },
    ],
  },
  {
    id: "renover-village-canicule",
    title: "Rénover un village pour résister à +4 °C",
    scale: "PAYS",
    locationLabel: "France · Val de Loire",
    planet: "earth",
    coordinates: { lat: 47.3941, lng: 0.6848 },
    sponsor: "Communes en Transition (porteur fictif · quête fictive pour la démo)",
    sponsorType: "mairie",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Pierres Fraîches",
    progress: 40,
    context:
      "Adapter un bourg rural de 3 500 habitants aux vagues de chaleur extrêmes : isolation biosourcée des logements anciens, gestion des nappes et entraide pour les personnes isolées.",
    baselineMetrics: {
      qualiteVie: 57,
      environnement: 51,
      budget: 55,
      inegalites: 48,
    },
    pastDecisions: [
      {
        id: "dec-village-1",
        promo: "Promo 2025",
        question: "Quelle priorité entre climatisation des bâtiments publics et isolation des maisons ?",
        chosenTitle: "Chantiers solidaires d'isolation chanvre-chaux + école rafraîchie",
        teamName: "Équipe Pierres Fraîches",
        summary: "Baisse durablement les factures d'énergie des foyers modestes.",
        date: "Fév. 2026",
      },
    ],
  },

  // 2 QUÊTES SUR LA PLANÈTE (PLANETE)
  {
    id: "proteger-delta",
    title: "Protéger un delta menacé par la montée des eaux",
    scale: "PLANETE",
    locationLabel: "Delta du Mékong · Zone côtière",
    planet: "earth",
    coordinates: { lat: 10.0452, lng: 105.7469 },
    sponsor: "Alliance Littoraux Vivants (porteur fictif · quête fictive pour la démo)",
    sponsorType: "institution",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Alizé",
    progress: 38,
    context:
      "La salinisation des sols et la hausse du niveau marin menacent 400 000 habitants et leurs rizières. Faut-il construire des digues lourdes, restaurer les mangroves ou inventer un habitat amphibie ?",
    baselineMetrics: {
      qualiteVie: 50,
      environnement: 41,
      budget: 52,
      inegalites: 42,
    },
    pastDecisions: [
      {
        id: "dec-delta-1",
        promo: "Promo 2025",
        question: "Quelle priorité face aux crues de mousson ?",
        chosenTitle: "Ceinture de mangroves restaurées + écoles sur pilotis",
        teamName: "Équipe Mousson",
        summary: "Absorbe 60 % de l'énergie des vagues tout en relançant la pêche locale.",
        date: "Fév. 2026",
      },
    ],
  },
  {
    id: "foret-replanter",
    title: "Replanter un corridor forestier vivant",
    scale: "PLANETE",
    locationLabel: "Bassin du Congo · Corridor écologique",
    planet: "earth",
    coordinates: { lat: -0.7893, lng: 21.7587 },
    sponsor: "Fondation Forêts Communes (porteur fictif · quête fictive pour la démo)",
    sponsorType: "association",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Sylve",
    progress: 44,
    context:
      "Reconnecter deux massifs forestiers fragmentés sur 80 km en associant agroforesterie villageoise, essences locales diversifiées et suivi satellitaire partagé.",
    baselineMetrics: {
      qualiteVie: 53,
      environnement: 45,
      budget: 56,
      inegalites: 47,
    },
    pastDecisions: [
      {
        id: "dec-foret-1",
        promo: "Promo 2025",
        question: "Planter vite une seule essence ou diversifier avec les pépinières locales ?",
        chosenTitle: "Pépinières villageoises de 18 essences locales et fruitières",
        teamName: "Équipe Sylve",
        summary: "Crée des revenus durables sur place et multiplie la résilience de la forêt.",
        date: "Mars 2026",
      },
    ],
  },

  // 1 QUÊTE BONUS DANS L'ESPACE (DERNIÈRE FRONTIÈRE)
  {
    id: "serre-mars",
    title: "Concevoir la première serre habitable sur Mars",
    scale: "ESPACE",
    locationLabel: "Mars · Cratère Jezero (Dernière frontière)",
    planet: "mars",
    coordinates: { lat: 18.38, lng: 77.58 },
    sponsor: "Consortium Ares-Éducation (porteur fictif · quête fictive pour la démo)",
    sponsorType: "institution",
    isFictionalDemo: true,
    team: ["Maëlle", "Léo", "Samira", "Noah"],
    teamName: "Équipe Odyssée",
    progress: 30,
    context:
      "Niveau bonus débloqué après 3 quêtes terrestres : concevoir une serre pressurisée capable de nourrir 12 personnes dans le cratère Jezero en appliquant tout ce qui a été appris sur Terre.",
    baselineMetrics: {
      qualiteVie: 56,
      environnement: 50,
      budget: 65,
      inegalites: 60,
    },
    pastDecisions: [
      {
        id: "dec-mars-1",
        promo: "Promo 2025",
        question: "Quelle gouvernance pour les semences embarquées ?",
        chosenTitle: "Banque de semences en bien commun non brevetable",
        teamName: "Équipe Terre-1",
        summary: "Garantit l'accès libre aux variétés résistantes pour les promos suivantes.",
        date: "Avr. 2026",
      },
    ],
  },
];

export const QUESTS: Quest[] = [...CORE_QUESTS, ...EXPANDED_QUESTS];

export const DEMO_AGENT_RESPONSES: Record<string, AgentsResponse> = {
  // QUÊTE PRINCIPALE DE LA DÉMO : LA DEÛLE À LILLE
  "deule-baignable": {
    steps: [
      {
        id: "s1",
        agent: "Chercheur",
        title: "Cartographie de la qualité de l'eau de la Deûle",
        summary:
          "Soren identifie 3 points de rejet pluvial responsables de 72 % des pics bactériologiques après orage. Les berges calmes près de la Citadelle se prêtent à une phyto-épuration rapide.",
        decision_required: false,
      },
      {
        id: "s2",
        agent: "Ingénieure",
        title: "Bassin filtrant et ponton flottant modulaire",
        summary:
          "Nora dimensionne un ponton flottant en bois local bordé de bassins à roseaux capables de filtrer 450 m³/jour, relié à des capteurs qualité d'eau lisibles sur le quai.",
        decision_required: false,
      },
      {
        id: "s3",
        agent: "Designer",
        title: "Berges rafraîchies et accès universel depuis les quartiers",
        summary:
          "Mila dessine des gradins ombragés, des vestiaires sobres et des rampes PMR reliant directement les quartiers populaires au bord de l'eau.",
        decision_required: false,
      },
      {
        id: "s4",
        agent: "Juriste",
        title: "Arbitrage sur l'ouverture et le budget de phase 1",
        summary:
          "Thémis bloque le plan : impossible de financer en même temps la dépollution totale, la gratuité et un grand équipement central. Le Conseil humain doit trancher.",
        decision_required: true,
      },
      {
        id: "s5",
        agent: "Designer",
        title: "Pose du ponton sur la Deûle & carnet transmis à 2027",
        summary:
          "Mise à l'eau du premier ponton citoyen, affichage public de la qualité de l'eau et transmission du plan d'entretien à la promotion suivante.",
        decision_required: false,
      },
    ],
    decision: {
      question: "Comment ouvrir la baignade sur la Deûle dès la phase 1 ?",
      options: [
        {
          id: "A",
          title: "Gratuité totale & 3 pontons filtrants de quartier",
          description:
            "Répartir le budget en 3 pontons flottants gratuits avec bassins à roseaux accessibles à pied depuis les quartiers populaires, entretenus avec les écoles.",
          consequences: {
            qualiteVie: 18,
            environnement: 14,
            budget: -10,
            inegalites: 20,
            recit:
              "En 2036, la Deûle est devenue la plage populaire de Lille : l'eau claire reflète les arbres des berges, les 3 pontons sont gratuits et la température chute de 3 °C l'été.",
          },
        },
        {
          id: "B",
          title: "Sanctuaire écologique d'abord, baignade en 2029",
          description:
            "Consacrer 80 % du budget à la dépollution profonde des sédiments et aux zones humides avant d'ouvrir la nage au public dans 3 ans.",
          consequences: {
            qualiteVie: 8,
            environnement: 24,
            budget: -6,
            inegalites: 4,
            recit:
              "En 2036, la biodiversité aquatique de la Deûle a triplé et la rivière est baignable sans aucun bassin fermé, mais les habitants ont traversé trois étés caniculaires sans accès à l'eau.",
          },
        },
        {
          id: "C",
          title: "Grand bassin central cofinancé à entrée payante",
          description:
            "Construire une piscine fluviale emblématique au centre-ville avec entrée payante hors créneaux scolaires pour équilibrer les finances.",
          consequences: {
            qualiteVie: 12,
            environnement: 4,
            budget: 14,
            inegalites: -14,
            recit:
              "En 2036, le bassin central attire toute la métropole et équilibre son budget, mais les familles des quartiers éloignés se sentent exclues de la rivière.",
          },
        },
      ],
    },
  },

  "serre-mars": {
    steps: [
      {
        id: "s1",
        agent: "Chercheur",
        title: "Analyse du sol et de la glace de Jezero",
        summary:
          "Soren confirme la présence de glace d'eau à 1,4 m, mais les perchlorates imposent une décontamination biologique avant toute culture.",
        decision_required: false,
      },
      {
        id: "s2",
        agent: "Ingénieure",
        title: "Architecture du dôme géodésique pressurisé",
        summary:
          "Nora propose une double membrane + ceinture en régolithe fritté réduisant l'exposition aux radiations de 78 %.",
        decision_required: false,
      },
      {
        id: "s3",
        agent: "Designer",
        title: "Espace de culture et lieu de vie collectif",
        summary:
          "Mila organise 380 m² de terrasses végétales autour d'un bassin central pour nourrir l'équipe et préserver le lien humain.",
        decision_required: false,
      },
      {
        id: "s4",
        agent: "Juriste",
        title: "Arbitrage sur les ressources vitales",
        summary:
          "Thémis souligne que la tempête de poussière réduit le solaire de 55 %. Le Conseil doit choisir la priorité du système vital.",
        decision_required: true,
      },
      {
        id: "s5",
        agent: "Ingénieure",
        title: "Protocoles de résilience & transmission 2027",
        summary:
          "Calibration finale du réseau hydrique et transmission du carnet d'exploitation à la promotion suivante.",
        decision_required: false,
      },
    ],
    decision: {
      question: "Priorité à l'eau ou à l'énergie pour la serre martienne ?",
      options: [
        {
          id: "A",
          title: "Sanctuariser le cycle de l'eau",
          description:
            "Affecter 70 % de la capacité au recyclage en boucle fermée (98 % d'eau récupérée) et rationner l'éclairage pendant les tempêtes.",
          consequences: {
            qualiteVie: 12,
            environnement: 18,
            budget: -10,
            inegalites: 8,
            recit:
              "En 2036, la serre de Jezero est autonome en eau. Les récoltes ralentissent en hiver martien, mais aucune ration n'a jamais manqué.",
          },
        },
        {
          id: "B",
          title: "Maximiser l'énergie compacte",
          description:
            "Déployer un micro-réacteur dédié pour maintenir 100 % de lumière LED, au prix d'un forage d'eau plus intensif.",
          consequences: {
            qualiteVie: 16,
            environnement: -14,
            budget: -22,
            inegalites: -6,
            recit:
              "En 2036, la serre produit toute l'année, mais le coût énergétique limite l'accès aux nouvelles équipes et entame vite la poche de glace locale.",
          },
        },
        {
          id: "C",
          title: "Serre sobre partagée en 2 modules",
          description:
            "Scinder la serre en un module vital ultra-sobre et un module communautaire modulable selon les saisons.",
          consequences: {
            qualiteVie: 8,
            environnement: 14,
            budget: 6,
            inegalites: 15,
            recit:
              "En 2036, le double module sobre est devenu le modèle reproductible par toutes les équipes sans dépendance lourde.",
          },
        },
      ],
    },
  },
};

export function getDemoAgentResponse(questId: string, customTitle?: string): AgentsResponse {
  if (
    questId === "diagngrow-grandplace-patrimoine-immateriel" ||
    /diag.?n.?grow|immat[ée]riel/i.test(`${questId} ${customTitle ?? ""}`)
  ) {
    return {
      steps: [
        {
          id: "s1",
          agent: "Chercheur",
          title: "Cartographie & scoring de maturité PI (grille Diag n'Grow)",
          summary:
            "Inventaire complet des actifs incorporels (code source de l'algorithme, base de données propriétaire, dépôt de brevet, marque) et scoring des risques juridiques et techniques selon les principes OCDE.",
          decision_required: false,
        },
        {
          id: "s2",
          agent: "Ingénieure",
          title: "Valorisation croisée selon les 4 méthodes financières OCDE",
          summary:
            "Chiffrage multi-méthodes sur la plateforme Diag n'Grow : méthode des coûts (420 k€), comparables de marché (780 k€), redevances/licences (910 k€) et surprofits actualisés (1,15 M€).",
          decision_required: false,
        },
        {
          id: "s3",
          agent: "Designer",
          title: "Tableau de bord investisseurs & audit de confiance",
          summary:
            "Synthèse claire du score immatériel, de la matrice risques/maturité et de la fourchette de valorisation défendable face aux fonds d'investissement et aux experts-comptables.",
          decision_required: false,
        },
        {
          id: "s4",
          agent: "Juriste",
          title: "Arbitrage capital social vs levée de fonds vs licence IP Box",
          summary:
            "Dilemme stratégique : incorporer le logiciel en apport en nature au capital social pour muscler les fonds propres, négocier la levée de fonds sur la valorisation complète, ou structurer une licence dédiée (IP Box) ?",
          decision_required: true,
        },
        {
          id: "s5",
          agent: "Ingénieure",
          title: "Rapport d'évaluation opposable & feuille de route PI à 12 mois",
          summary:
            "Consolidation du rapport Diag n'Grow conforme OCDE, sécurisation des cessions de droits et préparation du data-room pour clôturer la levée de fonds de 1,5 M€.",
          decision_required: false,
        },
      ],
      decision: {
        question:
          "Comment structurer le capital immatériel de la startup avant sa levée de fonds de 1,5 M€ ?",
        options: [
          {
            id: "A",
            title: "Apport en nature du logiciel au capital social (420 k€ → fonds propres)",
            description:
              "Intégrer l'actif au bilan avec un rapport Diag n'Grow pour renforcer immédiatement les fonds propres et rassurer banques et investisseurs.",
            consequences: {
              qualiteVie: 12,
              environnement: 14,
              budget: 18,
              inegalites: 8,
              recit:
                "Les fonds propres bondissent sans sortie de cash : la startup sécurise un prêt bancaire non-dilutif et conclut sa levée de 1,5 M€ avec 15 % de dilution en moins.",
            },
          },
          {
            id: "B",
            title: "Levée sur valorisation globale croisée (redevances + surprofits)",
            description:
              "Garder les actifs hors-bilan et défendre une valorisation pré-money de 4,5 M€ appuyée sur le scoring OCDE Diag n'Grow.",
            consequences: {
              qualiteVie: 10,
              environnement: 16,
              budget: 22,
              inegalites: 6,
              recit:
                "Face aux investisseurs, le scoring objectif et les 4 méthodes OCDE mettent fin aux discussions subjectives : la levée est bouclée en 6 semaines à la valorisation cible.",
            },
          },
          {
            id: "C",
            title: "Contrat de licence & régime IP Box (fiscalité innovation à 10 %)",
            description:
              "Protéger brevet et logiciel dans une stratégie de licence encadrée pour optimiser la fiscalité R&D et sécuriser les transferts internationaux.",
            consequences: {
              qualiteVie: 14,
              environnement: 18,
              budget: 15,
              inegalites: 10,
              recit:
                "La propriété intellectuelle est blindée dès l'amorçage : la startup économise 120 k€ d'impôt via l'IP Box et réinvestit directement dans deux postes R&D à Lille.",
            },
          },
        ],
      },
    };
  }
  if (DEMO_AGENT_RESPONSES[questId]) {
    return DEMO_AGENT_RESPONSES[questId];
  }
  const quest = QUESTS.find((q) => q.id === questId);
  const resolvedTitle = customTitle || quest?.title || QUESTS[0].title;
  return {
    steps: [
      {
        id: "s1",
        agent: "Chercheur",
        title: "État des lieux et mesures terrain",
        summary: `Soren synthétise les données locales pour « ${resolvedTitle} » et cartographie les ressources mobilisables sur 10 ans.`,
        decision_required: false,
      },
      {
        id: "s2",
        agent: "Ingénieure",
        title: "Scénarios techniques sobres en ressources",
        summary:
          "Nora modélise trois architectures opérationnelles chiffrées en coût carbone, eau et maintenance locale.",
        decision_required: false,
      },
      {
        id: "s3",
        agent: "Designer",
        title: "Espaces partagés et usages quotidiens",
        summary:
          "Mila conçoit des aménagements accessibles, durables et faciles à s'approprier par les habitants.",
        decision_required: false,
      },
      {
        id: "s4",
        agent: "Juriste",
        title: "Dilemme de gouvernance et de priorité",
        summary:
          "Thémis met en lumière un arbitrage éthique entre vitesse de déploiement, justice sociale et résilience écologique.",
        decision_required: true,
      },
      {
        id: "s5",
        agent: "Ingénieure",
        title: "Feuille de route transmise à la promo 2027",
        summary:
          "Consolidation des choix votés par le Conseil et inscription de la trace sur la carte du monde.",
        decision_required: false,
      },
    ],
    decision: {
      question: `Quelle priorité fixer pour « ${resolvedTitle} » ?`,
      options: [
        {
          id: "A",
          title: "Priorité à la résilience écologique",
          description:
            "Investir d'abord dans les infrastructures vivantes et durables, quitte à déployer plus lentement.",
          consequences: {
            qualiteVie: 10,
            environnement: 22,
            budget: -10,
            inegalites: 8,
            recit:
              "Dix ans plus tard, le territoire résiste aux chocs climatiques et sert de modèle reproductible pour la promo suivante.",
          },
        },
        {
          id: "B",
          title: "Priorité à l'accès immédiat pour tous",
          description:
            "Déployer rapidement des solutions modulaires gratuites dans les zones les plus vulnérables.",
          consequences: {
            qualiteVie: 18,
            environnement: 6,
            budget: -14,
            inegalites: 20,
            recit:
              "Dix ans plus tard, la cohésion sociale a bondi et tous les habitants se sont approprié le projet, malgré des coûts d'entretien plus élevés.",
          },
        },
        {
          id: "C",
          title: "Pilote équilibré à budget maîtrisé",
          description:
            "Tester sur un périmètre réduit pendant 3 ans avant d'étendre grâce aux économies générées.",
          consequences: {
            qualiteVie: 8,
            environnement: 10,
            budget: 14,
            inegalites: 2,
            recit:
              "Dix ans plus tard, les finances sont saines et le modèle s'étend progressivement, sans rupture brutale.",
          },
        },
      ],
    },
  };
}

// 2 OBJETS PRÉ-GÉNÉRÉS POUR LA QUÊTE PRINCIPALE (DEÛLE À LILLE)
export const DEMO_SKETCH_OBJECTS: Sketch3DObject[] = [
  {
    id: "demo-ponton-flottant",
    name: "Ponton flottant en bois local",
    description:
      "Plateforme de baignade en chêne local sur flotteurs recyclés, dotée d'une échelle d'accès, de bancs ombragés et d'une balise lumineuse indiquant la qualité de l'eau en direct.",
    createdBy: "Maëlle",
    questId: "deule-baignable",
    primitives: [
      // Eau de la Deûle
      {
        type: "box",
        position: [0, 0.05, 0],
        scale: [4.4, 0.1, 3.0],
        color: "#0ea5e9",
        opacity: 0.72,
      },
      // Flotteurs latéraux
      {
        type: "cylinder",
        position: [-1.15, 0.18, 0],
        scale: [0.24, 2.2, 0.24],
        rotation: [1.57, 0, 0],
        color: "#334155",
      },
      {
        type: "cylinder",
        position: [1.15, 0.18, 0],
        scale: [0.24, 2.2, 0.24],
        rotation: [1.57, 0, 0],
        color: "#334155",
      },
      // Tablier bois
      {
        type: "box",
        position: [0, 0.36, 0],
        scale: [2.8, 0.15, 2.2],
        color: "#d99b52",
        roughness: 0.85,
      },
      // Bancs citoyens
      {
        type: "box",
        position: [-0.85, 0.56, -0.55],
        scale: [0.85, 0.22, 0.35],
        color: "#b47b38",
      },
      {
        type: "box",
        position: [0.85, 0.56, -0.55],
        scale: [0.85, 0.22, 0.35],
        color: "#b47b38",
      },
      // Bacs végétalisés de berge
      {
        type: "box",
        position: [-1.1, 0.54, 0.55],
        scale: [0.42, 0.26, 0.85],
        color: "#15803d",
      },
      {
        type: "box",
        position: [1.1, 0.54, 0.55],
        scale: [0.42, 0.26, 0.85],
        color: "#16a34a",
      },
      // Mât capteur qualité d'eau
      {
        type: "cylinder",
        position: [0, 1.05, -0.85],
        scale: [0.08, 1.3, 0.08],
        color: "#e8b959",
        metalness: 0.7,
      },
      {
        type: "sphere",
        position: [0, 1.75, -0.85],
        scale: [0.24, 0.24, 0.24],
        color: "#38d9e8",
      },
    ],
  },
  {
    id: "demo-bassin-filtrant",
    name: "Bassin phyto-filtrant à roseaux",
    description:
      "Lagune flottante en gradins remplie de pouzzolane, de roseaux et d'iris des marais qui purifient naturellement l'eau de la Deûle avant la zone de baignade.",
    createdBy: "Léo",
    questId: "deule-baignable",
    primitives: [
      // Plan d'eau
      {
        type: "box",
        position: [0, 0.05, 0],
        scale: [4.4, 0.1, 3.0],
        color: "#0284c7",
        opacity: 0.7,
      },
      // Cadre du bassin filtrant
      {
        type: "cylinder",
        position: [0, 0.24, 0],
        scale: [2.6, 0.28, 2.6],
        color: "#78716c",
        roughness: 0.9,
      },
      // Substrat filtrant + eau claire intérieure
      {
        type: "cylinder",
        position: [0, 0.36, 0],
        scale: [2.2, 0.12, 2.2],
        color: "#38bdf8",
      },
      // Touffes de roseaux / iris filtrants
      {
        type: "cone",
        position: [-0.65, 0.78, -0.35],
        scale: [0.42, 0.85, 0.42],
        color: "#16a34a",
      },
      {
        type: "cone",
        position: [0.55, 0.85, -0.25],
        scale: [0.45, 0.95, 0.45],
        color: "#22c55e",
      },
      {
        type: "cone",
        position: [-0.15, 0.72, 0.55],
        scale: [0.38, 0.75, 0.38],
        color: "#15803d",
      },
      {
        type: "cone",
        position: [0.45, 0.68, 0.45],
        scale: [0.34, 0.68, 0.34],
        color: "#4ade80",
      },
      // Passerelle d'observation en bois
      {
        type: "box",
        position: [0, 0.48, 1.45],
        scale: [1.5, 0.12, 0.65],
        color: "#d99b52",
      },
    ],
  },
];

export const STUDENT_PROFILES: Record<string, StudentProfile> = {
  maelle: {
    slug: "maelle",
    name: "Maëlle",
    promo: "Promo 2026",
    teamName: "Équipe Deûle",
    synthesis: "Maëlle sait faire converger un groupe divisé.",
    cognitiveProfile: {
      archetype: "Architecte du consensus",
      subtitle: "Intelligence collective · Facteur c",
      summary:
        "Fait émerger des décisions que personne n'aurait trouvées seul, en équilibrant la parole et les tensions.",
      scienceBasis: "Woolley & Malone (MIT, Science 2010) · OCDE Learning Compass 2030",
      strengths: ["Sensibilité sociale", "Arbitrage éthique", "Convergence d'équipe"],
    },
    radar: {
      questionner: 88,
      decider: 92,
      argumenter: 84,
      cooperer: 95,
      perseverer: 89,
    },
    questsCompleted: [
      {
        questId: "deule-baignable",
        title: "Rendre la Deûle baignable d'ici 2030",
        scale: "QUARTIER",
        rolePlayed: "Capitaine",
      },
      {
        questId: "cours-ecole-vegetalisees",
        title: "Végétaliser 12 cours d'école contre les canicules",
        scale: "QUARTIER",
        rolePlayed: "Voix des habitants",
      },
      {
        questId: "nourrir-ville-sans-pesticides",
        title: "Nourrir une ville de 100 000 habitants sans pesticides",
        scale: "PAYS",
        rolePlayed: "Gardien du futur",
      },
      {
        questId: "proteger-delta",
        title: "Protéger un delta menacé par la montée des eaux",
        scale: "PLANETE",
        rolePlayed: "Sceptique",
      },
    ],
    decisionsTaken: [
      {
        questTitle: "Rendre la Deûle baignable d'ici 2030",
        question: "Comment ouvrir la baignade sur la Deûle dès la phase 1 ?",
        choice: "Gratuité totale & 3 pontons filtrants de quartier",
        argument:
          "Si le quai devient payant, on perd les familles du quartier qui vivent le plus les canicules.",
        role: "Capitaine",
      },
      {
        questTitle: "Végétaliser 12 cours d'école contre les canicules",
        question: "Ouvrir les cours végétalisées aux habitants le week-end ?",
        choice: "Ouverture citoyenne les samedis d'été avec médiateurs de quartier",
        argument:
          "Une cour fraîche doit servir à tout le quartier quand l'école est fermée.",
        role: "Voix des habitants",
      },
      {
        questTitle: "Protéger un delta menacé par la montée des eaux",
        question: "Quelle priorité face aux crues de mousson ?",
        choice: "Ceinture de mangroves restaurées + écoles sur pilotis",
        argument:
          "Une digue en béton finit par casser ; la mangrove se renforce avec le temps.",
        role: "Sceptique",
      },
    ],
    handmadeObjects: [DEMO_SKETCH_OBJECTS[0]],
  },
  leo: {
    slug: "leo",
    name: "Léo",
    promo: "Promo 2026",
    teamName: "Équipe Deûle",
    synthesis: "Léo repère les angles morts avant tout le monde.",
    cognitiveProfile: {
      archetype: "Détecteur de failles",
      subtitle: "Pensée critique · Pré-mortem",
      summary:
        "Met chaque idée à l'épreuve du réel avant qu'elle ne soit lancée et débusque les biais cachés.",
      scienceBasis: "Kahneman (Système 2, 2011) · Gary Klein (Méthode Pré-Mortem, HBR)",
      strengths: ["Esprit critique", "Détection de biais", "Rigueur factuelle"],
    },
    radar: {
      questionner: 96,
      decider: 78,
      argumenter: 91,
      cooperer: 80,
      perseverer: 86,
    },
    questsCompleted: [
      {
        questId: "deule-baignable",
        title: "Rendre la Deûle baignable d'ici 2030",
        scale: "QUARTIER",
        rolePlayed: "Sceptique",
      },
      {
        questId: "friche-fives",
        title: "Transformer la friche de Fives en lieu de vie",
        scale: "QUARTIER",
        rolePlayed: "Sceptique",
      },
    ],
    decisionsTaken: [
      {
        questTitle: "Rendre la Deûle baignable d'ici 2030",
        question: "Qui gère les capteurs de qualité de l'eau ?",
        choice: "Réseau ouvert de capteurs citoyens entretenus par les écoles",
        argument:
          "Si personne ne peut vérifier les mesures en direct, personne n'osera se baigner.",
        role: "Sceptique",
      },
    ],
    handmadeObjects: [DEMO_SKETCH_OBJECTS[1]],
  },
  samira: {
    slug: "samira",
    name: "Samira",
    promo: "Promo 2026",
    teamName: "Équipe Deûle",
    synthesis: "Samira ramène toujours le débat à l'impact humain concret.",
    cognitiveProfile: {
      archetype: "Traductrice du réel",
      subtitle: "Empathie cognitive · Ancrage terrain",
      summary:
        "Relie les projets abstraits au vécu quotidien des habitants et donne une voix aux angles morts sociaux.",
      scienceBasis: "Salovey & Mayer (Intelligence émotionnelle) · OCDE Social-Emotional Skills",
      strengths: ["Empathie cognitive", "Plaidoyer concret", "Écoute active"],
    },
    radar: {
      questionner: 85,
      decider: 83,
      argumenter: 93,
      cooperer: 94,
      perseverer: 82,
    },
    questsCompleted: [
      {
        questId: "friche-fives",
        title: "Transformer la friche de Fives en lieu de vie",
        scale: "QUARTIER",
        rolePlayed: "Voix des habitants",
      },
      {
        questId: "deule-baignable",
        title: "Rendre la Deûle baignable d'ici 2030",
        scale: "QUARTIER",
        rolePlayed: "Voix des habitants",
      },
    ],
    decisionsTaken: [
      {
        questTitle: "Transformer la friche de Fives en lieu de vie",
        question: "Conserver la charpente métallique ou reconstruire en bois neuf ?",
        choice: "Réemploi intégral de la nef acier + îlots intérieurs en terre crue",
        argument:
          "Cette halle est l'histoire des familles de Fives : la garder donne un vrai ancrage.",
        role: "Voix des habitants",
      },
    ],
    handmadeObjects: [],
  },
  noah: {
    slug: "noah",
    name: "Noah",
    promo: "Promo 2026",
    teamName: "Équipe Deûle",
    synthesis: "Noah pense systématiquement à ce que la promo suivante trouvera.",
    cognitiveProfile: {
      archetype: "Stratège des communs",
      subtitle: "Pensée systémique · Neuroplasticité longue",
      summary:
        "Projette chaque choix à 10 ans et bâtit des solutions résilientes qui tiennent au-delà du court terme.",
      scienceBasis: "Elinor Ostrom (Nobel 2009, Communs) · Carol Dweck (Stanford, Growth Mindset)",
      strengths: ["Pensée systémique", "Endurance cognitive", "Vision à 10 ans"],
    },
    radar: {
      questionner: 87,
      decider: 85,
      argumenter: 82,
      cooperer: 88,
      perseverer: 95,
    },
    questsCompleted: [
      {
        questId: "nourrir-ville-sans-pesticides",
        title: "Nourrir une ville de 100 000 habitants sans pesticides",
        scale: "PAYS",
        rolePlayed: "Gardien du futur",
      },
      {
        questId: "foret-replanter",
        title: "Replanter un corridor forestier vivant",
        scale: "PLANETE",
        rolePlayed: "Gardien du futur",
      },
    ],
    decisionsTaken: [
      {
        questTitle: "Nourrir une ville de 100 000 habitants sans pesticides",
        question: "Comment financer la période de conversion de 3 ans des agriculteurs ?",
        choice: "Caisse alimentaire municipale + contrats de récolte garantis",
        argument:
          "Sans sécurité de revenu pendant 3 ans, aucune ferme ne peut tenir jusqu'à la promo 2027.",
        role: "Gardien du futur",
      },
    ],
    handmadeObjects: [],
  },
};
