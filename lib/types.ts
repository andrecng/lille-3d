import { z } from "zod";

export type ScaleLevel = "QUARTIER" | "PAYS" | "PLANETE" | "ESPACE";

export type CreatorAccountType =
  | "association"
  | "mairie"
  | "institution"
  | "entreprise";

export type AccountType = "eleve" | CreatorAccountType;

export interface UserSession {
  id: string;
  accountType: AccountType;
  displayName: string;
  organization: string;
  roleLabel: string;
  email?: string;
  bio?: string;
  verified: boolean;
  canCreateQuests: boolean;
  studentSlug?: string;
}

export type HumanRoleId =
  | "capitaine"
  | "sceptique"
  | "voix_habitants"
  | "gardien_futur";

export interface HumanRole {
  id: HumanRoleId;
  name: string;
  shortName: string;
  mission: string;
  color: string;
  accentHex: string;
  studentName: string;
}

export type AgentName = "Ingénieure" | "Chercheur" | "Designer" | "Juriste";

export interface AIAgentProfile {
  role: AgentName;
  name: string;
  specialty: string;
  avatarInitials: string;
  accent: string;
}

export const AgentStepSchema = z.object({
  id: z.string(),
  agent: z.enum(["Ingénieure", "Chercheur", "Designer", "Juriste"]),
  title: z.string(),
  summary: z.string(),
  decision_required: z.boolean(),
});

export const DecisionConsequencesSchema = z.object({
  qualiteVie: z.number(),
  environnement: z.number(),
  budget: z.number(),
  inegalites: z.number(),
  recit: z.string(),
});

export const DecisionOptionSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  consequences: DecisionConsequencesSchema,
});

export const DecisionSchema = z.object({
  question: z.string(),
  options: z.array(DecisionOptionSchema).min(2).max(3),
});

export const AgentsResponseSchema = z.object({
  steps: z.array(AgentStepSchema).min(1).max(6),
  decision: DecisionSchema,
});

export type AgentStep = z.infer<typeof AgentStepSchema>;
export type DecisionConsequences = z.infer<typeof DecisionConsequencesSchema>;
export type DecisionOption = z.infer<typeof DecisionOptionSchema>;
export type DecisionData = z.infer<typeof DecisionSchema>;
export type AgentsResponse = z.infer<typeof AgentsResponseSchema>;

export const Primitive3DSchema = z.object({
  type: z.enum(["box", "sphere", "cylinder", "cone"]),
  position: z.tuple([z.number(), z.number(), z.number()]),
  scale: z.tuple([z.number(), z.number(), z.number()]),
  rotation: z.tuple([z.number(), z.number(), z.number()]).optional(),
  color: z.string(),
  opacity: z.number().min(0.1).max(1).optional(),
  metalness: z.number().min(0).max(1).optional(),
  roughness: z.number().min(0).max(1).optional(),
});

export const Sketch3DObjectSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  description: z.string(),
  primitives: z.array(Primitive3DSchema).min(1).max(24),
  createdBy: z.string().optional(),
  questId: z.string().optional(),
  createdAt: z.string().optional(),
});

export type Primitive3D = z.infer<typeof Primitive3DSchema>;
export type Sketch3DObject = z.infer<typeof Sketch3DObjectSchema>;

export interface PastDecision {
  id: string;
  promo: string;
  question: string;
  chosenTitle: string;
  teamName: string;
  summary: string;
  impact?: {
    qualiteVie: number;
    environnement: number;
    budget: number;
    inegalites: number;
  };
  date: string;
}

export interface Quest {
  id: string;
  title: string;
  scale: ScaleLevel;
  locationLabel: string;
  planet: "earth" | "moon" | "mars";
  coordinates: {
    lat: number;
    lng: number;
  };
  sponsor: string;
  sponsorType?: CreatorAccountType;
  createdByUserId?: string;
  isUserCreated?: boolean;
  isFictionalDemo: boolean;
  team: string[];
  teamName: string;
  progress: number;
  context: string;
  pastDecisions: PastDecision[];
  baselineMetrics: {
    qualiteVie: number;
    environnement: number;
    budget: number;
    inegalites: number;
  };
}

export interface VoteEntry {
  id: string;
  questId: string;
  roleId: HumanRoleId;
  optionId: string;
  argument: string;
  voterName?: string;
  timestamp: number;
}

export interface CognitiveProfile {
  archetype: string;
  subtitle: string;
  summary: string;
  scienceBasis: string;
  strengths: string[];
}

export interface StudentProfile {
  slug: string;
  name: string;
  promo: string;
  teamName: string;
  synthesis: string;
  cognitiveProfile?: CognitiveProfile;
  radar: {
    questionner: number;
    decider: number;
    argumenter: number;
    cooperer: number;
    perseverer: number;
  };
  questsCompleted: {
    questId: string;
    title: string;
    scale: ScaleLevel;
    rolePlayed: string;
  }[];
  decisionsTaken: {
    questTitle: string;
    question: string;
    choice: string;
    argument: string;
    role: string;
  }[];
  handmadeObjects: Sketch3DObject[];
}

export interface MapFocusTarget {
  key: string;
  questId?: string;
  flight?: boolean;
  title: string;
  scale: ScaleLevel;
  planet: "earth" | "moon" | "mars";
  locationLabel: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  nonce: number;
}

export interface LilleAddressSuggestion {
  id: string;
  label: string;
  street: string;
  context: string;
  lat: number;
  lng: number;
}

export interface LilleRoute {
  id: string;
  originLabel: string;
  originCoordinates: {
    lat: number;
    lng: number;
  };
  destinationLabel: string;
  destinationCoordinates: {
    lat: number;
    lng: number;
  };
  travelMode: "foot" | "bike";
  distanceMeters: number;
  durationMinutes: number;
  coordinates: Array<[number, number]>; // [lng, lat]
  fallback?: boolean;
}
