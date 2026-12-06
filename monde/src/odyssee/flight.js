// Cinematic flight: from where the player stands, up over the roofs, across Lille, down to a quest.
// Deterministic (driven only by dt), so the same flight can be rendered frame by frame for the 4K video.
import * as THREE from "three/webgpu";

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export function createFlight() {
  let f = null;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();

  return {
    get active() {
      return !!f;
    },
    /** from/to: {x,z}. duration in seconds (default scales with distance). */
    start(from, to, { duration, onArrive } = {}) {
      const dist = Math.hypot(to.x - from.x, to.z - from.z);
      f = { from, to, t: 0, dur: duration ?? THREE.MathUtils.clamp(dist / 55, 6, 16), alt: THREE.MathUtils.clamp(dist * 0.12, 70, 160), onArrive };
    },
    stop() {
      f = null;
    },
    /** Moves the camera; returns the ground point under the flight (so the city streams there), or null. */
    update(dt, camera) {
      if (!f) return null;
      f.t = Math.min(f.dur, f.t + dt);
      const u = ease(f.t / f.dur);
      const gx = THREE.MathUtils.lerp(f.from.x, f.to.x, u);
      const gz = THREE.MathUtils.lerp(f.from.z, f.to.z, u);
      // Rise, cruise, then come down behind the quest, looking slightly ahead along the path.
      const h = 6 + f.alt * Math.sin(Math.PI * Math.min(1, u * 1.08)) + (1 - u) * 4;
      const dirX = f.to.x - f.from.x;
      const dirZ = f.to.z - f.from.z;
      const len = Math.hypot(dirX, dirZ) || 1;
      const back = THREE.MathUtils.lerp(30, 22, u);
      pos.set(gx - (dirX / len) * back, h, gz - (dirZ / len) * back);
      const ahead = THREE.MathUtils.lerp(80, 0, u);
      look.set(gx + (dirX / len) * ahead, THREE.MathUtils.lerp(0, 4, u), gz + (dirZ / len) * ahead);
      camera.position.copy(pos);
      camera.lookAt(look);
      const ground = { x: gx, z: gz };
      if (f.t >= f.dur) {
        const done = f.onArrive;
        const to = f.to;
        f = null;
        done?.(to);
      }
      return ground;
    },
  };
}
