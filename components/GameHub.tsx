"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  Crown,
  Flame,
  Lock,
  MessageCircle,
  Send,
  Target,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { SCALE_META, STUDENT_PROFILES } from "@/data/quests";
import { QuestLearning } from "@/components/QuestLearning";
import {
  BADGES,
  buildLeaderboard,
  buildTeamLeaderboard,
  buildQuestAccess,
  computeStudentStats,
  countObjectsByCreator,
  emptyStats,
  resolveFriends,
  slugify,
  workingQuestIds,
  xpForLevel,
  XP_PER_QUEST,
  type QuestAccess,
  type StudentStats,
} from "@/lib/gamification";
import { useAddedFriends } from "@/lib/friends-store";
import { useOdyssey } from "@/lib/odyssey-store";
import { Quest } from "@/lib/types";

export type HubTab = "parcours" | "classement" | "quetes" | "amis";

const TABS: { id: HubTab; label: string; icon: typeof Trophy }[] = [
  { id: "parcours", label: "Parcours", icon: Flame },
  { id: "classement", label: "Classement", icon: Trophy },
  { id: "quetes", label: "Quêtes", icon: Target },
  { id: "amis", label: "Amis", icon: Users },
];

/** Données de gamification de l'utilisateur courant (partagées entre le lanceur et le panneau). */
export function useGameProfile() {
  const { currentUser, handmadeObjects } = useOdyssey();
  const selfId = currentUser.studentSlug ?? slugify(currentUser.displayName);
  const { added } = useAddedFriends(selfId);
  return useMemo(() => {
    const isStudent = currentUser.accountType === "eleve";
    const profile = isStudent ? STUDENT_PROFILES[selfId] ?? null : null;
    const extraByName = countObjectsByCreator(handmadeObjects, STUDENT_PROFILES);
    const extra = extraByName[currentUser.displayName] ?? 0;
    const stats: StudentStats = profile
      ? computeStudentStats(profile, extra)
      : emptyStats();
    const people = buildLeaderboard(extraByName);
    const friends = isStudent
      ? resolveFriends(people, selfId, profile?.teamName ?? null, added)
      : [];
    return { currentUser, isStudent, selfId, profile, stats, extraByName, people, friends };
  }, [currentUser, handmadeObjects, selfId, added]);
}

/** Accès (verrouillage / invitation d'amis) de chaque quête pour l'utilisateur courant. */
export function useQuestAccess() {
  const { quests } = useOdyssey();
  const game = useGameProfile();
  const access = useMemo(() => {
    const done = new Set(game.profile?.questsCompleted.map((q) => q.questId) ?? []);
    return buildQuestAccess(
      quests,
      { level: game.stats.level, working: workingQuestIds(game.selfId), done },
      game.friends
    );
  }, [quests, game.profile, game.stats.level, game.selfId, game.friends]);
  return { ...game, access };
}

/* -------------------------------------------------------------------- */
/* Lanceur discret (coin bas-gauche) : niveau + barre d'XP               */
/* -------------------------------------------------------------------- */
export function GameHubLauncher({ onOpen }: { onOpen: (tab?: HubTab) => void }) {
  const { currentUser, isStudent, stats } = useGameProfile();
  if (!isStudent) {
    return (
      <button
        type="button"
        onClick={() => onOpen("classement")}
        className="inline-flex items-center gap-2 rounded-full border border-[#ecf7f1]/14 bg-[#ecf7f1]/[0.04] px-3.5 py-1.5 text-xs font-semibold text-[#ecf7f1] transition hover:border-[#b0edc4]/45"
      >
        <Trophy className="h-4 w-4 text-[#b0edc4]" />
        Classement
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen("parcours")}
      title="Ouvrir mon parcours, le classement, mes quêtes et mes amis"
      className="group flex max-w-full items-center gap-4 rounded-full border-2 border-[#b0edc4]/45 bg-[#b0edc4]/[0.1] py-0.5 pr-6 pl-0.5 shadow-[0_0_28px_rgba(176,237,196,0.14)] text-left transition hover:border-[#b0edc4]/55 hover:bg-[#b0edc4]/[0.12]"
    >
      <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#b0edc4]/70 bg-[#b0edc4]/20 font-display text-lg font-bold text-[#b0edc4]">
        {stats.level}
      </span>
      <span className="hidden min-w-0 flex-col gap-1.5 md:flex">
        <span className="flex items-baseline justify-between gap-5 text-[15px] leading-none">
          <span className="truncate font-semibold text-[#ecf7f1]">
            {currentUser.displayName} · {stats.title}
          </span>
          <span className="shrink-0 font-mono text-[13px] font-semibold text-[#b0edc4]">
            {stats.xp} / {stats.nextLevelXp} XP
          </span>
        </span>
        <span className="h-2 w-[clamp(200px,26vw,360px)] overflow-hidden rounded-full bg-[#ecf7f1]/14">
          <span
            className="block h-full rounded-full bg-gradient-to-r from-[#78e4e0] to-[#b0edc4] transition-all duration-500"
            style={{ width: `${Math.max(stats.levelPct, 3)}%` }}
          />
        </span>
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------- */
/* Panneau principal                                                     */
/* -------------------------------------------------------------------- */
export function GameHub({
  open,
  tab,
  onTabChange,
  onClose,
  onOpenQuest,
}: {
  open: boolean;
  tab: HubTab;
  onTabChange: (t: HubTab) => void;
  onClose: () => void;
  onOpenQuest: (quest: Quest) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="game-hub"
          initial={{ x: -440, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -440, opacity: 0 }}
          transition={{ duration: 0.26, ease: "easeOut" }}
          onWheel={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute top-0 bottom-0 left-0 z-40 flex w-full max-w-[420px] flex-col border-r border-[#ecf7f1]/12 bg-[#011412]/94 shadow-[24px_0_60px_rgba(0,0,0,0.55)] backdrop-blur-2xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#ecf7f1]/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#b0edc4]" />
              <p className="font-display text-sm font-semibold text-[#ecf7f1]">
                Mon aventure
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="rounded-full p-1.5 text-[#8ca8a3] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 border-b border-[#ecf7f1]/10 p-2">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onTabChange(t.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10.5px] font-semibold transition ${
                    active
                      ? "bg-[#b0edc4]/16 text-[#ecf7f1] ring-1 ring-[#b0edc4]/50"
                      : "text-[#8ca8a3] hover:bg-[#ecf7f1]/6 hover:text-[#ecf7f1]"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-[#b0edc4]" : ""}`} />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "parcours" && <ParcoursTab />}
            {tab === "classement" && <ClassementTab />}
            {tab === "quetes" && <QuetesTab onOpenQuest={onOpenQuest} />}
            {tab === "amis" && <AmisTab onOpenQuest={onOpenQuest} />}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function NotStudentNotice() {
  const { currentUser } = useOdyssey();
  return (
    <div className="m-4 rounded-2xl border border-[#ecf7f1]/12 bg-[#051d1a]/70 p-4 text-xs leading-relaxed text-[#8ca8a3]">
      Tu es connecté en tant que <strong className="text-[#ecf7f1]">{currentUser.displayName}</strong>{" "}
      ({currentUser.roleLabel}). La progression, les quêtes en cours et les amis sont réservés aux
      comptes élèves : change de compte via le menu en haut pour les voir. Le classement reste
      accessible.
    </div>
  );
}

/* ------------------------------ Parcours ------------------------------ */
function ParcoursTab() {
  const { currentUser, isStudent, profile, stats } = useGameProfile();
  if (!isStudent) return <NotStudentNotice />;

  const unlocked = stats.badges.filter((b) => b.unlocked);
  const locked = stats.badges
    .filter((b) => !b.unlocked)
    .sort((a, b) => b.value / b.target - a.value / a.target);
  const r = profile?.radar;

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-2xl border border-[#b0edc4]/25 bg-gradient-to-br from-[#082622] to-[#051d1a] p-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[#b0edc4]/45 bg-[#b0edc4]/14 font-display text-2xl font-extrabold text-[#b0edc4]">
            {stats.level}
          </span>
          <div className="min-w-0">
            <p className="font-display text-base font-semibold text-[#ecf7f1]">
              {currentUser.displayName}
            </p>
            <p className="text-xs text-[#b0edc4]">
              Niveau {stats.level} · {stats.title}
            </p>
            <p className="truncate text-[11px] text-[#8ca8a3]">{currentUser.organization}</p>
          </div>
        </div>
        <div className="mt-4">
          <div className="mb-1 flex items-baseline justify-between font-mono text-[11px] text-[#8ca8a3]">
            <span className="text-[#ecf7f1]">{stats.xp} XP</span>
            <span>
              {stats.nextLevelXp - stats.xp} XP avant le niveau {stats.level + 1}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#011412]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#78e4e0] to-[#b0edc4] transition-all duration-500"
              style={{ width: `${stats.levelPct}%` }}
            />
          </div>
        </div>
      </div>

      <section>
        <SectionTitle>D&apos;où viennent tes XP</SectionTitle>
        <ul className="space-y-1.5">
          {stats.breakdown.map((b) => (
            <li
              key={b.label}
              className="flex items-center justify-between rounded-xl border border-[#ecf7f1]/8 bg-[#051d1a]/60 px-3 py-2 text-xs"
            >
              <span className="text-[#c5dad4]">
                {b.label}
                <span className="ml-1.5 font-mono text-[10px] text-[#7f9a95]">×{b.count}</span>
              </span>
              <span className="font-mono font-semibold text-[#b0edc4]">+{b.xp}</span>
            </li>
          ))}
        </ul>
      </section>

      {r && (
        <section>
          <SectionTitle>Compétences</SectionTitle>
          <div className="space-y-2">
            {(
              [
                ["Questionner", r.questionner],
                ["Décider", r.decider],
                ["Argumenter", r.argumenter],
                ["Coopérer", r.cooperer],
                ["Persévérer", r.perseverer],
              ] as const
            ).map(([label, v]) => (
              <div key={label} className="flex items-center gap-3 text-[11px]">
                <span className="w-20 text-[#c5dad4]">{label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#ecf7f1]/10">
                  <span
                    className="block h-full rounded-full bg-[#78e4e0]"
                    style={{ width: `${v}%` }}
                  />
                </span>
                <span className="w-6 text-right font-mono text-[#8ca8a3]">{v}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle>
          Badges ({unlocked.length}/{BADGES.length})
        </SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          {unlocked.map((b) => (
            <div
              key={b.id}
              title={b.hint}
              className="flex flex-col items-center gap-1 rounded-xl border border-[#b0edc4]/30 bg-[#b0edc4]/8 px-2 py-2.5 text-center"
            >
              <span className="text-xl">{b.emoji}</span>
              <span className="text-[10.5px] font-semibold leading-tight text-[#ecf7f1]">
                {b.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {locked.length > 0 && (
        <section>
          <SectionTitle>Prochains objectifs</SectionTitle>
          <ul className="space-y-2">
            {locked.slice(0, 4).map((b) => (
              <li
                key={b.id}
                className="rounded-xl border border-[#ecf7f1]/8 bg-[#051d1a]/60 px-3 py-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-[#c5dad4]">
                    <Lock className="h-3 w-3 text-[#7f9a95]" />
                    {b.label}
                  </span>
                  <span className="font-mono text-[10px] text-[#8ca8a3]">
                    {b.value}/{b.target}
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#7f9a95]">{b.hint}</p>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#ecf7f1]/10">
                  <div
                    className="h-full rounded-full bg-[#b0edc4]/70"
                    style={{ width: `${Math.round((b.value / b.target) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {profile && (
        <Link
          href={`/profil/${profile.slug}`}
          className="flex items-center justify-center gap-2 rounded-xl border border-[#b0edc4]/35 px-4 py-2.5 text-xs font-semibold text-[#b0edc4] transition hover:bg-[#b0edc4]/10"
        >
          Voir mon profil complet
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-2 font-mono text-[10.5px] font-semibold tracking-widest text-[#b0edc4]/80 uppercase">
      {children}
    </h3>
  );
}

/* ----------------------------- Briques sociales ----------------------------- */
function Avatar({
  name,
  online,
  size = "md",
}: {
  name: string;
  online?: boolean;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "h-6 w-6 text-[10px]" : "h-9 w-9 text-sm";
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border border-[#b0edc4]/30 bg-[#b0edc4]/10 font-semibold text-[#b0edc4] ${dim}`}
    >
      {name[0]}
      {online !== undefined && (
        <span
          className={`absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#051d1a] ${
            online ? "bg-[#4ade80]" : "bg-[#5b6f6b]"
          }`}
        />
      )}
    </span>
  );
}

function LevelPill({ level }: { level: number }) {
  return (
    <span className="rounded-md border border-[#b0edc4]/35 bg-[#b0edc4]/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#b0edc4]">
      Niv. {level}
    </span>
  );
}

const questTitle = (quests: Quest[], id: string) =>
  quests.find((q) => q.id === id)?.title ?? id;

/* ----------------------------- Classement ----------------------------- */
function ClassementTab() {
  const { currentUser, selfId, people, friends } = useGameProfile();
  const { toggle } = useAddedFriends(selfId);
  const [mode, setMode] = useState<"eleves" | "equipes">("eleves");
  const entries = people;
  const teams = useMemo(() => buildTeamLeaderboard(entries), [entries]);
  const myTeam = entries.find((e) => e.id === selfId)?.teamName ?? null;
  const friendIds = new Set(friends.map((f) => f.id));
  const podiumColor = ["#ffd166", "#cfd8dc", "#d99a6c"];

  return (
    <div className="space-y-3 p-4">
      <div className="grid grid-cols-2 gap-1 rounded-full border border-[#ecf7f1]/12 bg-[#051d1a]/70 p-1">
        {(["eleves", "equipes"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-full py-1.5 text-xs font-semibold transition ${
              mode === m
                ? "bg-[#b0edc4]/18 text-[#ecf7f1] ring-1 ring-[#b0edc4]/45"
                : "text-[#8ca8a3] hover:text-[#ecf7f1]"
            }`}
          >
            {m === "eleves" ? "Élèves" : "Équipes"}
          </button>
        ))}
      </div>

      <ol className="space-y-1.5">
        {mode === "eleves"
          ? entries.map((e, i) => {
              const me = e.id === selfId;
              const isFriend = friendIds.has(e.id);
              const teammate = !e.isDemoPeer && e.teamName === myTeam;
              return (
                <li
                  key={e.id}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    me
                      ? "border-[#b0edc4]/55 bg-[#b0edc4]/12"
                      : "border-[#ecf7f1]/8 bg-[#051d1a]/60"
                  }`}
                >
                  <span
                    className="w-6 text-center font-mono text-sm font-bold"
                    style={{ color: podiumColor[i] ?? "#7f9a95" }}
                  >
                    {i < 3 ? <Crown className="mx-auto h-4 w-4" /> : i + 1}
                  </span>
                  <Avatar name={e.name} online={e.online} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#ecf7f1]">
                      {e.name} {me && <span className="text-[#b0edc4]">· toi</span>}
                    </p>
                    <p className="truncate text-[10.5px] text-[#7f9a95]">
                      Niv. {e.level} · {e.teamName}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xs font-bold text-[#ecf7f1]">{e.xp} XP</p>
                    <p className="font-mono text-[10px] text-[#78e4e0]">+{e.weekly} sem.</p>
                  </div>
                  {!me && currentUser.accountType === "eleve" && (
                    teammate ? (
                      <span className="w-[62px] text-center text-[10px] font-semibold text-[#8ca8a3]">
                        Équipe
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggle(e.id)}
                        className={`w-[62px] rounded-full border px-2 py-1 text-[10px] font-semibold transition ${
                          isFriend
                            ? "border-[#b0edc4]/40 bg-[#b0edc4]/12 text-[#b0edc4] hover:border-[#ff8a8a]/50 hover:text-[#ff8a8a]"
                            : "border-[#ecf7f1]/20 text-[#ecf7f1] hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
                        }`}
                        title={isFriend ? "Retirer des amis" : "Ajouter aux amis"}
                      >
                        {isFriend ? "✓ Ami" : "+ Ajouter"}
                      </button>
                    )
                  )}
                </li>
              );
            })
          : teams.map((t, i) => {
              const mine = t.teamName === myTeam;
              return (
                <li
                  key={t.teamName}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    mine
                      ? "border-[#b0edc4]/55 bg-[#b0edc4]/12"
                      : "border-[#ecf7f1]/8 bg-[#051d1a]/60"
                  }`}
                >
                  <span
                    className="w-6 text-center font-mono text-sm font-bold"
                    style={{ color: podiumColor[i] ?? "#7f9a95" }}
                  >
                    {i < 3 ? <Crown className="mx-auto h-4 w-4" /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#ecf7f1]">
                      {t.teamName} {mine && <span className="text-[#b0edc4]">· ton équipe</span>}
                    </p>
                    <p className="text-[10.5px] text-[#7f9a95]">
                      {t.members} membre{t.members > 1 ? "s" : ""} · {t.totalXp} XP au total
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xs font-bold text-[#ecf7f1]">{t.avgXp}</p>
                    <p className="font-mono text-[10px] text-[#8ca8a3]">XP / membre</p>
                  </div>
                </li>
              );
            })}
      </ol>
      <p className="px-1 text-[10.5px] leading-relaxed text-[#7f9a95]">
        Le classement d&apos;équipe se base sur la moyenne d&apos;XP par membre, pour rester juste quelle
        que soit la taille de l&apos;équipe. Données de démonstration : certains camarades sont fictifs.
      </p>
    </div>
  );
}

/* ----------------------------- Mes quêtes ----------------------------- */
type QuestFilter = "cours" | "dispo" | "amis" | "verrouillees";
const PAGE_SIZE = 8;

function QuetesTab({ onOpenQuest }: { onOpenQuest: (q: Quest) => void }) {
  const { quests } = useOdyssey();
  const { isStudent, profile, stats, access } = useQuestAccess();
  const [filter, setFilter] = useState<QuestFilter>("cours");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [showDone, setShowDone] = useState(false);

  const groups = useMemo(() => {
    const g: Record<QuestFilter, { q: Quest; a: QuestAccess }[]> = {
      cours: [],
      dispo: [],
      amis: [],
      verrouillees: [],
    };
    for (const q of quests) {
      const a = access.get(q.id);
      if (!a) continue;
      if (a.status === "working") g.cours.push({ q, a });
      else if (a.status === "available") g.dispo.push({ q, a });
      else if (a.status === "invite") g.amis.push({ q, a });
      else if (a.status === "locked") g.verrouillees.push({ q, a });
    }
    g.cours.sort((x, y) => y.q.progress - x.q.progress);
    g.dispo.sort((x, y) => y.a.friends.length - x.a.friends.length || y.q.progress - x.q.progress);
    g.verrouillees.sort((x, y) => x.a.requiredLevel - y.a.requiredLevel);
    return g;
  }, [quests, access]);

  if (!isStudent) return <NotStudentNotice />;

  const done = profile?.questsCompleted ?? [];
  const FILTERS: { id: QuestFilter; label: string; icon: typeof Lock }[] = [
    { id: "cours", label: "En cours", icon: Flame },
    { id: "dispo", label: "Disponibles", icon: Target },
    { id: "amis", label: "Via amis", icon: Users },
    { id: "verrouillees", label: "Verrouillées", icon: Lock },
  ];
  const list = groups[filter];
  const shown = list.slice(0, limit);

  const renderRow = ({ q, a }: { q: Quest; a: QuestAccess }) => {
    const locked = a.status === "locked";
    const missingXp = Math.max(0, xpForLevel(a.requiredLevel) - stats.xp);
    return (
      <button
        key={q.id}
        type="button"
        onClick={() => onOpenQuest(q)}
        className={`group w-full rounded-xl border p-3 text-left transition hover:border-[#b0edc4]/45 ${
          locked
            ? "border-[#ecf7f1]/8 bg-[#051d1a]/40"
            : a.status === "invite"
              ? "border-[#a78bfa]/35 bg-[#a78bfa]/8"
              : "border-[#ecf7f1]/10 bg-[#051d1a]/70"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${SCALE_META[q.scale].badgeClass}`}
          >
            {SCALE_META[q.scale].label}
          </span>
          <QuestStatusChip access={a} />
        </div>
        <p
          className={`mt-1.5 text-xs font-semibold leading-snug ${
            locked ? "text-[#8ca8a3]" : "text-[#ecf7f1]"
          }`}
        >
          {q.title}
        </p>
        <QuestLearning questId={q.id} compact />
        {locked && (
          <p className="mt-1 text-[10.5px] text-[#7f9a95]">
            Se débloque au niveau {a.requiredLevel} — il te manque {missingXp} XP, ou rejoins un ami
            qui y travaille.
          </p>
        )}
        {a.status === "invite" && a.inviter && (
          <p className="mt-1 text-[10.5px] text-[#c8b8ff]">
            Accessible grâce à {a.inviter.name} (niv. {a.inviter.level}) : rejoins-la/le dans la quête.
          </p>
        )}
        {a.friends.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5">
            <div className="flex -space-x-1.5">
              {a.friends.slice(0, 4).map((f) => (
                <span key={f.id} title={`${f.name} · niv. ${f.level}`}>
                  <Avatar name={f.name} size="sm" />
                </span>
              ))}
            </div>
            <span className="text-[10.5px] text-[#8ca8a3]">
              {a.friends.map((f) => f.name).join(", ")}{" "}
              {a.friends.length > 1 ? "y travaillent" : "y travaille"}
            </span>
          </div>
        )}
        {a.status === "working" && (
          <div className="mt-2">
            <div className="mb-1 flex justify-between font-mono text-[10px] text-[#8ca8a3]">
              <span>Avancement</span>
              <span className="font-bold text-[#b0edc4]">{q.progress}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#011412]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7791c6] via-[#78e4e0] to-[#b0edc4]"
                style={{ width: `${q.progress}%` }}
              />
            </div>
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-3 p-4">
      <div className="rounded-2xl border border-[#b0edc4]/25 bg-[#b0edc4]/[0.06] p-3.5 text-[11.5px] leading-relaxed text-[#c5dad4]">
        <p className="mb-1 flex items-center gap-1.5 font-semibold text-[#ecf7f1]">
          <Users className="h-3.5 w-3.5 text-[#b0edc4]" />
          Les quêtes se débloquent en réseau
        </p>
        Chaque quête demande un niveau minimum (plus l&apos;échelle est grande, plus il est haut). Tu
        peux aussi y accéder plus tôt en rejoignant un ami de niveau suffisant qui y travaille déjà.
        Tu es <strong className="text-[#b0edc4]">niveau {stats.level}</strong>.
      </div>

      <div className="grid grid-cols-4 gap-1">
        {FILTERS.map((f) => {
          const Icon = f.icon;
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                setLimit(PAGE_SIZE);
              }}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-[10px] font-semibold transition ${
                active
                  ? "bg-[#b0edc4]/16 text-[#ecf7f1] ring-1 ring-[#b0edc4]/50"
                  : "bg-[#051d1a]/60 text-[#8ca8a3] hover:text-[#ecf7f1]"
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? "text-[#b0edc4]" : ""}`} />
              {f.label}
              <span className="font-mono text-[10px] text-[#b0edc4]">{groups[f.id].length}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-2">
        {list.length === 0 && (
          <p className="rounded-xl border border-dashed border-[#ecf7f1]/14 p-4 text-center text-xs text-[#7f9a95]">
            {filter === "cours"
              ? "Aucune quête en cours : choisis-en une dans « Disponibles » ou rejoins un ami."
              : "Rien ici pour le moment."}
          </p>
        )}
        {shown.map((item) => renderRow(item))}
        {list.length > shown.length && (
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE_SIZE)}
            className="w-full rounded-xl border border-[#ecf7f1]/14 py-2 text-xs font-semibold text-[#c5dad4] transition hover:border-[#b0edc4]/45"
          >
            Voir plus ({list.length - shown.length})
          </button>
        )}
      </div>

      <section>
        <button
          type="button"
          onClick={() => setShowDone((v) => !v)}
          className="flex w-full items-center justify-between"
        >
          <SectionTitle>Terminées ({done.length})</SectionTitle>
          <ChevronLeft
            className={`mb-2 h-4 w-4 text-[#8ca8a3] transition ${showDone ? "-rotate-90" : ""}`}
          />
        </button>
        {showDone && (
          <ul className="space-y-1.5">
            {done.map((d) => (
              <li
                key={d.questId}
                className="rounded-xl border border-[#ecf7f1]/8 bg-[#051d1a]/50 px-3 py-2 text-xs"
              >
                <p className="font-semibold text-[#c5dad4]">{d.title}</p>
                <p className="mt-0.5 font-mono text-[10px] text-[#7f9a95]">
                  Rôle : {d.rolePlayed} · {SCALE_META[d.scale].label} · +{XP_PER_QUEST[d.scale]} XP
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function QuestStatusChip({ access }: { access: QuestAccess }) {
  switch (access.status) {
    case "working":
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[#b0edc4]/40 bg-[#b0edc4]/14 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#b0edc4] uppercase">
          <Flame className="h-3 w-3" /> En cours
        </span>
      );
    case "done":
      return (
        <span className="rounded-md border border-[#78e4e0]/40 bg-[#78e4e0]/12 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#78e4e0] uppercase">
          Terminée
        </span>
      );
    case "available":
      return (
        <span className="rounded-md border border-[#ecf7f1]/25 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#ecf7f1] uppercase">
          Disponible
        </span>
      );
    case "invite":
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[#a78bfa]/45 bg-[#a78bfa]/14 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#c8b8ff] uppercase">
          <Users className="h-3 w-3" /> Via un ami
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[#ecf7f1]/18 bg-[#011412]/60 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#8ca8a3] uppercase">
          <Lock className="h-3 w-3" /> Niv. {access.requiredLevel}
        </span>
      );
  }
}

/* -------------------------------- Amis -------------------------------- */
interface ChatMessage {
  id: string;
  from: string; // id de l'auteur
  text: string;
  at: number;
}

const CHAT_KEY = "odyssee_friends_chat_v1";
const GROUP_ID = "__team__";

const REPLIES: Record<string, string[]> = {
  maelle: ["Bien vu ! On en parle au prochain Conseil ?", "Je prends le rôle de Capitaine, vous me suivez ?"],
  leo: ["Attends, a-t-on vérifié les chiffres ? 🧐", "Je joue le sceptique : quel est le risque ?"],
  samira: ["Et pour les habitants, ça change quoi concrètement ?", "J'ai discuté avec des voisins, ils sont partants !"],
  noah: ["Pensez à la promo suivante : elle héritera de ça.", "Bonne idée, on la grave dans les traces ?"],
  lina: ["Rejoins-nous sur ma quête, on a besoin de toi !", "Super idée, on s'organise ça ?"],
  hugo: ["Carrément ! Je te montre où on en est.", "On se cale un point demain ?"],
};
const DEFAULT_REPLIES = ["👍", "Bonne idée !", "On en parle bientôt ?"];
const OPENING_THREADS: Record<string, [string, string, string]> = {
  maelle: ["J’ai une idée pour le Conseil : on se met d’accord sur le vrai problème avant de parler des options.", "Oui, je note les questions qu’on se pose encore.", "Parfait. Garde aussi la question qui fâche, elle va nous servir."],
  leo: ["J’ai relu le dossier de la Deûle. Les mesures après la pluie ne racontent pas la même chose.", "Tu peux me montrer la série quand on arrive au quai ?", "Oui, on regarde ensemble les deux derniers relevés."],
  samira: ["J’ai parlé à deux familles du quartier. Elles voudraient pouvoir venir à pied.", "On devrait leur montrer les trois emplacements.", "Je prépare une petite carte pour qu’on leur demande ce qui manque."],
  noah: ["Pour la promo suivante, on garde juste la décision ou aussi les arguments ?", "Les arguments, surtout celui qui nous a fait hésiter.", "D’accord, je le mets à côté du carnet de mesures."],
  lina: ["On compare deux coins de la cour pour savoir où mettre les arbres.", "Je peux passer avec un thermomètre à midi.", "Ça marche. Retrouve-nous près du portail."],
  hugo: ["J’ai commencé à repérer les trajets autour du marché.", "Tu as trouvé un passage qui évite les livraisons ?", "Oui, mais il faut encore vérifier l’accès du côté du bus."],
};

function loadChats(): Record<string, ChatMessage[]> {
  try {
    const raw = window.localStorage.getItem(CHAT_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    return saved && typeof saved === "object" && !Array.isArray(saved)
      ? saved as Record<string, ChatMessage[]>
      : {};
  } catch {
    return {};
  }
}

function AmisTab({ onOpenQuest }: { onOpenQuest: (q: Quest) => void }) {
  const { quests } = useOdyssey();
  const { isStudent, selfId, people, friends, profile } = useGameProfile();
  const { toggle } = useAddedFriends(selfId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>(loadChats);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_KEY, JSON.stringify(chats));
    } catch {
      /* quota */
    }
  }, [chats]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [chats, openId]);

  const friendIds = useMemo(() => new Set(friends.map((f) => f.id)), [friends]);
  const suggestions = useMemo(
    () => people.filter((p) => p.id !== selfId && !friendIds.has(p.id)).slice(0, 4),
    [people, selfId, friendIds]
  );
  const feed = useMemo(
    () =>
      friends
        .flatMap((f) => f.working.map((w) => ({ f, w })))
        .sort((a, b) => Number(b.f.online) - Number(a.f.online))
        .slice(0, 5),
    [friends]
  );

  if (!isStudent) return <NotStudentNotice />;

  const teamName = profile?.teamName ?? null;
  const threadKey = (id: string) => `${selfId}:${id}`;
  const teammates = friends.filter((f) => f.teamName === teamName);
  const seedThread = (id: string): ChatMessage[] => {
    const speaker = id === GROUP_ID ? teammates[0]?.id : id;
    if (!speaker) return [];
    const texts = id === GROUP_ID
      ? ["On se retrouve près de la Deûle avant le Conseil ?", "Oui, je prends les relevés. Qui apporte la carte ?", "Je l’apporte. On garde deux minutes pour comparer les accès ?"]
      : OPENING_THREADS[speaker] ?? ["J’ai commencé à regarder les quêtes près de chez moi.", "Tu me montres celle qui t’a donné envie de rejoindre l’équipe ?", "Oui, on pourra regarder la fiche ensemble."];
    return texts.map((text, index) => ({
      id: `demo-${id}-${index}`,
      from: index === 1 ? "me" : id === GROUP_ID && index === 2 ? teammates[1]?.id ?? speaker : speaker,
      text,
      at: 0,
    }));
  };
  const messagesFor = (id: string) => chats[threadKey(id)] ?? seedThread(id);
  const openThread = (id: string | null) => {
    setDraft("");
    setOpenId(id);
  };
  const push = (id: string, msg: ChatMessage) => {
    const key = threadKey(id);
    setChats((prev) => ({ ...prev, [key]: [...(prev[key] ?? seedThread(id)), msg] }));
  };

  const send = () => {
    const text = draft.trim();
    if (!text || !openId) return;
    const id = openId;
    setDraft("");
    push(id, { id: crypto.randomUUID(), from: "me", text, at: Date.now() });
    // Réponse simulée (démo)
    const responder = id === GROUP_ID
      ? teammates.length && teammates[messagesFor(id).length % teammates.length].id
      : id;
    if (!responder) return;
    const pool = REPLIES[responder] ?? DEFAULT_REPLIES;
    const reply = pool[messagesFor(id).filter((message) => message.from === "me").length % pool.length];
    const tid = window.setTimeout(
      () => push(id, { id: crypto.randomUUID(), from: responder, text: reply, at: Date.now() }),
      1100
    );
    timers.current.push(tid);
  };

  const nameOf = (id: string) =>
    id === "me" ? "Toi" : people.find((p) => p.id === id)?.name ?? id;

  if (openId) {
    const isGroup = openId === GROUP_ID;
    const friend = friends.find((f) => f.id === openId);
    const messages = messagesFor(openId);
    const teamCount = friends.filter((f) => f.teamName === teamName).length + 1;
    return (
      <div className="flex h-full min-h-[420px] flex-col">
        <div className="flex items-center gap-2 border-b border-[#ecf7f1]/10 px-3 py-2.5">
          <button
            type="button"
            onClick={() => openThread(null)}
            aria-label="Retour"
            className="rounded-full p-1.5 text-[#8ca8a3] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="text-xs font-semibold text-[#ecf7f1]">
              {isGroup ? teamName ?? "Équipe" : friend?.name}
            </p>
            <p className="text-[10px] text-[#7f9a95]">
              {isGroup ? `${teamCount} membres` : friend?.roleLabel} · Simulation
            </p>
          </div>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {messages.length === 0 && (
            <p className="py-6 text-center text-[11px] text-[#7f9a95]">
              Lance la conversation 👋 (réponses simulées en démo)
            </p>
          )}
          {messages.map((m) => {
            const mine = m.from === "me";
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-snug ${
                    mine
                      ? "rounded-br-md bg-[#b0edc4] text-[#011412]"
                      : "rounded-bl-md border border-[#ecf7f1]/10 bg-[#051d1a] text-[#ecf7f1]"
                  }`}
                >
                  {!mine && isGroup && (
                    <p className="mb-0.5 text-[10px] font-semibold text-[#78e4e0]">
                      {nameOf(m.from)}
                    </p>
                  )}
                  {m.text}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-2 border-t border-[#ecf7f1]/10 p-3"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Écrire un message"
            maxLength={500}
            placeholder="Écrire un message…"
            className="min-w-0 flex-1 rounded-full border border-[#ecf7f1]/14 bg-[#051d1a] px-3.5 py-2 text-sm text-[#ecf7f1] placeholder:text-[#7f9a95] focus:border-[#b0edc4]/50 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Envoyer"
            disabled={!draft.trim()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b0edc4] text-[#011412] transition hover:bg-[#ccf9dc] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    );
  }

  const openQuestById = (id: string) => {
    const q = quests.find((x) => x.id === id);
    if (q) onOpenQuest(q);
  };

  const lastOf = (id: string) => {
    const m = messagesFor(id);
    return m?.length ? m[m.length - 1] : null;
  };

  return (
    <div className="space-y-4 p-4">
      <p className="text-[11.5px] leading-relaxed text-[#8ca8a3]">
        Retrouve tes discussions et les quêtes sur lesquelles tes amis travaillent. Tu peux leur proposer de rejoindre une équipe.
      </p>

      {feed.length > 0 && (
        <section>
          <SectionTitle>Activité de tes amis</SectionTitle>
          <ul className="space-y-1.5">
            {feed.map(({ f, w }) => (
              <li key={`${f.id}-${w.questId}`}>
                <button
                  type="button"
                  onClick={() => openQuestById(w.questId)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#ecf7f1]/8 bg-[#051d1a]/60 px-3 py-2 text-left transition hover:border-[#b0edc4]/40"
                >
                  <Avatar name={f.name} online={f.online} size="sm" />
                  <span className="min-w-0 flex-1 text-[11px] leading-snug text-[#c5dad4]">
                    <strong className="text-[#ecf7f1]">{f.name}</strong> travaille sur{" "}
                    <span className="text-[#b0edc4]">« {questTitle(quests, w.questId)} »</span>
                    <span className="text-[#7f9a95]"> · {w.role}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#7f9a95]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <SectionTitle>Équipe</SectionTitle>
        <button
          type="button"
          onClick={() => openThread(GROUP_ID)}
          className="flex w-full items-center gap-3 rounded-xl border border-[#ecf7f1]/8 bg-[#051d1a]/60 px-3 py-2.5 text-left transition hover:border-[#b0edc4]/40"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#b0edc4]/30 bg-[#b0edc4]/10 text-[#b0edc4]">
            <Users className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#ecf7f1]">{teamName ?? "Équipe"}</p>
            <p className="truncate text-[10.5px] text-[#7f9a95]">
              {lastOf(GROUP_ID)
                ? `${lastOf(GROUP_ID)!.from === "me" ? "Toi : " : ""}${lastOf(GROUP_ID)!.text}`
                : "Discussion de groupe"}
            </p>
          </div>
          <MessageCircle className="h-4 w-4 shrink-0 text-[#7f9a95]" />
        </button>
      </section>

      <section>
        <SectionTitle>Mes amis ({friends.length})</SectionTitle>
        <div className="space-y-2">
          {friends.map((f) => {
            const last = lastOf(f.id);
            const teammate = f.teamName === teamName && !f.isDemoPeer;
            return (
              <div
                key={f.id}
                className="rounded-xl border border-[#ecf7f1]/8 bg-[#051d1a]/60 p-3"
              >
                <div className="flex items-center gap-3">
                  <Avatar name={f.name} online={f.online} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-[#ecf7f1]">
                      {f.name} <LevelPill level={f.level} />
                    </p>
                    <p className="truncate text-[10.5px] text-[#7f9a95]">
                      {f.title} · {f.xp} XP · {f.online ? "en ligne" : "hors ligne"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openThread(f.id)}
                    aria-label={`Écrire à ${f.name}`}
                    className="rounded-full p-2 text-[#8ca8a3] transition hover:bg-[#ecf7f1]/10 hover:text-[#b0edc4]"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2.5 space-y-1">
                  <p className="font-mono text-[9.5px] tracking-widest text-[#7f9a95] uppercase">
                    Travaille sur
                  </p>
                  {f.working.length === 0 ? (
                    <p className="text-[10.5px] text-[#7f9a95]">Aucune quête en ce moment.</p>
                  ) : (
                    f.working.map((w) => (
                      <button
                        key={w.questId}
                        type="button"
                        onClick={() => openQuestById(w.questId)}
                        className="flex w-full items-center gap-2 rounded-lg border border-[#ecf7f1]/8 bg-[#011412]/50 px-2.5 py-1.5 text-left transition hover:border-[#b0edc4]/40"
                      >
                        <span className="min-w-0 flex-1 truncate text-[11px] text-[#c5dad4]">
                          {questTitle(quests, w.questId)}
                        </span>
                        <span className="shrink-0 font-mono text-[9.5px] text-[#78e4e0]">
                          {w.role}
                        </span>
                      </button>
                    ))
                  )}
                </div>
                {last && (
                  <p className="mt-2 truncate border-t border-[#ecf7f1]/8 pt-2 text-[10.5px] text-[#7f9a95]">
                    {last.from === "me" ? "Toi : " : ""}
                    {last.text}
                  </p>
                )}
                {!teammate && (
                  <button
                    type="button"
                    onClick={() => toggle(f.id)}
                    className="mt-2 text-[10px] font-semibold text-[#7f9a95] transition hover:text-[#ff8a8a]"
                  >
                    Retirer des amis
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {suggestions.length > 0 && (
        <section>
          <SectionTitle>Autres élèves de la promo</SectionTitle>
          <div className="space-y-1.5">
            {suggestions.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-xl border border-dashed border-[#ecf7f1]/14 px-3 py-2"
              >
                <Avatar name={p.name} online={p.online} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#ecf7f1]">
                    {p.name} <span className="font-normal text-[#7f9a95]">· niv. {p.level}</span>
                  </p>
                  <p className="truncate text-[10.5px] text-[#7f9a95]">{p.teamName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(p.id)}
                  className="rounded-full border border-[#ecf7f1]/20 px-2.5 py-1 text-[10px] font-semibold text-[#ecf7f1] transition hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
                >
                  + Ajouter
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ------------- Bloc d'accès affiché dans la fiche d'une quête (carte) ------------- */
export function QuestAccessCard({
  access,
  level,
  xp,
  onOpenFriends,
}: {
  access: QuestAccess;
  level: number;
  xp: number;
  onOpenFriends: () => void;
}) {
  const missingXp = Math.max(0, xpForLevel(access.requiredLevel) - xp);
  const tone =
    access.status === "locked"
      ? "border-[#ecf7f1]/18 bg-[#011412]/70"
      : access.status === "invite"
        ? "border-[#a78bfa]/40 bg-[#a78bfa]/10"
        : "border-[#b0edc4]/30 bg-[#b0edc4]/[0.07]";
  return (
    <div className={`rounded-xl border p-3.5 ${tone}`}>
      <div className="flex items-center justify-between gap-2">
        <QuestStatusChip access={access} />
        <span className="font-mono text-[10.5px] text-[#8ca8a3]">
          Niveau requis : {access.requiredLevel} · toi : {level}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[#c5dad4]">
        {access.status === "locked" &&
          `Cette quête n'est pas encore ouverte pour toi : il te manque ${missingXp} XP pour atteindre le niveau ${access.requiredLevel}. Tu peux aussi la débloquer en rejoignant un ami de niveau suffisant.`}
        {access.status === "invite" &&
          access.inviter &&
          `Ton niveau est trop bas, mais ${access.inviter.name} (niveau ${access.inviter.level}) y travaille : tu peux la rejoindre avec elle/lui.`}
        {access.status === "available" && "Ton niveau te permet de rejoindre cette quête."}
        {access.status === "working" && "Tu travailles déjà sur cette quête."}
        {access.status === "done" && "Tu as déjà terminé cette quête."}
      </p>
      {access.friends.length > 0 && (
        <div className="mt-2.5 flex items-center gap-2">
          <div className="flex -space-x-1.5">
            {access.friends.slice(0, 5).map((f) => (
              <Avatar key={f.id} name={f.name} size="sm" />
            ))}
          </div>
          <span className="text-[11px] text-[#8ca8a3]">
            {access.friends.map((f) => `${f.name} (niv. ${f.level})`).join(", ")}{" "}
            {access.friends.length > 1 ? "y travaillent" : "y travaille"}
          </span>
        </div>
      )}
      {(access.status === "locked" || access.status === "invite") && (
        <button
          type="button"
          onClick={onOpenFriends}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#ecf7f1]/20 px-3 py-1.5 text-[11px] font-semibold text-[#ecf7f1] transition hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
        >
          <Users className="h-3.5 w-3.5" /> Voir mes amis
        </button>
      )}
    </div>
  );
}
