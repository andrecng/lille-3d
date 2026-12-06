"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { VoteEntry } from "@/lib/types";

let cachedSupabase: SupabaseClient | null | undefined;

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedSupabase !== undefined) return cachedSupabase;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    cachedSupabase = null;
    return null;
  }
  cachedSupabase = createClient(url, key);
  return cachedSupabase;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

/**
 * Broadcasts a vote via:
 * 1) Server API (/api/votes) so phones on the network / Vercel reach the big screen even without Supabase
 * 2) Supabase Realtime Broadcast (if configured)
 * 3) Local BroadcastChannel (instant sync between tabs on the same browser)
 */
export async function submitVoteRealtime(vote: VoteEntry): Promise<void> {
  // 1. BroadcastChannel for instant local multi-tab demo
  if (typeof window !== "undefined" && "BroadcastChannel" in window) {
    try {
      const bc = new BroadcastChannel(`odyssey-votes-${vote.questId}`);
      bc.postMessage({ type: "vote", payload: vote });
      bc.close();
    } catch {
      // ignore
    }
  }

  // 2. Supabase Realtime if configured
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const channel = supabase.channel(`odyssey-votes-${vote.questId}`);
      await channel.send({
        type: "broadcast",
        event: "vote",
        payload: vote,
      });
      await supabase.removeChannel(channel);
    } catch {
      // fallback continues
    }
  }

  // 3. Server in-memory relay for cross-device QR voting without Supabase
  try {
    await fetch("/api/votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(vote),
    });
  } catch {
    // ignore network failure in offline mode
  }
}

export function subscribeToVotes(
  questId: string,
  onVote: (vote: VoteEntry) => void
): () => void {
  const seenIds = new Set<string>();
  const deliver = (vote: VoteEntry) => {
    if (!vote?.id || seenIds.has(vote.id)) return;
    seenIds.add(vote.id);
    onVote(vote);
  };

  // 1. Local BroadcastChannel
  let bc: BroadcastChannel | null = null;
  if (typeof window !== "undefined" && "BroadcastChannel" in window) {
    try {
      bc = new BroadcastChannel(`odyssey-votes-${questId}`);
      bc.onmessage = (event) => {
        if (event.data?.type === "vote" && event.data?.payload) {
          deliver(event.data.payload as VoteEntry);
        }
      };
    } catch {
      bc = null;
    }
  }

  // 2. Supabase Realtime
  const supabase = getSupabaseClient();
  let supabaseChannel: ReturnType<SupabaseClient["channel"]> | null = null;
  if (supabase) {
    supabaseChannel = supabase
      .channel(`odyssey-votes-${questId}`)
      .on("broadcast", { event: "vote" }, (msg) => {
        if (msg.payload) {
          deliver(msg.payload as VoteEntry);
        }
      })
      .subscribe();
  }

  // 3. Lightweight polling of /api/votes for real phone QR votes when Supabase isn't configured
  let active = true;
  const poll = async () => {
    if (!active) return;
    try {
      const res = await fetch(
        `/api/votes?questId=${encodeURIComponent(questId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { votes?: VoteEntry[] };
        if (Array.isArray(data.votes)) {
          data.votes.forEach(deliver);
        }
      }
    } catch {
      // ignore
    }
  };

  poll();
  const intervalId = setInterval(poll, 1600);

  return () => {
    active = false;
    clearInterval(intervalId);
    if (bc) {
      try {
        bc.close();
      } catch {
        // ignore
      }
    }
    if (supabase && supabaseChannel) {
      supabase.removeChannel(supabaseChannel);
    }
  };
}
