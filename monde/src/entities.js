import * as THREE from "three/webgpu";

export const CHARACTER_PRESETS = {
  maelle: {
    gender: "female",
    hairStyle: "long",
    hairColor: 0x2b1d16,
    skinColor: 0xebc29e,
    jacketColor: 0x16323a,
    shirtColor: 0x78c6a3,
    pantsColor: 0x232f3e,
    shoeColor: 0xf4f6f8,
    backpack: true,
    height: 1.0,
  },
  samira: {
    gender: "female",
    hairStyle: "ponytail",
    hairColor: 0x181312,
    skinColor: 0xc9966e,
    jacketColor: 0x6b2c3e,
    shirtColor: 0xf4e8d8,
    pantsColor: 0x1f2937,
    shoeColor: 0xf1f5f9,
    backpack: true,
    height: 0.99,
  },
  leo: {
    gender: "male",
    hairStyle: "short",
    hairColor: 0x3d2a1c,
    skinColor: 0xe9bfa0,
    jacketColor: 0x253850,
    shirtColor: 0xea7a3a,
    pantsColor: 0x2c3542,
    shoeColor: 0xeef2f6,
    backpack: true,
    height: 1.04,
  },
  noah: {
    gender: "male",
    hairStyle: "curly",
    hairColor: 0x1c1614,
    skinColor: 0xa4714d,
    jacketColor: 0x2d4a3e,
    shirtColor: 0xe5e0d5,
    pantsColor: 0x222a35,
    shoeColor: 0xf3f4f6,
    backpack: true,
    height: 1.05,
  },
};

export function createCharacterMesh(opts = {}) {
  const cfg = {
    ...CHARACTER_PRESETS.maelle,
    ...opts,
  };
  const isFemale = cfg.gender === "female";

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const jacketMat = new THREE.MeshStandardMaterial({ color: cfg.jacketColor, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cfg.pantsColor, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skinColor, roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: cfg.shoeColor, roughness: 0.58 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.35 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x24343c, roughness: 0.8 });

  // Pelvis / Hips (contoured, natural silhouette)
  const hipW = isFemale ? 0.165 : 0.155;
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(hipW, 14, 12), pantsMat);
  pelvis.scale.set(1.12, 0.78, 0.76);
  pelvis.position.y = 0.88;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Upper body group (allows subtle torso twist & breathing)
  const upperBody = new THREE.Group();
  upperBody.position.y = 0.92;
  body.add(upperBody);

  // Tapered human torso (waist -> chest -> shoulders)
  const shoulderR = isFemale ? 0.155 : 0.178;
  const waistR = isFemale ? 0.122 : 0.145;
  const torsoGeo = new THREE.CylinderGeometry(shoulderR, waistR, 0.44, 16);
  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.scale.set(1.18, 1, 0.72);
  torso.position.y = 0.24;
  torso.castShadow = true;
  upperBody.add(torso);

  // Rounded shoulders cap
  const shoulderCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, isFemale ? 0.22 : 0.27, 6, 12), jacketMat);
  shoulderCap.rotation.z = Math.PI / 2;
  shoulderCap.scale.set(1, 0.85, 0.92);
  shoulderCap.position.y = 0.43;
  shoulderCap.castShadow = true;
  upperBody.add(shoulderCap);

  // Open-jacket inner top (clean curved front panel, not a protruding box)
  const innerTop = new THREE.Mesh(
    new THREE.CylinderGeometry(shoulderR * 0.56, waistR * 0.58, 0.41, 12, 1, false, -0.7, 1.4),
    shirtMat
  );
  innerTop.scale.set(1.1, 1, 0.78);
  innerTop.position.set(0, 0.24, 0.015);
  upperBody.add(innerTop);

  // Collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.022, 8, 16), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.47;
  upperBody.add(collar);

  // Optional slim modern backpack
  if (cfg.backpack) {
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.16, 6, 10), bagMat);
    pack.scale.set(1.25, 1.0, 0.62);
    pack.position.set(0, 0.26, -0.145);
    pack.castShadow = true;
    upperBody.add(pack);
  }

  // Neck + Head group
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.1, 12), skinMat);
  neck.position.y = 0.51;
  upperBody.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.65;
  upperBody.add(headGroup);

  // Sculpted oval human head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 16), skinMat);
  head.scale.set(0.92, 1.12, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Subtle ears
  const earGeo = new THREE.SphereGeometry(0.022, 8, 8);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(side * 0.105, -0.005, -0.005);
    headGroup.add(ear);
  }

  // Subtle nose & eyes (forward is +Z)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.036, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.005, 0.116);
  headGroup.add(nose);

  const eyeGeo = new THREE.SphereGeometry(0.012, 8, 8);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.038, 0.016, 0.105);
    headGroup.add(eye);
  }

  // Hair pivot (for subtle long-hair motion while walking)
  const hairBackPivot = new THREE.Group();
  hairBackPivot.position.set(0, 0.02, -0.06);
  headGroup.add(hairBackPivot);

  // Hair crown
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.126, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  crown.scale.set(0.96, 1.1, 1.02);
  crown.position.set(0, 0.018, -0.012);
  crown.castShadow = true;
  headGroup.add(crown);

  if (cfg.hairStyle === "long") {
    // Flowing long hair down the back + framing side locks
    const backFlow = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.24, 6, 12), hairMat);
    backFlow.scale.set(1.18, 1.0, 0.56);
    backFlow.position.set(0, -0.17, -0.035);
    backFlow.castShadow = true;
    hairBackPivot.add(backFlow);

    const lowerTips = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 6, 10), hairMat);
    lowerTips.scale.set(1.25, 1.0, 0.45);
    lowerTips.position.set(0, -0.31, -0.045);
    lowerTips.castShadow = true;
    hairBackPivot.add(lowerTips);

    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.19, 6, 10), hairMat);
      sideLock.scale.set(0.85, 1.0, 0.9);
      sideLock.position.set(side * 0.095, -0.09, 0.01);
      sideLock.rotation.z = side * 0.08;
      sideLock.castShadow = true;
      headGroup.add(sideLock);
    }
  } else if (cfg.hairStyle === "ponytail") {
    // Sleek pulled-back hair + high ponytail cascade
    const bunTie = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.009, 8, 12), shirtMat);
    bunTie.position.set(0, 0.01, -0.068);
    hairBackPivot.add(bunTie);

    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.24, 6, 10), hairMat);
    tail.scale.set(0.95, 1.0, 0.85);
    tail.position.set(0, -0.13, -0.105);
    tail.rotation.x = 0.22;
    tail.castShadow = true;
    hairBackPivot.add(tail);

    for (const side of [-1, 1]) {
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 5, 8), hairMat);
      strand.position.set(side * 0.092, -0.04, 0.02);
      headGroup.add(strand);
    }
  } else if (cfg.hairStyle === "curly") {
    // Textured short curly volume
    const puffs = [
      [0, 0.11, 0.02, 0.07],
      [-0.06, 0.095, 0.01, 0.058],
      [0.06, 0.095, 0.01, 0.058],
      [0, 0.09, -0.05, 0.068],
      [-0.065, 0.06, -0.05, 0.055],
      [0.065, 0.06, -0.05, 0.055],
    ];
    for (const [px, py, pz, r] of puffs) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), hairMat);
      puff.position.set(px, py, pz);
      headGroup.add(puff);
    }
  } else {
    // Clean sculpted short hair with subtle front volume
    const topWave = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), hairMat);
    topWave.scale.set(1.18, 0.58, 1.15);
    topWave.position.set(0, 0.095, 0.02);
    headGroup.add(topWave);
  }

  // Articulated arms (upper arm + elbow + forearm + hand)
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isFemale ? 0.205 : 0.232), 0.42, 0);
    upperBody.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.19, 6, 10), jacketMat);
    upperArm.position.y = -0.12;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.25;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.17, 6, 10), jacketMat);
    forearm.position.y = -0.1;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinMat);
    hand.scale.set(0.85, 1.1, 0.65);
    hand.position.y = -0.22;
    elbow.add(hand);

    // Slight natural resting angle
    shoulder.rotation.z = side * -0.06;
    elbow.rotation.x = -0.14;

    return { shoulder, elbow };
  };

  // Articulated legs (thigh + knee + shin + sculpted sneaker)
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * (isFemale ? 0.092 : 0.098), 0.86, 0);
    body.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.29, 6, 12), pantsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.39;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.3, 6, 12), pantsMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    // Sculpted sneaker (rounded capsule upper + dark sole)
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.11, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.0, 1.0, 0.76);
    shoe.position.set(0, -0.39, 0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.115, 5, 8), soleMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.02, 1.02, 0.32);
    sole.position.set(0, -0.422, 0.045);
    knee.add(sole);

    return { hip, knee };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  root.scale.setScalar(cfg.height);

  let idleClock = Math.random() * Math.PI * 2;

  return {
    root,
    animate(speedRatio, dt, state) {
      idleClock += dt;
      if (speedRatio > 0.05) {
        state.walkPhase += dt * (7.2 + speedRatio * 4.8);
        const s = Math.sin(state.walkPhase);
        const c = Math.cos(state.walkPhase);
        const amp = Math.min(0.76, 0.36 + speedRatio * 0.35);

        leftLeg.hip.rotation.x = s * amp;
        rightLeg.hip.rotation.x = -s * amp;
        leftLeg.knee.rotation.x = Math.max(0, -c) * amp * 0.85;
        rightLeg.knee.rotation.x = Math.max(0, c) * amp * 0.85;

        leftArm.shoulder.rotation.x = -s * amp * 0.72;
        rightArm.shoulder.rotation.x = s * amp * 0.72;
        leftArm.elbow.rotation.x = -0.18 - Math.max(0, s) * 0.32;
        rightArm.elbow.rotation.x = -0.18 - Math.max(0, -s) * 0.32;

        body.position.y = Math.abs(c) * 0.032 * Math.min(1, speedRatio + 0.3);
        upperBody.rotation.y = -s * 0.06;
        hairBackPivot.rotation.x = 0.08 + Math.abs(s) * 0.12;
        hairBackPivot.rotation.z = s * 0.05;
      } else {
        const damp = Math.pow(0.06, dt);
        leftLeg.hip.rotation.x *= damp;
        rightLeg.hip.rotation.x *= damp;
        leftLeg.knee.rotation.x *= damp;
        rightLeg.knee.rotation.x *= damp;
        leftArm.shoulder.rotation.x *= damp;
        rightArm.shoulder.rotation.x *= damp;
        leftArm.elbow.rotation.x = THREE.MathUtils.lerp(leftArm.elbow.rotation.x, -0.12, Math.min(1, dt * 6));
        rightArm.elbow.rotation.x = THREE.MathUtils.lerp(rightArm.elbow.rotation.x, -0.12, Math.min(1, dt * 6));
        body.position.y = Math.sin(idleClock * 1.8) * 0.008;
        upperBody.rotation.y *= damp;
        hairBackPivot.rotation.x = THREE.MathUtils.lerp(hairBackPivot.rotation.x, 0, Math.min(1, dt * 5));
        hairBackPivot.rotation.z = THREE.MathUtils.lerp(hairBackPivot.rotation.z, 0, Math.min(1, dt * 5));
      }
    },
  };
}

const CROWD_STYLES = [
  { gender: "female", hairStyle: "long", hairColor: 0x3b2416, skinColor: 0xebc3a1, jacketColor: 0xa67c52, shirtColor: 0xf6f1e7, pantsColor: 0x1f2937, backpack: false, height: 0.98 },
  { gender: "male", hairStyle: "short", hairColor: 0x221a16, skinColor: 0xe3b893, jacketColor: 0x1e3a5f, shirtColor: 0xe2e8f0, pantsColor: 0x27303f, backpack: true, height: 1.04 },
  { gender: "female", hairStyle: "ponytail", hairColor: 0x191414, skinColor: 0xc28e67, jacketColor: 0x7c2d3b, shirtColor: 0xfaf3e8, pantsColor: 0x1e2530, backpack: false, height: 0.99 },
  { gender: "female", hairStyle: "long", hairColor: 0x8a6434, skinColor: 0xf1ccb0, jacketColor: 0x2e4a44, shirtColor: 0xf2ede4, pantsColor: 0x293548, backpack: true, height: 1.0 },
  { gender: "male", hairStyle: "curly", hairColor: 0x171312, skinColor: 0x996644, jacketColor: 0x3c4a3e, shirtColor: 0xeae4d8, pantsColor: 0x1f2630, backpack: false, height: 1.06 },
  { gender: "female", hairStyle: "long", hairColor: 0x6b2f1c, skinColor: 0xf0c9ad, jacketColor: 0x232f42, shirtColor: 0xe8b89a, pantsColor: 0x334155, backpack: false, height: 0.97 },
  { gender: "male", hairStyle: "short", hairColor: 0x5c4632, skinColor: 0xeac09c, jacketColor: 0x4b5563, shirtColor: 0xf3f4f6, pantsColor: 0x1f2937, backpack: true, height: 1.03 },
  { gender: "female", hairStyle: "ponytail", hairColor: 0x2a1d17, skinColor: 0xd9aa84, jacketColor: 0x3b4d63, shirtColor: 0xf5efe6, pantsColor: 0x1e293b, backpack: true, height: 0.98 },
];

/** Habitants de Lille qui déambulent naturellement sur la Grand'Place et les rues alentour. */
export function createPedestrianCrowd(scene, count = 16) {
  const npcs = [];
  // Points de promenade autour de la Grand'Place (x, z)
  const plazaWaypoints = [
    [-22, 18], [16, 22], [24, -10], [-18, -14],
    [-8, 34], [12, 36], [30, 8], [-28, 4],
    [4, -22], [-14, 28], [20, 12], [-4, 14],
    [14, -18], [-24, -4], [8, 28], [-10, -8],
  ];

  for (let i = 0; i < count; i++) {
    const style = CROWD_STYLES[i % CROWD_STYLES.length];
    const mesh = createCharacterMesh(style);
    const start = plazaWaypoints[i % plazaWaypoints.length];
    const target = plazaWaypoints[(i + 5) % plazaWaypoints.length];
    const npc = {
      mesh,
      x: start[0] + ((i * 7) % 5) - 2,
      z: start[1] + ((i * 11) % 5) - 2,
      tx: target[0],
      tz: target[1],
      yaw: Math.random() * Math.PI * 2,
      speed: 1.25 + (i % 4) * 0.22,
      pause: (i % 3) * 1.1,
      walkPhase: Math.random() * Math.PI * 2,
    };
    mesh.root.position.set(npc.x, 0, npc.z);
    mesh.root.rotation.y = npc.yaw;
    scene.add(mesh.root);
    npcs.push(npc);
  }

  return {
    update(dt, player, loadedChunks, resolveBuildingCollisions) {
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        if (npc.pause > 0) {
          npc.pause -= dt;
          npc.mesh.animate(0, dt, npc);
          continue;
        }
        const dx = npc.tx - npc.x;
        const dz = npc.tz - npc.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.5) {
          const next = plazaWaypoints[Math.floor(Math.random() * plazaWaypoints.length)];
          npc.tx = next[0] + (Math.random() - 0.5) * 6;
          npc.tz = next[1] + (Math.random() - 0.5) * 6;
          npc.pause = 0.8 + Math.random() * 2.4;
          npc.mesh.animate(0, dt, npc);
          continue;
        }

        // Légère esquive du joueur
        const pdx = npc.x - player.x;
        const pdz = npc.z - player.z;
        const pDist = Math.hypot(pdx, pdz);
        let vx = (dx / dist) * npc.speed;
        let vz = (dz / dist) * npc.speed;
        if (pDist < 2.2 && pDist > 0.01) {
          vx += (pdx / pDist) * 1.4;
          vz += (pdz / pDist) * 1.4;
        }

        const nx = npc.x + vx * dt;
        const nz = npc.z + vz * dt;
        const resolved = resolveBuildingCollisions(nx, nz, 0.45, loadedChunks);
        if (resolved.hit) {
          const next = plazaWaypoints[Math.floor(Math.random() * plazaWaypoints.length)];
          npc.tx = next[0];
          npc.tz = next[1];
        } else {
          npc.x = resolved.x;
          npc.z = resolved.z;
        }

        const desiredYaw = Math.atan2(vx, vz);
        let diff = ((desiredYaw - npc.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        npc.yaw += diff * Math.min(1, dt * 6);

        npc.mesh.root.position.set(npc.x, 0, npc.z);
        npc.mesh.root.rotation.y = npc.yaw;
        npc.mesh.animate(0.45, dt, npc);
      }
    },
  };
}

export function createCarMesh() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.2,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.5,
    metalness: 0.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.9,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.22, metalness: 0.88 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfff3c4,
    emissiveIntensity: 1.8,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.5,
  });

  // Main sleek lower body (+Z is forward)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 4.42), bodyMat);
  chassis.position.y = 0.56;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  // Front splitter & rear diffuser
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 0.45), trimMat);
  splitter.position.set(0, 0.28, 2.08);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 0.4), trimMat);
  diffuser.position.set(0, 0.3, -2.08);
  root.add(splitter, diffuser);

  // Sloped hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 1.45), bodyMat);
  hood.position.set(0, 0.86, 1.25);
  hood.rotation.x = 0.08;
  root.add(hood);

  // Aerodynamic cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.5, 1.98), glassMat);
  cabin.position.set(0, 1.08, -0.2);
  cabin.castShadow = true;
  root.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 1.52), bodyMat);
  roof.position.set(0, 1.35, -0.28);
  root.add(roof);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.11, 0.16);
  const mirL = new THREE.Mesh(mirrorGeo, bodyMat);
  mirL.position.set(-0.98, 0.94, 0.45);
  const mirR = new THREE.Mesh(mirrorGeo, bodyMat);
  mirR.position.set(0.98, 0.94, 0.45);
  root.add(mirL, mirR);

  // Rear spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.07, 0.26), trimMat);
  spoiler.position.set(0, 1.02, -2.06);
  root.add(spoiler);

  // LED Headlights & Taillight bar
  const hlGeo = new THREE.BoxGeometry(0.42, 0.13, 0.08);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-0.66, 0.64, 2.22);
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(0.66, 0.64, 2.22);
  root.add(hlL, hlR);

  const tlBar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.12, 0.07), taillightMat);
  tlBar.position.set(0, 0.68, -2.22);
  root.add(tlBar);

  // SpotLight headlights for sunset/night
  const headBeam = new THREE.SpotLight(0xfff4d6, 0, 58, Math.PI / 4.2, 0.55, 1.1);
  headBeam.position.set(0, 0.76, 2.18);
  headBeam.target.position.set(0, 0.1, 18);
  root.add(headBeam);
  root.add(headBeam.target);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelPositions = [
    [-0.96, 0.36, 1.35, true],
    [0.96, 0.36, 1.35, true],
    [-0.96, 0.36, -1.35, false],
    [0.96, 0.36, -1.35, false],
  ];

  const frontPivots = [];
  const spinMeshes = [];

  for (const [wx, wy, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const wheelGroup = new THREE.Group();
    wheelGroup.add(new THREE.Mesh(wheelGeo, wheelMat));
    wheelGroup.add(new THREE.Mesh(rimGeo, rimMat));
    pivot.add(wheelGroup);
    root.add(pivot);
    if (isFront) frontPivots.push(pivot);
    spinMeshes.push(wheelGroup);
  }

  return {
    root,
    setHeadlights(intensity) {
      headBeam.intensity = intensity;
    },
    updateVisuals(steerAngle, speed, dt) {
      for (const p of frontPivots) p.rotation.y = steerAngle * 0.55;
      for (const w of spinMeshes) w.rotation.x += (speed / 0.36) * dt;
    },
  };
}
