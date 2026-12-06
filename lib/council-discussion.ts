import { z } from "zod";
import scenario from "@/data/council-discussion.json";
import type { DecisionData } from "@/lib/types";

export const COUNCIL_REACTIONS = {
  idea: { icon: "💡", label: "Bon argument" },
  unsure: { icon: "🤔", label: "Pas convaincu" },
  changed: { icon: "🔄", label: "J’ai changé d’avis" },
} as const;

export const CouncilReactionSchema = z.enum(["idea", "unsure", "changed"]);
export type CouncilReaction = z.infer<typeof CouncilReactionSchema>;

const MessageSchema = z.object({
  id: z.string(),
  student: z.string(),
  text: z.string().min(1).max(360),
  option: z.string().optional(),
  replyTo: z.string().optional(),
  reactions: z.partialRecord(CouncilReactionSchema, z.array(z.string())),
});

export const CouncilArchivesSchema = z.record(z.string(), z.object({
  decisionId: z.string(),
  messages: z.array(MessageSchema),
}));
export type CouncilArchives = z.infer<typeof CouncilArchivesSchema>;
export type CouncilMessage = z.infer<typeof MessageSchema>;

export const DEULE_QUEST_ID = "deule-baignable";
export const DEULE_DISCUSSION: readonly CouncilMessage[] = scenario.discussion;

export function councilStudentId(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, "-");
}

export function summarizeCouncil(questId: string, decision: DecisionData, messages: readonly CouncilMessage[]) {
  const counts = new Map(decision.options.map(({ id }) => [id, 0]));
  for (const { option } of messages) {
    if (option && counts.has(option)) counts.set(option, (counts.get(option) ?? 0) + 1);
  }
  const highest = Math.max(...counts.values());
  if (!highest) return null;
  // La dernière citation départage deux pistes aussi présentes dans le fil.
  const cited = messages.findLast(({ option }) => option && counts.get(option) === highest)?.option;
  const choice = decision.options.find(({ id }) => id === cited);
  if (!choice) return null;
  const positions: Record<string, { position: string; agreement: string }> = questId === DEULE_QUEST_ID ? scenario.synthesis : {};
  const describe = ({ id, title }: DecisionData["options"][number]) => `${id} · ${positions[id]?.position ?? title}`;
  const other = decision.options.filter(({ id }) => id !== choice.id && (counts.get(id) ?? 0) > 0);
  return {
    choice,
    lines: [
      `Piste discutée · ${describe(choice)}`,
      other.length ? `Autres positions · ${other.map(describe).join(" / ")}` : "Une seule piste a été citée dans le fil.",
      positions[choice.id]
        ? `Point d’accord · ${positions[choice.id].agreement}`
        : `Point à confirmer ensemble · ${choice.description}`,
    ],
  };
}

export function studentExchanges(archives: CouncilArchives, student: string) {
  const best: CouncilMessage[] = [];
  const changes: { argument: CouncilMessage; answer?: CouncilMessage }[] = [];
  const partners = new Map<string, number>();
  for (const { messages } of Object.values(archives)) {
    const byId = new Map(messages.map((message) => [message.id, message]));
    const replies = new Map(messages.flatMap((message) =>
      message.student === student && message.replyTo ? [[message.replyTo, message] as const] : []
    ));
    for (const message of messages) {
      if (message.student === student && message.reactions.idea?.length) best.push(message);
      if (message.reactions.changed?.includes(student)) {
        changes.push({ argument: message, answer: replies.get(message.id) });
      }
      const parent = message.replyTo ? byId.get(message.replyTo) : undefined;
      if (!parent || parent.student === message.student) continue;
      const partner = message.student === student ? parent.student : parent.student === student ? message.student : null;
      if (partner) partners.set(partner, (partners.get(partner) ?? 0) + 1);
    }
  }
  return {
    best: best.sort((a, b) => (b.reactions.idea?.length ?? 0) - (a.reactions.idea?.length ?? 0)).slice(0, 3),
    changes,
    partners: [...partners].sort((a, b) => b[1] - a[1]),
  };
}
