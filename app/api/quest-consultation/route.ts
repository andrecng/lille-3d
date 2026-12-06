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

function demoAnswer(agentId: QuestAgentId, previousDecisions: ConsultationRequest["previousDecisions"], questId: string) {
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
  return approach;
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
  return Response.json({ ...demoAnswer(agentId, previousDecisions, questId), agentId, mode: "demo" });
}
