"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { CheckCircle2, Send, Shield } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  getDemoAgentResponse,
  HUMAN_ROLES,
  QUESTS,
} from "@/data/quests";
import { submitVoteRealtime } from "@/lib/realtime";
import { HumanRoleId } from "@/lib/types";

function MobileVoteContent() {
  const params = useParams<{ questId: string }>();
  const questId = params?.questId || "deule-baignable";

  const quest = useMemo(
    () => QUESTS.find((q) => q.id === questId) ?? QUESTS[QUESTS.length - 1],
    [questId]
  );

  const decision = useMemo(
    () => getDemoAgentResponse(quest.id).decision,
    [quest.id]
  );

  const [roleId, setRoleId] = useState<HumanRoleId>("capitaine");
  const [optionId, setOptionId] = useState<string>(
    decision.options[0]?.id ?? "A"
  );
  const [argument, setArgument] = useState("");
  const [voterName, setVoterName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = argument.trim();
    if (!cleaned || cleaned.length > 140) return;

    setSubmitting(true);
    try {
      await submitVoteRealtime({
        id: `vote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        questId: quest.id,
        roleId,
        optionId,
        argument: cleaned,
        voterName: voterName.trim() || undefined,
        timestamp: Date.now(),
      });
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="expedition-grid min-h-screen bg-[#011412] px-4 py-6 text-[#ecf7f1]">
      <div className="mx-auto max-w-md space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <Link href="/" className="transition-opacity hover:opacity-90">
              <BrandLogo variant="menthe" size="sm" showWordmark />
            </Link>
            <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.16em] text-[#8ba6f7]">
              Le Conseil · Vote en direct
            </div>
          </div>
          <Link
            href={`/quete/${quest.id}`}
            className="rounded-full border border-[#315158]/70 bg-[#051d1a]/80 px-3 py-1 text-xs text-[#ecf7f1]/85 hover:border-[#b0edc4]/60"
          >
            Quête
          </Link>
        </div>

        {/* Question Card */}
        <div className="ody-aurora-surface rounded-2xl p-4">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#011412]/75">
            {quest.title}
          </div>
          <h1 className="mt-1.5 font-display text-xl font-bold leading-snug text-[#011412]">
            {decision.question}
          </h1>
        </div>

        {sent ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="board-card-cyan space-y-4 rounded-2xl p-6 text-center"
          >
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#b0edc4]" />
            <h2 className="font-display text-2xl font-bold text-[#ecf7f1]">
              Vote transmis au grand écran !
            </h2>
            <p className="text-sm text-[#8ca8a3]">
              Votre argument est apparu en direct dans Le Conseil. Regardez
              l&apos;écran principal pour la délibération.
            </p>
            <button
              type="button"
              onClick={() => {
                setArgument("");
                setSent(false);
              }}
              className="w-full rounded-xl border border-[#b0edc4]/40 bg-[#b0edc4]/15 py-3 text-sm font-semibold text-[#b0edc4]"
            >
              Envoyer un autre vote
            </button>
          </motion.div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step 1: Role */}
            <div className="space-y-2.5">
              <label className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#b0edc4]">
                <Shield className="h-3.5 w-3.5" />
                1. Choisissez votre rôle
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {HUMAN_ROLES.map((r) => {
                  const selected = roleId === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRoleId(r.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selected
                          ? "border-[#b0edc4] bg-[#b0edc4]/16 text-[#ecf7f1] shadow-[0_0_20px_rgba(176,237,196,0.18)]"
                          : "border-[#315158]/65 bg-[#051d1a]/80 text-[#ecf7f1]/80"
                      }`}
                    >
                      <div
                        className="h-2 w-8 rounded-full"
                        style={{ backgroundColor: r.accentHex }}
                      />
                      <div className="mt-2 text-sm font-bold">{r.name}</div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-[#8ca8a3]">
                        {r.mission}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Decision Card */}
            <div className="space-y-2.5">
              <label className="block font-mono text-xs uppercase tracking-widest text-[#8ba6f7]">
                2. Choisissez une carte
              </label>
              <div className="space-y-2.5">
                {decision.options.map((opt) => {
                  const selected = optionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOptionId(opt.id)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? "border-[#b0edc4] bg-[#b0edc4]/14 text-[#ecf7f1] ring-1 ring-[#b0edc4]/60"
                          : "border-[#315158]/65 bg-[#051d1a]/80 text-[#ecf7f1]/85"
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#b0edc4]/45 bg-[#b0edc4]/15 font-display text-base font-bold text-[#b0edc4]">
                        {opt.id}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[#ecf7f1]">
                          {opt.title}
                        </div>
                        <div className="mt-0.5 text-xs text-[#8ca8a3]">
                          {opt.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Argument */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="argument"
                  className="font-mono text-xs uppercase tracking-widest text-[#b0edc4]"
                >
                  3. Votre argument (1 phrase)
                </label>
                <span
                  className={`font-mono text-xs ${
                    argument.length > 130 ? "text-[#b0edc4]" : "text-[#8ca8a3]"
                  }`}
                >
                  {argument.length}/140
                </span>
              </div>
              <textarea
                id="argument"
                rows={3}
                maxLength={140}
                required
                value={argument}
                onChange={(e) => setArgument(e.target.value)}
                placeholder="Ex : La gratuité garantit l'accès à l'eau pour tous les quartiers de Lille..."
                className="w-full rounded-xl border border-[#315158]/70 bg-[#051d1a] p-3.5 text-sm text-[#ecf7f1] placeholder:text-[#8ca8a3]/60 focus:border-[#b0edc4] focus:outline-none"
              />
              <input
                type="text"
                maxLength={32}
                value={voterName}
                onChange={(e) => setVoterName(e.target.value)}
                placeholder="Votre prénom (optionnel)"
                className="w-full rounded-xl border border-[#315158]/70 bg-[#051d1a] px-3.5 py-2.5 text-sm text-[#ecf7f1] placeholder:text-[#8ca8a3]/60 focus:border-[#8ba6f7] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !argument.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#b0edc4] py-4 text-base font-bold text-[#011412] shadow-xl transition hover:bg-[#ccf9dc] disabled:opacity-50"
            >
              <Send className="h-5 w-5" />
              <span>{submitting ? "Envoi..." : "Valider mon vote"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function MobileVotePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#011412] font-mono text-xs uppercase tracking-widest text-[#b0edc4]">
          Chargement du vote…
        </div>
      }
    >
      <MobileVoteContent />
    </Suspense>
  );
}
