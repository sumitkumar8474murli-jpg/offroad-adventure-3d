import * as THREE from 'three';

/**
 * Helper to orient a cylinder/capsule limb cleanly between two 3D points.
 */
function positionLimb(mesh, pA, pB) {
  const len = pA.distanceTo(pB);
  mesh.scale.set(1, Math.max(0.01, len), 1);
  mesh.position.copy(pA).add(pB).multiplyScalar(0.5);
  const dir = _tmpDir.copy(pB).sub(pA).normalize();
  mesh.quaternion.setFromUnitVectors(_upAxis, dir);
}

const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpDir = new THREE.Vector3();
const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();
const _tmpElbow = new THREE.Vector3();
const _tmpHand = new THREE.Vector3();

/**
 * Creates a realistic articulated 3D SUV Driver for Mahindra Thar 4x4 & Jeep Gladiator Mojave.
 * Hands dynamically track and grip the steering wheel rim as it rotates left/right,
 * and the head subtly turns into corners.
 */
export function buildCarDriver({
  seatX = 0.42,
  seatY = 0.32,
  seatZ = -0.34,
  wheelX = 0.39,
  wheelY = 0.68,
  wheelZ = 0.14,
  wheelRadius = 0.18,
  wheelTiltX = 0.42,
  jacketColor = '#2c3e50',
  capColor = '#d96c1f',
  pantsColor = '#1f2937',
} = {}) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: '#c68d65', roughness: 0.62, metalness: 0.04 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.72, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.6, metalness: 0.18 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: '#27221f', roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const capMat = new THREE.MeshPhysicalMaterial({ color: capColor, roughness: 0.38, clearcoat: 0.25 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.06,
    metalness: 0.9,
    clearcoat: 1.0,
  });

  // Pelvis / hips seated flush on cushion
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.14, 8, 16), pantsMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.set(seatX, seatY + 0.09, seatZ);
  pelvis.castShadow = true;
  root.add(pelvis);

  // Legs angled forward toward pedals (thighs + shins + boots)
  const limbGeo = new THREE.CylinderGeometry(0.068, 0.056, 1, 12);
  for (const side of [-1, 1]) {
    const hip = new THREE.Vector3(seatX + side * 0.1, seatY + 0.1, seatZ + 0.04);
    const knee = new THREE.Vector3(seatX + side * 0.12, seatY + 0.14, seatZ + 0.38);
    const ankle = new THREE.Vector3(seatX + side * 0.1, seatY - 0.16, seatZ + 0.56);

    const thigh = new THREE.Mesh(limbGeo, pantsMat);
    positionLimb(thigh, hip, knee);
    root.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.042, 1, 12), pantsMat);
    positionLimb(shin, knee, ankle);
    root.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.08, 0.19), trimMat);
    boot.position.set(ankle.x, ankle.y - 0.02, ankle.z + 0.04);
    root.add(boot);
  }

  // Sculpted Torso leaning gently back against backrest
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(seatX, seatY + 0.12, seatZ - 0.04);
  torsoPivot.rotation.x = -0.1;
  root.add(torsoPivot);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.24, 10, 18), jacketMat);
  chest.scale.set(1.15, 1.0, 0.72);
  chest.position.set(0, 0.24, 0);
  chest.castShadow = true;
  torsoPivot.add(chest);

  // Diagonal seatbelt strap across chest
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.42, 0.022), trimMat);
  belt.position.set(0.0, 0.24, 0.12);
  belt.rotation.z = -0.52;
  torsoPivot.add(belt);

  // Shoulders pad bar
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 8, 14), jacketMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.set(0, 0.4, 0);
  torsoPivot.add(shoulders);

  // Collar + Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.12, 14), skinMat);
  neck.position.set(0, 0.48, 0.01);
  torsoPivot.add(neck);

  // Articulated Head Pivot (turns gently into corners & can be hidden in Cockpit camera)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.02);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skinMat);
  head.scale.set(0.92, 1.05, 0.98);
  head.castShadow = true;
  headPivot.add(head);

  // Sunglasses / shaded visor
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.042, 0.045), glassMat);
  shades.position.set(0, 0.015, 0.095);
  headPivot.add(shades);

  // Off-road baseball cap with curved brim
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capMat
  );
  capCrown.scale.set(0.94, 0.98, 1.0);
  capCrown.position.set(0, 0.02, -0.005);
  capCrown.castShadow = true;
  headPivot.add(capCrown);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.016, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84), capMat);
  brim.position.set(0, 0.048, 0.085);
  brim.rotation.x = 0.14;
  headPivot.add(brim);

  // Articulated Upper Arms, Forearms & Gloves gripping steering wheel rim!
  const armGeo = new THREE.CylinderGeometry(0.046, 0.038, 1, 10);
  const forearmGeo = new THREE.CylinderGeometry(0.036, 0.028, 1, 10);
  const handGeo = new THREE.SphereGeometry(0.038, 12, 10);

  const leftUpper = new THREE.Mesh(armGeo, jacketMat);
  const leftFore = new THREE.Mesh(forearmGeo, jacketMat);
  const leftHand = new THREE.Mesh(handGeo, gloveMat);
  const rightUpper = new THREE.Mesh(armGeo, jacketMat);
  const rightFore = new THREE.Mesh(forearmGeo, jacketMat);
  const rightHand = new THREE.Mesh(handGeo, gloveMat);
  root.add(leftUpper, leftFore, leftHand, rightUpper, rightFore, rightHand);

  const wheelCenter = new THREE.Vector3(wheelX, wheelY, wheelZ);
  const wheelQuat = new THREE.Quaternion();
  const baseWheelEuler = new THREE.Euler(wheelTiltX, 0, 0);
  const handLocalOffsets = [
    new THREE.Vector3(wheelRadius * 0.92, wheelRadius * 0.34, 0),  // Left hand (9-10 o'clock)
    new THREE.Vector3(-wheelRadius * 0.92, wheelRadius * 0.34, 0), // Right hand (2-3 o'clock)
  ];

  // Dynamic steering grip update
  function update(steerAngle = 0, dt = 0.016) {
    const wheelRotZ = -steerAngle * 3.4;
    wheelQuat.setFromEuler(baseWheelEuler);
    const spinQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), wheelRotZ);
    wheelQuat.multiply(spinQ);

    // Subtle head look into turn
    headPivot.rotation.y = THREE.MathUtils.lerp(
      headPivot.rotation.y,
      steerAngle * 0.42,
      Math.min(1, dt * 8)
    );

    const shouldersWorld = [
      _tmpA.set(seatX + 0.19, seatY + 0.51, seatZ - 0.06), // Left shoulder
      _tmpB.set(seatX - 0.19, seatY + 0.51, seatZ - 0.06), // Right shoulder
    ];
    const parts = [
      { upper: leftUpper, fore: leftFore, hand: leftHand, side: 1 },
      { upper: rightUpper, fore: rightFore, hand: rightHand, side: -1 },
    ];

    for (let i = 0; i < 2; i++) {
      const sh = shouldersWorld[i];
      const handTarget = _tmpHand.copy(handLocalOffsets[i]).applyQuaternion(wheelQuat).add(wheelCenter);
      // Natural slightly bent outward/downward elbow position
      _tmpElbow.copy(sh).lerp(handTarget, 0.5);
      _tmpElbow.x += parts[i].side * 0.08;
      _tmpElbow.y -= 0.11;

      positionLimb(parts[i].upper, sh, _tmpElbow);
      positionLimb(parts[i].fore, _tmpElbow, handTarget);
      parts[i].hand.position.copy(handTarget);
    }
  }

  // Run initial grip placement immediately so frame 0 is posed accurately
  update(0, 1);

  return {
    group: root,
    headPivot,
    update,
    setHeadVisible(visible) {
      headPivot.visible = visible;
    },
    dispose() {
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      skinMat.dispose();
      jacketMat.dispose();
      trimMat.dispose();
      gloveMat.dispose();
      pantsMat.dispose();
      capMat.dispose();
      glassMat.dispose();
    },
  };
}

/**
 * Creates an aerodynamic MotoGP-style 3D Superbike Rider for Kawasaki Ninja H2R.
 * Wears a glossy full-face racing helmet with tinted reflective visor, armored racing suit
 * with spine speed hump and Kawasaki green stripes, gloves gripping the clip-on handlebars,
 * and boots firmly on the rearset footpegs—leaning dynamically into turns with the bike!
 */
export function buildSportbikeRider({ accentColor = '#59d400' } = {}) {
  const root = new THREE.Group();

  // Dynamic body-lean pivot positioned over the saddle so rider hangs smoothly into corners
  const leanPivot = new THREE.Group();
  leanPivot.position.set(0, 0.25, -0.34);
  root.add(leanPivot);

  const suitDarkMat = new THREE.MeshPhysicalMaterial({
    color: '#17191d',
    roughness: 0.56,
    metalness: 0.14,
    clearcoat: 0.35,
  });
  const suitAccentMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.36,
    metalness: 0.22,
    clearcoat: 0.65,
  });
  const helmetShellMat = new THREE.MeshPhysicalMaterial({
    color: '#111418',
    roughness: 0.12,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.9,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: '#0e1726',
    roughness: 0.04,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.3,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#1b1e23', roughness: 0.45, metalness: 0.28 });

  // Pelvis seated on racing saddle
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.09, 8, 16), suitDarkMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.set(0, 0.06, 0.0);
  pelvis.castShadow = true;
  leanPivot.add(pelvis);

  // Tucked aerodynamic torso hunched low over the teardrop fuel tank
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.27, 10, 18), suitDarkMat);
  torso.scale.set(1.12, 1.0, 0.72);
  torso.rotation.x = 0.88; // Low racing tuck!
  torso.position.set(0, 0.22, 0.22);
  torso.castShadow = true;
  leanPivot.add(torso);

  // Kawasaki green chest / shoulder racing accents
  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), suitAccentMat);
    pad.position.set(s * 0.155, 0.34, 0.32);
    leanPivot.add(pad);
  }

  // Aerodynamic MotoGP back speed hump seated flush along hunched spine
  const hump = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.16, 8, 14), suitAccentMat);
  hump.rotation.x = 0.88;
  hump.scale.set(1.0, 1.0, 0.65);
  hump.position.set(0, 0.285, 0.145);
  hump.castShadow = true;
  leanPivot.add(hump);

  // Articulated Full-Face Racing Helmet Pivot tucked behind tinted windscreen
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.43, 0.44);
  leanPivot.add(headPivot);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.118, 24, 18), helmetShellMat);
  helmet.scale.set(0.92, 0.96, 1.12); // Elongated aero shell
  helmet.castShadow = true;
  headPivot.add(helmet);

  // Helmet green aero racing stripe + rear wing spoiler
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.22), suitAccentMat);
  stripe.position.set(0, 0.1, -0.02);
  stripe.rotation.x = 0.12;
  headPivot.add(stripe);

  const aeroWing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.08), suitAccentMat);
  aeroWing.position.set(0, 0.06, -0.14);
  aeroWing.rotation.x = 0.25;
  headPivot.add(aeroWing);

  // Reflective dark tinted full-face visor
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.112, 20, 14, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.28, Math.PI * 0.28),
    visorMat
  );
  visor.rotation.y = -Math.PI / 2;
  visor.scale.set(1.08, 0.95, 0.94);
  visor.position.set(0, 0.01, 0.022);
  headPivot.add(visor);

  // Tucked legs hugging tank + knee sliders + racing boots planted on rearset footpegs
  const legLocal = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) {
    const hip = legLocal(s * 0.11, 0.06, 0.02);
    const knee = legLocal(s * 0.2, 0.02, 0.34);
    const peg = legLocal(s * 0.19, -0.27, 0.08);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.052, 1, 12), suitDarkMat);
    positionLimb(thigh, hip, knee);
    thigh.castShadow = true;
    leanPivot.add(thigh);

    // Bright green knee slider puck
    const slider = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.075, 0.085), suitAccentMat);
    slider.position.set(knee.x + s * 0.048, knee.y - 0.01, knee.z + 0.02);
    leanPivot.add(slider);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, 1, 12), suitDarkMat);
    positionLimb(shin, knee, peg);
    leanPivot.add(shin);

    // Armored racing boot resting flat on footpeg
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.13, 6, 12), bootMat);
    boot.rotation.x = Math.PI / 2 + 0.15;
    boot.position.set(peg.x, peg.y - 0.02, peg.z + 0.05);
    leanPivot.add(boot);
  }

  // Arms & gloved hands gripping clip-on handlebars
  const armParts = [];
  for (const s of [-1, 1]) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 1, 10), suitDarkMat);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 1, 10), suitDarkMat);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), suitAccentMat);
    leanPivot.add(upper, fore, glove);
    armParts.push({ upper, fore, glove, side: s });
  }

  function update(steerAngle = 0, leanAngle = 0, dt = 0.016) {
    // Extra subtle MotoGP apex body shift into corners
    const targetExtraLean = leanAngle * 0.35;
    leanPivot.rotation.z = THREE.MathUtils.lerp(leanPivot.rotation.z, targetExtraLean, Math.min(1, dt * 8));
    leanPivot.position.x = THREE.MathUtils.lerp(leanPivot.position.x, -leanAngle * 0.14, Math.min(1, dt * 8));

    // Rider looks into the corner
    headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, steerAngle * 0.55, Math.min(1, dt * 9));
    headPivot.rotation.z = THREE.MathUtils.lerp(headPivot.rotation.z, targetExtraLean * 0.3, Math.min(1, dt * 8));

    // Handlebar clip-ons pivot at (0, 0.38, 0.46) in bike space -> (0, 0.13, 0.80) in leanPivot space
    const pivotLocal = _tmpA.set(0, 0.13, 0.8);
    const steerQ = new THREE.Quaternion().setFromAxisAngle(_upAxis, steerAngle * 0.72);
    for (const p of armParts) {
      const shoulder = new THREE.Vector3(p.side * 0.16, 0.32, 0.34);
      const gripOffset = new THREE.Vector3(p.side * 0.28, 0.01, -0.13).applyQuaternion(steerQ);
      const handTarget = _tmpHand.copy(pivotLocal).add(gripOffset);
      _tmpElbow.copy(shoulder).lerp(handTarget, 0.48);
      _tmpElbow.x += p.side * 0.07;
      _tmpElbow.y -= 0.06;

      positionLimb(p.upper, shoulder, _tmpElbow);
      positionLimb(p.fore, _tmpElbow, handTarget);
      p.glove.position.copy(handTarget);
    }
  }

  // Pose initially so frame 0 looks crisp
  update(0, 0, 1);

  return {
    group: root,
    headPivot,
    update,
    setHeadVisible(visible) {
      headPivot.visible = visible;
    },
    dispose() {
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      suitDarkMat.dispose();
      suitAccentMat.dispose();
      helmetShellMat.dispose();
      visorMat.dispose();
      bootMat.dispose();
    },
  };
}
