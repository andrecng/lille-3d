"use client";

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Hand,
  Loader2,
  MapPin,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { Quest, Sketch3DObject } from "@/lib/types";

const PrimitiveObject3D = dynamic(
  () =>
    import("@/components/PrimitiveObject3D").then(
      (mod) => mod.PrimitiveObject3D
    ),
  { ssr: false }
);

interface HandmadeModalProps {
  quest: Quest;
  onClose: () => void;
  onPlaceObject: (obj: Sketch3DObject) => void;
}

export function HandmadeModal({
  quest,
  onClose,
  onPlaceObject,
}: HandmadeModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<Sketch3DObject | null>(null);
  const [placed, setPlaced] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      setError("Photo trop lourde (maximum 4 Mo).");
      return;
    }

    setError(null);
    setLoading(true);
    setPlaced(false);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("questId", quest.id);

      const res = await fetch("/api/sketch", {
        method: "POST",
        body: formData,
      });

      const json = (await res.json()) as {
        data?: Sketch3DObject;
        error?: string;
      };

      if (!res.ok || !json.data) {
        setError(json.error ?? "Impossible de générer l'objet 3D.");
      } else {
        setGenerated(json.data);
      }
    } catch {
      setError("Erreur réseau lors de l'envoi de la photo.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoPreset = async (preset: "ponton" | "bassin") => {
    setError(null);
    setLoading(true);
    setPlaced(false);
    try {
      const res = await fetch("/api/sketch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demoPreset: preset, questId: quest.id }),
      });
      const json = (await res.json()) as { data?: Sketch3DObject };
      if (json.data) {
        setGenerated(json.data);
      }
    } catch {
      setError("Impossible de charger l'objet de démonstration.");
    } finally {
      setLoading(false);
    }
  };

  const handlePlaceOnMap = () => {
    if (!generated) return;
    setPlaced(true);
    onPlaceObject(generated);
  };

  const planetTarget =
    quest.planet === "mars"
      ? "Mars"
      : quest.planet === "moon"
      ? "la Lune"
      : "la carte";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040814]/88 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={{ scale: 0.95, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        className="board-card relative w-full max-w-2xl overflow-hidden rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-300/20 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/15 text-amber-300">
              <Hand className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-[#f8e6b8]">
                Ajouter avec mes mains
              </h3>
              <p className="text-xs text-slate-400">
                Photographiez un dessin papier ou une maquette → objet 3D posé sur{" "}
                {planetTarget}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 transition hover:border-amber-300/60 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 p-6">
          {/* Upload + Demo presets */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-cyan-400/50 bg-cyan-400/10 p-4 text-center transition hover:bg-cyan-400/15"
            >
              <Upload className="h-5 w-5 text-cyan-300" />
              <span className="text-xs font-semibold text-cyan-100">
                Importer une photo
              </span>
              <span className="text-[10px] text-slate-400">
                PNG/JPG · max 4 Mo
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => handleDemoPreset("ponton")}
              disabled={loading}
              className="flex flex-col items-start justify-center gap-1 rounded-2xl border border-amber-300/35 bg-amber-400/10 p-4 text-left transition hover:bg-amber-400/20"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                Démo · Maquette 1
              </span>
              <span className="text-sm font-bold text-white">
                Ponton flottant
              </span>
              <span className="text-[11px] text-slate-300">
                Bois local + capteur eau
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoPreset("bassin")}
              disabled={loading}
              className="flex flex-col items-start justify-center gap-1 rounded-2xl border border-emerald-400/35 bg-emerald-400/10 p-4 text-left transition hover:bg-emerald-400/20"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                Démo · Maquette 2
              </span>
              <span className="text-sm font-bold text-white">
                Bassin filtrant
              </span>
              <span className="text-[11px] text-slate-300">
                Lagune à roseaux
              </span>
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {loading && (
            <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-700/70 bg-[#060c1b]">
              <Loader2 className="h-8 w-8 animate-spin text-amber-300" />
              <p className="font-mono text-xs uppercase tracking-widest text-amber-200">
                Interprétation de votre maquette en primitives 3D…
              </p>
            </div>
          )}

          {!loading && generated && (
            <div className="space-y-4">
              <PrimitiveObject3D
                object={generated}
                planet={quest.planet}
                landing={placed}
                heightClass="h-72"
              />

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300/25 bg-[#081124] p-4">
                <div className="max-w-md">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    <h4 className="font-display text-lg font-bold text-white">
                      {generated.name}
                    </h4>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {generated.description}
                  </p>
                </div>

                {!placed ? (
                  <button
                    type="button"
                    onClick={handlePlaceOnMap}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e8b959] to-[#f6d381] px-5 py-3 text-sm font-bold text-[#060b18] shadow-lg transition hover:brightness-105"
                  >
                    <MapPin className="h-4 w-4" />
                    <span>
                      Poser sur {planetTarget}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-400/15 px-4 py-2.5 text-sm font-semibold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" />
                      Posé sur {planetTarget} !
                    </span>
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-amber-300"
                    >
                      Fermer
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
