// Council votes, big-screen side: polls /api/votes, plus BroadcastChannel so a phone emulated on the same
// machine (or a second tab) shows up instantly.
export function listenVotes(questId, onVote) {
  const seen = new Set();
  let since = 0;
  let stopped = false;
  const accept = (v) => {
    if (!v || v.questId !== questId || seen.has(v.id)) return;
    seen.add(v.id);
    since = Math.max(since, v.timestamp);
    onVote(v);
  };

  let bc = null;
  try {
    bc = new BroadcastChannel("odyssee-votes");
    bc.onmessage = (e) => accept(e.data);
  } catch {}

  async function poll() {
    if (stopped) return;
    try {
      const r = await fetch(`/api/votes?questId=${encodeURIComponent(questId)}&since=${since}`, { cache: "no-store" });
      if (r.ok) (await r.json()).votes.forEach(accept);
    } catch {}
    if (!stopped) setTimeout(poll, 1200);
  }
  poll();

  return () => {
    stopped = true;
    bc?.close();
  };
}

export async function resetVotes(questId) {
  try {
    await fetch(`/api/votes?questId=${encodeURIComponent(questId)}`, { method: "DELETE" });
  } catch {}
}

export async function castVote(vote) {
  const r = await fetch("/api/votes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(vote) });
  const body = await r.json();
  if (!r.ok) throw new Error(body.error || "Vote refusé");
  try {
    const bc = new BroadcastChannel("odyssee-votes");
    bc.postMessage(body.vote);
    bc.close();
  } catch {}
  return body.vote;
}
