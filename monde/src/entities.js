import * as THREE from "three/webgpu";

export function createCharacterMesh() {
  const root = new THREE.Group();

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x273449, roughness: 0.82 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8be90, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f1a17, roughness: 0.88 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 });

  // Rounded Torso (jacket + inner shirt)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 6, 12), jacketMat);
  torso.scale.set(1.18, 1, 0.72);
  torso.position.y = 1.15;
  torso.castShadow = true;
  root.add(torso);

  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.31), shirtMat);
  chestStripe.position.set(0, 1.16, 0.01);
  root.add(chestStripe);

  // Neck + Rounded Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
  neck.position.y = 1.48;
  root.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), skinMat);
  head.scale.set(0.92, 1.05, 0.96);
  head.position.y = 1.66;
  head.castShadow = true;
  root.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 1.69, -0.02);
  root.add(hair);

  // Pivoted rounded limbs
  const makeLimb = (r, len, mat, px, py, pz, addShoe = false) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 10), mat);
    mesh.position.y = -(len / 2 + r);
    mesh.castShadow = true;
    pivot.add(mesh);
    if (addShoe) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(r * 2.1, 0.11, r * 3.1), shoeMat);
      shoe.position.set(0, -(len + r * 1.75), 0.05);
      pivot.add(shoe);
    }
    root.add(pivot);
    return pivot;
  };

  const leftArm = makeLimb(0.065, 0.42, jacketMat, -0.3, 1.4, 0);
  const rightArm = makeLimb(0.065, 0.42, jacketMat, 0.3, 1.4, 0);
  const leftLeg = makeLimb(0.085, 0.62, pantsMat, -0.12, 0.84, 0, true);
  const rightLeg = makeLimb(0.085, 0.62, pantsMat, 0.12, 0.84, 0, true);

  return {
    root,
    animate(speedRatio, dt, state) {
      if (speedRatio > 0.05) {
        state.walkPhase += dt * (7.5 + speedRatio * 5.2);
        const swing = Math.sin(state.walkPhase) * Math.min(0.85, 0.42 + speedRatio * 0.38);
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.85;
        rightArm.rotation.x = swing * 0.85;
      } else {
        leftLeg.rotation.x *= 0.82;
        rightLeg.rotation.x *= 0.82;
        leftArm.rotation.x *= 0.82;
        rightArm.rotation.x *= 0.82;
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
