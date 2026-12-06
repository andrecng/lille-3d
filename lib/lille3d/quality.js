// Quality tiers and dynamic resolution.
//
// The tier is picked once at load (phones and tablets get "low", ?quality=low|medium|high overrides), then the
// render resolution follows the frame time: it drops a step when frames run long and climbs back when there is
// headroom, so the game stays fluid instead of the picture staying sharp.

const isTouch =
  typeof window !== "undefined" &&
  typeof navigator !== "undefined" &&
  ((typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

const TIERS = {
  low: {
    name: "low",
    maxDpr: 1.0,
    minScale: 0.55,
    shadowMap: 1024,
    shadowSplits: [14, 48],
    shadowMargin: 120,
    ao: false,
    bloom: false,
    interiors: false,
    far: 1200,
    buildBudgetMs: 4,
  },
  medium: {
    name: "medium",
    maxDpr: 1.25,
    minScale: 0.65,
    shadowMap: 1024,
    shadowSplits: [15, 52, 165],
    shadowMargin: 160,
    ao: true,
    bloom: true,
    interiors: true,
    far: 1600,
    buildBudgetMs: 6,
  },
  high: {
    name: "high",
    maxDpr: 1.5,
    minScale: 0.7,
    shadowMap: 1536,
    shadowSplits: [16, 56, 185],
    shadowMargin: 190,
    ao: true,
    bloom: true,
    interiors: true,
    far: 2200,
    buildBudgetMs: 8,
  },
};

export function pickQuality() {
  const asked =
    typeof location !== "undefined"
      ? new URLSearchParams(location.search).get("quality")
      : null;
  if (asked && TIERS[asked]) return { ...TIERS[asked], isTouch };
  if (isTouch) return { ...TIERS.low, isTouch };
  const cores =
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  return { ...(cores <= 4 ? TIERS.medium : TIERS.high), isTouch };
}

/**
 * Keeps the frame time near the target by scaling the pixel ratio between minScale and 1.
 * Call tick(dt) every frame; it calls apply(pixelRatio) at most once a second.
 */
export function createDynamicResolution({ quality, apply, targetFps = 58 }) {
  const base = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
  let scale = 1;
  let acc = 0;
  let frames = 0;
  let cooldown = 2; // let shaders compile before judging
  let calm = 0;
  const target = 1 / targetFps;

  function current() {
    return Math.max(0.5, base * scale);
  }
  apply(current());

  return {
    get scale() { return scale; },
    get pixelRatio() { return current(); },
    reset() { apply(current()); },
    tick(dt) {
      cooldown -= dt;
      acc += dt;
      frames++;
      if (acc < 1) return;
      const avg = acc / frames;
      acc = 0;
      frames = 0;
      if (cooldown > 0) return;
      if (avg > target * 1.1 && scale > quality.minScale) {
        scale = Math.max(quality.minScale, scale - 0.15);
        calm = 0;
        apply(current());
        cooldown = 1.0;
      } else if (avg < target * 0.88) {
        calm++;
        if (calm >= 2 && scale < 1) {
          scale = Math.min(1, scale + 0.08);
          calm = 0;
          apply(current());
          cooldown = 1.0;
        }
      } else {
        calm = 0;
      }
    },
  };
}
