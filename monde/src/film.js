// ?render=1&film=1 — rend les plans du film DANS le navigateur, avec la carte graphique de la machine,
// et encode directement en MP4 (WebCodecs, H.264 matériel). Chaque plan est téléchargé quand il est fini.
// Options : &only=04-deule-agents,05-deule-consequence  &w=3840&h=2160  &fps=30  &mbps=80
import SHOTS from "../tools/film-shots.json";
import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { latLonToXZ } from "./coords.js";

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cameraPath(shot, frames, center) {
  const out = [];
  for (let f = 0; f < frames; f++) {
    const e = ease(f / Math.max(1, frames - 1));
    if (shot.orbit) {
      const c = center || { x: 0, z: 0 };
      const a = ((shot.orbit.fromDeg + (shot.orbit.toDeg - shot.orbit.fromDeg) * e) * Math.PI) / 180;
      out.push({ eye: [c.x + Math.cos(a) * shot.orbit.radius, shot.orbit.height, c.z + Math.sin(a) * shot.orbit.radius], look: [c.x, 2, c.z], fov: shot.orbit.fov });
    } else {
      const L = (k, i) => shot.from[k][i] + (shot.to[k][i] - shot.from[k][i]) * e;
      const ep = latLonToXZ(L("eye", 0), L("eye", 1));
      const lp = latLonToXZ(L("look", 0), L("look", 1));
      out.push({ eye: [ep.x, L("eye", 2), ep.z], look: [lp.x, L("look", 2), lp.z], fov: shot.from.fov + (shot.to.fov - shot.from.fov) * e });
    }
  }
  return out;
}

export async function runFilm(params) {
  const L = window.__lille;
  const W = Number(params.get("w") || 3840);
  const H = Number(params.get("h") || 2160);
  const FPS = Number(params.get("fps") || 30);
  const MBPS = Number(params.get("mbps") || 80);
  const only = (params.get("only") || "").split(",").filter(Boolean);
  const status = (window.__film = { state: "start", shot: null, frame: 0, frames: 0, done: [], error: null });
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:12px;top:12px;z-index:999;padding:10px 14px;border-radius:10px;background:rgba(0,0,0,.75);color:#e8c478;font:13px ui-monospace,monospace";
  document.body.appendChild(box);
  const show = (t) => (box.textContent = t);

  const codecs = ["avc1.640034", "avc1.640033", "avc1.64002A"];
  let config = null;
  for (const codec of codecs) {
    const c = { codec, width: W, height: H, bitrate: MBPS * 1e6, framerate: FPS, hardwareAcceleration: "prefer-hardware" };
    if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break; }
  }
  if (!config) { status.error = "H.264 non supporté à cette taille"; show(status.error); return; }

  L.setSize(W, H);
  const canvas = document.getElementById("app-canvas");
  canvas.style.width = "100vw";
  canvas.style.height = "auto";

  async function settle(maxMs) {
    let last = -1, gain = Date.now();
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      L.step(0);
      if (!L.pending) return;
      if (L.chunks !== last) { last = L.chunks; gain = Date.now(); } else if (Date.now() - gain > 8000) return;
      await sleep(120);
    }
  }

  for (const shot of SHOTS.shots) {
    if (only.length && !only.includes(shot.id)) continue;
    const frames = Math.round(shot.seconds * FPS);
    Object.assign(status, { state: "chargement", shot: shot.id, frame: 0, frames });
    show(`${shot.id} · chargement de la ville…`);
    L.setTime(shot.time);
    L.ody.setBeacons(!!shot.beacons);
    const go = (c) => { L.cam = c; L.teleport(c.look[0], c.look[2]); };
    let center = null;
    if (shot.stage) {
      // The quest beacon snaps onto the river bank once its zone has loaded: go there, let it snap, then stage.
      const first = L.ody.stage(shot.stage.quest, shot.stage);
      go({ eye: [first.x, 60, first.z + 60], look: [first.x, 0, first.z], fov: 45 });
      for (let i = 0; i < 90; i++) L.step(1 / 30);
      await settle(60000);
      for (let i = 0; i < 60; i++) { L.step(1 / 30); await sleep(20); }
      center = L.ody.stage(shot.stage.quest, shot.stage);
    }
    const path = cameraPath(shot, frames, center);
    go(path[0]);
    for (let i = 0; i < 20; i++) L.step(1 / FPS);
    await settle(120000);

    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width: W, height: H, frameRate: FPS }, fastStart: "in-memory" });
    const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (status.error = String(e)) });
    encoder.configure(config);
    const t0 = performance.now();
    status.state = "rendu";
    for (let f = 0; f < frames; f++) {
      go(path[f]);
      L.step(1 / FPS);
      await settle(20000);
      L.step(0);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((f * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(frame, { keyFrame: f % FPS === 0 });
      frame.close();
      while (encoder.encodeQueueSize > 3) await sleep(5);
      status.frame = f + 1;
      if (f % 5 === 0) {
        const per = (performance.now() - t0) / 1000 / (f + 1);
        show(`${shot.id} · ${f + 1}/${frames} · ${per.toFixed(2)} s/image · reste ~${Math.ceil(((frames - f) * per) / 60)} min`);
        await sleep(0);
      }
    }
    await encoder.flush();
    muxer.finalize();
    const blob = new Blob([muxer.target.buffer], { type: "video/mp4" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `odyssee-${shot.id}-${W}x${H}.mp4`;
    document.body.appendChild(a);
    a.click();
    status.done.push({ id: shot.id, mb: +(blob.size / 1e6).toFixed(1), secPerFrame: +((performance.now() - t0) / 1000 / frames).toFixed(2) });
  }
  status.state = "terminé";
  show(`Terminé : ${status.done.map((d) => d.id).join(", ")}`);
}
