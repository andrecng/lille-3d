import { z } from "zod";
import { QUESTS } from "@/data/quests";
import { getAIProvider } from "@/lib/ai-provider";
import {
  AgentAnswerSchema,
  AgentQuestionSchema,
  QUEST_AGENTS,
  QuestAgentSchema,
  type QuestAgentId,
} from "@/lib/quest-agents";

const PreviousDecisionSchema = z.object({
  chosenTitle: z.string().max(250),
  summary: z.string().max(400),
});

const RequestSchema = z.object({
  questId: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(180),
  context: z.string().max(1500),
  agentId: QuestAgentSchema,
  question: AgentQuestionSchema,
  previousDecisions: z.array(PreviousDecisionSchema).max(4),
});

type ConsultationRequest = z.infer<typeof RequestSchema>;

const APPROACHES: Record<QuestAgentId, { analysis: string; check: string }> = {
  terrain: {
    analysis: "Comparez deux lieux ou deux moments avec le même protocole. Pour chaque observation, notez la date, la source et les conditions du relevé. Une mesure isolée suffit à poser une nouvelle question, rarement à tirer une conclusion.",
    check: "Les relevés couvrent-ils les lieux et les périodes sur lesquels porte la décision ?",
  },
  ingenierie: {
    analysis: "Décrivez deux solutions, puis définissez le plus petit essai réversible pour chacune. Fixez à l’avance un critère de réussite et un critère d’arrêt pour pouvoir comparer les résultats.",
    check: "Quelle hypothèse technique pourrait invalider les deux solutions et comment la tester ?",
  },
  design: {
    analysis: "Dessinez deux usages du lieu à partir des besoins des habitants. Faites le même trajet sur chaque plan avec une personne à mobilité réduite, un riverain et un enfant. Notez les obstacles qui changent selon le tracé.",
    check: "Quel usage manque à votre plan et qui peut vous aider à le repérer ?",
  },
  regles: {
    analysis: "Identifiez le gestionnaire du lieu, les personnes concernées et la décision que le groupe peut réellement prendre. Formulez les questions à poser au gestionnaire avant d’engager un essai.",
    check: "La personne qui décide, celle qui autorise et celle qui met en œuvre sont-elles identifiées ?",
  },
  memoire: {
    analysis: "Demandez à la promo précédente quelle option elle avait choisie, pour quelle raison et avec quelles informations. Repérez ce qui a changé depuis avant de rouvrir le dossier.",
    check: "Quel élément nouveau justifierait de revoir une décision déjà prise ?",
  },
  budget: {
    analysis: "Comparez un essai sur un site à un essai sur deux. Pour chaque option, listez le matériel, le nombre de relevés et le temps de préparation. À moyens identiques, élargir le test peut réduire la fréquence des relevés sur chaque site.",
    check: "Quel poste de coût manque encore au calcul et qui peut fournir une estimation ?",
  },
};

function demoAnswer(
  agentId: QuestAgentId,
  previousDecisions: ConsultationRequest["previousDecisions"],
  questId: string,
  title: string,
  context: string,
  question: string
) {
  const q = question.toLowerCase();
  const full = `${questId} ${title} ${context}`.toLowerCase();
  const isDiagNGrow = /diag.?n.?grow|immat[ée]riel|capital social|brevet|lev[ée]e de fonds/.test(full);
  const isCargo = /v[ée]lo-?cargo|cantine|livraison|diesel/.test(full);

  if (/budget|co[ûu]t|prix|cher|finan|optimi|[ée]conomi|euro|rentab|combien/.test(q)) {
    if (isDiagNGrow) {
      return {
        analysis:
          "Budget estimé de l’opération (audit PI + scoring OCDE sur Diag n’Grow + rapport opposable) : 12 000 € à 18 000 €.\n\n3 leviers pour optimiser les coûts jusqu’à -55 % :\n1. Pré-collecter l’inventaire logiciel, code, contrats et preuves R&D en interne avant l’audit (-4 500 €).\n2. Mobiliser le Diag PI Bpifrance (prise en charge de 50 % à 80 % du diagnostic).\n3. Incorporer le logiciel en apport en nature au capital social + activer le régime IP Box (fiscalité à 10 %) pour renforcer les fonds propres sans sortir de cash.",
        check:
          "Vérifier l’éligibilité au Diag PI Bpifrance et l’ensemble des cessions de droits (salariés / prestataires) avant le dépôt.",
      };
    }
    if (isCargo) {
      return {
        analysis:
          "Budget estimé pour un pilote sur 6 écoles du centre : 38 000 € à 52 000 € la 1re année (3 vélos-cargos réfrigérés + 1 micro-hub), contre ~68 000 €/an en camions diesel.\n\n3 leviers pour optimiser les coûts :\n1. Mutualiser les vélos-cargos l’après-midi avec les commerçants locaux (-30 % de charges fixes).\n2. Activer les primes CEE / ADEME vélo-cargo (jusqu’à 2 000 € par véhicule).\n3. Concentrer les tournées dans un rayon d’1,5 km autour de la cuisine centrale.",
        check:
          "Comparer avec la facture annuelle réelle du prestataire diesel actuel et confirmer un local municipal disponible pour le micro-hub.",
      };
    }
    return {
      analysis: `Pour « ${title} », le plus efficace est un pilote ciblé sur 1 site (8 000 € à 15 000 €) avant passage à l’échelle.\n\n3 leviers d’optimisation des coûts :\n1. Mutualiser le matériel et les locaux existants avec la collectivité ou les partenaires (-30 %).\n2. Activer les cofinancements publics (Bpifrance, ADEME, MEL) dès la phase test.\n3. Phaser le budget en 2 tranches déclenchées uniquement après validation des premiers résultats terrain.`,
      check:
        "Identifier le premier poste de dépense et confirmer quel partenaire cofinance la phase pilote.",
    };
  }

  if (/risque|faille|juridique|l[ée]gal|probl[èe]me|blocage|frein/.test(q)) {
    return {
      analysis: isDiagNGrow
        ? "Les 3 risques majeurs à verrouiller pour Diag n’Grow : 1) Chaîne de droits incomplète (code écrit par un freelance sans cession explicite) ; 2) Sur-évaluation non justifiée devant les investisseurs ; 3) Confusion entre valeur comptable (coûts) et valeur stratégique (surprofits). Le scoring OCDE multi-méthodes permet justement de sécuriser chaque point."
        : `Pour « ${title} », les 3 risques à vérifier en priorité : l’autorisation du gestionnaire concerné, l’adhésion des usagers directement impactés, et la soutenabilité financière au-delà de la 1re année. Un test réversible de 4 semaines réduit fortement le risque.`,
      check: "Quel est le point bloquant n°1 capable d’arrêter le projet si on ne le traite pas dès cette semaine ?",
    };
  }

  const approach = APPROACHES[agentId];
  const previous = previousDecisions[0];
  if (agentId === "memoire" && previous) {
    return {
      ...approach,
      analysis: `Le journal indique « ${previous.chosenTitle} ». ${previous.summary} Pour le Conseil, identifiez l’hypothèse qui mérite d’être vérifiée à nouveau.`,
    };
  }
  if (agentId === "terrain" && questId === "deule-baignable") {
    return {
      analysis: "Pour comparer deux points de la Deûle, cherchez des analyses réalisées aux mêmes dates, par temps sec et après la pluie. Si un site manque de relevés après pluie, notez cette lacune avant de comparer les sites.",
      check: "Dispose-t-on de séries comparables, ou faut-il d’abord organiser des relevés supplémentaires ?",
    };
  }
  return {
    ...approach,
    analysis: `Sur « ${title} » : ${approach.analysis}`,
  };
}

export async function POST(request: Request) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Choisis un agent et saisis une question valide." }, { status: 400 });
  }

  const { agentId, questId, question, title, context, previousDecisions } = parsed.data;
  const quest = QUESTS.find((item) => item.id === questId);
  const agent = QUEST_AGENTS[agentId];
  const provider = getAIProvider();
  if (provider) {
    try {
      const answer = await provider.generateJSON({
        system: `Tu es ${agent.name}, spécialiste « ${agent.specialty} » dans Odyssée, une école par quêtes. Réponds en français à un élève du secondaire, depuis ton domaine. Fournis une analyse concrète de la question et une vérification à effectuer par l’élève avant le Conseil. Présente les hypothèses comme telles et n’invente ni source, ni mesure, ni expérience réalisée. Les décisions appartiennent au Conseil. Renvoie uniquement un JSON {"analysis":"1000 caractères maximum","check":"350 caractères maximum"}.`,
        userText: JSON.stringify({
          quest: quest?.title ?? title,
          context: quest?.context ?? context,
          previousDecisions,
          question,
        }),
      });
      const validated = AgentAnswerSchema.safeParse(JSON.parse(answer));
      if (validated.success) {
        return Response.json({ ...validated.data, agentId, mode: "live" });
      }
    } catch {
      // A prepared example keeps the consultation usable during the demo.
    }
  }
  return Response.json({
    ...demoAnswer(agentId, previousDecisions, questId, quest?.title ?? title, quest?.context ?? context, question),
    agentId,
    mode: "demo",
  });
}
