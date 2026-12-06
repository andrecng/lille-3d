// The agents' plan for a quest. Pre-written scenario by default (instant, never fails on stage);
// with ANTHROPIC_API_KEY and ODYSSEE_LIVE_AI=true, Claude writes a fresh plan, validated, with the scenario as fallback.
import { DATA, findQuest, readJson, send, clean } from "./_lib.js";

const AGENT_IDS = DATA.agents.map((a) => a.id);
const cache = (globalThis.__odysseeAgents ??= new Map());

function genericScenario(q) {
  return {
    steps: [
      { id: "s1", agent: "chercheur", title: "État des lieux sur le terrain", summary: `Les données et les témoignages réunis pour « ${q.title} ».`, decision_required: false },
      { id: "s2", agent: "ingenieure", title: "Trois solutions chiffrées", summary: "Coût, énergie, entretien : chaque piste est comparée sur 10 ans.", decision_required: false },
      { id: "s3", agent: "designer", title: "Ce que vivront les habitants", summary: "Un prototype des lieux et des usages pour chaque piste.", decision_required: false },
      { id: "s4", agent: "juriste", title: "Un choix que les agents ne feront pas", summary: "Vitesse, justice sociale ou écologie : c'est au Conseil de trancher.", decision_required: true },
    ],
    decision: null,
  };
}

function valid(plan) {
  if (!plan || !Array.isArray(plan.steps) || plan.steps.length < 3 || plan.steps.length > 6) return false;
  if (!plan.steps.every((s) => AGENT_IDS.includes(s.agent) && typeof s.title === "string" && typeof s.summary === "string")) return false;
  if (!plan.steps.some((s) => s.decision_required === true)) return false;
  const d = plan.decision;
  return d && typeof d.question === "string" && Array.isArray(d.options) && d.options.length >= 2 && d.options.length <= 3;
}

async function livePlan(q) {
  const system = `Tu coordonnes 4 agents IA d'Odyssée, l'école des quêtes : ${DATA.agents.map((a) => `${a.id} (${a.name}, ${a.role})`).join(", ")}.
Les agents font le travail en 4 ou 5 étapes courtes et concrètes, mais ne décident JAMAIS : l'avant-dernière étape a "decision_required": true et rend la main au Conseil des élèves.
Réponds uniquement en JSON : {"steps":[{"id":"s1","agent":"chercheur","title":"...","summary":"2 phrases max","decision_required":false}],"decision":{"question":"max 90 caractères","options":[{"id":"A","title":"...","description":"2 phrases max","effects":{"qualiteVie":0,"environnement":0,"budget":0,"inegalites":0},"story":"En 2036, ..."}]}}
Effets entre -25 et 25. 3 options, chacune avec un vrai coût. Français simple, pour des collégiens.`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 1800,
      system,
      messages: [{ role: "user", content: `Quête : ${q.title}\nLieu : ${q.place}, Lille\nProblème : ${q.problem}` }],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}`);
  const data = await r.json();
  const text = data.content?.find((b) => b.type === "text")?.text || "";
  const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  if (!valid(json)) throw new Error("plan invalide");
  return json;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Méthode non autorisée" });
  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { error: "Requête invalide" });
  }
  const q = findQuest(clean(body.questId, 80));
  if (!q) return send(res, 404, { error: "Quête inconnue" });

  const live = process.env.ODYSSEE_LIVE_AI === "true" && process.env.ANTHROPIC_API_KEY;
  if (live) {
    if (cache.has(q.id)) return send(res, 200, { mode: "live", cached: true, plan: cache.get(q.id) });
    try {
      const plan = await livePlan(q);
      cache.set(q.id, plan);
      return send(res, 200, { mode: "live", cached: false, plan });
    } catch {
      // fall through to the written scenario: the demo never breaks on stage
    }
  }
  return send(res, 200, { mode: "scenario", plan: q.scenario || genericScenario(q) });
}
