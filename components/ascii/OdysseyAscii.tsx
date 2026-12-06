"use client";

import { useEffect, useRef } from "react";
import { createAsciiRenderer } from "./ascii-renderer";
import {
  asciiModes,
  type AsciiMode,
  type AsciiPalette,
} from "./ascii-shaders";
import styles from "./ascii.module.css";

interface OdysseyAsciiProps {
  mode: AsciiMode;
  palette?: AsciiPalette;
  cellSize?: [number, number];
  speed?: number;
  crt?: boolean;
  className?: string;
}

/**
 * Live WebGL2 ASCII / Bayer-dither field ported from epopee-social.
 * Capped at 30fps, pauses offscreen, and respects prefers-reduced-motion.
 */
export function OdysseyAscii({
  mode,
  palette = "aurora",
  cellSize,
  speed = 0.65,
  crt = false,
  className = "",
}: OdysseyAsciiProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cellX = cellSize?.[0] ?? 9;
  const cellY = cellSize?.[1] ?? 13;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !("IntersectionObserver" in window) ||
      !("ResizeObserver" in window)
    ) {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let failed = false;
    let frame = 0;
    let previous = 0;
    let time = asciiModes[mode].time;
    let renderer: ReturnType<typeof createAsciiRenderer> | undefined;

    function pause() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
    }

    function dropRenderer() {
      pause();
      renderer?.dispose();
      renderer = undefined;
      canvas?.removeAttribute("data-rendering");
    }

    function draw(now: number) {
      frame = 0;
      if (!canvas || !renderer) return;
      if (!previous || now - previous >= 1000 / 30) {
        if (previous) time += Math.min((now - previous) / 1000, 0.05) * speed;
        previous = now;
        const { clientWidth, clientHeight } = canvas;
        if (clientWidth && clientHeight) {
          const dpr = Math.min(
            window.devicePixelRatio || 1,
            1.5,
            720 / Math.max(clientWidth, clientHeight)
          );
          const width = Math.max(1, Math.round(clientWidth * dpr));
          const height = Math.max(1, Math.round(clientHeight * dpr));
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          renderer.draw(width, height, dpr, time);
          canvas.setAttribute("data-rendering", "");
        }
      }
      frame = requestAnimationFrame(draw);
    }

    function sync() {
      if (!canvas) return;
      if (reducedMotion.matches) {
        dropRenderer();
        return;
      }
      if (
        !visible ||
        document.hidden ||
        !canvas.clientWidth ||
        !canvas.clientHeight
      ) {
        pause();
        return;
      }
      if (failed || frame) return;
      if (!renderer) {
        try {
          const gl = canvas.getContext("webgl2", {
            alpha: false,
            antialias: false,
            powerPreference: "low-power",
          });
          if (!gl) {
            failed = true;
            return;
          }
          renderer = createAsciiRenderer(gl, mode, {
            palette,
            cellSize: [cellX, cellY],
            crt,
          });
        } catch {
          failed = true;
          return;
        }
      }
      frame = requestAnimationFrame(draw);
    }

    function onContextLost(event: Event) {
      event.preventDefault();
      dropRenderer();
      failed = true;
    }

    function onContextRestored() {
      failed = false;
      sync();
    }

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const resize = new ResizeObserver(sync);
    intersection.observe(canvas);
    resize.observe(canvas);
    reducedMotion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    return () => {
      intersection.disconnect();
      resize.disconnect();
      reducedMotion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      dropRenderer();
    };
  }, [mode, palette, cellX, cellY, speed, crt]);

  return (
    <span
      aria-hidden="true"
      className={`${styles.ascii} ${className}`}
      data-ascii={mode}
      data-palette={palette}
    >
      <canvas ref={canvasRef} />
    </span>
  );
}
