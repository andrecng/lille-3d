"use client";

import React, { useEffect, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { OdysseyAscii } from "@/components/ascii/OdysseyAscii";

interface OdysseySplashScreenProps {
  statusText?: string;
  progress?: number;
  visible?: boolean;
}

export function OdysseySplashScreen({
  statusText = "Préparation de Lille 3D…",
  progress = 35,
  visible = true,
}: OdysseySplashScreenProps) {
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), 750);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!mounted) return null;

  const clampedProgress = Math.max(4, Math.min(100, progress));

  return (
    <div
      aria-hidden={!visible}
      className={`absolute inset-0 z-40 flex flex-col items-center justify-center overflow-hidden bg-[#011412] transition-opacity duration-700 ease-out ${
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
      style={{
        backgroundImage:
          "radial-gradient(52rem 28rem at 50% 48%, rgba(119, 145, 198, 0.14), transparent 72%), radial-gradient(36rem 22rem at 50% 52%, rgba(176, 237, 196, 0.12), transparent 68%)",
      }}
    >
      {/* Large centered WebGL2 ASCII field backdrop */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 h-[38rem] w-[56rem] max-h-[84vh] max-w-[96vw] -translate-x-1/2 -translate-y-1/2 opacity-90 [mask-image:radial-gradient(ellipse_at_center,#000_52%,rgba(0,0,0,0.65)_76%,transparent_94%)]">
        <OdysseyAscii
          mode="ring"
          palette="mint"
          cellSize={[11, 17]}
          speed={0.65}
          className="h-full w-full"
        />
      </div>

      {/* Compact central backing so logo & caption stay crisp over bright ASCII glyphs */}
      <div className="relative z-10 flex flex-col items-center rounded-[28px] bg-[radial-gradient(ellipse_at_center,rgba(1,20,18,0.9)_0%,rgba(1,20,18,0.6)_55%,transparent_80%)] px-7 py-5 text-center">
        <BrandLogo
          variant="menthe"
          size="lg"
          showWordmark
          showTagline={false}
        />

        <p className="mt-3 max-w-md text-sm font-medium tracking-wide text-[#d6e7e1]/90">
          L&apos;école des quêtes · Explorer, décider et transformer le réel
        </p>

        {/* Minimalist progress bar */}
        <div className="mt-6 h-[2px] w-52 overflow-hidden rounded-full bg-[#ecf7f1]/12">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#7791c6] via-[#78e4e0] to-[#b0edc4] transition-all duration-500 ease-out"
            style={{ width: `${clampedProgress}%` }}
          />
        </div>

        {/* Calm mono status */}
        <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#9eb8b2]">
          {statusText}
        </p>
      </div>
    </div>
  );
}
