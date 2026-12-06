import type { Metadata } from "next";
import { PitchDeck } from "@/components/pitch/PitchDeck";

export const metadata: Metadata = {
  title: "odyssée — Pitch",
  description:
    "Le pitch vivant d'Odyssée, l'école des quêtes : 1913, 2026, le problème, la solution, la démo.",
};

export default function PitchPage() {
  return <PitchDeck />;
}
