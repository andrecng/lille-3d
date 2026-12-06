import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAIProvider } from "@/lib/ai-provider";
import { AgentName, CreatorAccountType, ScaleLevel } from "@/lib/types";

const QuestDraftSchema = z.object({
  title: z.string().min(4).max(140),
  scale: z.enum(["QUARTIER", "PAYS", "PLANETE", "ESPACE"]),
  locationLabel: z.string().min(2).max(120),
  coordinates: z.object({
    lat: z.number(),
    lng: z.number(),
  }),
  context: z.string().min(12).max(1000),
  councilQuestion: z.string().min(8).max(320),
  readiness: z.enum(["brouillon", "pret"]),
  charterOk: z.boolean().default(true),
  charterNote: z.string().max(240).optional(),
});

const RequestSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "agent"]),
        content: z.string(),
      })
    )
    .max(14)
    .optional(),
  partner: z.object({
    displayName: z.string(),
    organization: z.string(),
    accountType: z.enum(["mairie", "association", "institution", "entreprise"]),
    roleLabel: z.string().optional(),
  }),
  currentDraft: QuestDraftSchema.nullable().optional(),
});

const PartnerQuestChatResponseSchema = z.object({
  agent: z.enum(["Ingénieure", "Chercheur", "Designer", "Juriste"]),
  reply: z.string().min(1),
  draft: QuestDraftSchema.nullable().optional(),
  suggestions: z.array(z.string()).min(2).max(4),
});

export type PartnerQuestDraft = z.infer<typeof QuestDraftSchema>;
export type PartnerQuestChatResponse = z.infer<
  typeof PartnerQuestChatResponseSchema
>;

interface SpotPreset {
  keywords: string[];
  label: string;
  lat: number;
  lng: number;
  scale: ScaleLevel;
}

const KNOWN_SPOTS: SpotPreset[] = [
  {
    keywords: ["rihour", "grand place", "grand'place", "centre"],
    label: "Place Rihour · Lille Centre",
    lat: 50.6357,
    lng: 3.0627,
    scale: "QUARTIER",
  },
  {
    keywords: ["citadelle", "deule", "bois de boulogne", "berge"],
    label: "Citadelle & Berges de la Deûle · Lille",
    lat: 50.6406,
    lng: 3.0472,
    scale: "QUARTIER",
  },
  {
    keywords: ["fives", "cail"],
    label: "Quartier de Fives · Lille",
    lat: 50.6318,
    lng: 3.0915,
    scale: "QUARTIER",
  },
  {
    keywords: ["vieux-lille", "vieux lille", "cathedrale", "treille"],
    label: "Vieux-Lille · Cathédrale",
    lat: 50.6401,
    lng: 3.0623,
    scale: "QUARTIER",
  },
  {
    keywords: ["wazemmes", "marche", "gambetta"],
    label: "Wazemmes · Place du Marché",
    lat: 50.6269,
    lng: 3.0497,
    scale: "QUARTIER",
  },
  {
    keywords: ["euralille", "gare", "flandres", "europe"],
    label: "Euralille · Gare Lille-Flandres",
    lat: 50.6367,
    lng: 3.0715,
    scale: "QUARTIER",
  },
  {
    keywords: ["republique", "beaux-arts", "beaux arts"],
    label: "République / Beaux-Arts · Lille",
    lat: 50.6311,
    lng: 3.0632,
    scale: "QUARTIER",
  },
  {
    keywords: ["vauban", "universite", "universitaire", "esquermes"],
    label: "Vauban · Quartier Universitaire",
    lat: 50.6332,
    lng: 3.0458,
    scale: "QUARTIER",
  },
  {
    keywords: ["euratechnologies", "bois-blancs", "bois blancs"],
    label: "Bois-Blancs / EuraTechnologies · Lille",
    lat: 50.6335,
    lng: 3.0205,
    scale: "QUARTIER",
  },
  {
    keywords: ["roubaix", "tourcoing", "villeneuve", "mel", "metropole"],
    label: "Métropole Européenne de Lille",
    lat: 50.6927,
    lng: 3.1746,
    scale: "QUARTIER",
  },
  {
    keywords: ["hauts-de-france", "region", "arras", "dunkerque", "france", "pays", "national"],
    label: "Hauts-de-France · Territoire pilote",
    lat: 50.291,
    lng: 2.7775,
    scale: "PAYS",
  },
  {
    keywords: ["planete", "monde", "ocean", "mediterranee", "europe", "amazonie", "foret"],
    label: "Bassin européen · Réseau coopératif",
    lat: 43.2965,
    lng: 5.3698,
    scale: "PLANETE",
  },
  {
    keywords: ["lune", "lunaire", "shackleton"],
    label: "Lune · Pôle Sud (Cratère Shackleton)",
    lat: -89.5,
    lng: 0.0,
    scale: "ESPACE",
  },
  {
    keywords: ["mars", "martien", "espace", "orbite", "spatial"],
    label: "Mars · Cratère Jezero",
    lat: 18.38,
    lng: 77.58,
    scale: "ESPACE",
  },
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function detectSpot(text: string): SpotPreset | null {
  const norm = normalize(text);
  for (const spot of KNOWN_SPOTS) {
    if (spot.keywords.some((kw) => norm.includes(kw))) {
      return spot;
    }
  }
  return null;
}

function pickAgent(text: string, accountType: CreatorAccountType): AgentName {
  const norm = normalize(text);
  if (
    /eau|energie|chaleur|solaire|batiment|velo|transport|infrastructure|serveur|mars|lune|capteur/.test(
      norm
    )
  ) {
    return "Ingénieure";
  }
  if (
    /biodiversite|arbre|plante|climat|canicule|fraicheur|agriculture|cantine|sol|pesticide|ecologie/.test(
      norm
    )
  ) {
    return "Chercheur";
  }
  if (
    /budget|charte|regle|equite|gratuit|tarif|pub|droit|accessibilite|pmr|partage/.test(
      norm
    )
  ) {
    return "Juriste";
  }
  if (accountType === "entreprise") return "Juriste";
  return "Designer";
}

function cleanSnippet(message: string): string {
  return message
    .replace(
      /^(on\s+voudrait|je\s+voudrais|nous\s+voulons|on\s+veut|j['’]aimerais|je\s+veux|il\s+faudrait|peux[- ]tu|propose[- ]moi|cr[eé]e[- ]moi)\s+/i,
      ""
    )
    .replace(/[.?!]+$/, "")
    .trim();
}

function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function buildDemoPartnerReply(
  message: string,
  partner: z.infer<typeof RequestSchema>["partner"],
  currentDraft?: PartnerQuestDraft | null
): PartnerQuestChatResponse {
  const norm = normalize(message);
  const spot = detectSpot(message);
  const agent = pickAgent(message, partner.accountType);

  // Check if user is asking to refine an existing draft
  if (currentDraft) {
    const updated: PartnerQuestDraft = { ...currentDraft };
    const changes: string[] = [];

    if (spot) {
      updated.locationLabel = spot.label;
      updated.coordinates = { lat: spot.lat, lng: spot.lng };
      updated.scale = spot.scale;
      changes.push(`le lieu (**${spot.label}**)`);
    }

    if (norm.includes("echelle pays") || norm.includes("a l'echelle pays") || norm.includes("france")) {
      updated.scale = "PAYS";
      changes.push("l'échelle (**Pays**)");
    } else if (norm.includes("echelle planete") || norm.includes("mondial")) {
      updated.scale = "PLANETE";
      changes.push("l'échelle (**Planète**)");
    } else if (norm.includes("echelle espace") || norm.includes("mars") || norm.includes("lune")) {
      updated.scale = "ESPACE";
      changes.push("l'échelle (**Espace**)");
    } else if (norm.includes("echelle quartier") || norm.includes("local")) {
      updated.scale = "QUARTIER";
      changes.push("l'échelle (**Quartier**)");
    }

    if (norm.includes("titre") && message.length > 14) {
      const cleanedTitle = cleanSnippet(
        message.replace(/.*titre\s*[:=»"]?\s*/i, "")
      ).replace(/[«»"]/g, "");
      if (cleanedTitle.length >= 6) {
        updated.title = capitalize(cleanedTitle.slice(0, 110));
        changes.push("le titre");
      }
    }

    if (
      norm.includes("dilemme") ||
      norm.includes("conseil") ||
      norm.includes("contrainte") ||
      norm.includes("budget") ||
      norm.includes("habitant") ||
      norm.includes("commercant") ||
      norm.includes("ajout") ||
      changes.length === 0
    ) {
      const addition = message.trim();
      if (!updated.context.toLowerCase().includes(addition.toLowerCase().slice(0, 24))) {
        updated.context = `${updated.context} Précision de ${partner.organization} : ${addition}`.slice(
          0,
          950
        );
      }
      if (norm.includes("budget") || norm.includes("cout") || norm.includes("prix")) {
        updated.councilQuestion =
          "Comment financer ce projet sans alourdir la facture des habitants ni sacrifier l'ambition écologique ?";
      } else if (norm.includes("commercant") || norm.includes("livraison") || norm.includes("voiture")) {
        updated.councilQuestion =
          "Comment apaiser et végétaliser l'espace public tout en maintenant l'accès des commerces, riverains et secours ?";
      } else if (norm.includes("dilemme") && addition.length > 15) {
        updated.councilQuestion = capitalize(
          cleanSnippet(addition.replace(/.*dilemme\s*[:=»"]?\s*/i, ""))
        ).replace(/\??$/, " ?");
      }
      changes.push("le contexte et l'arbitrage du Conseil");
    }

    updated.readiness = "pret";
    updated.charterOk = true;

    return {
      agent,
      reply: `Parfait, j'ai mis à jour ${changes.join(" et ")} dans votre brouillon pour **${partner.organization}**.

La fiche respecte la **Charte éducative Odyssée** (intérêt général, zéro contenu publicitaire, arbitrage ouvert aux élèves). Vous pouvez la **publier directement sur la carte** ci-dessous ou encore affiner un point.`,
      draft: updated,
      suggestions: [
        "Rends le dilemme plus concret",
        "Ajoute une contrainte de budget",
        "Change le lieu pour Wazemmes",
      ],
    };
  }

  // First turn: greeting or very vague message
  if (
    message.trim().length < 18 &&
    /^(bonjour|salut|hello|coucou|aide|comment|oui|ok)/.test(norm)
  ) {
    return {
      agent: "Designer",
      reply: `Bonjour ${partner.displayName} ! Ravie de co-construire une quête avec **${partner.organization}**.

Racontez-moi simplement en quelques mots :
- **Le problème réel** sur votre terrain (lieu, public concerné).
- **La tension ou le dilemme** que les élèves devront arbitrer en Conseil (ex. rapidité vs budget, usages qui s'opposent).

Je structure toute la fiche et les coordonnées GPS pour vous !`,
      draft: null,
      suggestions:
        partner.accountType === "entreprise"
          ? [
              "Lancer un défi réemploi avec des lycéens à Lille",
              "Décarboner nos livraisons en vélo-cargo dans le centre",
              "Récupérer la chaleur fatale pour chauffer un équipement",
            ]
          : [
              "Créer un îlot de fraîcheur piéton Place Rihour",
              "Relier Wazemmes à la Citadelle par une trame verte",
              "Végétaliser une cour d'école à Fives avec les riverains",
            ],
    };
  }

  // Build an initial structured draft from the partner's description
  const snippet = cleanSnippet(message);
  const resolvedSpot: Omit<SpotPreset, "keywords"> = spot ?? {
    label: "Grand'Place · Lille Centre",
    lat: 50.6369,
    lng: 3.0635,
    scale: "QUARTIER",
  };

  let title = capitalize(snippet.slice(0, 86));
  if (title.length < 12) {
    title = `Défi territorial : ${title} (${resolvedSpot.label.split("·")[0].trim()})`;
  }

  let councilQuestion = `Quel équilibre choisir pour « ${snippet.slice(0, 58)} » entre impact rapide, équité d'accès et sobriété à long terme ?`;
  if (/fraicheur|chaleur|canicule|arbre|vegetal/.test(norm)) {
    councilQuestion =
      "Comment rafraîchir durablement cet espace tout en préservant l'accès PMR, les usages quotidiens et le budget communal ?";
  } else if (/velo|mobilite|livraison|cargo|transport/.test(norm)) {
    councilQuestion =
      "Comment basculer vers des mobilités décarbonées sans pénaliser les habitants éloignés ni les petits commerces ?";
  } else if (/reemploi|repar|dechet|circulaire|materiel|ordinateur/.test(norm)) {
    councilQuestion =
      "Comment organiser une filière locale de réemploi autonome et ouverte à tous sans dépendre d'un seul acteur ?";
  } else if (/biodivers|trame|nature|oiseau|eau|deule/.test(norm)) {
    councilQuestion =
      "Faut-il sanctuariser une partie du site pour le vivant ou privilégier des aménagements partagés avec les habitants ?";
  }

  const context = `${partner.organization} soumet un défi concret à ${resolvedSpot.label} : ${capitalize(
    snippet
  )}. Les agents IA d'Odyssée chiffrent les contraintes techniques, écologiques et budgétaires, puis le Conseil des élèves tranche l'arbitrage humain.`;

  const isPromoFlag = /vendre|promo|reduction|publicite|acheter notre produit/i.test(
    norm
  );

  const draft: PartnerQuestDraft = {
    title,
    scale: resolvedSpot.scale,
    locationLabel: resolvedSpot.label,
    coordinates: { lat: resolvedSpot.lat, lng: resolvedSpot.lng },
    context,
    councilQuestion,
    readiness: isPromoFlag ? "brouillon" : "pret",
    charterOk: !isPromoFlag,
    charterNote: isPromoFlag
      ? "Attention à la Charte Odyssée : reformulons l'enjeu autour de l'intérêt général, sans mise en avant commerciale."
      : "Conforme à la Charte Odyssée : intérêt général, 0 pub, débat ouvert.",
  };

  return {
    agent,
    reply: `Excellente base pour **${partner.organization}** ! J'ai structuré une première version de votre quête à **${resolvedSpot.label}** avec un dilemme prêt pour le Conseil des élèves.

Vérifiez la carte ci-dessous : vous pouvez **la publier tout de suite** ou me dire ce que vous souhaitez ajuster (lieu exact, contrainte de budget, public visé).`,
    draft,
    suggestions: [
      "Précise le lieu à Fives",
      "Ajoute une contrainte de budget et d'accès PMR",
      "Passe la quête à l'échelle Pays",
    ],
  };
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsedReq = RequestSchema.safeParse(raw);
    if (!parsedReq.success) {
      return NextResponse.json(
        { error: "Requête invalide", details: parsedReq.error.flatten() },
        { status: 400 }
      );
    }

    const { message, history = [], partner, currentDraft } = parsedReq.data;
    const provider = getAIProvider();

    if (!provider) {
      return NextResponse.json({
        mode: "demo",
        data: buildDemoPartnerReply(message, partner, currentDraft),
      });
    }

    const draftContext = currentDraft
      ? `Brouillon actuel de la quête (à conserver et faire évoluer selon les demandes du partenaire) :
${JSON.stringify(currentDraft, null, 2)}`
      : "Aucun brouillon n'est encore structuré.";

    const systemPrompt = `Tu es l'équipe de 4 guides IA d'Odyssée ("L'école des quêtes") qui aide un partenaire habilité à déposer une vraie quête territoriale par la conversation, au lieu de remplir un formulaire.

Partenaire connecté :
- Organisation : ${partner.organization}
- Type de structure : ${partner.accountType}
- Référent : ${partner.displayName}${partner.roleLabel ? ` (${partner.roleLabel})` : ""}

Agents disponibles (choisis le plus adapté à la réponse) :
- "Ingénieure" (Nora) : technique, eau, énergie, mobilité, infrastructures, numérique sobre, spatial.
- "Chercheur" (Soren) : écologie, climat, biodiversité, agriculture, santé.
- "Designer" (Mila) : usages, ville, école, co-design citoyen, espaces publics.
- "Juriste" (Thémis) : équité, budget, règles communes, Charte éducative Odyssée (0 pub, intérêt général).

${draftContext}

Repères GPS utiles à Lille :
- Grand'Place / Centre : 50.6369, 3.0635
- Place Rihour : 50.6357, 3.0627
- Citadelle / Berges de la Deûle : 50.6406, 3.0472
- Quartier de Fives : 50.6318, 3.0915
- Vieux-Lille : 50.6401, 3.0623
- Wazemmes : 50.6269, 3.0497
- Euralille / Gare Lille-Flandres : 50.6367, 3.0715
- République / Beaux-Arts : 50.6311, 3.0632
- Vauban : 50.6332, 3.0458
- Bois-Blancs / EuraTechnologies : 50.6335, 3.0205

Règles strictes :
1. Réponds en français naturel, chaleureux, concis et efficace (2 à 4 phrases max, ou 3 puces courtes).
2. Dès que le partenaire donne une idée ou un problème terrain, génère ou mets à jour "draft" immédiatement pour qu'il voie sa quête prendre forme en direct sans remplir de formulaire.
3. Si le partenaire salue simplement sans encore donner de sujet, mets "draft": null et pose 1 ou 2 questions simples pour lancer la co-création.
4. Chaque quête Odyssée doit contenir un vrai dilemme humain pour le Conseil des élèves (deux valeurs légitimes en tension) et respecter la Charte éducative (intérêt général, zéro contenu publicitaire). Si la demande semble publicitaire, mets "charterOk": false, "readiness": "brouillon" et propose une reformulation d'intérêt général dans "charterNote".
5. Dès que le titre, le lieu, le contexte et le dilemme sont cohérents, mets "readiness": "pret" afin que le partenaire puisse publier en un clic.
6. Propose 2 à 3 "suggestions" courtes (< 48 caractères) utiles pour affiner le lieu, les contraintes ou le dilemme.

Retourne EXCLUSIVEMENT un objet JSON valide respectant ce schéma exact :
{
  "agent": "Ingénieure" | "Chercheur" | "Designer" | "Juriste",
  "reply": "texte clair en français",
  "draft": {
    "title": "Titre court, concret et mobilisateur (max 110 car.)",
    "scale": "QUARTIER" | "PAYS" | "PLANETE" | "ESPACE",
    "locationLabel": "Nom du lieu · Ville / Territoire",
    "coordinates": { "lat": 50.6369, "lng": 3.0635 },
    "context": "2 à 3 phrases concrètes décrivant le défi réel, les contraintes locales et les acteurs concernés.",
    "councilQuestion": "Vraie question de dilemme équilibrée que les élèves trancheront en Conseil ?",
    "readiness": "brouillon" | "pret",
    "charterOk": true,
    "charterNote": "Conforme à la Charte Odyssée : intérêt général, 0 pub."
  } | null,
  "suggestions": ["Relance courte 1", "Relance courte 2", "Relance courte 3"]
}`;

    const trimmedHistory = history.slice(-8);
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
        maxTokens: 1600,
      });
      const validated = PartnerQuestChatResponseSchema.parse(
        JSON.parse(jsonText)
      );
      return NextResponse.json({
        mode: "live",
        provider: provider.name,
        data: {
          ...validated,
          suggestions: validated.suggestions.slice(0, 3),
        },
      });
    } catch (err) {
      console.error("[partner-quest-chat] AI provider error:", err);
      return NextResponse.json({
        mode: "demo-fallback",
        data: buildDemoPartnerReply(message, partner, currentDraft),
      });
    }
  } catch (err) {
    return NextResponse.json(
      {
        error: "Erreur serveur sur /api/partner-quest-chat",
        message: err instanceof Error ? err.message : "Erreur inconnue",
      },
      { status: 500 }
    );
  }
}
