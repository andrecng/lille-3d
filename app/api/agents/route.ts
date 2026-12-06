import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDemoAgentResponse, QUESTS } from "@/data/quests";
import { getAIProvider } from "@/lib/ai-provider";
import { AgentsResponse, AgentsResponseSchema } from "@/lib/types";

const AgentsRequestSchema = z.object({
  questId: z.string().min(1).max(100),
  contexte: z.string().max(2000).optional(),
  decisionsPrecedentes: z.array(z.string().max(400)).max(15).optional(),
});

// In-memory cache (especially for the Mars demo quest to save tokens & ensure instant response)
const globalForCache = globalThis as unknown as {
  __odysseyAgentsCache?: Map<string, AgentsResponse>;
};
const agentsCache =
  globalForCache.__odysseyAgentsCache ?? new Map<string, AgentsResponse>();
globalForCache.__odysseyAgentsCache = agentsCache;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = AgentsRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Requête invalide", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { questId, contexte, decisionsPrecedentes } = parsed.data;
    const quest = QUESTS.find((q) => q.id === questId);
    const provider = getAIProvider();

    // Return deterministic pre-written demo response when in DEMO MODE or no API key
    if (!provider) {
      const demoData = getDemoAgentResponse(questId, quest?.title ?? contexte);
      return NextResponse.json({
        mode: "demo",
        cached: false,
        data: demoData,
      });
    }

    // Serve cached response for Mars quest (or identical context) to save tokens during demo
    const cacheKey = `${questId}:${decisionsPrecedentes?.length ?? 0}`;
    const cached = agentsCache.get(cacheKey);
    if (cached) {
      return NextResponse.json({
        mode: "live",
        cached: true,
        data: cached,
      });
    }

    const systemPrompt = `Tu es le coordinateur d'une équipe de 4 agents IA dans "Odyssée — l'école des quêtes".
Les 4 agents sont exactement : "Ingénieure", "Chercheur", "Designer", "Juriste".
Les agents exécutent le travail technique (plans, études, design, droit) en 5 étapes concises, mais ils NE DOIVENT JAMAIS prendre la décision finale éthique/politique : l'étape 4 (s4) doit avoir "decision_required": true et bloquer pour que le Conseil humain tranche.

Tu dois répondre UNIQUEMENT en JSON valide (sans markdown, sans commentaire) respectant exactement ce schéma :
{
  "steps": [
    { "id": "s1", "agent": "Chercheur", "title": "...", "summary": "2 lignes max, clair et concret", "decision_required": false },
    { "id": "s2", "agent": "Ingénieure", "title": "...", "summary": "...", "decision_required": false },
    { "id": "s3", "agent": "Designer", "title": "...", "summary": "...", "decision_required": false },
    { "id": "s4", "agent": "Juriste", "title": "...", "summary": "...", "decision_required": true },
    { "id": "s5", "agent": "Ingénieure", "title": "...", "summary": "...", "decision_required": false }
  ],
  "decision": {
    "question": "Question claire et percutante (max 90 caractères)",
    "options": [
      {
        "id": "A",
        "title": "Titre court",
        "description": "Description concrète (2 phrases max)",
        "consequences": {
          "qualiteVie": 12,
          "environnement": -5,
          "budget": -15,
          "inegalites": 8,
          "recit": "En 2036, ..."
        }
      },
      { "id": "B", ... },
      { "id": "C", ... }
    ]
  }
}
Les valeurs de consequences sont des entiers entre -25 et +25 (positif = amélioration, y compris pour inegalites où +15 signifie réduction des inégalités).`;

    const userPrompt = `Quête : ${quest?.title ?? questId}
Échelle : ${quest?.scale ?? "ESPACE"}
Lieu : ${quest?.locationLabel ?? "Non précisé"}
Contexte : ${contexte || quest?.context || "Quête éducative collective."}
Décisions précédentes héritées : ${
      decisionsPrecedentes?.length
        ? decisionsPrecedentes.join(" | ")
        : quest?.pastDecisions.map((d) => d.chosenTitle).join(" | ") || "Aucune"
    }

Génère le plan en 5 étapes et le dilemme du Conseil en JSON strict.`;

    const rawJson = await provider.generateJSON({
      system: systemPrompt,
      userText: userPrompt,
    });

    const jsonParsed = JSON.parse(rawJson);
    const validated = AgentsResponseSchema.safeParse(jsonParsed);

    if (!validated.success) {
      // Safe fallback to demo data if LLM output deviates from schema
      const fallback = getDemoAgentResponse(questId, quest?.title ?? contexte);
      return NextResponse.json({
        mode: "fallback_demo",
        cached: false,
        data: fallback,
      });
    }

    agentsCache.set(cacheKey, validated.data);

    return NextResponse.json({
      mode: "live",
      cached: false,
      data: validated.data,
    });
  } catch {
    return NextResponse.json(
      { error: "Impossible de générer le plan des agents." },
      { status: 500 }
    );
  }
}
