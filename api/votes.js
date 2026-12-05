// Council votes. Phones POST a vote, the big screen polls GET ?questId=...&since=<ts>.
// Storage is in memory: fine for one demo on one warm instance. For a sturdier setup, set
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY and the clients switch to Supabase Realtime (src/odyssee/votes.js).
import { DATA, findQuest, readJson, send, clean } from "./_lib.js";

const store = (globalThis.__odysseeVotes ??= new Map()); // questId -> votes[]
const ROLE_IDS = new Set(DATA.roles.map((r) => r.id));

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const url = new URL(req.url, "http://x");
      const questId = clean(url.searchParams.get("questId"), 80);
      const since = Number(url.searchParams.get("since") || 0);
      const votes = (store.get(questId) || []).filter((v) => v.timestamp > since);
      return send(res, 200, { votes });
    }
    if (req.method === "DELETE") {
      const url = new URL(req.url, "http://x");
      store.delete(clean(url.searchParams.get("questId"), 80));
      return send(res, 200, { ok: true });
    }
    if (req.method !== "POST") return send(res, 405, { error: "Méthode non autorisée" });

    const body = await readJson(req);
    const quest = findQuest(clean(body.questId, 80));
    if (!quest?.scenario) return send(res, 400, { error: "Quête inconnue" });
    const optionId = clean(body.optionId, 4);
    if (!quest.scenario.decision.options.some((o) => o.id === optionId)) return send(res, 400, { error: "Option inconnue" });
    const roleId = clean(body.roleId, 40);
    if (!ROLE_IDS.has(roleId)) return send(res, 400, { error: "Rôle inconnu" });

    const vote = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      questId: quest.id,
      roleId,
      optionId,
      argument: clean(body.argument, 160),
      voterName: clean(body.voterName, 30),
      timestamp: Date.now(),
    };
    const list = store.get(quest.id) || [];
    list.push(vote);
    store.set(quest.id, list.slice(-200));
    return send(res, 200, { vote });
  } catch (e) {
    return send(res, 400, { error: "Requête invalide" });
  }
}
