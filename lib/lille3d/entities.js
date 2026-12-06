import * as THREE from "three/webgpu";

export function createCharacterMesh() {
  const root = new THREE.Group();

  // Odyssée urban palette (matte slate-emerald overshirt, cream tee, denim slate, natural skin)
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1b2b2a, roughness: 0.68 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xe8efe9, roughness: 0.72 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x162322, roughness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x5ca88e, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b892, roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x231b15, roughness: 0.86 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.3 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x2a1f18, roughness: 0.8 });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f7f5 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xedf2ee, roughness: 0.55 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1f2933, roughness: 0.8 });

  // Pelvis root carries stride bounce, tilt and lateral hip roll
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.y = 0.94;
  root.add(pelvisGroup);

  const pelvisMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, 0.14, 6, 12),
    pantsMat
  );
  pelvisMesh.rotation.z = Math.PI / 2;
  pelvisMesh.scale.set(0.85, 1.0, 0.76);
  pelvisMesh.castShadow = true;
  pelvisGroup.add(pelvisMesh);

  // Articulated torso (waist + chest + collar + slim backpack + shoulders)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.04;
  pelvisGroup.add(torsoGroup);

  const waistMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.132, 0.22, 12),
    jacketMat
  );
  waistMesh.scale.set(1.12, 1, 0.76);
  waistMesh.position.y = 0.12;
  waistMesh.castShadow = true;
  torsoGroup.add(waistMesh);

  const chestMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.168, 0.2, 6, 14),
    jacketMat
  );
  chestMesh.scale.set(1.22, 1, 0.74);
  chestMesh.position.y = 0.34;
  chestMesh.castShadow = true;
  torsoGroup.add(chestMesh);

  // Open jacket inner tee (flush rounded panel) + collar
  const teeFront = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.068, 0.24, 6, 10),
    shirtMat
  );
  teeFront.scale.set(1.05, 1, 0.55);
  teeFront.position.set(0, 0.31, 0.092);
  torsoGroup.add(teeFront);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.088, 0.024, 6, 14),
    jacketMat
  );
  collar.rotation.x = Math.PI / 2 + 0.12;
  collar.position.set(0, 0.51, 0.01);
  torsoGroup.add(collar);

  // Slim urban backpack
  const packBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.33, 0.11),
    packMat
  );
  packBody.position.set(0, 0.31, -0.165);
  packBody.castShadow = true;
  torsoGroup.add(packBody);

  const packStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.035, 0.018),
    accentMat
  );
  packStrip.position.set(0, 0.38, -0.222);
  torsoGroup.add(packStrip);

  // Neck & Sculpted Head (+Z is forward)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0.01);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.064, 0.11, 10),
    skinMat
  );
  neck.position.y = 0.04;
  headGroup.add(neck);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, 18, 16),
    skinMat
  );
  cranium.scale.set(0.88, 1.04, 0.96);
  cranium.position.set(0, 0.195, 0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 14, 10),
    skinMat
  );
  jaw.scale.set(0.82, 0.72, 0.88);
  jaw.position.set(0, 0.138, 0.025);
  headGroup.add(jaw);

  // Ears & Nose
  const earGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.5, 1.1, 0.8);
  earL.position.set(-0.122, 0.185, -0.005);
  const earR = earL.clone();
  earR.position.x = 0.122;
  headGroup.add(earL, earR);

  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.042, 0.032),
    skinMat
  );
  nose.position.set(0, 0.182, 0.13);
  nose.rotation.x = -0.18;
  headGroup.add(nose);

  // Expressive Eyes & Brows
  const eyeScleraGeo = new THREE.SphereGeometry(0.018, 10, 8);
  const pupilGeo = new THREE.SphereGeometry(0.011, 8, 8);
  const browGeo = new THREE.BoxGeometry(0.036, 0.009, 0.012);

  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(eyeScleraGeo, eyeWhiteMat);
    sclera.scale.set(1.05, 0.82, 0.6);
    sclera.position.set(side * 0.044, 0.205, 0.118);
    headGroup.add(sclera);

    const pupil = new THREE.Mesh(pupilGeo, eyeMat);
    pupil.position.set(side * 0.044, 0.205, 0.126);
    headGroup.add(pupil);

    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * 0.045, 0.232, 0.12);
    brow.rotation.z = side * -0.06;
    headGroup.add(brow);
  }

  // Multi-layered Hair
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(0.92, 1.03, 0.99);
  hairCap.position.set(0, 0.215, -0.014);
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.21, 0.11, 0.08),
    hairMat
  );
  hairBack.position.set(0, 0.175, -0.1);
  headGroup.add(hairBack);

  const hairBang = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.042, 0.065),
    hairMat
  );
  hairBang.position.set(0.01, 0.285, 0.082);
  hairBang.rotation.x = 0.22;
  hairBang.rotation.z = -0.08;
  headGroup.add(hairBang);

  // Articulated Arm builder: shoulderPivot -> upperArm -> elbowPivot -> forearm -> hand
  const buildArm = (side) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.215, 0.44, 0);

    const shoulderCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.056, 10, 10),
      jacketMat
    );
    shoulderCap.scale.set(0.92, 0.92, 0.92);
    shoulderPivot.add(shoulderCap);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052, 0.21, 6, 10),
      jacketMat
    );
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.275;
    shoulderPivot.add(elbowPivot);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.044, 0.19, 6, 10),
      jacketMat
    );
    forearm.position.y = -0.125;
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    const wrist = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 0.045, 8),
      skinMat
    );
    wrist.position.y = -0.245;
    elbowPivot.add(wrist);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 10, 8),
      skinMat
    );
    hand.scale.set(0.75, 1.15, 0.92);
    hand.position.y = -0.295;
    elbowPivot.add(hand);

    torsoGroup.add(shoulderPivot);
    return { shoulderPivot, elbowPivot };
  };

  // Articulated Leg builder: hipPivot -> thigh -> kneePivot -> shin -> sneaker
  const buildLeg = (side) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.105, -0.02, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.078, 0.3, 6, 10),
      pantsMat
    );
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.41;
    hipPivot.add(kneePivot);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.06, 0.27, 6, 10),
      pantsMat
    );
    shin.position.y = -0.185;
    shin.castShadow = true;
    kneePivot.add(shin);

    const shoeUpper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.058, 0.12, 6, 10),
      shoeMat
    );
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.scale.set(1.04, 1.0, 0.84);
    shoeUpper.position.set(0, -0.43, 0.052);
    shoeUpper.castShadow = true;
    kneePivot.add(shoeUpper);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.118, 0.036, 0.235),
      soleMat
    );
    sole.position.set(0, -0.468, 0.052);
    kneePivot.add(sole);

    const heelAccent = new THREE.Mesh(
      new THREE.BoxGeometry(0.114, 0.032, 0.045),
      accentMat
    );
    heelAccent.position.set(0, -0.435, -0.045);
    kneePivot.add(heelAccent);

    pelvisGroup.add(hipPivot);
    return { hipPivot, kneePivot };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    animate(speedRatio, dt, state) {
      const runFactor = THREE.MathUtils.clamp(
        state.runBlend ?? (speedRatio > 1.15 ? 1 : 0),
        0,
        1
      );
      const isAirborne = (state.y ?? 0) > 0.08;
      const damp = Math.min(1, dt * 12);

      if (isAirborne) {
        // Athletic mid-air jump posture
        pelvisGroup.position.y = THREE.MathUtils.lerp(pelvisGroup.position.y, 0.94, damp);
        torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, 0.14, damp);
        torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, 0, damp);
        headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, -0.08, damp);

        leftLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.hipPivot.rotation.x, -0.48, damp);
        leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(leftLeg.kneePivot.rotation.x, 0.95, damp);
        rightLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.hipPivot.rotation.x, 0.24, damp);
        rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(rightLeg.kneePivot.rotation.x, 0.55, damp);

        leftArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(leftArm.shoulderPivot.rotation.z, -0.28, damp);
        rightArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(rightArm.shoulderPivot.rotation.z, 0.28, damp);
        leftArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(leftArm.elbowPivot.rotation.x, -0.75, damp);
        rightArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(rightArm.elbowPivot.rotation.x, -0.75, damp);
        return;
      }

      if (speedRatio > 0.05) {
        // Cadence seamlessly scales between natural walk and athletic run
        const freq = 7.4 + runFactor * 4.8 + Math.min(0.6, speedRatio * 0.25);
        state.walkPhase += dt * freq;
        const p = state.walkPhase;

        const hipAmp = THREE.MathUtils.lerp(0.52, 0.96, runFactor);
        const lHip = Math.sin(p) * hipAmp;
        const rHip = Math.sin(p + Math.PI) * hipAmp;

        // Forward stride (-X rot) bends knee moderately; backswing heel kick (+X rot) bends knee strongly when running
        const lForward = Math.max(0, -Math.sin(p));
        const rForward = Math.max(0, -Math.sin(p + Math.PI));
        const lKick = Math.max(0, Math.sin(p));
        const rKick = Math.max(0, Math.sin(p + Math.PI));

        const lKnee =
          lForward * THREE.MathUtils.lerp(0.55, 1.05, runFactor) +
          lKick * THREE.MathUtils.lerp(0.28, 1.38, runFactor);
        const rKnee =
          rForward * THREE.MathUtils.lerp(0.55, 1.05, runFactor) +
          rKick * THREE.MathUtils.lerp(0.28, 1.38, runFactor);

        leftLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.hipPivot.rotation.x, lHip, damp);
        rightLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.hipPivot.rotation.x, rHip, damp);
        leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(leftLeg.kneePivot.rotation.x, lKnee, damp);
        rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(rightLeg.kneePivot.rotation.x, rKnee, damp);

        // Counter-swinging arms with ~90° bent elbows during sprint
        const armAmp = THREE.MathUtils.lerp(0.46, 0.94, runFactor);
        const lShoulder = -Math.sin(p) * armAmp;
        const rShoulder = -Math.sin(p + Math.PI) * armAmp;
        const baseElbow = THREE.MathUtils.lerp(-0.34, -1.35, runFactor);
        const lElbow = baseElbow - Math.max(0, -lShoulder) * THREE.MathUtils.lerp(0.18, 0.36, runFactor);
        const rElbow = baseElbow - Math.max(0, -rShoulder) * THREE.MathUtils.lerp(0.18, 0.36, runFactor);

        leftArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(leftArm.shoulderPivot.rotation.x, lShoulder, damp);
        rightArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(rightArm.shoulderPivot.rotation.x, rShoulder, damp);
        leftArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(leftArm.shoulderPivot.rotation.z, -0.06, damp);
        rightArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(rightArm.shoulderPivot.rotation.z, 0.06, damp);
        leftArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(leftArm.elbowPivot.rotation.x, lElbow, damp);
        rightArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(rightArm.elbowPivot.rotation.x, rElbow, damp);

        // Athletic forward lean, subtle torso counter-twist & stride bounce
        const bounce = Math.abs(Math.sin(p)) * THREE.MathUtils.lerp(0.025, 0.068, runFactor);
        pelvisGroup.position.y = THREE.MathUtils.lerp(pelvisGroup.position.y, 0.93 + bounce, damp);
        pelvisGroup.rotation.z = Math.cos(p) * THREE.MathUtils.lerp(0.025, 0.045, runFactor);

        const lean = THREE.MathUtils.lerp(0.04, 0.22, runFactor);
        torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, lean, damp);
        torsoGroup.rotation.y = Math.sin(p) * THREE.MathUtils.lerp(0.07, 0.14, runFactor);
        headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, -lean * 0.72, damp);
      } else {
        // Subtle natural breathing & relaxed stance
        state.walkPhase += dt * 1.9;
        const breathe = Math.sin(state.walkPhase) * 0.008;

        pelvisGroup.position.y = THREE.MathUtils.lerp(pelvisGroup.position.y, 0.94, damp);
        pelvisGroup.rotation.z = THREE.MathUtils.lerp(pelvisGroup.rotation.z, 0, damp);
        torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, 0.015 + breathe, damp);
        torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, 0, damp);
        headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, -breathe, damp);

        leftLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.hipPivot.rotation.x, 0, damp);
        rightLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.hipPivot.rotation.x, 0, damp);
        leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(leftLeg.kneePivot.rotation.x, 0.04, damp);
        rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(rightLeg.kneePivot.rotation.x, 0.04, damp);

        leftArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(leftArm.shoulderPivot.rotation.x, 0.02, damp);
        rightArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(rightArm.shoulderPivot.rotation.x, 0.02, damp);
        leftArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(leftArm.shoulderPivot.rotation.z, -0.08, damp);
        rightArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(rightArm.shoulderPivot.rotation.z, 0.08, damp);
        leftArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(leftArm.elbowPivot.rotation.x, -0.14, damp);
        rightArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(rightArm.elbowPivot.rotation.x, -0.14, damp);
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
