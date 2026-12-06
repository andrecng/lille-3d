import { STUDENT_PROFILES } from "@/data/quests";
import { Quest, ScaleLevel, Sketch3DObject, StudentProfile } from "@/lib/types";

/* ------------------------------------------------------------------ */
/* XP, niveaux, badges, classements : tout est dérivé des profils élèves */
/* (quêtes terminées, décisions prises, maquettes 3D, radar de compétences). */
/* ------------------------------------------------------------------ */

export const XP_PER_QUEST: Record<ScaleLevel, number> = {
  QUARTIER: 120,
  PAYS: 180,
  PLANETE: 260,
  ESPACE: 320,
};
export const XP_PER_DECISION = 90;
export const XP_PER_OBJECT = 110;
export const XP_RADAR_FACTOR = 3; // moyenne radar (0-100) × 3

export const LEVEL_TITLES = [
  "Curieux",
  "Éclaireur",
  "Explorateur",
  "Stratège",
  "Bâtisseur",
  "Capitaine",
  "Visionnaire",
  "Légende",
];

/** XP nécessaire pour atteindre le niveau n (n ≥ 1) */
export const xpForLevel = (n: number) => 60 * (n - 1) * (n - 1);

export interface XpBreakdownItem {
  label: string;
  count: number;
  xp: number;
}

export interface BadgeDef {
  id: string;
  label: string;
  hint: string;
  emoji: string;
  /** retourne [valeur actuelle, objectif] */
  progress: (p: StudentProfile, extraObjects: number) => [number, number];
}

const roleCount = (p: StudentProfile, role: string) =>
  p.questsCompleted.filter((q) => q.rolePlayed === role).length;

export const BADGES: BadgeDef[] = [
  {
    id: "capitaine",
    label: "Capitaine",
    hint: "Mener une quête en tant que Capitaine",
    emoji: "⚓",
    progress: (p) => [Math.min(roleCount(p, "Capitaine"), 1), 1],
  },
  {
    id: "sceptique",
    label: "Avocat du diable",
    hint: "Jouer le rôle de Sceptique",
    emoji: "🧐",
    progress: (p) => [Math.min(roleCount(p, "Sceptique"), 1), 1],
  },
  {
    id: "voix",
    label: "Voix du terrain",
    hint: "Porter la voix des habitants",
    emoji: "📣",
    progress: (p) => [Math.min(roleCount(p, "Voix des habitants"), 1), 1],
  },
  {
    id: "gardien",
    label: "Gardien du futur",
    hint: "Penser à la promo suivante",
    emoji: "🌱",
    progress: (p) => [Math.min(roleCount(p, "Gardien du futur"), 1), 1],
  },
  {
    id: "multi-echelle",
    label: "Multi-échelle",
    hint: "Terminer des quêtes à 3 échelles différentes",
    emoji: "🌍",
    progress: (p) => [new Set(p.questsCompleted.map((q) => q.scale)).size, 3],
  },
  {
    id: "decideur",
    label: "Décideur",
    hint: "Prendre 3 décisions au Conseil",
    emoji: "⚖️",
    progress: (p) => [Math.min(p.decisionsTaken.length, 3), 3],
  },
  {
    id: "batisseur",
    label: "Bâtisseur 3D",
    hint: "Créer une maquette 3D",
    emoji: "🛠️",
    progress: (p, extra) => [Math.min(p.handmadeObjects.length + extra, 1), 1],
  },
  {
    id: "cooperation",
    label: "Esprit d'équipe",
    hint: "Atteindre 90 en coopération",
    emoji: "🤝",
    progress: (p) => [Math.min(p.radar.cooperer, 90), 90],
  },
  {
    id: "perseverance",
    label: "Persévérant",
    hint: "Atteindre 90 en persévérance",
    emoji: "🔥",
    progress: (p) => [Math.min(p.radar.perseverer, 90), 90],
  },
];

export interface StudentStats {
  xp: number;
  level: number;
  title: string;
  levelStartXp: number;
  nextLevelXp: number;
  levelPct: number;
  breakdown: XpBreakdownItem[];
  badges: (BadgeDef & { value: number; target: number; unlocked: boolean })[];
}

export function computeStudentStats(
  profile: StudentProfile,
  extraObjects = 0
): StudentStats {
  const questXp = profile.questsCompleted.reduce(
    (sum, q) => sum + XP_PER_QUEST[q.scale],
    0
  );
  const decisionXp = profile.decisionsTaken.length * XP_PER_DECISION;
  const objectCount = profile.handmadeObjects.length + extraObjects;
  const objectXp = objectCount * XP_PER_OBJECT;
  const r = profile.radar;
  const radarAvg =
    (r.questionner + r.decider + r.argumenter + r.cooperer + r.perseverer) / 5;
  const radarXp = Math.round(radarAvg * XP_RADAR_FACTOR);

  const xp = questXp + decisionXp + objectXp + radarXp;
  return finalizeStats(xp, profile, extraObjects, [
    { label: "Quêtes terminées", count: profile.questsCompleted.length, xp: questXp },
    { label: "Décisions prises", count: profile.decisionsTaken.length, xp: decisionXp },
    { label: "Maquettes 3D", count: objectCount, xp: objectXp },
    { label: "Compétences (radar)", count: Math.round(radarAvg), xp: radarXp },
  ]);
}

function finalizeStats(
  xp: number,
  profile: StudentProfile | null,
  extraObjects: number,
  breakdown: XpBreakdownItem[]
): StudentStats {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const levelStartXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const levelPct = Math.round(
    ((xp - levelStartXp) / (nextLevelXp - levelStartXp)) * 100
  );
  const badges = BADGES.map((b) => {
    const [value, target] = profile ? b.progress(profile, extraObjects) : [0, 1];
    return { ...b, value, target, unlocked: value >= target };
  });
  return {
    xp,
    level,
    title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
    levelStartXp,
    nextLevelXp,
    levelPct,
    breakdown,
    badges,
  };
}

/** Stats pour un élève sans profil (nouveau compte) : tout démarre à zéro. */
export function emptyStats(): StudentStats {
  return finalizeStats(0, null, 0, [
    { label: "Quêtes terminées", count: 0, xp: 0 },
    { label: "Décisions prises", count: 0, xp: 0 },
    { label: "Maquettes 3D", count: 0, xp: 0 },
  ]);
}

export function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/* ------------------------- Personnes & réseau ------------------------- */

export interface Person {
  id: string;
  name: string;
  teamName: string;
  xp: number;
  level: number;
  title: string;
  weekly: number;
  slug?: string;
  isDemoPeer: boolean;
  roleLabel: string;
  online: boolean;
  /** quêtes sur lesquelles la personne travaille en ce moment */
  working: { questId: string; role: string }[];
}

export type LeaderboardEntry = Person;

export interface TeamEntry {
  teamName: string;
  members: number;
  avgXp: number;
  totalXp: number;
}

const titleForLevel = (level: number) =>
  LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];

const levelOf = (xp: number) => {
  let l = 1;
  while (xp >= xpForLevel(l + 1)) l++;
  return l;
};

// Camarades de promo fictifs (démo) pour que le réseau ait du relief
const DEMO_PEERS: { id: string; name: string; teamName: string; xp: number }[] = [
  { id: "lina", name: "Lina", teamName: "Équipe Canopée", xp: 1180 },
  { id: "hugo", name: "Hugo", teamName: "Équipe Sillon", xp: 1045 },
  { id: "yasmine", name: "Yasmine", teamName: "Équipe Canopée", xp: 980 },
  { id: "tom", name: "Tom", teamName: "Équipe Sillon", xp: 860 },
  { id: "camille", name: "Camille", teamName: "Équipe Alizé", xp: 720 },
  { id: "mehdi", name: "Mehdi", teamName: "Équipe Alizé", xp: 640 },
];

const ROLE_LABELS: Record<string, string> = {
  maelle: "Capitaine",
  leo: "Sceptique",
  samira: "Voix des habitants",
  noah: "Gardien du futur",
  lina: "Capitaine",
  hugo: "Voix des habitants",
  yasmine: "Sceptique",
  tom: "Gardien du futur",
  camille: "Capitaine",
  mehdi: "Sceptique",
};

/** Sur quelles quêtes chacun travaille actuellement (et avec quel rôle). */
const WORKING_ON: Record<string, { questId: string; role: string }[]> = {
  maelle: [
    { questId: "friche-fives", role: "Capitaine" },
    { questId: "foret-replanter", role: "Voix des habitants" },
    { questId: "serre-mars", role: "Capitaine" },
  ],
  leo: [
    { questId: "proteger-delta", role: "Sceptique" },
    { questId: "renover-village-canicule", role: "Sceptique" },
  ],
  samira: [
    { questId: "cours-ecole-vegetalisees", role: "Voix des habitants" },
    { questId: "nourrir-ville-sans-pesticides", role: "Voix des habitants" },
  ],
  noah: [
    { questId: "serre-mars", role: "Gardien du futur" },
    { questId: "proteger-delta", role: "Gardien du futur" },
  ],
  lina: [
    { questId: "cours-ecole-vegetalisees", role: "Capitaine" },
    { questId: "serre-mars", role: "Sceptique" },
  ],
  hugo: [
    { questId: "nourrir-ville-sans-pesticides", role: "Voix des habitants" },
    { questId: "renover-village-canicule", role: "Capitaine" },
  ],
  yasmine: [{ questId: "foret-replanter", role: "Sceptique" }],
  tom: [{ questId: "nourrir-ville-sans-pesticides", role: "Gardien du futur" }],
  camille: [
    { questId: "proteger-delta", role: "Capitaine" },
    { questId: "deule-baignable", role: "Voix des habitants" },
  ],
  mehdi: [{ questId: "proteger-delta", role: "Sceptique" }],
};

const ONLINE = new Set(["maelle", "leo", "noah", "lina", "camille", "tom"]);

const weeklyFor = (name: string) => 40 + ((name.length * 37 + name.charCodeAt(0)) % 130);

export function buildLeaderboard(
  extraObjectsByName: Record<string, number> = {}
): Person[] {
  const students: Person[] = Object.values(STUDENT_PROFILES).map((p) => {
    const s = computeStudentStats(p, extraObjectsByName[p.name] ?? 0);
    return {
      id: p.slug,
      name: p.name,
      teamName: p.teamName,
      xp: s.xp,
      level: s.level,
      title: s.title,
      weekly: weeklyFor(p.name),
      slug: p.slug,
      isDemoPeer: false,
      roleLabel: ROLE_LABELS[p.slug] ?? "Élève",
      online: ONLINE.has(p.slug),
      working: WORKING_ON[p.slug] ?? [],
    };
  });
  const peers: Person[] = DEMO_PEERS.map((p) => {
    const level = levelOf(p.xp);
    return {
      id: p.id,
      name: p.name,
      teamName: p.teamName,
      xp: p.xp,
      level,
      title: titleForLevel(level),
      weekly: weeklyFor(p.name),
      isDemoPeer: true,
      roleLabel: ROLE_LABELS[p.id] ?? "Élève",
      online: ONLINE.has(p.id),
      working: WORKING_ON[p.id] ?? [],
    };
  });
  return [...students, ...peers].sort((a, b) => b.xp - a.xp);
}

/** Quêtes en cours d'un élève (démo : table WORKING_ON). */
export function workingQuestIds(selfId: string): Set<string> {
  return new Set((WORKING_ON[selfId] ?? []).map((w) => w.questId));
}

/* ------------------------------- Amitiés ------------------------------- */

export const DEFAULT_EXTRA_FRIENDS = ["lina", "hugo"];

/** Ids des amis : coéquipiers (toujours) + amis ajoutés. */
export function resolveFriends(
  people: Person[],
  selfId: string,
  selfTeam: string | null,
  addedIds: string[]
): Person[] {
  const added = new Set(addedIds);
  return people.filter(
    (p) =>
      p.id !== selfId &&
      ((selfTeam && p.teamName === selfTeam && !p.isDemoPeer) || added.has(p.id))
  );
}

/* --------------------- Accès aux quêtes (verrouillage) --------------------- */

export type QuestAccessStatus = "working" | "done" | "available" | "invite" | "locked";

export interface QuestAccess {
  status: QuestAccessStatus;
  requiredLevel: number;
  /** amis qui travaillent sur cette quête */
  friends: Person[];
  /** ami (de niveau suffisant) qui permet de rejoindre malgré un niveau trop bas */
  inviter?: Person;
}

const hashStr = (str: string) => {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
};

// Quêtes phares : niveau requis fixé à la main pour que le réseau d'amis ait un vrai rôle.
const REQUIRED_LEVEL_OVERRIDE: Record<string, number> = {
  "diagngrow-grandplace-patrimoine-immateriel": 1,
  "deule-baignable": 1,
  "lille-theatre-parcours-sans-marche": 1,
  "lille-rihour-eau-gratuite": 1,
  "friche-fives": 2,
  "cours-ecole-vegetalisees": 2,
  "nourrir-ville-sans-pesticides": 3,
  "renover-village-canicule": 4,
  "proteger-delta": 4,
  "foret-replanter": 5,
  "serre-mars": 5,
};

/** Niveau minimum pour rejoindre une quête : plus l'échelle est grande, plus c'est haut. */
export function requiredLevelFor(q: Quest): number {
  const fixed = REQUIRED_LEVEL_OVERRIDE[q.id];
  if (fixed) return fixed;
  if (q.planet === "moon") return 5;
  const h = hashStr(q.id);
  switch (q.scale) {
    case "QUARTIER":
      return 2 + (h % 3);
    case "PAYS":
      return 3 + (h % 3);
    case "PLANETE":
      return 4 + (h % 3);
    default:
      return 6 + (h % 2);
  }
}

export function buildQuestAccess(
  quests: Quest[],
  me: { level: number; working: Set<string>; done: Set<string> },
  friends: Person[]
): Map<string, QuestAccess> {
  const friendsByQuest = new Map<string, Person[]>();
  for (const f of friends) {
    for (const w of f.working) {
      friendsByQuest.set(w.questId, [...(friendsByQuest.get(w.questId) ?? []), f]);
    }
  }
  const out = new Map<string, QuestAccess>();
  for (const q of quests) {
    const requiredLevel = requiredLevelFor(q);
    const fr = friendsByQuest.get(q.id) ?? [];
    let status: QuestAccessStatus;
    let inviter: Person | undefined;
    if (me.working.has(q.id)) status = "working";
    else if (me.done.has(q.id)) status = "done";
    else if (me.level >= requiredLevel) status = "available";
    else {
      inviter = fr.find((f) => f.level >= requiredLevel);
      status = inviter ? "invite" : "locked";
    }
    out.set(q.id, { status, requiredLevel, friends: fr, inviter });
  }
  return out;
}

export function buildTeamLeaderboard(entries: LeaderboardEntry[]): TeamEntry[] {
  const map = new Map<string, { members: number; total: number }>();
  for (const e of entries) {
    const cur = map.get(e.teamName) ?? { members: 0, total: 0 };
    cur.members += 1;
    cur.total += e.xp;
    map.set(e.teamName, cur);
  }
  return [...map.entries()]
    .map(([teamName, v]) => ({
      teamName,
      members: v.members,
      totalXp: v.total,
      avgXp: Math.round(v.total / v.members),
    }))
    .sort((a, b) => b.avgXp - a.avgXp);
}

/* ------------------------------ Quêtes -------------------------------- */

export function splitQuestsForStudent(
  quests: Quest[],
  displayName: string,
  profile: StudentProfile | null
) {
  const doneIds = new Set(profile?.questsCompleted.map((q) => q.questId) ?? []);
  const inProgress = quests.filter(
    (q) => q.team.includes(displayName) && !doneIds.has(q.id)
  );
  const done = (profile?.questsCompleted ?? []).map((c) => ({
    ...c,
    quest: quests.find((q) => q.id === c.questId) ?? null,
  }));
  return { inProgress, done };
}

export function countObjectsByCreator(
  objects: Sketch3DObject[],
  profiles: Record<string, StudentProfile>
) {
  const demoIds = new Set(
    Object.values(profiles).flatMap((p) => p.handmadeObjects.map((o) => o.id))
  );
  const out: Record<string, number> = {};
  for (const o of objects) {
    if (!o.createdBy) continue;
    if (o.id && demoIds.has(o.id)) continue;
    out[o.createdBy] = (out[o.createdBy] ?? 0) + 1;
  }
  return out;
}
