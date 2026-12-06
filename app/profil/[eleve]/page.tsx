"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeftRight,
  Award,
  Compass,
  Hand,
  MessageSquareQuote,
  Sparkles,
  UserPen,
} from "lucide-react";
import { AccessModal } from "@/components/AccessModal";
import { TopBar } from "@/components/TopBar";
import { RadarChart } from "@/components/RadarChart";
import { StudentExchanges } from "@/components/StudentExchanges";
import { OdysseyAscii } from "@/components/ascii/OdysseyAscii";
import { SCALE_META, SCALE_ORDER, STUDENT_PROFILES } from "@/data/quests";
import { DEMO_ACCOUNTS, useOdyssey } from "@/lib/odyssey-store";
import type { StudentProfile } from "@/lib/types";

const PrimitiveObject3D = dynamic(
  () =>
    import("@/components/PrimitiveObject3D").then(
      (mod) => mod.PrimitiveObject3D
    ),
  { ssr: false }
);

function StudentProfileContent() {
  const router = useRouter();
  const params = useParams<{ eleve: string }>();
  const slug = (params?.eleve || "ines").toLowerCase();
  const { handmadeObjects, currentUser, setCurrentUser } = useOdyssey();
  const [accessOpen, setAccessOpen] = useState(false);

  const profile: StudentProfile = useMemo(() => {
    const base = STUDENT_PROFILES[slug];

    if (currentUser.studentSlug && slug === currentUser.studentSlug) {
      const teamName =
        currentUser.organization.replace(/^Promo\s+\d+\s*·\s*/i, "").trim() ||
        "Équipe Deûle";
      const councilRole =
        currentUser.roleLabel.replace(/^Élève\s*·\s*/i, "").trim() ||
        "Capitaine";

      if (base) {
        return {
          ...base,
          name: currentUser.displayName,
          teamName: teamName || base.teamName,
          synthesis: currentUser.bio || base.synthesis,
        };
      }

      return {
        slug,
        name: currentUser.displayName,
        promo: "Promo 2026",
        teamName,
        synthesis:
          currentUser.bio ||
          `${currentUser.displayName} explore la carte et co-construit des décisions au Conseil (${councilRole}).`,
        radar: {
          questionner: 86,
          decider: 84,
          argumenter: 85,
          cooperer: 90,
          perseverer: 87,
        },
        questsCompleted: [
          {
            questId: "deule-baignable",
            title: "Rendre la Deûle baignable d'ici 2030",
            scale: "QUARTIER",
            rolePlayed: councilRole,
          },
        ],
        decisionsTaken: [
          {
            questTitle: "Rendre la Deûle baignable d'ici 2030",
            question: "Comment ouvrir la baignade sur la Deûle dès la phase 1 ?",
            choice: "Gratuité totale & 3 pontons filtrants de quartier",
            argument:
              "Ouvrir l'eau au quartier sans barrière financière tout en testant la qualité en direct.",
            role: councilRole,
          },
        ],
        handmadeObjects: [],
      };
    }

    return base ?? STUDENT_PROFILES.ines;
  }, [slug, currentUser]);

  const switcherStudents = useMemo(() => {
    const builtins = Object.values(STUDENT_PROFILES).map((s) => ({
      slug: s.slug,
      name: s.name,
    }));
    if (
      currentUser.accountType === "eleve" &&
      currentUser.studentSlug &&
      !STUDENT_PROFILES[currentUser.studentSlug]
    ) {
      return [
        { slug: currentUser.studentSlug, name: currentUser.displayName },
        ...builtins,
      ];
    }
    return builtins;
  }, [currentUser]);

  const matchingDemoAccount = useMemo(
    () => DEMO_ACCOUNTS.find((a) => a.studentSlug === profile.slug),
    [profile.slug]
  );

  const allHandmadeObjects = useMemo(() => {
    const dynamicForStudent = handmadeObjects.filter(
      (o) =>
        !o.createdBy || o.createdBy.toLowerCase() === profile.name.toLowerCase()
    );
    const merged = [...dynamicForStudent, ...profile.handmadeObjects];
    const seen = new Set<string>();
    return merged.filter((item, idx) => {
      const key = item.id ?? `${item.name}-${idx}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [handmadeObjects, profile]);

  return (
    <div className="expedition-grid flex min-h-screen flex-col bg-[#011412]">
      <TopBar backHref="/" backLabel="Retour à la carte" compact />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-5 py-8">
        {/* Classic Profile Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ecf7f1]/10 pb-4">
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="profile-select"
              className="font-mono text-[11px] uppercase tracking-wider text-[#8ca8a3]"
            >
              Profil :
            </label>
            <select
              id="profile-select"
              value={profile.slug}
              onChange={(e) => router.push(`/profil/${e.target.value}`)}
              className="rounded-xl border border-[#ecf7f1]/14 bg-[#031a17]/90 px-3 py-1.5 text-xs font-medium text-[#ecf7f1] outline-none transition focus:border-[#b0edc4]/55"
            >
              {switcherStudents.map((st) => (
                <option key={st.slug} value={st.slug}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentUser.studentSlug !== profile.slug && matchingDemoAccount && (
              <button
                type="button"
                onClick={() => setCurrentUser(matchingDemoAccount)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#b0edc4]/45 bg-[#b0edc4]/12 px-3.5 py-1.5 text-xs font-semibold text-[#b0edc4] transition hover:bg-[#b0edc4]/22"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>Se connecter en tant que {profile.name}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAccessOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ecf7f1]/14 bg-[#031a17]/90 px-3.5 py-1.5 text-xs font-medium text-[#ecf7f1] transition hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
            >
              <UserPen className="h-3.5 w-3.5 text-[#b0edc4]" />
              <span>Modifier mon profil</span>
            </button>
          </div>
        </div>

        {/* Hero Synthesis + Radar */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="board-card flex flex-col justify-between rounded-3xl p-6 sm:p-8 lg:col-span-7">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#b0edc4]/50 bg-[#b0edc4]/15 font-display text-2xl font-bold text-[#b0edc4]">
                  {profile.name[0]}
                </div>
                <div>
                  <h1 className="font-display text-3xl font-bold text-[#ecf7f1] sm:text-4xl">
                    {profile.name}
                  </h1>
                  <p className="font-mono text-xs uppercase tracking-widest text-[#8ba6f7]">
                    {profile.promo} · {profile.teamName}
                  </p>
                </div>
              </div>

              {/* Emhance Aurora Synthesis Card */}
              <div className="ody-aurora-surface relative overflow-hidden rounded-2xl p-6">
                <OdysseyAscii
                  mode="field"
                  palette="ink-on-mint"
                  cellSize={[8, 12]}
                  className="pointer-events-none absolute inset-0 opacity-15 mix-blend-multiply [mask-image:radial-gradient(ellipse_at_80%_25%,#000_18%,transparent_76%)]"
                />
                <div className="relative z-10">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#011412]/75">
                    <Sparkles className="h-4 w-4 text-[#011412]" />
                    <span>Synthèse de quête</span>
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold leading-snug text-[#011412] sm:text-3xl">
                    &laquo; {profile.synthesis} &raquo;
                  </p>
                </div>
              </div>
            </div>

            {/* Unlocked Scales Progression */}
            <div className="mt-6 border-t border-[#315158]/45 pt-5">
              <div className="mb-3 font-mono text-xs uppercase tracking-widest text-[#8ca8a3]">
                Échelles traversées
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {SCALE_ORDER.map((sc) => {
                  const unlocked = profile.questsCompleted.some(
                    (q) => q.scale === sc
                  );
                  const meta = SCALE_META[sc];
                  return (
                    <div
                      key={sc}
                      className={`rounded-xl border px-3 py-2.5 text-center ${
                        unlocked
                          ? meta.badgeClass
                          : "border-[#315158]/45 bg-[#011412]/50 text-[#8ca8a3]/55"
                      }`}
                    >
                      <div className="font-mono text-xs font-bold uppercase tracking-wider">
                        {meta.label}
                      </div>
                      <div className="mt-0.5 text-[10px]">
                        {unlocked ? "Débloqué ✓" : "À explorer"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 5-Axis Radar Card */}
          <div className="board-card-cyan flex flex-col items-center justify-center rounded-3xl p-6 lg:col-span-5">
            <div className="mb-2 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-[#8ba6f7]">
              <Award className="h-4 w-4" />
              <span>Boussole humaine (5 axes)</span>
            </div>
            <RadarChart values={profile.radar} />
          </div>
        </section>

        <StudentExchanges slug={profile.slug} name={profile.name} />

        {/* Quests & Decisions */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Quests Led */}
          <div className="board-card rounded-3xl p-6 lg:col-span-5">
            <div className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#b0edc4]">
              <Compass className="h-4 w-4" />
              <span>Quêtes menées ({profile.questsCompleted.length})</span>
            </div>
            <div className="space-y-3">
              {profile.questsCompleted.map((q) => (
                <Link
                  key={q.questId}
                  href={`/quete/${q.questId}`}
                  className="block rounded-2xl border border-[#315158]/60 bg-[#011412]/70 p-4 transition hover:border-[#b0edc4]/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        SCALE_META[q.scale].badgeClass
                      }`}
                    >
                      {SCALE_META[q.scale].label}
                    </span>
                    <span className="font-mono text-[11px] text-[#b0edc4]">
                      Rôle : {q.rolePlayed}
                    </span>
                  </div>
                  <div className="mt-2 font-display text-base font-bold text-[#ecf7f1]">
                    {q.title}
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Decisions Taken with Arguments */}
          <div className="board-card rounded-3xl p-6 lg:col-span-7">
            <div className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#8ba6f7]">
              <MessageSquareQuote className="h-4 w-4" />
              <span>Décisions prises &amp; arguments</span>
            </div>
            <div className="space-y-3.5">
              {profile.decisionsTaken.map((d, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#315158]/55 bg-[#011412]/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#b0edc4]">
                      {d.questTitle}
                    </span>
                    <span className="rounded-full border border-[#315158]/70 bg-[#051d1a] px-2.5 py-0.5 font-mono text-[11px] text-[#c8d6ff]">
                      {d.role}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-[#ecf7f1]">
                    Choix : {d.choice}
                  </div>
                  <p className="mt-2 rounded-xl border-l-2 border-[#b0edc4] bg-[#051d1a]/80 px-3.5 py-2 text-sm italic text-[#ecf7f1]/90">
                    &laquo; {d.argument} &raquo;
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Handmade 3D Objects */}
        <section className="board-card rounded-3xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#b0edc4]">
              <Hand className="h-4 w-4" />
              <span>
                Objets créés avec ses mains ({allHandmadeObjects.length})
              </span>
            </div>
          </div>

          {allHandmadeObjects.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#315158] p-6 text-center text-sm text-[#8ca8a3]">
              Aucun objet 3D ajouté pour le moment. Ouvrez une quête et cliquez
              sur &laquo; Ajouter avec mes mains &raquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {allHandmadeObjects.map((obj, idx) => (
                <div
                  key={obj.id ?? idx}
                  className="rounded-2xl border border-[#315158]/60 bg-[#011412]/80 p-4"
                >
                  <PrimitiveObject3D
                    object={obj}
                    planet={obj.questId === "deule-baignable" ? "earth" : "mars"}
                    heightClass="h-56"
                  />
                  <h3 className="mt-3 font-display text-lg font-bold text-[#ecf7f1]">
                    {obj.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#8ca8a3]">
                    {obj.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <AccessModal
        open={accessOpen}
        onClose={() => setAccessOpen(false)}
        defaultTab="customStudent"
      />
    </div>
  );
}

export default function StudentProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#011412] font-mono text-xs uppercase tracking-widest text-[#b0edc4]">
          Chargement du profil…
        </div>
      }
    >
      <StudentProfileContent />
    </Suspense>
  );
}
