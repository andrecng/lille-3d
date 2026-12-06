"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  GraduationCap,
  HeartHandshake,
  Landmark,
  RotateCcw,
  UserPen,
} from "lucide-react";
import { AccessModal } from "@/components/AccessModal";
import { BrandLogo } from "@/components/BrandLogo";
import { QuestFeed } from "@/components/QuestFeed";
import { STUDENT_PROFILES } from "@/data/quests";
import {
  ACCOUNT_TYPE_META,
  DEMO_ACCOUNTS,
  useOdyssey,
} from "@/lib/odyssey-store";
import { AccountType, UserSession } from "@/lib/types";

interface TopBarProps {
  compact?: boolean;
  backHref?: string;
  backLabel?: string;
  onToggleChat?: () => void;
  chatOpen?: boolean;
  centerSlot?: React.ReactNode;
  onLogoClick?: () => void;
}

type AccountCategory = "eleve" | "entreprise" | "public";

function AccountIcon({ type }: { type: AccountType }) {
  switch (type) {
    case "mairie":
      return <Landmark className="h-3.5 w-3.5" />;
    case "association":
      return <HeartHandshake className="h-3.5 w-3.5" />;
    case "institution":
      return <Building2 className="h-3.5 w-3.5" />;
    case "entreprise":
      return <Briefcase className="h-3.5 w-3.5" />;
    default:
      return <GraduationCap className="h-3.5 w-3.5" />;
  }
}

function AccountAvatar({
  account,
  size = "sm",
}: {
  account: Pick<UserSession, "accountType" | "displayName">;
  size?: "sm" | "md";
}) {
  const dim = size === "md" ? "h-9 w-9 text-sm" : "h-5 w-5 text-[11px]";
  if (account.accountType === "eleve") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-[#b0edc4]/35 bg-[#b0edc4]/14 font-semibold text-[#b0edc4] ${dim}`}
      >
        {(account.displayName || "E")[0]?.toUpperCase()}
      </span>
    );
  }
  const meta = ACCOUNT_TYPE_META[account.accountType];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border ${meta.badgeClass} ${dim}`}
    >
      <AccountIcon type={account.accountType} />
    </span>
  );
}

export function TopBar({ backHref, backLabel, onToggleChat, centerSlot, onLogoClick }: TopBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { currentUser, setCurrentUser, resetDemoState } = useOdyssey();

  const [menuOpen, setMenuOpen] = useState(false);
  const [category, setCategory] = useState<AccountCategory>(
    currentUser.accountType === "eleve"
      ? "eleve"
      : currentUser.accountType === "entreprise"
      ? "entreprise"
      : "public"
  );
  const [accessOpen, setAccessOpen] = useState(false);
  const [explorersOpen, setExplorersOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const explorersContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen && !explorersOpen) return;

    const onMouseDown = (e: MouseEvent) => {
      if (
        menuOpen &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
      if (
        explorersOpen &&
        explorersContainerRef.current &&
        !explorersContainerRef.current.contains(e.target as Node)
      ) {
        setExplorersOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setExplorersOpen(false);
      }
    };

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, explorersOpen]);

  const studentAccounts = useMemo(() => {
    const builtins = DEMO_ACCOUNTS.filter((a) => a.accountType === "eleve");
    if (
      currentUser.accountType === "eleve" &&
      !builtins.some((b) => b.id === currentUser.id)
    ) {
      return [currentUser, ...builtins];
    }
    return builtins;
  }, [currentUser]);

  const enterpriseAccounts = useMemo(
    () => DEMO_ACCOUNTS.filter((a) => a.accountType === "entreprise"),
    []
  );

  const publicAccounts = useMemo(
    () =>
      DEMO_ACCOUNTS.filter(
        (a) => a.accountType !== "eleve" && a.accountType !== "entreprise"
      ),
    []
  );

  const displayedAccounts = useMemo(() => {
    if (category === "eleve") return studentAccounts;
    if (category === "entreprise") return enterpriseAccounts;
    return publicAccounts;
  }, [category, studentAccounts, enterpriseAccounts, publicAccounts]);

  const handleToggleMenu = () => {
    setMenuOpen((prev) => {
      const next = !prev;
      if (next) {
        setCategory(
          currentUser.accountType === "eleve"
            ? "eleve"
            : currentUser.accountType === "entreprise"
            ? "entreprise"
            : "public"
        );
      }
      return next;
    });
  };

  const handleSwitchAccount = (acc: UserSession) => {
    setCurrentUser(acc);
    setMenuOpen(false);
    setExplorersOpen(false);
    if (pathname?.startsWith("/profil/")) {
      if (acc.accountType === "eleve" && acc.studentSlug) {
        router.push(`/profil/${acc.studentSlug}`);
      } else {
        router.push("/partenaires");
      }
    } else if (
      pathname?.startsWith("/partenaires") &&
      acc.accountType === "eleve" &&
      acc.studentSlug
    ) {
      router.push(`/profil/${acc.studentSlug}`);
    }
  };

  return (
    <>
      <header className="relative z-40 flex h-[52px] items-center justify-between gap-3 border-b border-[#ecf7f1]/8 bg-[#011412]/82 px-5 backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            onClick={() => {
              setMenuOpen(false);
              setExplorersOpen(false);
              onLogoClick?.();
            }}
            className="group flex items-center transition-opacity hover:opacity-90 focus:outline-none"
          >
            <BrandLogo
              variant="menthe"
              size="sm"
              showWordmark
              showTagline={false}
            />
          </Link>

          {backHref && backLabel && (
            <Link
              href={backHref}
              className="text-xs font-medium text-[#7f9a95] transition-colors hover:text-[#ecf7f1]"
            >
              ← {backLabel}
            </Link>
          )}
        </div>

        {centerSlot && (
          <div className="flex min-w-0 flex-1 items-center justify-center">{centerSlot}</div>
        )}

        {/* Minimal right navigation */}
        <nav className="flex items-center gap-2 sm:gap-4">
          <QuestFeed />
          {/* L'espace partenaires ne se voit qu'avec un profil partenaire (mairie, asso, entreprise…) */}
          {currentUser.accountType !== "eleve" && (
            <Link
              href="/partenaires"
              className="text-[13px] font-medium text-[#8ca8a3] transition-colors hover:text-[#ecf7f1]"
            >
              {currentUser.canCreateQuests ? "Espace partenaire" : "Partenaires"}
            </Link>
          )}

          {currentUser.studentSlug && (
            <Link
              href={`/profil/${currentUser.studentSlug}`}
              className="hidden text-[13px] font-medium text-[#8ca8a3] transition-colors hover:text-[#ecf7f1] sm:inline-flex"
            >
              Profil
            </Link>
          )}

          {!onToggleChat && currentUser.accountType === "eleve" && (
            <Link
              href="/discuter"
              className="inline-flex items-center rounded-full bg-[#b0edc4] px-4 py-1.5 text-sm font-bold text-[#011412] shadow-[0_0_20px_rgba(176,237,196,0.25)] transition hover:bg-[#ccf9dc]"
            >
              Trouver une quête
            </Link>
          )}

          {currentUser.accountType !== "eleve" && (
            <div ref={explorersContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setExplorersOpen((prev) => !prev)}
                aria-expanded={explorersOpen}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#b0edc4] px-4 py-1.5 text-sm font-bold text-[#011412] shadow-[0_0_20px_rgba(176,237,196,0.25)] transition hover:bg-[#ccf9dc]"
              >
                <span>Trouver un explorateur</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    explorersOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {explorersOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-[#ecf7f1]/12 bg-[#031a17]/96 p-2 text-[#ecf7f1] shadow-[0_20px_55px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
                  <div className="px-2.5 pt-1.5 pb-2 font-mono text-[10px] uppercase tracking-widest text-[#7f9a95]">
                    Explorateurs Odyssée · Profils cognitifs
                  </div>
                  <div className="space-y-1">
                    {Object.values(STUDENT_PROFILES).map((student) => (
                      <Link
                        key={student.slug}
                        href={`/profil/${student.slug}`}
                        onClick={() => setExplorersOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition hover:bg-[#b0edc4]/12"
                      >
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#b0edc4]/35 bg-[#b0edc4]/14 font-display text-sm font-bold text-[#b0edc4]">
                          {student.name[0]}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-[#ecf7f1]">
                            {student.name}{" "}
                            <span className="font-normal text-[#8ca8a3]">
                              · {student.teamName}
                            </span>
                          </div>
                          <div className="truncate font-mono text-[10.5px] text-[#b0edc4]">
                            {student.cognitiveProfile?.archetype ?? student.synthesis}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Classic account dropdown */}
          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              onClick={handleToggleMenu}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-2 rounded-full border border-[#ecf7f1]/12 bg-[#ecf7f1]/[0.04] py-1 pr-2.5 pl-1.5 text-xs font-medium text-[#ecf7f1] transition hover:border-[#b0edc4]/40 hover:bg-[#ecf7f1]/[0.08]"
            >
              <AccountAvatar account={currentUser} size="sm" />
              <span className="max-w-[140px] truncate">
                {currentUser.accountType === "eleve"
                  ? currentUser.displayName
                  : currentUser.organization}
              </span>
              <ChevronDown
                className={`h-3 w-3 opacity-60 transition-transform duration-150 ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Menu de compte"
                className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-[#ecf7f1]/12 bg-[#031a17]/96 text-[#ecf7f1] shadow-[0_20px_55px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
              >
                {/* Active Account Header */}
                <div className="flex items-center justify-between gap-3 border-b border-[#ecf7f1]/8 px-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AccountAvatar account={currentUser} size="md" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#ecf7f1]">
                        {currentUser.accountType === "eleve"
                          ? currentUser.displayName
                          : currentUser.organization}
                      </div>
                      <div className="truncate text-[11px] text-[#7f9a95]">
                        {currentUser.accountType === "eleve"
                          ? currentUser.roleLabel
                          : `${currentUser.displayName} · ${currentUser.roleLabel}`}
                      </div>
                    </div>
                  </div>
                  <Link
                    href={
                      currentUser.studentSlug
                        ? `/profil/${currentUser.studentSlug}`
                        : "/partenaires"
                    }
                    onClick={() => setMenuOpen(false)}
                    className="shrink-0 rounded-full border border-[#ecf7f1]/12 bg-[#ecf7f1]/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#b0edc4] transition hover:border-[#b0edc4]/45"
                  >
                    {currentUser.studentSlug ? "Mon profil" : "Portail"}
                  </Link>
                </div>

                {/* Switch Account Section */}
                <div className="px-3 pt-3 pb-2">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#7f9a95]">
                      Changer de compte
                    </span>
                  </div>

                  <div className="mb-2 grid grid-cols-3 gap-1 rounded-full border border-[#ecf7f1]/10 bg-[#011412]/70 p-0.5">
                    {(
                      [
                        { id: "eleve", label: "Explorateurs" },
                        { id: "entreprise", label: "Entreprises" },
                        { id: "public", label: "Public" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setCategory(t.id)}
                        className={`rounded-full px-2 py-1 text-[11px] font-medium transition ${
                          category === t.id
                            ? "bg-[#b0edc4]/18 text-[#ecf7f1]"
                            : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
                    {displayedAccounts.map((acc) => {
                      const active = acc.id === currentUser.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSwitchAccount(acc)}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                            active
                              ? "bg-[#b0edc4]/12 text-[#ecf7f1]"
                              : "text-[#d6e7e1] hover:bg-[#ecf7f1]/[0.06]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <AccountAvatar account={acc} size="sm" />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold">
                                {acc.accountType === "eleve"
                                  ? acc.displayName
                                  : acc.organization}
                              </div>
                              <div className="truncate text-[10.5px] text-[#7f9a95]">
                                {acc.accountType === "eleve"
                                  ? acc.roleLabel
                                  : acc.displayName}
                              </div>
                            </div>
                          </div>
                          {active && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#b0edc4]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-between gap-2 border-t border-[#ecf7f1]/8 bg-[#011412]/55 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setAccessOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[#b0edc4] transition hover:bg-[#ecf7f1]/[0.06]"
                  >
                    <UserPen className="h-3.5 w-3.5" />
                    <span>Modifier / Créer un profil…</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      resetDemoState();
                      setMenuOpen(false);
                    }}
                    title="Réinitialiser l'état Odyssée"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#7f9a95] transition hover:bg-[#ecf7f1]/[0.06] hover:text-[#ecf7f1]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Réinit.</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </nav>
      </header>

      <AccessModal
        open={accessOpen}
        onClose={() => setAccessOpen(false)}
        defaultTab={
          currentUser.accountType === "eleve" ? "customStudent" : "partners"
        }
      />
    </>
  );
}
