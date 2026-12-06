import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QUESTS } from "@/data/quests";
import { getAIProvider } from "@/lib/ai-provider";
import { AgentName, ScaleLevel } from "@/lib/types";

const RequestSchema = z.object({
  message: z.string().trim().min(1).max(800),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "agent"]),
        content: z.string(),
      })
    )
    .max(12)
    .optional(),
  userRole: z.string().optional(),
});

const QuestProposalSchema = z.object({
  existingQuestId: z.string().optional(),
  title: z.string(),
  scale: z.enum(["QUARTIER", "PAYS", "PLANETE", "ESPACE"]),
  locationLabel: z.string(),
  context: z.string(),
  councilQuestion: z.string(),
  sponsor: z.string(),
  coordinates: z
    .object({
      lat: z.number(),
      lng: z.number(),
    })
    .optional(),
});

const QuestChatResponseSchema = z.object({
  agent: z.enum(["Ingénieure", "Chercheur", "Designer", "Juriste"]),
  reply: z.string().min(1),
  proposals: z.array(QuestProposalSchema).max(3).default([]),
  suggestions: z.array(z.string()).min(2).max(4),
});

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const FLAGSHIP_IDS = [
  "deule-baignable",
  "friche-fives",
  "cours-ecole-vegetalisees",
  "nourrir-ville-sans-pesticides",
  "proteger-delta",
  "serre-mars",
];

function selectRelevantQuests(queryText: string) {
  const normalizedQuery = normalizeText(queryText);
  const tokens = normalizedQuery
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const scored = QUESTS.map((q) => {
    let score = FLAGSHIP_IDS.includes(q.id) ? 1.5 : 0;
    const haystack = normalizeText(
      `${q.title} ${q.locationLabel} ${q.context} ${q.sponsor} ${q.sponsorType ?? ""} ${q.scale}`
    );
    const titleNorm = normalizeText(q.title);
    const locNorm = normalizeText(q.locationLabel);

    for (const token of tokens) {
      if (titleNorm.includes(token)) score += 4;
      if (locNorm.includes(token)) score += 3.5;
      if (haystack.includes(token)) score += 1.5;
    }

    if (
      normalizedQuery.includes("entreprise") &&
      q.sponsorType === "entreprise"
    ) {
      score += 4;
    }
    if (normalizedQuery.includes("mairie") && q.sponsorType === "mairie") {
      score += 3;
    }
    if (normalizedQuery.includes("mars") && q.scale === "ESPACE") {
      score += 5;
    }
    if (
      (normalizedQuery.includes("lune") || normalizedQuery.includes("lunaire")) &&
      q.planet === "moon"
    ) {
      score += 5;
    }
    if (normalizedQuery.includes("lille") && q.scale === "QUARTIER") {
      score += 3;
    }

    return { quest: q, score };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((item) => item.quest);

  return scored.map((q) => ({
    id: q.id,
    scale: q.scale,
    locationLabel: q.locationLabel,
    sponsorType: q.sponsorType ?? "association",
    sponsor: q.sponsor,
    title: q.title,
    context: q.context.length > 140 ? `${q.context.slice(0, 137)}…` : q.context,
  }));
}

function sanitizeChatResponse(parsed: QuestChatResponse): QuestChatResponse {
  const normalizedByTitle = new Map(
    QUESTS.map((q) => [normalizeText(q.title), q])
  );

  const proposals = parsed.proposals.slice(0, 3).map((p) => {
    let matched = p.existingQuestId
      ? QUESTS.find((q) => q.id === p.existingQuestId)
      : undefined;

    if (!matched && p.existingQuestId) {
      matched = normalizedByTitle.get(normalizeText(p.title));
    }

    if (matched) {
      return {
        ...p,
        existingQuestId: matched.id,
        scale: matched.scale,
        locationLabel: matched.locationLabel,
        sponsor: matched.sponsor,
        coordinates: matched.coordinates,
      };
    }

    const custom: QuestProposal = {
      title: p.title,
      scale: p.scale,
      locationLabel: p.locationLabel,
      context: p.context,
      councilQuestion: p.councilQuestion,
      sponsor: p.sponsor || "Atelier Odyssée · Quête co-créée avec l'IA (démo)",
      coordinates: p.coordinates ?? { lat: 50.6338, lng: 3.0215 },
    };
    return custom;
  });

  return {
    ...parsed,
    proposals,
    suggestions: parsed.suggestions.slice(0, 3),
  };
}

export type QuestProposal = z.infer<typeof QuestProposalSchema>;
export type QuestChatResponse = z.infer<typeof QuestChatResponseSchema>;

function questToProposal(
  questId: string,
  councilQuestion: string
): QuestProposal | null {
  const q = QUESTS.find((item) => item.id === questId);
  if (!q) return null;
  return {
    existingQuestId: q.id,
    title: q.title,
    scale: q.scale,
    locationLabel: q.locationLabel,
    context: q.context,
    councilQuestion,
    sponsor: q.sponsor,
    coordinates: q.coordinates,
  };
}

function buildDemoReply(message: string): QuestChatResponse {
  const lower = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  // 1. Overview: what types of quests can the AI propose?
  if (
    lower.includes("type") ||
    lower.includes("proposer") ||
    lower.includes("catalogue") ||
    lower.includes("exemple") ||
    lower.includes("quoi") ||
    lower.includes("comment ca marche")
  ) {
    const proposals = [
      questToProposal(
        "deule-baignable",
        "Comment ouvrir la baignade sur la Deûle sans exclure un quartier ?"
      ),
      questToProposal(
        "nourrir-ville-sans-pesticides",
        "Comment financer la transition agricole sans faire grimper le prix des cantines ?"
      ),
      questToProposal(
        "serre-mars",
        "Quelle ressource vitale sanctuariser en priorité pour la survie de la promo 2027 ?"
      ),
    ].filter((p): p is QuestProposal => Boolean(p));

    return {
      agent: "Designer",
      reply: `Dans **Odyssée**, je prépare le terrain technique avec Nora, Soren et Thémis — mais **c'est toujours votre équipe qui tranche** en Conseil.

Nous pouvons proposer des quêtes réelles sur **4 échelles** et **5 grands domaines** :
- **Quartier (Lille)** : eau et rivières urbaines (rendre la Deûle baignable), friches citoyennes (Fives Cail), cours d'école anti-canicule.
- **Pays (Hauts-de-France & France)** : alimentation locale sans pesticides, rénovation climatique de villages à +4 °C, mobilités douces.
- **Planète** : protection de deltas face à la montée des eaux, corridors forestiers et biodiversité.
- **Espace (Bonus)** : habitats autonomes et survie sobre sur Mars (débloqué après 3 quêtes terrestres).
- **Sur mesure** : dis-moi n'importe quel thème (vélo, IA à l'école, énergie, sport, culture) et je te génère une quête prête à lancer !`,
      proposals,
      suggestions: [
        "Montre-moi les quêtes locales à Lille",
        "Crée une quête sur mesure sur le vélo à Lille",
        "Une quête sur l'écologie & l'alimentation",
        "Explique-moi la quête bonus sur Mars",
      ],
    };
  }

  // 2. Local / Lille / Quartier / Deûle / Fives / École
  if (
    lower.includes("lille") ||
    lower.includes("quartier") ||
    lower.includes("deule") ||
    lower.includes("fives") ||
    lower.includes("ecole") ||
    lower.includes("local")
  ) {
    const proposals = [
      questToProposal(
        "deule-baignable",
        "Gratuité totale avec 3 pontons filtrants, sanctuaire jusqu'en 2029, ou grand bassin payant ?"
      ),
      questToProposal(
        "friche-fives",
        "Logements étudiants abordables, tiers-lieu culturel ou parc nourricier ouvert à tous ?"
      ),
      questToProposal(
        "cours-ecole-vegetalisees",
        "Prioriser les écoles les plus exposées aux îlots de chaleur ou répartir équitablement ?"
      ),
    ].filter((p): p is QuestProposal => Boolean(p));

    return {
      agent: "Ingénieure",
      reply: `Voici les **3 quêtes actives à l'échelle Quartier sur Lille**. Sur chacune, j'analyse l'hydraulique, la qualité des sols et les coûts avec Soren — puis tout s'arrête dès qu'un choix d'équité ou d'usage se pose pour les habitants :

- **Quai de la Deûle** : 3 scénarios d'accès à l'eau et pose d'un ponton flottant en 3D.
- **Fives Cail** : réinventer une ancienne halle industrielle en lieu vivant.
- **Vieux-Lille** : transformer 12 cours bitumées en îlots de fraîcheur.`,
      proposals,
      suggestions: [
        "Crée une nouvelle quête à Lille sur les mobilités douces",
        "Quelles quêtes existent à l'échelle Pays ?",
        "Comment l'IA s'arrête-t-elle pendant une quête ?",
      ],
    };
  }

  // 3. Pays / Alimentation / Agriculture / Village / Canicule / Climat France
  if (
    lower.includes("pays") ||
    lower.includes("france") ||
    lower.includes("alimentation") ||
    lower.includes("pesticide") ||
    lower.includes("agric") ||
    lower.includes("village") ||
    lower.includes("canicule") ||
    lower.includes("ecologie")
  ) {
    const proposals = [
      questToProposal(
        "nourrir-ville-sans-pesticides",
        "Subventionner la conversion bio via la cantine ou créer une régie agricole municipale ?"
      ),
      questToProposal(
        "renover-village-canicule",
        "Rénovation énergétique ciblée des logements vulnérables ou ombrage collectif du bourg ?"
      ),
    ].filter((p): p is QuestProposal => Boolean(p));

    return {
      agent: "Chercheur",
      reply: `À l'échelle **Pays**, nos quêtes relient les bassins agricoles et les communes face au choc climatique :

- **Bassin d'Arras** : nourrir 100 000 habitants sans pesticides en arbitrant entre prix de la cantine et revenu des fermes.
- **Val de Loire** : adapter un village entier à +4 °C avec matériaux biosourcés et îlots de fraîcheur.

Tu peux entrer directement dans l'une de ces quêtes ou me demander d'en inventer une pour ton territoire !`,
      proposals,
      suggestions: [
        "Voir les quêtes à l'échelle Planète",
        "Crée une quête sur l'énergie solaire dans un lycée",
        "Montre-moi les quêtes locales à Lille",
      ],
    };
  }

  // 4. Planète / Monde / Océan / Forêt / Delta
  if (
    lower.includes("planete") ||
    lower.includes("monde") ||
    lower.includes("foret") ||
    lower.includes("delta") ||
    lower.includes("ocean") ||
    lower.includes("biodivers")
  ) {
    const proposals = [
      questToProposal(
        "proteger-delta",
        "Restaurer les mangroves sur 15 ans ou construire une digue rapide qui déplace des hameaux ?"
      ),
      questToProposal(
        "foret-replanter",
        "Essences locales à croissance lente ou mix agroforestier avec les communautés ?"
      ),
    ].filter((p): p is QuestProposal => Boolean(p));

    return {
      agent: "Juriste",
      reply: `À l'échelle **Planète**, les arbitrages humains deviennent géographiques et intergénérationnels : qui protège-t-on en premier, et quel droit commun transmet-on à la promotion 2027 ?

Voici les deux grandes expéditions terrestres disponibles sur le globe 3D :`,
      proposals,
      suggestions: [
        "Explique-moi la quête bonus sur Mars",
        "Revenir aux quêtes locales à Lille",
        "Crée une quête sur la protection des océans",
      ],
    };
  }

  // 5. Espace / Lune / Mars
  if (
    lower.includes("mars") ||
    lower.includes("espace") ||
    lower.includes("lune") ||
    lower.includes("spatial") ||
    lower.includes("bonus")
  ) {
    const lune = questToProposal(
      "esp-lune-shackleton-eau",
      "Faut-il réserver la glace d'eau du Pôle Sud lunaire à la science commune ou autoriser son usage industriel ?"
    );
    const mars = questToProposal(
      "serre-mars",
      "Sanctuariser le cycle de l'eau, maximiser l'énergie compacte ou partager une serre sobre en 2 modules ?"
    );

    return {
      agent: "Ingénieure",
      reply: `L'**Espace** est la **Dernière frontière (niveau bonus)** d'Odyssée : il relie des quêtes sur la **Lune** (cratère Shackleton, face cachée, nuit lunaire) et sur **Mars** (Cratère Jezero, Valles Marineris).

Nos 4 agents modélisent les contraintes extrêmes, puis la classe tranche le vrai dilemme de gouvernance et de survie commune.`,
      proposals: [lune, mars].filter((p): p is QuestProposal => Boolean(p)),
      suggestions: [
        "Voir les quêtes sur la Lune",
        "Quels autres types de quêtes peux-tu proposer ?",
        "Montre-moi les quêtes locales à Lille",
      ],
    };
  }

  // 6. Custom / Sur mesure quest synthesizer
  const cleanTopic = message
    .replace(/^(cr[eé]e|propose|invente|imagine|fais|lance)\s+(moi\s+)?(une\s+)?qu[eê]te\s*(sur\s*mesure\s*)?(sur|pour|autour\s+de)?/i, "")
    .trim();
  const topicLabel = cleanTopic.length > 3 ? cleanTopic : message.trim();
  const capitalizedTopic =
    topicLabel.charAt(0).toUpperCase() + topicLabel.slice(1);

  let inferredScale: ScaleLevel = "QUARTIER";
  let inferredLocation = "Lille · EuraTechnologies & quartiers";
  let coords = { lat: 50.6338, lng: 3.0215 };
  let agent: AgentName = "Designer";

  if (
    lower.includes("france") ||
    lower.includes("region") ||
    lower.includes("pays") ||
    lower.includes("territoire") ||
    lower.includes("lycee")
  ) {
    inferredScale = "PAYS";
    inferredLocation = "Hauts-de-France · Territoire pilote";
    coords = { lat: 50.35, lng: 2.85 };
    agent = "Juriste";
  } else if (
    lower.includes("ocean") ||
    lower.includes("monde") ||
    lower.includes("planete") ||
    lower.includes("climat")
  ) {
    inferredScale = "PLANETE";
    inferredLocation = "Terre · Réseau coopératif";
    coords = { lat: 36.5, lng: -5.2 };
    agent = "Chercheur";
  } else if (lower.includes("lune") || lower.includes("orbite")) {
    inferredScale = "ESPACE";
    inferredLocation = "Orbite & Dernière frontière";
    coords = { lat: 12.4, lng: 42.0 };
    agent = "Ingénieure";
  }

  const customProposal: QuestProposal = {
    title: `${capitalizedTopic.slice(0, 68)} : décider ensemble d'un projet réel`,
    scale: inferredScale,
    locationLabel: inferredLocation,
    context: `À partir de ta demande (« ${message.trim()} »), l'équipe IA modélise les contraintes techniques, écologiques et budgétaires. Dès que deux visions citoyennes s'opposent, les agents s'arrêtent pour laisser la classe débattre au Conseil.`,
    councilQuestion: `Quel équilibre privilégier pour « ${topicLabel.slice(0, 56)} » entre rapidité d'impact, accessibilité à tous et sobriété à 10 ans ?`,
    sponsor: "Atelier Odyssée · Quête co-créée avec l'IA (démo)",
    coordinates: coords,
  };

  return {
    agent,
    reply: `Excellente piste ! Voici comment **Odyssée** peut transformer « **${topicLabel}** » en une véritable quête jouable :

- **Ce que fait l'IA** : Nora chiffre l'infrastructure, Soren vérifie l'impact terrain, Mila dessine les usages du quotidien et Thémis cadre les règles communes.
- **Ce que décident les humains** : votre équipe vote en Conseil sur l'arbitrage clé, découvre les conséquences sur 10 ans et grave la trace sur la carte.

Tu peux **ajouter cette quête à la carte et la lancer tout de suite** ci-dessous !`,
    proposals: [customProposal],
    suggestions: [
      "Quels autres types de quêtes peux-tu proposer ?",
      "Montre-moi les quêtes locales à Lille",
      "Une quête sur l'IA à l'école",
    ],
  };
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsedReq = RequestSchema.safeParse(raw);
    if (!parsedReq.success) {
      return NextResponse.json(
        { error: "Message invalide", details: parsedReq.error.flatten() },
        { status: 400 }
      );
    }

    const { message, history = [], userRole } = parsedReq.data;
    const provider = getAIProvider();

    if (!provider) {
      return NextResponse.json({
        mode: "demo",
        data: buildDemoReply(message),
      });
    }

    const catalogStats = {
      total: QUESTS.length,
      quartier: QUESTS.filter((q) => q.scale === "QUARTIER").length,
      pays: QUESTS.filter((q) => q.scale === "PAYS").length,
      planete: QUESTS.filter((q) => q.scale === "PLANETE").length,
      espace: QUESTS.filter((q) => q.scale === "ESPACE").length,
      entreprises: QUESTS.filter((q) => q.sponsorType === "entreprise").length,
    };

    const relevantQuests = selectRelevantQuests(
      `${history.map((h) => h.content).join(" ")} ${message}`
    );
    const catalogContext = relevantQuests
      .map(
        (q) =>
          `- id="${q.id}" | ${q.scale} | ${q.locationLabel} | ${q.sponsorType} (${q.sponsor}) | "${q.title}" — ${q.context}`
      )
      .join("\n");

    const systemPrompt = `Tu es l'équipe de 4 guides IA d'Odyssée ("L'école des quêtes").
Agents disponibles (choisis le plus pertinent pour le sujet) :
- "Ingénieure" (Nora) : technique, eau, énergie, infrastructure, spatial (Lune & Mars).
- "Chercheur" (Soren) : écologie, climat, agriculture, données, santé.
- "Designer" (Mila) : usages, école, ville, mobilité, orientation, co-design.
- "Juriste" (Thémis) : équité, budget, règles communes, charte 0 pub des entreprises à mission.

Règle d'or d'Odyssée : l'IA éclaire, chiffre et prépare les scénarios techniques, mais les humains débattent et tranchent au Conseil. Chaque quête porte un vrai dilemme où deux valeurs légitimes s'opposent.

Catalogue complet (${catalogStats.total} quêtes : ${catalogStats.quartier} Quartier, ${catalogStats.pays} Pays, ${catalogStats.planete} Planète, ${catalogStats.espace} Espace bonus ; dont ${catalogStats.entreprises} sponsorisées par des entreprises sous charte 0 pub).
Quêtes les plus pertinentes pour la demande actuelle :
${catalogContext}

Consignes strictes de pertinence :
1. Réponds directement, concrètement et en français naturel à la demande exacte de l'utilisateur (zéro réponse générique, zéro remplissage marketing).
2. Sois concis et lisible dans un panneau de chat étroit : 2 à 5 phrases claires (ou 3 puces courtes '- ' max).
3. Pour "proposals" (0 à 3 cartes maximum) :
   - Si l'utilisateur salue ou pose une question conceptuelle sans demander de quête précise : retourne [] ou 1 seule carte vraiment pertinente.
   - S'il cherche des quêtes existantes (lieu, thème, entreprises, Lille, France, Lune, Mars) : recommande 1 à 3 quêtes tirées de la liste ci-dessus avec leur "existingQuestId" exact.
   - S'il veut inventer ou créer une quête sur un sujet précis absent de la liste : génère 1 seule quête sur mesure crédible (OMETS "existingQuestId"), avec un vrai dilemme de Conseil équilibré et des coordonnées réalistes.
4. Pour "suggestions" : propose 2 ou 3 relances courtes (< 45 caractères), directement liées au sujet traité.
5. Rôle de l'utilisateur : ${userRole ?? "Élève"}.

Retourne EXCLUSIVEMENT un objet JSON valide respectant ce schéma exact :
{
  "agent": "Ingénieure" | "Chercheur" | "Designer" | "Juriste",
  "reply": "texte clair avec paragraphes ou puces '- '",
  "proposals": [
    {
      "existingQuestId": "id exact uniquement si quête existante ci-dessus, sinon omettre",
      "title": "Titre court et concret",
      "scale": "QUARTIER" | "PAYS" | "PLANETE" | "ESPACE",
      "locationLabel": "Échelle · Ville / Lieu",
      "context": "2 phrases concrètes sur l'enjeu terrain",
      "councilQuestion": "Vraie question de dilemme pour le Conseil humain",
      "sponsor": "Nom du porteur (mairie, asso ou entreprise · démo)",
      "coordinates": { "lat": 50.63, "lng": 3.05 }
    }
  ],
  "suggestions": ["Relance courte 1", "Relance courte 2"]
}`;

    const trimmedHistory = history.slice(-6);
    const lastTurn = trimmedHistory[trimmedHistory.length - 1];
    const priorHistory =
      lastTurn &&
      lastTurn.role === "user" &&
      lastTurn.content.trim() === message.trim()
        ? trimmedHistory.slice(0, -1)
        : trimmedHistory;

    const modelHistory = priorHistory.map((h) => ({
      role: (h.role === "agent" ? "model" : "user") as "user" | "model",
      text: h.content,
    }));

    try {
      const jsonText = await provider.generateJSON({
        system: systemPrompt,
        userText: message,
        history: modelHistory,
        temperature: 0.45,
        maxTokens: 1500,
      });
      const validated = QuestChatResponseSchema.parse(JSON.parse(jsonText));
      return NextResponse.json({
        mode: "live",
        provider: provider.name,
        data: sanitizeChatResponse(validated),
      });
    } catch (err) {
      console.error("[quest-chat] AI provider error:", err);
      return NextResponse.json({
        mode: "demo-fallback",
        data: buildDemoReply(message),
      });
    }
  } catch (err) {
    return NextResponse.json(
      {
        error: "Erreur serveur sur /api/quest-chat",
        message: err instanceof Error ? err.message : "Erreur inconnue",
      },
      { status: 500 }
    );
  }
}
