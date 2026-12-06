"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  FileText,
  HeartHandshake,
  Landmark,
  Lock,
  MapPin,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { PartnerQuestDraft } from "@/app/api/partner-quest-chat/route";
import { PartnerQuestChat } from "@/components/chat/PartnerQuestChat";
import { TopBar } from "@/components/TopBar";
import { SCALE_META } from "@/data/quests";
import {
  ACCOUNT_TYPE_META,
  DEMO_ACCOUNTS,
  useOdyssey,
} from "@/lib/odyssey-store";
import { CreatorAccountType, Quest, ScaleLevel } from "@/lib/types";

const LILLE_PRESET_SPOTS = [
  { label: "Grand'Place · Centre", lat: 50.6369, lng: 3.0635 },
  { label: "Citadelle / Berges de la Deûle", lat: 50.6406, lng: 3.0472 },
  { label: "Quartier de Fives", lat: 50.6318, lng: 3.0915 },
  { label: "Vieux-Lille · Cathédrale", lat: 50.6401, lng: 3.0623 },
  { label: "Wazemmes · Place du Marché", lat: 50.6269, lng: 3.0497 },
  { label: "Euralille / Gare Lille-Flandres", lat: 50.6367, lng: 3.0715 },
  { label: "Palais des Beaux-Arts · République", lat: 50.6311, lng: 3.0632 },
  { label: "Vauban · Quartier Universitaire", lat: 50.6332, lng: 3.0458 },
];

const QUICK_TEMPLATES: {
  label: string;
  type: CreatorAccountType;
  title: string;
  scale: ScaleLevel;
  locationLabel: string;
  lat: number;
  lng: number;
  context: string;
}[] = [
  {
    label: "Îlot de fraîcheur",
    type: "mairie",
    title: "Créer un îlot de fraîcheur piéton Place Rihour",
    scale: "QUARTIER",
    locationLabel: "Place Rihour · Lille Centre",
    lat: 50.6357,
    lng: 3.0627,
    context:
      "En été, la minéralité du centre-ville fait grimper la température de +5 °C. Comment concilier arbres en pleine terre, circulation des secours, marché d'hiver et accès PMR sans bloquer les commerces ?",
  },
  {
    label: "Corridor biodiversité",
    type: "association",
    title: "Relier Wazemmes à la Citadelle par une trame verte",
    scale: "QUARTIER",
    locationLabel: "Wazemmes → Vauban · Lille",
    lat: 50.6295,
    lng: 3.0485,
    context:
      "Les pollinisateurs et oiseaux urbains manquent de continuité écologique entre Wazemmes et le bois de Boulogne. Quelles rues transformer en micro-corridors partagés avec les habitants et écoles ?",
  },
  {
    label: "Logistique vélo-cargo",
    type: "entreprise",
    title: "Réinventer la logistique vélo-cargo des cantines de Lille",
    scale: "QUARTIER",
    locationLabel: "Euralille & Écoles du Centre · Lille",
    lat: 50.6367,
    lng: 3.0715,
    context:
      "Comment remplacer 100 % des livraisons diesel des cantines scolaires par des hubs vélo-cargo réfrigérés alimentés en circuits courts, tout en gardant un coût repas accessible aux familles ?",
  },
  {
    label: "Atelier réparation lycée",
    type: "entreprise",
    title: "Ouvrir un atelier de reconditionnement géré par les élèves à Lille",
    scale: "QUARTIER",
    locationLabel: "République / Beaux-Arts · Lille",
    lat: 50.6311,
    lng: 3.0629,
    context:
      "Allonger la durée de vie de 600 ordinateurs scolaires grâce à des pièces détachées libres et un mentorat technique entre pairs, sans dépendre de matériel neuf.",
  },
  {
    label: "Chaleur fatale serveurs",
    type: "entreprise",
    title: "Chauffer une serre et un gymnase grâce aux serveurs d'EuraTechnologies",
    scale: "QUARTIER",
    locationLabel: "Bois-Blancs / EuraTechnologies · Lille",
    lat: 50.6335,
    lng: 3.0205,
    context:
      "Récupérer l'eau tiède des baies informatiques pour chauffer une serre maraîchère et un équipement public voisin tout en réduisant le recours au gaz.",
  },
];

function renderAccountIcon(type: CreatorAccountType) {
  switch (type) {
    case "mairie":
      return <Landmark className="h-3 w-3" />;
    case "association":
      return <HeartHandshake className="h-3 w-3" />;
    case "institution":
      return <Building2 className="h-3 w-3" />;
    case "entreprise":
      return <Briefcase className="h-3 w-3" />;
  }
}

export default function PartenairesPage() {
  const { currentUser, setCurrentUser, quests, createQuest, deleteQuest } =
    useOdyssey();

  const [title, setTitle] = useState("");
  const [scale, setScale] = useState<ScaleLevel>("QUARTIER");
  const [locationLabel, setLocationLabel] = useState("Grand'Place · Centre");
  const [lat, setLat] = useState(50.6369);
  const [lng, setLng] = useState(3.0635);
  const [context, setContext] = useState("");
  const [charterAccepted, setCharterAccepted] = useState(true);
  const [createdQuest, setCreatedQuest] = useState<Quest | null>(null);
  const [creationMode, setCreationMode] = useState<"ai" | "form">("ai");
  const [gateFilter, setGateFilter] = useState<"all" | "entreprise" | "public">("all");
  const [switcherTab, setSwitcherTab] = useState<"entreprise" | "public" | "eleve">(
    currentUser.accountType === "eleve"
      ? "eleve"
      : currentUser.accountType === "entreprise"
      ? "entreprise"
      : "public"
  );

  const creatorAccounts = useMemo(
    () => DEMO_ACCOUNTS.filter((a) => a.canCreateQuests),
    []
  );

  const studentAccounts = useMemo(
    () => DEMO_ACCOUNTS.filter((a) => a.accountType === "eleve"),
    []
  );

  const questCountByOrg = useMemo(() => {
    const counts = new Map<string, number>();
    for (const acc of creatorAccounts) {
      const orgLower = acc.organization.toLowerCase();
      const total = quests.filter(
        (q) =>
          q.createdByUserId === acc.id ||
          q.sponsor.toLowerCase().includes(orgLower)
      ).length;
      counts.set(acc.id, total);
    }
    return counts;
  }, [creatorAccounts, quests]);

  const enterpriseAccounts = useMemo(
    () => creatorAccounts.filter((a) => a.accountType === "entreprise"),
    [creatorAccounts]
  );

  const publicAccounts = useMemo(
    () => creatorAccounts.filter((a) => a.accountType !== "entreprise"),
    [creatorAccounts]
  );

  const filteredGateAccounts = useMemo(() => {
    if (gateFilter === "entreprise") return enterpriseAccounts;
    if (gateFilter === "public") return publicAccounts;
    return creatorAccounts;
  }, [gateFilter, creatorAccounts, enterpriseAccounts, publicAccounts]);

  const displayedSwitcherAccounts = useMemo(() => {
    if (switcherTab === "entreprise") return enterpriseAccounts;
    if (switcherTab === "public") return publicAccounts;
    return studentAccounts;
  }, [switcherTab, enterpriseAccounts, publicAccounts, studentAccounts]);

  const myQuests = useMemo(
    () =>
      quests.filter(
        (q) =>
          q.createdByUserId === currentUser.id ||
          q.sponsor.toLowerCase().includes(currentUser.organization.toLowerCase())
      ),
    [quests, currentUser]
  );

  const applyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setTitle(tpl.title);
    setScale(tpl.scale);
    setLocationLabel(tpl.locationLabel);
    setLat(tpl.lat);
    setLng(tpl.lng);
    setContext(tpl.context);
    setCreatedQuest(null);
  };

  const publishQuestFromData = (data: {
    title: string;
    scale: ScaleLevel;
    locationLabel: string;
    lat: number;
    lng: number;
    context: string;
    councilQuestion?: string;
  }) => {
    if (!currentUser.canCreateQuests || !data.title.trim() || !data.context.trim()) {
      return;
    }

    const slug =
      data.title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 36) +
      "-" +
      String(Date.now()).slice(-4);

    const newQuest: Quest = {
      id: slug,
      title: data.title.trim(),
      scale: data.scale,
      locationLabel: data.locationLabel.trim() || "Lille · Terrain partenaire",
      planet:
        data.scale === "ESPACE"
          ? /lune|lunaire/i.test(`${data.locationLabel} ${data.title}`)
            ? "moon"
            : "mars"
          : "earth",
      coordinates: { lat: Number(data.lat), lng: Number(data.lng) },
      sponsor: currentUser.organization,
      sponsorType:
        currentUser.accountType === "eleve"
          ? "association"
          : currentUser.accountType,
      createdByUserId: currentUser.id,
      isUserCreated: true,
      isFictionalDemo: false,
      team: ["Maëlle", "Léo", "Maya", "Yanis"],
      teamName: "Promo 2026 · Nouvelle équipe",
      progress: 12,
      context: data.context.trim(),
      pastDecisions: data.councilQuestion
        ? [
            {
              id: `dec-partner-${Date.now()}`,
              promo: "Promo 2026",
              question: data.councilQuestion,
              chosenTitle: "Défi déposé avec les agents Odyssée",
              teamName: currentUser.organization,
              summary:
                "Cadrage initial co-construit en discussion avec l'IA, prêt pour le débat au Conseil des élèves.",
              date: "Déposé",
            },
          ]
        : [],
      baselineMetrics: {
        qualiteVie: 62,
        environnement: 58,
        budget: 65,
        inegalites: 48,
      },
    };

    createQuest(newQuest);
    setCreatedQuest(newQuest);
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    publishQuestFromData({
      title,
      scale,
      locationLabel,
      lat,
      lng,
      context,
    });
    setTitle("");
    setContext("");
  };

  const handlePublishFromAI = (draft: PartnerQuestDraft) => {
    publishQuestFromData({
      title: draft.title,
      scale: draft.scale,
      locationLabel: draft.locationLabel,
      lat: draft.coordinates.lat,
      lng: draft.coordinates.lng,
      context: draft.context,
      councilQuestion: draft.councilQuestion,
    });
  };

  const handleEditDraftInForm = (draft: PartnerQuestDraft) => {
    setTitle(draft.title);
    setScale(draft.scale);
    setLocationLabel(draft.locationLabel);
    setLat(draft.coordinates.lat);
    setLng(draft.coordinates.lng);
    setContext(draft.context);
    setCreatedQuest(null);
    setCreationMode("form");
  };

  const userMeta = ACCOUNT_TYPE_META[currentUser.accountType];

  // Réservé aux profils partenaires : un élève est invité à changer de profil.
  if (currentUser.accountType === "eleve") {
    const partners = DEMO_ACCOUNTS.filter((a) => a.accountType !== "eleve");
    return (
      <div className="expedition-grid flex min-h-screen flex-col bg-[#011412]">
        <TopBar backHref="/" backLabel="Retour à la carte" compact />
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 p-6">
          <div className="board-card rounded-3xl p-8">
            <div className="font-mono text-xs uppercase tracking-[0.2em] text-[#b0edc4]">Espace partenaires</div>
            <h1 className="mt-3 font-display text-3xl font-bold text-[#ecf7f1]">
              Cet espace est réservé aux partenaires.
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[#adc5bf]">
              Mairies, associations, institutions et entreprises y proposent des quêtes et suivent le travail des
              classes. Tu es connecté·e en tant qu&apos;élève ({currentUser.displayName}) : choisis un profil partenaire
              pour la démo.
            </p>
            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {partners.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setCurrentUser(acc)}
                  className="rounded-2xl border border-[#315158] bg-[#011412]/75 p-4 text-left transition hover:border-[#b0edc4]"
                >
                  <div className="text-sm font-bold text-[#ecf7f1]">{acc.organization}</div>
                  <div className="mt-0.5 text-xs text-[#8ca8a3]">{acc.displayName} · {acc.roleLabel}</div>
                </button>
              ))}
            </div>
            <Link href="/" className="mt-6 inline-block text-sm font-semibold text-[#b0edc4] hover:underline">
              ← Retourner à la carte de Lille
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#011412] bg-[radial-gradient(ellipse_at_top,rgba(176,237,196,0.06),transparent_58%)] text-[#ecf7f1]">
      <TopBar backHref="/" backLabel="Carte" compact />

      <main className="mx-auto max-w-5xl px-5 py-10">
        {/* Éditorial minimaliste V4 */}
        <header className="mb-8 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8ca8a3]">
              Espace Partenaires
            </span>
            <span className="text-[#ecf7f1]/20" aria-hidden="true">
              ·
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${userMeta.badgeClass}`}
            >
              {userMeta.shortLabel} · {currentUser.organization}
            </span>
          </div>

          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#ecf7f1] sm:text-4xl">
            Déposer une quête territoriale
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-[#8ca8a3]">
            Mairies, associations, institutions publiques et entreprises à mission
            soumettent un défi réel. La quête apparaît immédiatement sur la
            carte 3D et déclenche l&apos;équipe d&apos;agents et le Conseil des
            élèves.
          </p>
        </header>

        {/* Accès élève */}
        {!currentUser.canCreateQuests ? (
          <section className="rounded-[26px] border border-[#ecf7f1]/10 bg-[#031a17]/75 p-7 backdrop-blur-xl sm:p-8">
            <div className="mx-auto max-w-xl text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#b0edc4]/25 bg-[#b0edc4]/10 text-[#b0edc4]">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-xl font-semibold text-[#ecf7f1]">
                Espace réservé aux partenaires créateurs
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#8ca8a3]">
                Vous consultez actuellement en tant qu&apos;élève (
                <span className="font-medium text-[#ecf7f1]">
                  {currentUser.displayName}
                </span>
                ). Sélectionnez une structure vérifiée ci-dessous pour publier ou
                suivre ses quêtes :
              </p>

              <div className="mt-5 inline-flex flex-wrap justify-center gap-1 rounded-full border border-[#ecf7f1]/10 bg-[#011412]/75 p-1">
                {(
                  [
                    { id: "all", label: `Toutes (${creatorAccounts.length})` },
                    {
                      id: "entreprise",
                      label: `Entreprises (${enterpriseAccounts.length})`,
                    },
                    {
                      id: "public",
                      label: `Collectivités & Assos (${publicAccounts.length})`,
                    },
                  ] as const
                ).map((item) => {
                  const active = gateFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGateFilter(item.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                        active
                          ? "bg-[#b0edc4]/18 text-[#ecf7f1] ring-1 ring-[#b0edc4]/45"
                          : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredGateAccounts.map((acc) => {
                const meta = ACCOUNT_TYPE_META[acc.accountType];
                const qCount = questCountByOrg.get(acc.id) ?? 0;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setCurrentUser(acc);
                      setSwitcherTab(
                        acc.accountType === "entreprise"
                          ? "entreprise"
                          : "public"
                      );
                    }}
                    className="group flex flex-col items-start gap-2 rounded-2xl border border-[#ecf7f1]/10 bg-[#011412]/65 p-4 text-left transition hover:border-[#b0edc4]/45 hover:bg-[#051d1a]/90"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${meta.badgeClass}`}
                      >
                        {acc.accountType !== "eleve" &&
                          renderAccountIcon(acc.accountType)}
                        {meta.shortLabel}
                      </span>
                      <span className="font-mono text-[11px] text-[#78e4e0]">
                        {qCount} quête{qCount > 1 ? "s" : ""} active
                        {qCount > 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#ecf7f1]">
                      {acc.organization}
                    </div>
                    <div className="text-xs text-[#8ca8a3]">
                      {acc.displayName} · {acc.roleLabel}
                    </div>
                    <span className="mt-auto inline-flex items-center gap-1 pt-2 text-xs font-medium text-[#b0edc4] transition-transform group-hover:translate-x-0.5">
                      Activer <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <div className="grid gap-7 lg:grid-cols-12">
            {/* Colonne gauche : Compositeur de quête */}
            <section className="lg:col-span-7">
              <div className="rounded-[26px] border border-[#ecf7f1]/10 bg-[#031a17]/75 p-6 backdrop-blur-xl sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ecf7f1]/10 pb-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#ecf7f1]">
                    <PlusCircle className="h-4 w-4 text-[#b0edc4]" />
                    <span>Nouvelle quête</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="tablist"
                      aria-label="Mode de dépôt de quête"
                      className="inline-flex items-center gap-1 rounded-full border border-[#ecf7f1]/12 bg-[#011412]/80 p-1"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={creationMode === "ai"}
                        onClick={() => setCreationMode("ai")}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                          creationMode === "ai"
                            ? "bg-[#b0edc4] text-[#011412] font-semibold"
                            : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Parler avec l&apos;IA</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={creationMode === "form"}
                        onClick={() => setCreationMode("form")}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                          creationMode === "form"
                            ? "bg-[#b0edc4]/18 text-[#ecf7f1] ring-1 ring-[#b0edc4]/45"
                            : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Formulaire</span>
                      </button>
                    </div>

                    <span className="hidden items-center gap-1.5 rounded-full border border-[#b0edc4]/25 bg-[#b0edc4]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#b0edc4] sm:inline-flex">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Vérifié
                    </span>
                  </div>
                </div>

                {createdQuest && (
                  <div className="mt-5 rounded-2xl border border-[#b0edc4]/35 bg-[#b0edc4]/10 p-4">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#b0edc4]" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-[#ecf7f1]">
                          Quête publiée : « {createdQuest.title} »
                        </p>
                        <p className="mt-0.5 text-xs text-[#c5dad4]">
                          Visible dès maintenant dans la liste des quêtes et
                          balisée en 3D sur Lille.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Link
                            href="/"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#b0edc4] px-3.5 py-1.5 text-xs font-semibold text-[#011412] transition hover:bg-[#ccf9dc]"
                          >
                            <Compass className="h-3.5 w-3.5" />
                            Voir sur la carte
                          </Link>
                          <Link
                            href={`/quete/${createdQuest.id}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#ecf7f1]/18 bg-[#011412]/60 px-3.5 py-1.5 text-xs font-medium text-[#ecf7f1] transition hover:border-[#b0edc4]/45 hover:text-[#b0edc4]"
                          >
                            Ouvrir la quête <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {creationMode === "ai" ? (
                  <div className="mt-5">
                    <PartnerQuestChat
                      key={currentUser.id}
                      partner={currentUser}
                      onPublishDraft={handlePublishFromAI}
                      onEditInForm={handleEditDraftInForm}
                    />
                  </div>
                ) : (
                  <>
                    {/* Modèles rapides */}
                    <div className="mt-4">
                      <p className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#8ca8a3]">
                        Modèles rapides
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {QUICK_TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.label}
                            type="button"
                            onClick={() => applyTemplate(tpl)}
                            className="rounded-full border border-[#ecf7f1]/12 bg-[#011412]/70 px-3.5 py-1.5 text-xs font-medium text-[#d6e7e1] transition hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <form onSubmit={handlePublish} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#c5dad4]">
                      Titre de la quête *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="ex. Créer un îlot de fraîcheur piéton Place Rihour"
                      className="w-full rounded-2xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-2.5 text-sm text-[#ecf7f1] placeholder:text-[#7f9a95] outline-none transition focus:border-[#b0edc4]/55"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#c5dad4]">
                        Échelle territoriale
                      </label>
                      <select
                        value={scale}
                        onChange={(e) => setScale(e.target.value as ScaleLevel)}
                        className="w-full rounded-2xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-2.5 text-sm text-[#ecf7f1] outline-none transition focus:border-[#b0edc4]/55"
                      >
                        <option value="QUARTIER">01 · Quartier (Lille 3D)</option>
                        <option value="PAYS">
                          02 · Pays (Hauts-de-France / France)
                        </option>
                        <option value="PLANETE">03 · Planète (Terre 3D)</option>
                        <option value="ESPACE">04 · Espace (Lune &amp; Mars)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#c5dad4]">
                        Repère rapide à Lille
                      </label>
                      <select
                        onChange={(e) => {
                          const spot = LILLE_PRESET_SPOTS[Number(e.target.value)];
                          if (!spot) return;
                          setLocationLabel(spot.label);
                          setLat(spot.lat);
                          setLng(spot.lng);
                        }}
                        className="w-full rounded-2xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-2.5 text-sm text-[#ecf7f1] outline-none transition focus:border-[#b0edc4]/55"
                      >
                        {LILLE_PRESET_SPOTS.map((s, idx) => (
                          <option key={s.label} value={idx}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#c5dad4]">
                        Nom du lieu
                      </label>
                      <input
                        type="text"
                        value={locationLabel}
                        onChange={(e) => setLocationLabel(e.target.value)}
                        className="w-full rounded-2xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3 py-2 text-xs text-[#ecf7f1] outline-none transition focus:border-[#b0edc4]/55"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#c5dad4]">
                        Latitude GPS
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={lat}
                        onChange={(e) =>
                          setLat(parseFloat(e.target.value) || 50.6369)
                        }
                        className="w-full rounded-2xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3 py-2 font-mono text-xs text-[#ecf7f1] outline-none transition focus:border-[#b0edc4]/55"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#c5dad4]">
                        Longitude GPS
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={lng}
                        onChange={(e) =>
                          setLng(parseFloat(e.target.value) || 3.0635)
                        }
                        className="w-full rounded-2xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3 py-2 font-mono text-xs text-[#ecf7f1] outline-none transition focus:border-[#b0edc4]/55"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#c5dad4]">
                      Contexte terrain &amp; dilemme humain pour le Conseil *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={context}
                      onChange={(e) => setContext(e.target.value)}
                      placeholder="Décrivez le problème réel, les contraintes locales et l'arbitrage que les élèves devront trancher ensemble…"
                      className="w-full rounded-2xl border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-2.5 text-sm text-[#ecf7f1] placeholder:text-[#7f9a95] outline-none transition focus:border-[#b0edc4]/55"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#ecf7f1]/10 bg-[#011412]/60 p-3.5 text-xs leading-relaxed text-[#8ca8a3]">
                    <input
                      type="checkbox"
                      checked={charterAccepted}
                      onChange={(e) => setCharterAccepted(e.target.checked)}
                      required
                      className="mt-0.5 accent-[#b0edc4]"
                    />
                    <span>
                      Je confirme que ce défi respecte la{" "}
                      <strong className="font-semibold text-[#ecf7f1]">
                        Charte éducative Odyssée
                      </strong>{" "}
                      : intérêt général, zéro contenu publicitaire et pleine
                      liberté de décision des élèves en Conseil.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={!charterAccepted}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#b0edc4] px-6 py-3 text-sm font-semibold text-[#011412] transition hover:bg-[#ccf9dc] disabled:opacity-50"
                  >
                    <PlusCircle className="h-4 w-4" />
                    Publier la quête sur la carte Odyssée
                  </button>
                </form>
                  </>
                )}
              </div>
            </section>

            {/* Colonne droite : Quêtes suivies & changement de structure */}
            <aside className="space-y-5 lg:col-span-5">
              <div className="rounded-[26px] border border-[#ecf7f1]/10 bg-[#031a17]/70 p-6 backdrop-blur-xl">
                <div className="flex items-center justify-between border-b border-[#ecf7f1]/10 pb-3.5">
                  <h2 className="text-sm font-semibold text-[#ecf7f1]">
                    Quêtes suivies par {currentUser.organization}
                  </h2>
                  <span className="rounded-full border border-[#b0edc4]/30 bg-[#b0edc4]/12 px-2.5 py-0.5 font-mono text-xs text-[#b0edc4]">
                    {myQuests.length}
                  </span>
                </div>

                {myQuests.length === 0 ? (
                  <p className="py-6 text-center text-xs leading-relaxed text-[#8ca8a3]">
                    Aucune quête publiée pour cette structure pour le moment.
                    Utilisez un modèle rapide à gauche pour démarrer.
                  </p>
                ) : (
                  <div className="mt-3.5 space-y-3">
                    {myQuests.map((q) => {
                      const sm = SCALE_META[q.scale];
                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl border border-[#ecf7f1]/10 bg-[#011412]/70 p-4 transition hover:border-[#ecf7f1]/18"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${sm.badgeClass}`}
                            >
                              {sm.label}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[#b0edc4]">
                                {q.progress}%
                              </span>
                              {q.isUserCreated && (
                                <button
                                  type="button"
                                  onClick={() => deleteQuest(q.id)}
                                  title="Supprimer cette quête"
                                  className="rounded-full p-1 text-[#7f9a95] transition hover:bg-[#ecf7f1]/8 hover:text-rose-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="mt-2 text-sm font-semibold text-[#ecf7f1]">
                            {q.title}
                          </p>

                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#8ca8a3]">
                            <MapPin className="h-3 w-3 shrink-0 text-[#78e4e0]" />
                            <span className="truncate">{q.locationLabel}</span>
                          </p>

                          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[#ecf7f1]/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#78e4e0] to-[#b0edc4]"
                              style={{ width: `${q.progress}%` }}
                            />
                          </div>

                          <div className="mt-3 flex items-center justify-between">
                            <span className="text-[11px] text-[#8ca8a3]">
                              {q.pastDecisions.length} décision(s) en Conseil
                            </span>
                            <Link
                              href={`/quete/${q.id}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#b0edc4] transition hover:text-[#ccf9dc]"
                            >
                              Ouvrir <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Changer de structure / retour élève */}
              <div className="rounded-[26px] border border-[#ecf7f1]/10 bg-[#031a17]/65 p-5 backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#8ca8a3]">
                    Changer de structure
                  </p>
                  <div className="flex items-center gap-1 rounded-full border border-[#ecf7f1]/10 bg-[#011412]/70 p-0.5">
                    {(
                      [
                        {
                          id: "entreprise",
                          label: `Entreprises (${enterpriseAccounts.length})`,
                        },
                        {
                          id: "public",
                          label: `Public (${publicAccounts.length})`,
                        },
                        { id: "eleve", label: "Élèves" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSwitcherTab(t.id)}
                        className={`rounded-full px-2.5 py-1 text-[10.5px] font-medium transition ${
                          switcherTab === t.id
                            ? "bg-[#b0edc4]/18 text-[#b0edc4]"
                            : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {displayedSwitcherAccounts.map((acc) => {
                    const active = acc.id === currentUser.id;
                    const qCount = questCountByOrg.get(acc.id);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setCurrentUser(acc)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                          active
                            ? "border-[#b0edc4]/55 bg-[#b0edc4]/16 text-[#b0edc4]"
                            : "border-[#ecf7f1]/12 bg-[#011412]/70 text-[#8ca8a3] hover:border-[#ecf7f1]/28 hover:text-[#ecf7f1]"
                        }`}
                      >
                        <span>
                          {acc.accountType === "eleve"
                            ? `Élève · ${acc.displayName}`
                            : acc.organization}
                        </span>
                        {qCount !== undefined && (
                          <span className="rounded-full bg-[#ecf7f1]/10 px-1.5 py-0.2 font-mono text-[10px] text-[#78e4e0]">
                            {qCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
