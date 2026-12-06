// ?perf=1 — on-screen frame stats for tuning on the demo machine: FPS, frame time p50/p95/p99,
// long frames (> 33 ms, the ones you feel as a hitch), draw calls, triangles, chunks, pixel ratio.
// Always records into window.__perf so tools/bench.mjs can read it, even without the overlay.
export function createPerfMonitor({ renderer, enabled }) {
  const N = 600;
  const times = new Float32Array(N);
  let i = 0;
  let filled = 0;
  let last = 0;
  let hitches = 0;
  let el = null;
  let uiTimer = 0;
  const stats = (window.__perf = { fps: 0, p50: 0, p95: 0, p99: 0, hitches: 0, drawCalls: 0, triangles: 0, chunks: 0, pr: 1, samples: 0 });

  if (enabled) {
    document.body.classList.add("perf");
    el = document.createElement("pre");
    el.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:99;margin:0;padding:10px 12px;border-radius:10px;background:rgba(0,0,0,.72);color:#9fe0a9;font:12px/1.45 ui-monospace,monospace;pointer-events:none";
    document.body.appendChild(el);
  }

  function pct(sorted, p) {
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] || 0;
  }

  return {
    reset() {
      i = filled = hitches = 0;
    },
    frame(now, chunks) {
      if (last) {
        const ms = now - last;
        times[i] = ms;
        i = (i + 1) % N;
        filled = Math.min(N, filled + 1);
        if (ms > 33.4) hitches++;
      }
      last = now;
      uiTimer++;
      if (uiTimer < 30) return;
      uiTimer = 0;
      const sorted = Array.from(times.subarray(0, filled)).sort((a, b) => a - b);
      const info = renderer.info?.render || {};
      Object.assign(stats, {
        p50: pct(sorted, 0.5),
        p95: pct(sorted, 0.95),
        p99: pct(sorted, 0.99),
        fps: sorted.length ? 1000 / pct(sorted, 0.5) : 0,
        hitches,
        drawCalls: info.drawCalls ?? info.calls ?? 0,
        triangles: info.triangles ?? 0,
        chunks,
        pr: renderer.getPixelRatio(),
        samples: filled,
      });
      if (el) {
        el.textContent =
          `FPS ${stats.fps.toFixed(0)}   frame p50 ${stats.p50.toFixed(1)} ms · p95 ${stats.p95.toFixed(1)} · p99 ${stats.p99.toFixed(1)}\n` +
          `à-coups (>33 ms) ${hitches}   draw calls ${stats.drawCalls}   triangles ${(stats.triangles / 1e6).toFixed(2)} M\n` +
          `zones ${chunks}   pixel ratio ${stats.pr.toFixed(2)}   ${navigator.gpu ? "WebGPU" : "WebGL2"}`;
      }
    },
  };
}
