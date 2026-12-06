import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { VoteEntry } from "@/lib/types";

const VotePayloadSchema = z.object({
  id: z.string().min(1).max(80),
  questId: z.string().min(1).max(80),
  roleId: z.enum(["capitaine", "sceptique", "voix_habitants", "gardien_futur"]),
  optionId: z.string().min(1).max(20),
  argument: z.string().trim().min(1).max(140),
  voterName: z.string().trim().max(40).optional(),
  timestamp: z.number(),
});

// In-memory store for demo / zero-config QR phone voting
const globalForVotes = globalThis as unknown as {
  __odysseyVotes?: Map<string, VoteEntry[]>;
};

const voteStore =
  globalForVotes.__odysseyVotes ?? new Map<string, VoteEntry[]>();
globalForVotes.__odysseyVotes = voteStore;

export async function GET(req: NextRequest) {
  const questId = req.nextUrl.searchParams.get("questId");
  if (!questId) {
    return NextResponse.json({ error: "questId requis" }, { status: 400 });
  }
  const votes = voteStore.get(questId) ?? [];
  return NextResponse.json({ votes });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = VotePayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Vote invalide", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const vote = parsed.data;
    const current = voteStore.get(vote.questId) ?? [];
    if (!current.some((v) => v.id === vote.id)) {
      // Cap stored votes per quest to keep memory bounded
      const updated = [...current.slice(-49), vote];
      voteStore.set(vote.questId, updated);
    }

    return NextResponse.json({ ok: true, vote }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Corps JSON invalide" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const questId = req.nextUrl.searchParams.get("questId");
  if (questId) {
    voteStore.delete(questId);
  }
  return NextResponse.json({ ok: true });
}
