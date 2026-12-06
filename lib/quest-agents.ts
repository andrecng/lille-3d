import { z } from "zod";
import type { ScaleLevel } from "@/lib/types";

export const QuestAgentSchema = z.enum([
  "terrain",
  "ingenierie",
  "design",
  "regles",
  "memoire",
  "budget",
]);

export type QuestAgentId = z.infer<typeof QuestAgentSchema>;

export const QUEST_AGENTS = {
  terrain: { name: "Soren", specialty: "Terrain et données", accent: "#b0edc4", initials: "SO" },
  ingenierie: { name: "Nora", specialty: "Ingénierie et essais", accent: "#78e4e0", initials: "NO" },
  design: { name: "Mila", specialty: "Design des usages", accent: "#8ba6f7", initials: "MI" },
  regles: { name: "Thémis", specialty: "Règles et autorisations", accent: "#c4b5fd", initials: "TH" },
  memoire: { name: "Tess", specialty: "Mémoire des quêtes", accent: "#e4c6a9", initials: "TE" },
  budget: { name: "Idris", specialty: "Budget et logistique", accent: "#f1bc8e", initials: "ID" },
} satisfies Record<QuestAgentId, { name: string; specialty: string; accent: string; initials: string }>;

export const SUGGESTED_QUEST_TEAMS: Record<ScaleLevel, QuestAgentId[]> = {
  QUARTIER: ["terrain", "ingenierie", "design"],
  PAYS: ["ingenierie", "budget", "regles"],
  PLANETE: ["terrain", "memoire", "budget"],
  ESPACE: ["ingenierie", "terrain", "budget"],
};

export const AgentQuestionSchema = z.string().trim().min(3).max(500);

export const AgentAnswerSchema = z.object({
  analysis: z.string().trim().min(1).max(1000),
  check: z.string().trim().min(1).max(350),
});

export const AgentConsultationSchema = AgentAnswerSchema.extend({
  agentId: QuestAgentSchema,
  mode: z.enum(["live", "demo"]),
});

export type AgentConsultation = z.infer<typeof AgentConsultationSchema>;

export const CouncilBriefSchema = AgentConsultationSchema.extend({
  id: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  question: AgentQuestionSchema,
});

export type CouncilBrief = z.infer<typeof CouncilBriefSchema>;

export const QuestTeamsSchema = z.record(
  z.string(),
  z.record(z.string(), z.array(QuestAgentSchema).max(QuestAgentSchema.options.length))
);

export const CouncilBriefsSchema = z.record(z.string(), z.array(CouncilBriefSchema));
