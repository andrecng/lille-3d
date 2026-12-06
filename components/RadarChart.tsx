"use client";

import React from "react";
import { motion } from "framer-motion";

interface RadarChartProps {
  values: {
    questionner: number;
    decider: number;
    argumenter: number;
    cooperer: number;
    perseverer: number;
  };
  compact?: boolean;
}

const AXES = [
  { key: "questionner" as const, label: "Questionner" },
  { key: "decider" as const, label: "Décider" },
  { key: "argumenter" as const, label: "Argumenter" },
  { key: "cooperer" as const, label: "Coopérer" },
  { key: "perseverer" as const, label: "Persévérer" },
];

export function RadarChart({ values, compact = false }: RadarChartProps) {
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 112;
  const rings = [0.25, 0.5, 0.75, 1];

  const pointAt = (index: number, ratio: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / AXES.length;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const dataPoints = AXES.map((axis, idx) =>
    pointAt(idx, Math.max(0.1, Math.min(1, values[axis.key] / 100)))
  );
  const polygonPoints = dataPoints.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className={`w-full overflow-visible ${compact ? "max-w-[235px]" : "max-w-[340px]"}`}
        role="img"
        aria-label="Radar des 5 compétences humaines"
      >
        {/* Concentric pentagons */}
        {rings.map((ratio) => {
          const pts = AXES.map((_, idx) => {
            const p = pointAt(idx, ratio);
            return `${p.x},${p.y}`;
          }).join(" ");
          return (
            <polygon
              key={ratio}
              points={pts}
              fill="none"
              stroke="rgba(119, 145, 198, 0.25)"
              strokeWidth={1}
            />
          );
        })}

        {/* Axis spokes */}
        {AXES.map((axis, idx) => {
          const end = pointAt(idx, 1);
          const labelPos = pointAt(idx, 1.24);
          return (
            <g key={axis.key}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="rgba(176, 237, 196, 0.25)"
                strokeWidth={1}
              />
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#ecf7f1"
                className="text-[12px] font-semibold tracking-wide"
              >
                {axis.label}
              </text>
            </g>
          );
        })}

        {/* Animated data polygon */}
        <motion.polygon
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
          points={polygonPoints}
          fill="rgba(176, 237, 196, 0.22)"
          stroke="#b0edc4"
          strokeWidth={2.5}
        />

        {/* Data vertex dots */}
        {dataPoints.map((p, idx) => (
          <circle
            key={AXES[idx].key}
            cx={p.x}
            cy={p.y}
            r={5}
            fill="#b0edc4"
            stroke="#011412"
            strokeWidth={2}
          />
        ))}
      </svg>
    </div>
  );
}
