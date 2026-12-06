"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  GraduationCap,
  HeartHandshake,
  Landmark,
  PlusCircle,
  UserPen,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  ACCOUNT_TYPE_META,
  DEMO_ACCOUNTS,
  useOdyssey,
} from "@/lib/odyssey-store";
import { AccountType, CreatorAccountType, UserSession } from "@/lib/types";

interface AccessModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: ModalTab;
}

type ModalTab = "students" | "customStudent" | "partners";

const COUNCIL_ROLES = [
  "Capitaine",
  "Sceptique",
  "Voix des habitants",
  "Gardien du futur",
] as const;

const ACCOUNT_ICONS: Record<AccountType, React.ReactNode> = {
  eleve: <GraduationCap className="h-4 w-4" />,
  mairie: <Landmark className="h-4 w-4" />,
  association: <HeartHandshake className="h-4 w-4" />,
  institution: <Building2 className="h-4 w-4" />,
  entreprise: <Briefcase className="h-4 w-4" />,
};

export function toStudentSlug(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "eleve";
}

function extractTeamFromOrg(org: string): string {
  const stripped = org.replace(/^Promo\s+\d+\s*·\s*/i, "").trim();
  return stripped || "Équipe Deûle";
}

function extractCouncilRole(roleLabel: string): string {
  const found = COUNCIL_ROLES.find((r) =>
    roleLabel.toLowerCase().includes(r.toLowerCase())
  );
  return found ?? "Capitaine";
}

function AccessModalContent({
  onClose,
  defaultTab = "students",
}: {
  onClose: () => void;
  defaultTab?: ModalTab;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { currentUser, setCurrentUser, resetDemoState } = useOdyssey();

  const [tab, setTab] = useState<ModalTab>(
    currentUser.accountType !== "eleve" && defaultTab === "students"
      ? "partners"
      : defaultTab
  );

  // Custom student profile form state
  const isStudent = currentUser.accountType === "eleve";
  const [studentName, setStudentName] = useState(
    isStudent ? currentUser.displayName : ""
  );
  const [studentTeam, setStudentTeam] = useState(
    isStudent ? extractTeamFromOrg(currentUser.organization) : "Équipe Deûle"
  );
  const [studentRole, setStudentRole] = useState(
    isStudent ? extractCouncilRole(currentUser.roleLabel) : "Capitaine"
  );
  const [studentBio, setStudentBio] = useState(
    isStudent ? (currentUser.bio ?? "") : ""
  );

  // Custom partner organization form state
  const [partnerFilter, setPartnerFilter] = useState<
    "all" | "entreprise" | "public"
  >("all");
  const [customType, setCustomType] = useState<CreatorAccountType>("mairie");
  const [customOrg, setCustomOrg] = useState("");
  const [customName, setCustomName] = useState("");
  const [customEmail, setCustomEmail] = useState("");

  const studentAccounts = DEMO_ACCOUNTS.filter(
    (acc) => acc.accountType === "eleve"
  );
  const partnerAccounts = DEMO_ACCOUNTS.filter(
    (acc) => acc.accountType !== "eleve"
  );
  const enterprisePartnersCount = partnerAccounts.filter(
    (acc) => acc.accountType === "entreprise"
  ).length;
  const publicPartnersCount = partnerAccounts.filter(
    (acc) => acc.accountType !== "entreprise"
  ).length;
  const displayedPartners = partnerAccounts.filter((acc) => {
    if (partnerFilter === "entreprise") return acc.accountType === "entreprise";
    if (partnerFilter === "public") return acc.accountType !== "entreprise";
    return true;
  });
  const hasCustomActiveStudent =
    currentUser.accountType === "eleve" &&
    !studentAccounts.some((acc) => acc.id === currentUser.id);

  const displayedStudents = hasCustomActiveStudent
    ? [currentUser, ...studentAccounts]
    : studentAccounts;

  const handleSelectAccount = (
    account: UserSession,
    destination?: "portal" | "profile"
  ) => {
    setCurrentUser(account);
    onClose();
    if (destination === "portal" && account.canCreateQuests) {
      router.push("/partenaires");
    } else if (destination === "profile" && account.studentSlug) {
      router.push(`/profil/${account.studentSlug}`);
    } else if (pathname?.startsWith("/profil/")) {
      if (account.accountType === "eleve" && account.studentSlug) {
        router.push(`/profil/${account.studentSlug}`);
      } else {
        router.push("/partenaires");
      }
    } else if (
      pathname?.startsWith("/partenaires") &&
      account.accountType === "eleve" &&
      account.studentSlug
    ) {
      router.push(`/profil/${account.studentSlug}`);
    }
  };

  const handleCustomStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = studentName.trim();
    if (!cleanName) return;
    const cleanTeam = studentTeam.trim() || "Équipe Deûle";
    const slug = toStudentSlug(cleanName);

    const newStudent: UserSession = {
      id: `user-eleve-${slug}`,
      accountType: "eleve",
      displayName: cleanName,
      organization: `Promo 2026 · ${cleanTeam}`,
      roleLabel: `Élève · ${studentRole}`,
      bio: studentBio.trim() || undefined,
      verified: true,
      canCreateQuests: false,
      studentSlug: slug,
    };

    setCurrentUser(newStudent);
    onClose();
    if (pathname?.startsWith("/profil/")) {
      router.push(`/profil/${slug}`);
    }
  };

  const handleCustomPartnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customOrg.trim() || !customName.trim()) return;
    const meta = ACCOUNT_TYPE_META[customType];
    const newUser: UserSession = {
      id: `user-custom-${Date.now()}`,
      accountType: customType,
      displayName: customName.trim(),
      organization: customOrg.trim(),
      roleLabel: `Référent · ${meta.label}`,
      email: customEmail.trim() || undefined,
      verified: true,
      canCreateQuests: true,
    };
    handleSelectAccount(newUser, "portal");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#011412]/78 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="access-modal-title"
        className="relative flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-[26px] border border-[#ecf7f1]/12 bg-[#031a17]/96 text-[#ecf7f1] shadow-[0_24px_70px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
      >
        {/* Minimal V4 Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#ecf7f1]/8 px-6 py-4">
          <div className="flex items-center gap-3">
            <BrandLogo variant="menthe" size="sm" showWordmark={false} />
            <div>
              <h2
                id="access-modal-title"
                className="font-display text-base font-semibold tracking-tight text-[#ecf7f1]"
              >
                Profil &amp; accès
              </h2>
              <p className="text-xs text-[#7f9a95]">
                Change d&apos;élève, crée ton profil ou passe en mode partenaire.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#ecf7f1]/10 bg-[#ecf7f1]/[0.04] text-[#8ca8a3] transition hover:border-[#b0edc4]/40 hover:text-[#ecf7f1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Compact Pill Tabs */}
        <div className="px-6 pt-4">
          <div className="flex gap-1 rounded-full border border-[#ecf7f1]/10 bg-[#011412]/75 p-1">
            {(
              [
                { id: "students", label: "Élèves" },
                { id: "customStudent", label: "Personnaliser" },
                { id: "partners", label: "Partenaires" },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#b0edc4]/18 text-[#ecf7f1] ring-1 ring-[#b0edc4]/45"
                      : "text-[#7f9a95] hover:text-[#ecf7f1]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {tab === "students" && (
            <div className="space-y-2.5">
              {displayedStudents.map((acc) => {
                const isActive = currentUser.id === acc.id;
                const isCustom = !studentAccounts.some((s) => s.id === acc.id);
                return (
                  <div
                    key={acc.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition sm:flex-row sm:items-center ${
                      isActive
                        ? "border-[#b0edc4]/55 bg-[#b0edc4]/[0.08]"
                        : "border-[#ecf7f1]/10 bg-[#051d1a]/65 hover:border-[#ecf7f1]/22"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-display text-sm font-bold ${
                          isActive
                            ? "border-[#b0edc4]/60 bg-[#b0edc4] text-[#011412]"
                            : "border-[#ecf7f1]/14 bg-[#011412]/80 text-[#b0edc4]"
                        }`}
                      >
                        {acc.displayName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#ecf7f1]">
                            {acc.displayName}
                          </span>
                          {isCustom && (
                            <span className="rounded-full border border-[#7791c6]/40 bg-[#7791c6]/15 px-2 py-0.5 font-mono text-[9.5px] uppercase text-[#c8d6ff]">
                              Perso
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-[#7f9a95]">
                          {acc.roleLabel} · {acc.organization}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#b0edc4]/45 bg-[#b0edc4]/14 px-3 py-1 text-xs font-semibold text-[#b0edc4]">
                          <Check className="h-3 w-3" />
                          Actif
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectAccount(acc)}
                          className="rounded-full border border-[#ecf7f1]/14 bg-[#ecf7f1]/[0.05] px-3 py-1 text-xs font-medium text-[#ecf7f1] transition hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
                        >
                          Basculer
                        </button>
                      )}

                      {acc.studentSlug && (
                        <button
                          type="button"
                          onClick={() => handleSelectAccount(acc, "profile")}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#8ca8a3] transition hover:text-[#ecf7f1]"
                        >
                          <span>Profil</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setTab("customStudent")}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#ecf7f1]/16 bg-[#ecf7f1]/[0.02] px-4 py-3 text-xs font-medium text-[#b0edc4] transition hover:border-[#b0edc4]/45 hover:bg-[#b0edc4]/[0.06]"
              >
                <UserPen className="h-3.5 w-3.5" />
                <span>Créer ou modifier mon profil</span>
              </button>
            </div>
          )}

          {tab === "customStudent" && (
            <form onSubmit={handleCustomStudentSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#8ca8a3]">
                    Prénom ou pseudo *
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="ex. André, Camille…"
                    className="w-full rounded-xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-2.5 text-sm text-[#ecf7f1] placeholder-[#7f9a95] outline-none transition focus:border-[#b0edc4]/55"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#8ca8a3]">
                    Équipe / Groupe
                  </label>
                  <input
                    type="text"
                    value={studentTeam}
                    onChange={(e) => setStudentTeam(e.target.value)}
                    placeholder="ex. Équipe Nord"
                    className="w-full rounded-xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-2.5 text-sm text-[#ecf7f1] placeholder-[#7f9a95] outline-none transition focus:border-[#b0edc4]/55"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#8ca8a3]">
                  Rôle au Conseil
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {COUNCIL_ROLES.map((role) => {
                    const selected = studentRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setStudentRole(role)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                          selected
                            ? "border-[#b0edc4]/60 bg-[#b0edc4]/14 text-[#b0edc4]"
                            : "border-[#ecf7f1]/10 bg-[#011412]/60 text-[#8ca8a3] hover:border-[#ecf7f1]/22 hover:text-[#ecf7f1]"
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#8ca8a3]">
                  Synthèse / Bio courte (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={studentBio}
                  onChange={(e) => setStudentBio(e.target.value)}
                  placeholder="ex. Explore les projets de mobilité douce et d'écologie urbaine."
                  className="w-full resize-none rounded-xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-2.5 text-sm text-[#ecf7f1] placeholder-[#7f9a95] outline-none transition focus:border-[#b0edc4]/55"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-[#ecf7f1]/12 px-4 py-2 text-xs font-medium text-[#8ca8a3] transition hover:text-[#ecf7f1]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#b0edc4] px-5 py-2 text-xs font-bold text-[#011412] transition hover:bg-[#ccf9dc]"
                >
                  Activer ce profil
                </button>
              </div>
            </form>
          )}

          {tab === "partners" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: `Toutes (${partnerAccounts.length})` },
                    {
                      id: "entreprise",
                      label: `Entreprises (${enterprisePartnersCount})`,
                    },
                    {
                      id: "public",
                      label: `Public & Assos (${publicPartnersCount})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPartnerFilter(item.id)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                      partnerFilter === item.id
                        ? "border-[#b0edc4]/50 bg-[#b0edc4]/14 text-[#b0edc4]"
                        : "border-[#ecf7f1]/10 bg-[#011412]/60 text-[#8ca8a3] hover:text-[#ecf7f1]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {displayedPartners.map((acc) => {
                  const meta = ACCOUNT_TYPE_META[acc.accountType];
                  const isActive = currentUser.id === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition sm:flex-row sm:items-center ${
                        isActive
                          ? "border-[#b0edc4]/55 bg-[#b0edc4]/[0.08]"
                          : "border-[#ecf7f1]/10 bg-[#051d1a]/65 hover:border-[#ecf7f1]/22"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${meta.badgeClass}`}
                        >
                          {ACCOUNT_ICONS[acc.accountType]}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[#ecf7f1]">
                              {acc.organization}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${meta.badgeClass}`}
                            >
                              {meta.shortLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-[#7f9a95]">
                            {acc.displayName} · {acc.roleLabel}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#b0edc4]/45 bg-[#b0edc4]/14 px-3 py-1 text-xs font-semibold text-[#b0edc4]">
                            <Check className="h-3 w-3" />
                            Actif
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSelectAccount(acc)}
                            className="rounded-full border border-[#ecf7f1]/14 bg-[#ecf7f1]/[0.05] px-3 py-1 text-xs font-medium text-[#ecf7f1] transition hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
                          >
                            Basculer
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSelectAccount(acc, "portal")}
                          className="inline-flex items-center gap-1 rounded-full border border-[#7791c6]/40 bg-[#7791c6]/14 px-3 py-1 text-xs font-medium text-[#c8d6ff] transition hover:bg-[#7791c6]/26"
                        >
                          <PlusCircle className="h-3 w-3" />
                          <span>Portail</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-[#ecf7f1]/8 pt-4">
                <p className="mb-3 font-mono text-[10.5px] uppercase tracking-widest text-[#7f9a95]">
                  Connecter une autre organisation
                </p>
                <form onSubmit={handleCustomPartnerSubmit} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        "mairie",
                        "association",
                        "institution",
                        "entreprise",
                      ] as CreatorAccountType[]
                    ).map((t) => {
                      const meta = ACCOUNT_TYPE_META[t];
                      const selected = customType === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setCustomType(t)}
                          className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center text-[11px] font-semibold transition ${
                            selected
                              ? `${meta.badgeClass} ring-1 ring-[#b0edc4]/40`
                              : "border-[#ecf7f1]/10 bg-[#011412]/60 text-[#7f9a95] hover:border-[#ecf7f1]/22 hover:text-[#ecf7f1]"
                          }`}
                        >
                          {ACCOUNT_ICONS[t]}
                          <span>{meta.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={customOrg}
                      onChange={(e) => setCustomOrg(e.target.value)}
                      placeholder="Nom de l'organisation *"
                      className="w-full rounded-xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3 py-2 text-xs text-[#ecf7f1] placeholder-[#7f9a95] outline-none focus:border-[#b0edc4]/55"
                    />
                    <input
                      type="text"
                      required
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Nom du référent *"
                      className="w-full rounded-xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3 py-2 text-xs text-[#ecf7f1] placeholder-[#7f9a95] outline-none focus:border-[#b0edc4]/55"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="email"
                      value={customEmail}
                      onChange={(e) => setCustomEmail(e.target.value)}
                      placeholder="Email professionnel (optionnel)"
                      className="min-w-[180px] flex-1 rounded-xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3 py-2 text-xs text-[#ecf7f1] placeholder-[#7f9a95] outline-none focus:border-[#b0edc4]/55"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#b0edc4] px-4 py-2 text-xs font-bold text-[#011412] transition hover:bg-[#ccf9dc]"
                    >
                      Activer &amp; créer
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#ecf7f1]/8 px-6 py-3.5">
          {currentUser.studentSlug ? (
            <Link
              href={`/profil/${currentUser.studentSlug}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#b0edc4] transition hover:text-[#ccf9dc]"
            >
              <span>Voir mon profil</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="text-[11px] text-[#7f9a95]">
              Mode créateur actif · 0 pub
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              resetDemoState();
              onClose();
            }}
            className="text-xs text-[#7f9a95] transition hover:text-[#ecf7f1]"
          >
            Réinitialiser la session
          </button>
        </div>
      </div>
    </div>
  );
}

export function AccessModal({ open, onClose, defaultTab }: AccessModalProps) {
  if (!open) return null;
  return <AccessModalContent onClose={onClose} defaultTab={defaultTab} />;
}
