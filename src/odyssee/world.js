// What the quest changes in the city: the agents at work on site, then the consequence of the Council's vote.
// Placeholder geometry (boxes, cylinders) on purpose — it will be replaced by the art from the mockups,
// but the hooks (where, when, what) stay.
import * as THREE from "three/webgpu";

const AGENT_COLORS = { ingenieure: "#f2b84b", chercheur: "#5ec8f2", designer: "#e48ad6", juriste: "#b39af0" };

function glowMat(hex, k = 3) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), fog: false });
}

export function createQuestWorld({ scene }) {
  const group = new THREE.Group();
  group.name = "odyssee-quest-world";
  scene.add(group);

  // --- Agents: 4 small lights that orbit the site and gather on the working one ---
  const agents = {};
  const orbGeo = new THREE.SphereGeometry(0.45, 16, 12);
  const haloGeo = new THREE.SphereGeometry(0.9, 16, 12);
  for (const [id, hex] of Object.entries(AGENT_COLORS)) {
    const root = new THREE.Group();
    const orb = new THREE.Mesh(orbGeo, glowMat(hex, 5));
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.5), transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    root.add(orb, halo);
    root.visible = false;
    group.add(root);
    agents[id] = { root, angle: Math.random() * 6.28, busy: false };
  }

  let site = null; // { x, z }
  let t = 0;
  const built = []; // consequence meshes

  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 });
  const water = new THREE.MeshStandardMaterial({ color: 0x4fb3c8, roughness: 0.08, metalness: 0.1 });
  const reed = new THREE.MeshStandardMaterial({ color: 0x6f8f3a, roughness: 0.9 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.7 });

  function add(mesh, x, y, z) {
    mesh.position.set(site.x + x, y, site.z + z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.scale.setScalar(0.001); // grows in
    mesh.userData.grow = 0;
    group.add(mesh);
    built.push(mesh);
  }

  function pontoon(x, z, len = 14) {
    add(new THREE.Mesh(new THREE.BoxGeometry(len, 0.35, 5), wood), x, 0.2, z);
    add(new THREE.Mesh(new THREE.BoxGeometry(len - 2, 0.12, 3), water), x, 0.42, z);
  }

  return {
    setSite(pos) {
      site = pos;
    },
    showAgents(on) {
      for (const a of Object.values(agents)) a.root.visible = on && !!site;
    },
    setWorking(agentId) {
      for (const [id, a] of Object.entries(agents)) a.busy = id === agentId;
    },
    /** Builds the visible result of the chosen option. */
    applyConsequence(optionId) {
      if (!site) return;
      for (const m of built) group.remove(m);
      built.length = 0;
      if (optionId === "A") {
        pontoon(-22, 6);
        pontoon(0, 8);
        pontoon(22, 6);
      } else if (optionId === "B") {
        for (let i = 0; i < 26; i++) {
          const h = 1.4 + Math.random() * 1.2;
          add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, h, 5), reed), -30 + i * 2.4, h / 2, 5 + Math.sin(i) * 1.5);
        }
      } else {
        add(new THREE.Mesh(new THREE.BoxGeometry(34, 1.2, 14), stone), 0, 0.6, 10);
        add(new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 10), water), 0, 1.25, 10);
      }
    },
    reset() {
      for (const m of built) group.remove(m);
      built.length = 0;
      this.showAgents(false);
    },
    update(dt) {
      t += dt;
      if (site) {
        let i = 0;
        for (const a of Object.values(agents)) {
          if (!a.root.visible) continue;
          a.angle += dt * (a.busy ? 1.6 : 0.5);
          const r = a.busy ? 3 : 9 + i * 1.5;
          a.root.position.set(site.x + Math.cos(a.angle) * r, (a.busy ? 2.2 : 3.2) + Math.sin(t * 2 + i) * 0.35, site.z + Math.sin(a.angle) * r);
          i++;
        }
      }
      for (const m of built) {
        if (m.userData.grow < 1) {
          m.userData.grow = Math.min(1, m.userData.grow + dt * 0.8);
          const k = 1 - Math.pow(1 - m.userData.grow, 3);
          m.scale.setScalar(Math.max(0.001, k));
        }
      }
    },
  };
}
