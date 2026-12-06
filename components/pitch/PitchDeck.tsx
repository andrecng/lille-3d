"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { OdysseyAscii } from "@/components/ascii/OdysseyAscii";
import {
  aiTerminal,
  factory,
  globe,
  lilleMap,
  marquee,
  space,
  starfield,
  titleWordmark,
} from "./ascii-scenes";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Frame counter at ~20 fps, starting at 0 when the component mounts. */
function useTick(fps = 20): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    let start = 0;
    const loop = (now: number) => {
      if (!start) start = now;
      setT(Math.floor(((now - start) / 1000) * fps));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fps]);
  return t;
}

const subscribeNoop = () => () => {};
function useOrigin(): string {
  return useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => ""
  );
}

function Ascii({
  children,
  className = "",
}: {
  children: string;
  className?: string;
}) {
  return (
    <pre
      aria-hidden="true"
      className={`leading-[1.15] whitespace-pre select-none ${className}`}
      style={{ fontFamily: ASCII_FONT }}
    >
      {children}
    </pre>
  );
}

function Kicker({ children }: { children: ReactNode }) {
  return (
    <p className="font-mono text-[clamp(11px,1vw,15px)] uppercase tracking-[0.3em] text-[#b0edc4]/70">
      {children}
    </p>
  );
}

function Headline({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-display text-[clamp(30px,4.4vw,72px)] font-extrabold leading-[1.02] text-[#ecf7f1]">
      {children}
    </h2>
  );
}

const DEMO_URL = "/";
const ASCII_FONT =
  "ui-monospace, Menlo, 'SF Mono', 'DejaVu Sans Mono', 'Cascadia Mono', Consolas, 'Liberation Mono', var(--font-ibm-mono, monospace), monospace";

/* ------------------------------------------------------------------ */
/* Slides                                                              */
/* ------------------------------------------------------------------ */

function SlideTitle() {
  const t = useTick();
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center text-center">
      <Ascii className="pointer-events-none absolute inset-0 overflow-hidden text-[14px] text-[#7791c6]/45">
        {starfield(t)}
      </Ascii>
      <div className="relative">
        <Kicker>Vibe Coding Arena II · Education of Tomorrow</Kicker>
        <Ascii className="mt-6 leading-[1.05] text-[clamp(8px,1.25vw,22px)] text-[#b0edc4] drop-shadow-[0_0_18px_rgba(176,237,196,0.35)]">
          {titleWordmark(t)}
        </Ascii>
        <p className="mt-8 font-display text-[clamp(20px,2.4vw,40px)] font-bold text-[#ecf7f1]">
          L&apos;école des quêtes
        </p>
        <p className="mt-3 font-mono text-[clamp(13px,1.3vw,20px)] italic text-[#78e4e0]">
          « It&apos;s the quest, not the result. »
          <span className={t % 16 < 8 ? "opacity-100" : "opacity-0"}>▌</span>
        </p>
      </div>
    </div>
  );
}

function Slide1913() {
  const t = useTick();
  return (
    <div className="grid h-full w-full grid-cols-1 items-center gap-10 px-[6vw] lg:grid-cols-[1fr_1.25fr]">
      <div>
        <Kicker>1913 · General Education Board</Kicker>
        <Headline>
          L&apos;« école de demain » a été conçue pour{" "}
          <span className="text-[#b0edc4]">former des travailleurs.</span>
        </Headline>
        <p className="mt-6 max-w-xl text-[clamp(15px,1.4vw,22px)] text-[#8ca8a3]">
          Plus d&apos;un siècle plus tard, elle n&apos;a presque pas changé :
          retenir, calculer, rendre la bonne réponse.
        </p>
      </div>
      <div className="rounded-2xl border border-[#315158] bg-[#051d1a]/80 p-6">
        <Ascii className="overflow-hidden text-[clamp(8px,1vw,16px)] text-[#b0edc4]">
          {factory(t)}
        </Ascii>
      </div>
    </div>
  );
}

function Slide2026() {
  const t = useTick();
  const loop = t % 190;
  const { text, done } = aiTerminal(loop);
  return (
    <div className="grid h-full w-full grid-cols-1 items-center gap-10 px-[6vw] lg:grid-cols-[1fr_1.3fr]">
      <div>
        <Kicker>2026</Kicker>
        <Headline>
          L&apos;IA rédige, calcule, code et conçoit.
        </Headline>
        <div className="mt-8 flex items-baseline gap-4">
          <span className="font-mono text-[clamp(48px,6vw,96px)] font-semibold text-[#b0edc4] tabular-nums">
            {String(done).padStart(2, "0")}
          </span>
          <span className="font-mono text-[clamp(12px,1.1vw,17px)] uppercase tracking-[0.2em] text-[#8ca8a3]">
            devoirs faits
            <br />
            sans un élève
          </span>
        </div>
        <AnimatePresence>
          {done >= 6 && (
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-8 font-display text-[clamp(24px,2.8vw,46px)] font-extrabold text-[#78e4e0]"
            >
              Alors… à quoi sert l&apos;école ?
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#315158] bg-black/60 shadow-[0_0_60px_rgba(119,145,198,0.15)]">
        <div className="flex items-center gap-2 border-b border-[#315158] px-4 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#7791c6]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#78e4e0]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#b0edc4]" />
          <span className="ml-3 font-mono text-xs text-[#8ca8a3]">agents.sh</span>
        </div>
        <Ascii className="min-h-[13em] overflow-hidden p-5 text-[clamp(9px,0.95vw,15px)] leading-[2] text-[#ccf9dc]">
          {text}
        </Ascii>
      </div>
    </div>
  );
}

const FUNCTIONS = [
  { label: "Qualifier pour un métier", before: 10, after: 1, verdict: "S'effondre : l'IA produit", up: false },
  { label: "Transmettre le savoir", before: 9, after: 2, verdict: "Gratuit : l'IA sait et explique", up: false },
  { label: "Sélectionner par le diplôme", before: 8, after: 2, verdict: "Perd son sens", up: false },
  { label: "Socialiser, décider ensemble", before: 3, after: 10, verdict: "Devient centrale", up: true },
  { label: "Faire grandir, devenir soi", before: 3, after: 10, verdict: "La mission principale", up: true },
];

function SlideProbleme() {
  const [revealed, setRevealed] = useState<boolean[]>(() => FUNCTIONS.map(() => false));
  const all = revealed.every(Boolean);
  const t = useTick(10);
  return (
    <div className="flex h-full w-full flex-col justify-center px-[6vw]">
      <Kicker>Le problème · cliquez sur chaque fonction de l&apos;école</Kicker>
      <Headline>
        On apprend encore aux élèves à exécuter.{" "}
        <span className="text-[#b0edc4]">Personne ne leur apprend à décider.</span>
      </Headline>
      <div className="mt-10 grid gap-3">
        {FUNCTIONS.map((f, i) => {
          const on = revealed[i];
          const v = on ? f.after : f.before;
          return (
            <button
              key={f.label}
              type="button"
              onClick={() => setRevealed((r) => r.map((x, j) => (j === i ? !x : x)))}
              className={`grid grid-cols-[minmax(0,1.1fr)_auto_minmax(0,1fr)] items-center gap-6 rounded-xl border px-5 py-3 text-left transition-colors ${
                on
                  ? f.up
                    ? "border-[#b0edc4]/60 bg-[#b0edc4]/10"
                    : "border-[#7791c6]/50 bg-[#2e1f84]/25"
                  : "border-[#315158] bg-[#051d1a]/70 hover:border-[#b0edc4]/40"
              }`}
            >
              <span className="text-[clamp(15px,1.35vw,22px)] font-semibold text-[#ecf7f1]">
                {f.label}
              </span>
              <span
                className={`font-mono text-[clamp(13px,1.2vw,20px)] ${
                  on ? (f.up ? "text-[#b0edc4]" : "text-[#7791c6]") : "text-[#8ca8a3]"
                }`}
              >
                [{"█".repeat(v)}
                {"░".repeat(10 - v)}]
              </span>
              <span
                className={`font-mono text-[clamp(12px,1.1vw,18px)] ${
                  on ? (f.up ? "text-[#b0edc4]" : "text-[#8ba6f7]") : "text-[#46625e]"
                }`}
              >
                {on ? `${f.up ? "▲" : "▼"} ${f.verdict}` : `? avec l'IA${".".repeat((t % 4) + 1)}`}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-6 flex items-center gap-6">
        <button
          type="button"
          onClick={() => setRevealed(FUNCTIONS.map(() => !all))}
          className="rounded-full border border-[#b0edc4]/50 px-5 py-2 font-mono text-sm uppercase tracking-[0.18em] text-[#b0edc4] hover:bg-[#b0edc4]/10"
        >
          {all ? "Revenir à 1913" : "Passer à l'ère de l'IA"}
        </button>
        <AnimatePresence>
          {all && (
            <motion.p
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="text-[clamp(14px,1.3vw,21px)] text-[#8ca8a3]"
            >
              <em>Scholè</em>, en grec : le temps libre. Libérée de la production,
              l&apos;école revient à son sens premier.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const STEPS = [
  { who: "HUMAINS", title: "Choisir", text: "Une quête réelle, à l'échelle qui appelle l'élève : rendre la Deûle baignable.", art: "  o . o\n . [@] .\n  o . o" },
  { who: "HUMAINS", title: "Questionner", text: "Interroger des personnages IA (riverain, biologiste, élu) avant de proposer quoi que ce soit.", art: " ?   ?\n  (o_o)\n ?  ?  ?" },
  { who: "HUMAINS", title: "Explorer", text: "Terrain, photos, dessins, maquettes : un dessin papier devient un objet 3D dans le monde.", art: " /  ┌──┐\n/   │  │\n──▶ └──┘ 3D" },
  { who: "IA", title: "L'IA exécute", text: "4 agents (Ingénieure, Chercheur, Designer, Juriste) produisent le plan… puis s'arrêtent net.", art: "ING ▓▓▓▓░\nRCH ▓▓▓░░\nDES ▓▓▓▓▓" },
  { who: "HUMAINS", title: "Décider au Conseil", text: "Chaque élève vote depuis son téléphone, avec un rôle : Capitaine, Sceptique, Voix des habitants…", art: " o o o o\n  ╲│ │╱\n  [VOTE]" },
  { who: "IA", title: "Voir les conséquences", text: "Une simulation à 10 ans s'affiche sur la carte de Lille.", art: "2026 ─▶ 2036\n ░░▒▒▓▓██" },
  { who: "HUMAINS", title: "Hériter", text: "Chaque décision reste dans le monde. La promo suivante en hérite. Pas de note : un profil de jugement.", art: "2026 ─▶ 2027\n  ╰───▶ @" },
];

function SlideSolution() {
  const t = useTick();
  const [picked, setPicked] = useState<number | null>(null);
  const active = picked ?? Math.floor(t / 50) % STEPS.length;
  const step = STEPS[active];
  return (
    <div className="flex h-full w-full flex-col justify-center px-[6vw]">
      <Kicker>La solution · une boucle de quête</Kicker>
      <Headline>
        Odyssée : l&apos;école où l&apos;IA fait tout,{" "}
        <span className="text-[#b0edc4]">sauf choisir.</span>
      </Headline>
      <div className="mt-10 flex flex-wrap items-center gap-y-3">
        {STEPS.map((s, i) => (
          <div key={s.title} className="flex items-center">
            <button
              type="button"
              onClick={() => setPicked(i === picked ? null : i)}
              className={`rounded-lg border px-3 py-2 font-mono text-[clamp(11px,0.95vw,15px)] uppercase tracking-[0.12em] transition-all ${
                i === active
                  ? s.who === "IA"
                    ? "scale-105 border-[#7791c6] bg-[#2e1f84]/50 text-[#ecf7f1]"
                    : "scale-105 border-[#b0edc4] bg-[#b0edc4]/15 text-[#ecf7f1]"
                  : "border-[#315158] text-[#8ca8a3] hover:border-[#b0edc4]/40"
              }`}
            >
              {i + 1}·{s.title}
            </button>
            {i < STEPS.length - 1 && (
              <span className="px-1.5 font-mono text-[#315158]">
                {i === active ? (t % 6 < 3 ? "─▶" : "═▶") : "─▶"}
              </span>
            )}
          </div>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={active}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
          className="mt-8 grid max-w-5xl grid-cols-[auto_1fr] items-center gap-8 rounded-2xl border border-[#315158] bg-[#051d1a]/80 p-8"
        >
          <Ascii
            className={`text-[clamp(14px,1.6vw,26px)] ${
              step.who === "IA" ? "text-[#8ba6f7]" : "text-[#b0edc4]"
            }`}
          >
            {step.art}
          </Ascii>
          <div>
            <span
              className={`font-mono text-xs uppercase tracking-[0.3em] ${
                step.who === "IA" ? "text-[#8ba6f7]" : "text-[#b0edc4]"
              }`}
            >
              {step.who === "IA" ? "L'IA exécute" : "Les humains décident"}
            </span>
            <p className="mt-2 font-display text-[clamp(24px,2.5vw,40px)] font-bold">
              {step.title}
            </p>
            <p className="mt-2 text-[clamp(15px,1.35vw,22px)] text-[#8ca8a3]">{step.text}</p>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const LEVELS = [
  { key: "quartier", label: "Quartier", sub: "Lille · la Deûle, Fives, le Vieux-Lille" },
  { key: "planete", label: "Planète", sub: "Terre · les quêtes s'allument partout" },
  { key: "espace", label: "Espace", sub: "Mars · la dernière frontière, débloquée plus tard" },
] as const;

function SlideDemo() {
  const t = useTick();
  const [picked, setPicked] = useState<number | null>(null);
  const level = picked ?? Math.floor(t / 90) % LEVELS.length;
  const scene = level === 0 ? lilleMap(t) : level === 1 ? globe(t) : space(t);
  return (
    <div className="grid h-full w-full grid-cols-1 items-center gap-10 px-[6vw] lg:grid-cols-[1fr_1.3fr]">
      <div>
        <Kicker>La démo · un jumeau numérique de la ville</Kicker>
        <Headline>
          Le monde d&apos;Odyssée,{" "}
          <span className="text-[#b0edc4]">de ta rue jusqu&apos;à Mars.</span>
        </Headline>
        <div className="mt-8 flex gap-2">
          {LEVELS.map((l, i) => (
            <button
              key={l.key}
              type="button"
              onClick={() => setPicked(i === picked ? null : i)}
              className={`rounded-full border px-4 py-2 font-mono text-sm uppercase tracking-[0.14em] transition-colors ${
                i === level
                  ? "border-[#b0edc4] bg-[#b0edc4]/15 text-[#ecf7f1]"
                  : "border-[#315158] text-[#8ca8a3] hover:border-[#b0edc4]/40"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <p className="mt-4 font-mono text-[clamp(12px,1.1vw,17px)] text-[#78e4e0]">
          ▸ {LEVELS[level].sub}
        </p>
        <Link
          href={DEMO_URL}
          target="_blank"
          className="group mt-10 inline-flex items-center gap-4 rounded-2xl bg-[#b0edc4] px-8 py-5 font-display text-[clamp(20px,2vw,32px)] font-extrabold text-[#011412] shadow-[0_0_50px_rgba(176,237,196,0.35)] transition-transform hover:scale-[1.03]"
        >
          Entrer dans l&apos;univers
          <span className="font-mono transition-transform group-hover:translate-x-1">
            {t % 10 < 5 ? "▶" : "▷"}
          </span>
        </Link>
        <p className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-[#8ca8a3]">
          Touche D · ouvre la démo en direct
        </p>
      </div>
      <div className="relative overflow-hidden rounded-2xl border border-[#315158] bg-[#011412] p-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={level}
            initial={{ opacity: 0, scale: level === 0 ? 1.08 : 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.5 }}
          >
            <Ascii
              className={`text-[clamp(7px,0.9vw,14px)] ${
                level === 2 ? "text-[#8ba6f7]" : "text-[#b0edc4]"
              }`}
            >
              {scene}
            </Ascii>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function SlideBusiness() {
  const t = useTick(6);
  const kids = ["o", "o", "o", "o"].map((k, i) => ((t + i) % 4 === 0 ? "O" : k)).join(" ");
  const cards = [
    { who: "Départements & régions", what: "Licence par établissement", why: "Équipement numérique et innovation pédagogique" },
    { who: "Entreprises & fondations", what: "Quêtes sponsorisées", why: "Faire travailler des jeunes sur leurs vrais défis" },
    { who: "Organismes de formation", what: "Version adulte (plus tard)", why: "Reconversion et formation continue" },
  ];
  return (
    <div className="flex h-full w-full flex-col justify-center px-[6vw]">
      <Kicker>Modèle · qui paie</Kicker>
      <Headline>
        Payé par les collectivités,{" "}
        <span className="text-[#b0edc4]">jamais par les familles.</span>
      </Headline>
      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
        {cards.map((c, i) => (
          <motion.div
            key={c.who}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 * i }}
            className="rounded-2xl border border-[#315158] bg-[#051d1a]/80 p-6"
          >
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#78e4e0]">{c.who}</p>
            <p className="mt-3 font-display text-[clamp(20px,1.9vw,30px)] font-bold">{c.what}</p>
            <p className="mt-2 text-[clamp(14px,1.2vw,19px)] text-[#8ca8a3]">{c.why}</p>
          </motion.div>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-8 rounded-2xl border border-[#b0edc4]/40 bg-[#b0edc4]/5 p-6">
        <Ascii className="text-[clamp(14px,1.5vw,24px)] text-[#b0edc4]">
          {`┌──────────┐\n│  1 écran │   ${kids}\n└──────────┘`}
        </Ascii>
        <p className="max-w-2xl text-[clamp(15px,1.4vw,23px)] text-[#ecf7f1]">
          <strong>Équité :</strong> un seul écran par équipe de 4, sans abonnement
          par enfant. L&apos;IA ne creuse pas l&apos;écart entre les familles.
        </p>
      </div>
    </div>
  );
}

function SlideTry() {
  const t = useTick();
  const origin = useOrigin();
  const url = origin ? `${origin}${DEMO_URL}` : "";
  const host = origin.replace(/^https?:\/\//, "");
  const W = 34;
  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <div className="pointer-events-none absolute inset-0 opacity-40">
        <OdysseyAscii mode="field" palette="aurora" className="h-full w-full" />
      </div>
      <div className="relative grid grid-cols-1 items-center gap-12 px-[6vw] lg:grid-cols-[1.1fr_auto]">
        <div>
          <Kicker>À vous de jouer</Kicker>
          <Headline>
            Essayez Odyssée,{" "}
            <span className="text-[#b0edc4]">maintenant.</span>
          </Headline>
          <p className="mt-6 max-w-xl text-[clamp(16px,1.5vw,24px)] text-[#8ca8a3]">
            Scannez, choisissez une quête, et prenez votre première décision. L&apos;IA
            fera le reste.
          </p>
          <p className="mt-8 font-mono text-[clamp(16px,1.6vw,26px)] text-[#78e4e0]">
            {host || "odyssée"}
          </p>
          <p className="mt-10 font-display text-[clamp(18px,1.8vw,30px)] font-bold italic text-[#ecf7f1]">
            « It&apos;s the quest, not the result. »
          </p>
        </div>
        <div className="flex flex-col items-center text-[clamp(11px,1vw,16px)] text-[#b0edc4]" style={{ fontFamily: ASCII_FONT }}>
          <span className="whitespace-pre">{"╔" + marquee(t, "SCANNEZ · ESSAYEZ · DÉCIDEZ", W) + "╗"}</span>
          <div className="my-3 rounded-2xl bg-[#f6f7f2] p-5 shadow-[0_0_80px_rgba(176,237,196,0.35)]">
            {url ? (
              <QRCodeSVG
                value={url}
                size={300}
                bgColor="#f6f7f2"
                fgColor="#011412"
                level="M"
                className="h-[clamp(180px,22vw,320px)] w-[clamp(180px,22vw,320px)]"
              />
            ) : (
              <div className="h-[clamp(180px,22vw,320px)] w-[clamp(180px,22vw,320px)]" />
            )}
          </div>
          <span className="whitespace-pre">{"╚" + marquee(t + 40, "IT'S THE QUEST · NOT THE RESULT", W) + "╝"}</span>
        </div>
      </div>
    </div>
  );
}

const SLIDES = [
  { id: "titre", node: <SlideTitle /> },
  { id: "1913", node: <Slide1913 /> },
  { id: "2026", node: <Slide2026 /> },
  { id: "probleme", node: <SlideProbleme /> },
  { id: "solution", node: <SlideSolution /> },
  { id: "demo", node: <SlideDemo /> },
  { id: "modele", node: <SlideBusiness /> },
  { id: "essayer", node: <SlideTry /> },
];

/* ------------------------------------------------------------------ */
/* Deck                                                                */
/* ------------------------------------------------------------------ */

export function PitchDeck() {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const touchX = useRef<number | null>(null);
  const last = SLIDES.length - 1;

  const indexRef = useRef(0);

  const go = useCallback(
    (next: number) => {
      const cur = indexRef.current;
      const clamped = Math.max(0, Math.min(last, next));
      if (clamped === cur) return;
      indexRef.current = clamped;
      setDir(clamped > cur ? 1 : -1);
      setIndex(clamped);
    },
    [last]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      const i = indexRef.current;
      if (k === "ArrowRight" || k === "PageDown" || k === " ") {
        e.preventDefault();
        go(i + 1);
      } else if (k === "ArrowLeft" || k === "PageUp") {
        e.preventDefault();
        go(i - 1);
      } else if (k === "Home") go(0);
      else if (k === "End") go(last);
      else if (k === "f" || k === "F") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.();
      } else if (k === "d" || k === "D") {
        window.open(DEMO_URL, "_blank");
      } else if (/^[1-9]$/.test(k)) go(Number(k) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, last]);

  return (
    <main
      className="expedition-grid relative h-dvh w-full overflow-hidden text-[#ecf7f1]"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      <AnimatePresence mode="wait" custom={dir}>
        <motion.section
          key={SLIDES[index].id}
          custom={dir}
          initial={{ opacity: 0, x: dir * 60, filter: "blur(6px)" }}
          animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: dir * -60, filter: "blur(6px)" }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 pb-16 pt-14"
        >
          {SLIDES[index].node}
        </motion.section>
      </AnimatePresence>

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-6 py-4 font-mono text-xs uppercase tracking-[0.25em] text-[#8ca8a3]">
        <span className="text-[#b0edc4]">odyssée</span>
        <span>
          {String(index + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
        </span>
      </div>

      {/* bottom controls */}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-4 px-6 py-4">
        <button
          type="button"
          aria-label="Slide précédente"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="rounded-full border border-[#315158] px-3 py-1 font-mono text-[#b0edc4] disabled:opacity-30"
        >
          ◀
        </button>
        <div className="flex flex-1 items-center gap-1.5 font-mono text-xs">
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Aller à la slide ${i + 1}`}
              onClick={() => go(i)}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                i <= index ? "bg-[#b0edc4]" : "bg-[#315158]"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="Slide suivante"
          onClick={() => go(index + 1)}
          disabled={index === last}
          className="rounded-full border border-[#315158] px-3 py-1 font-mono text-[#b0edc4] disabled:opacity-30"
        >
          ▶
        </button>
        <Link
          href={DEMO_URL}
          target="_blank"
          className="rounded-full bg-[#b0edc4] px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#011412]"
        >
          Démo ↗
        </Link>
      </div>
    </main>
  );
}
