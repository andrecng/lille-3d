// Frame pacing uses raw animation timestamps, independently of the capped game delta.
export function createPerfMonitor(state) {
  const panel = document.createElement("output");
  panel.id = "perf-monitor";
  panel.setAttribute("aria-label", "Performances du rendu");
  document.body.append(panel);

  const intervals = new Float32Array(240);
  let previous;
  let lastReport = 0;
  let count = 0;
  let cursor = 0;
  return (time, renderer) => {
    if (previous !== undefined) {
      intervals[cursor] = time - previous;
      cursor = (cursor + 1) % intervals.length;
      count = Math.min(count + 1, intervals.length);
    }
    previous = time;
    if (!count || time - lastReport < 1000) return;
    lastReport = time;
    const sorted = intervals.slice(0, count).sort();
    const frameMs = sorted.reduce((sum, dt) => sum + dt, 0) / count;
    const p99Ms = sorted[Math.ceil(count * 0.99) - 1];
    const slowFrames = sorted.filter((dt) => dt > 1000 / 30).length;
    const dpr = renderer.getPixelRatio();
    const backend = renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL2";
    state.perf = { fps: 1000 / frameMs, frameMs, p99Ms, maxMs: sorted[count - 1], slowFrames, samples: count, dpr, backend };
    panel.value = `${backend} · ${state.perf.fps.toFixed(1)} FPS · P99 ${p99Ms.toFixed(1)} ms · >33 ms ${slowFrames}/${count} · DPR ${dpr.toFixed(2)}`;
  };
}
