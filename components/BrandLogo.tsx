import React from "react";

interface BrandLogoProps {
  variant?: "menthe" | "encre";
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
}

const SIZE_PX: Record<NonNullable<BrandLogoProps["size"]>, number> = {
  sm: 24,
  md: 32,
  lg: 40,
};

const WORDMARK_CLASS: Record<NonNullable<BrandLogoProps["size"]>, string> = {
  sm: "text-[20px] leading-none",
  md: "text-[26px] leading-none",
  lg: "text-[34px] leading-none",
};

/** Official Figma V4 Odyssée "Le commun" mark & horizontal signature. */
export function BrandLogo({
  variant = "menthe",
  size = "md",
  showWordmark = true,
  showTagline = false,
  className = "",
}: BrandLogoProps) {
  const px = SIZE_PX[size];
  const src =
    variant === "encre"
      ? "/brand/logo-le-commun-encre.svg"
      : "/brand/logo-le-commun-menthe.svg";
  const textColor =
    variant === "encre" ? "text-[#011412]" : "text-[#ecf7f1]";
  const taglineColor =
    variant === "encre" ? "text-[#46625e]" : "text-[#b0edc4]/75";

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Odyssée — Le commun"
        width={px}
        height={px}
        className="shrink-0 block"
      />
      {(showWordmark || showTagline) && (
        <span className="flex flex-col">
          {showWordmark && (
            <span
              className={`font-display font-semibold tracking-[-0.04em] ${WORDMARK_CLASS[size]} ${textColor}`}
            >
              odyssée
            </span>
          )}
          {showTagline && (
            <span
              className={`mt-1 font-mono text-[9.5px] uppercase tracking-[0.2em] ${taglineColor}`}
            >
              L&apos;ÉCOLE DES QUÊTES
            </span>
          )}
        </span>
      )}
    </span>
  );
}
