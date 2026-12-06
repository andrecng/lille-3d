import * as THREE from "three/webgpu";

const CAR_COLORS = [0x2563eb, 0xdc2626, 0xe2e8f0, 0x1e293b, 0x059669, 0xd97706, 0x7c3aed, 0x475569];

function createTrafficCarMesh(colorHex) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15, metalness: 0.8 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.58, 3.9), bodyMat);
  body.position.y = 0.52;
  body.castShadow = true;
  g.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 1.9), glassMat);
  cabin.position.set(0, 1.02, -0.15);
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.55), bodyMat);
  roof.position.set(0, 1.28, -0.18);
  g.add(roof);

  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.06), hlMat);
  hl.position.set(0, 0.56, 1.96);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.06), tlMat);
  tl.position.set(0, 0.58, -1.96);
  g.add(hl, tl);

  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.86, 1.18], [0.86, 1.18], [-0.86, -1.18], [0.86, -1.18]]) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }
  return g;
}

export class TrafficManager {
  constructor(scene, maxCars = 4) {
    this.scene = scene;
    this.maxCars = maxCars;
    this.agents = [];
    for (let i = 0; i < maxCars; i++) {
      const mesh = createTrafficCarMesh(CAR_COLORS[i % CAR_COLORS.length]);
      mesh.visible = false;
      scene.add(mesh);
      this.agents.push({
        mesh,
        path: null,
        segIndex: 0,
        t: 0,
        speed: 5.5 + (i % 3) * 1.1,
        dir: i % 2 === 0 ? 1 : -1,
        x: 0,
        z: 0,
      });
    }
  }

  pickRandomPath(loadedChunks, playerX, playerZ) {
    const candidates = [];
    for (const chunk of loadedChunks.values()) {
      if (!chunk.trafficPaths) continue;
      for (const path of chunk.trafficPaths) {
        if (path.length < 2) continue;
        if (this.agents.some((a) => a.path === path)) continue;
        const p0 = path[0];
        const d = Math.hypot(p0.x - playerX, p0.z - playerZ);
        if (d > 65 && d < 320) candidates.push(path);
      }
    }
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  update(dt, loadedChunks, playerX, playerZ) {
    for (const a of this.agents) {
      if (!a.path || Math.hypot(a.x - playerX, a.z - playerZ) > 320) {
        const nextPath = this.pickRandomPath(loadedChunks, playerX, playerZ);
        if (!nextPath) {
          a.mesh.visible = false;
          continue;
        }
        a.path = nextPath;
        a.segIndex = a.dir > 0 ? 0 : nextPath.length - 2;
        a.t = Math.random();
        a.mesh.visible = true;
      }

      const pA = a.path[a.segIndex];
      const pB = a.path[a.segIndex + 1];
      if (!pA || !pB) {
        a.path = null;
        continue;
      }

      const dx = pB.x - pA.x;
      const dz = pB.z - pA.z;
      const segLen = Math.hypot(dx, dz) || 1;

      a.t += ((a.speed * dt) / segLen) * a.dir;
      if (a.t > 1) {
        a.segIndex++;
        a.t = 0;
        if (a.segIndex >= a.path.length - 1) {
          a.dir = -1;
          a.segIndex = a.path.length - 2;
          a.t = 1;
        }
      } else if (a.t < 0) {
        a.segIndex--;
        a.t = 1;
        if (a.segIndex < 0) {
          a.dir = 1;
          a.segIndex = 0;
          a.t = 0;
        }
      }

      const curA = a.path[a.segIndex];
      const curB = a.path[a.segIndex + 1];
      if (!curA || !curB) {
        a.path = null;
        continue;
      }

      const sdx = curB.x - curA.x;
      const sdz = curB.z - curA.z;
      const slen = Math.hypot(sdx, sdz) || 1;
      // Offset slightly to the right-hand lane
      const laneOff = 1.45 * a.dir;
      const nx = -sdz / slen;
      const nz = sdx / slen;

      a.x = curA.x + sdx * a.t + nx * laneOff;
      a.z = curA.z + sdz * a.t + nz * laneOff;

      a.mesh.position.set(a.x, 0.14, a.z);
      a.mesh.rotation.y = Math.atan2(sdx * a.dir, sdz * a.dir);
    }
  }
}
