import * as THREE from 'three';
import {
  createCarbonFiberPbrSet,
  createOffRoadTirePbrSet,
  createSportTirePbrSet,
  createDiamondPlatePbrSet,
  createPerforatedLeatherPbrSet,
  createGrilleMeshPbrSet,
  createTitaniumExhaustTexture,
} from './PbrTextures.js';

/**
 * Generates a crisp dashboard instrument cluster texture for Cockpit View.
 */
export function createDashboardTexture(mode = 'suv') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = mode === 'bike' ? '#07111a' : '#16191d';
  ctx.fillRect(0, 0, 512, 128);

  if (mode === 'bike') {
    // Ninja H2R TFT racing cluster
    ctx.strokeStyle = '#59d400';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 112);

    // Sweeping RPM bar
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = i >= 16 ? '#ef4444' : i >= 13 ? '#f59e0b' : '#59d400';
      ctx.fillRect(32 + i * 22, 22, 16, 18 - (i < 6 ? (6 - i) * 1.4 : 0));
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 32px Inter, sans-serif';
    ctx.fillText('H2R', 34, 92);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 22px Inter, sans-serif';
    ctx.fillText('SUPERCHARGED', 135, 88);
    ctx.fillStyle = '#59d400';
    ctx.font = '800 24px Inter, sans-serif';
    ctx.fillText('KTRC 1 · RACE', 325, 88);
  } else {
    const drawDial = (cx, cy, r, label, accent) => {
      ctx.strokeStyle = '#3c4248';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, Math.PI * 0.75, Math.PI * 1.85);
      ctx.stroke();

      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
        ctx.strokeStyle = i >= 7 ? '#e85d22' : '#d5d9dc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
        ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
        ctx.stroke();
      }

      ctx.fillStyle = '#9aa3ac';
      ctx.font = '700 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, cy + 20);
    };

    drawDial(175, 68, 42, 'RPM', mode === 'mojave' ? '#f97316' : '#e59a28');
    drawDial(337, 68, 42, 'KM/H', '#4ecdc4');

    ctx.fillStyle = '#0f1417';
    ctx.fillRect(228, 38, 56, 52);
    ctx.strokeStyle = '#3a464e';
    ctx.lineWidth = 2;
    ctx.strokeRect(228, 38, 56, 52);

    ctx.fillStyle = mode === 'mojave' ? '#f97316' : '#e59a28';
    ctx.font = '800 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mode === 'mojave' ? 'MOJAVE' : '4×4 LOW', 256, 60);
    ctx.fillStyle = '#5eead4';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText('DIFF OK', 256, 77);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper to create a smooth rounded-bevel slab (eliminates boxy edges).
 */
function makeRoundedSlab(w, h, d, radius = 0.08, bevel = 0.045, curveSegments = 12) {
  const hw = Math.max(0.02, w * 0.5 - bevel);
  const hd = Math.max(0.02, d * 0.5 - bevel);
  const r = Math.min(radius, hw * 0.5, hd * 0.5);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.012, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Helper to add a cylinder tube connecting two 3D points cleanly.
 */
function makeTubeBetween(p1, p2, radius, mat, radialSegs = 12, castShadow = true) {
  const a = new THREE.Vector3(...p1);
  const b = new THREE.Vector3(...p2);
  const len = a.distanceTo(b);
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegs);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    b.clone().sub(a).normalize()
  );
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Helper for a Mojave / Wrangler-style rounded 7-slot front grille backed by hexagonal steel mesh.
 */
function buildSevenSlotGrille(mats, width = 1.62, height = 0.56, depth = 0.14) {
  const g = new THREE.Group();

  // Outer sculpted painted surround
  const shell = new THREE.Mesh(makeRoundedSlab(width, height, depth, 0.13, 0.032, 14), mats.bodyPaint);
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);

  // Recessed hexagonal steel mesh radiator backing
  const meshBack = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.72, height * 0.68),
    mats.grilleMesh
  );
  meshBack.position.set(0, 0, depth * 0.5 + 0.002);
  g.add(meshBack);

  // 7 rounded vertical grille slots with metallic chrome inner trim bezels
  for (let i = -3; i <= 3; i++) {
    const sx = i * (width * 0.088);
    const slotDark = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, height * 0.44, 6, 12),
      mats.grilleMesh
    );
    slotDark.position.set(sx, -0.01, depth * 0.5 + 0.008);
    slotDark.scale.set(1.0, 1.0, 0.35);
    g.add(slotDark);

    const slotRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.044, 0.007, 8, 18),
      mats.chrome
    );
    slotRing.scale.set(0.92, 3.05, 0.7);
    slotRing.position.set(sx, -0.01, depth * 0.5 + 0.015);
    g.add(slotRing);
  }

  return g;
}

/**
 * Helper for a round projector LED headlight assembly with chrome bezel, dark bucket,
 * crisp emissive DRL halo ring, glass cover lens, and central projector optic.
 */
function buildProjectorHeadlight(mats, headlightMat, radius = 0.16) {
  const g = new THREE.Group();

  // Chrome outer bezel ring
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(radius, radius * 0.14, 12, 32),
    mats.chrome
  );
  g.add(bezel);

  // Dark anodized inner reflector bucket
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.96, radius * 0.85, 0.08, 28).rotateX(Math.PI / 2),
    mats.darkTrim
  );
  bucket.position.z = -0.03;
  g.add(bucket);

  // Crisp glowing LED DRL halo ring
  const drlRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.78, radius * 0.09, 10, 32),
    mats.drl
  );
  drlRing.position.z = 0.012;
  g.add(drlRing);

  // Center projector lens optic
  const projector = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.38, 20, 16),
    headlightMat
  );
  projector.scale.set(1, 1, 0.6);
  projector.position.z = 0.01;
  g.add(projector);

  // Clear protective outer glass lens
  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.96, 28),
    mats.glass
  );
  glass.position.z = 0.025;
  g.add(glass);

  return g;
}

/**
 * Builds the shared PBR material library consuming all procedural UV texture sets.
 */
export function createVehicleMaterialPack(bodyPaintMat) {
  // Enforce high-gloss automotive clearcoat PBR properties on the dynamic paint material
  bodyPaintMat.roughness = 0.18;
  bodyPaintMat.metalness = 0.65;
  bodyPaintMat.clearcoat = 1.0;
  bodyPaintMat.clearcoatRoughness = 0.08;
  bodyPaintMat.reflectivity = 1.0;
  bodyPaintMat.envMapIntensity = 1.6;

  const carbonPbr = createCarbonFiberPbrSet(4, 4);
  const offRoadTirePbr = createOffRoadTirePbrSet();
  const sportTirePbr = createSportTirePbrSet();
  const diamondPbr = createDiamondPlatePbrSet(3, 1.2, false);
  const bedLinerPbr = createDiamondPlatePbrSet(4, 4, true);
  const leatherPbr = createPerforatedLeatherPbrSet(2, 2);
  const grillePbr = createGrilleMeshPbrSet(6, 2);
  const titaniumTex = createTitaniumExhaustTexture();

  const textures = [
    ...Object.values(carbonPbr),
    ...Object.values(offRoadTirePbr),
    ...Object.values(sportTirePbr),
    ...Object.values(diamondPbr),
    ...Object.values(bedLinerPbr),
    ...Object.values(leatherPbr),
    ...Object.values(grillePbr),
    titaniumTex,
  ];

  const materials = {
    bodyPaint: bodyPaintMat,
    darkTrim: new THREE.MeshStandardMaterial({
      color: '#191c20',
      roughness: 0.62,
      metalness: 0.25,
      envMapIntensity: 0.95,
    }),
    gunmetal: new THREE.MeshStandardMaterial({
      color: '#343b43',
      roughness: 0.32,
      metalness: 0.82,
      envMapIntensity: 1.5,
    }),
    chrome: new THREE.MeshPhysicalMaterial({
      color: '#edf2f7',
      roughness: 0.12,
      metalness: 0.95,
      clearcoat: 0.85,
      clearcoatRoughness: 0.05,
      envMapIntensity: 2.1,
    }),
    titanium: new THREE.MeshPhysicalMaterial({
      map: titaniumTex,
      roughness: 0.14,
      metalness: 0.95,
      clearcoat: 0.6,
      clearcoatRoughness: 0.12,
      envMapIntensity: 2.0,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      map: carbonPbr.map,
      normalMap: carbonPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      bumpMap: carbonPbr.bumpMap,
      bumpScale: 0.015,
      roughnessMap: carbonPbr.roughnessMap,
      metalnessMap: carbonPbr.metalnessMap,
      roughness: 0.32,
      metalness: 0.55,
      clearcoat: 0.95,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.55,
    }),
    diamondPlate: new THREE.MeshStandardMaterial({
      map: diamondPbr.map,
      normalMap: diamondPbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      bumpMap: diamondPbr.bumpMap,
      bumpScale: 0.03,
      roughnessMap: diamondPbr.roughnessMap,
      metalnessMap: diamondPbr.metalnessMap,
      roughness: 0.38,
      metalness: 0.88,
      envMapIntensity: 1.5,
    }),
    bedLiner: new THREE.MeshStandardMaterial({
      map: bedLinerPbr.map,
      normalMap: bedLinerPbr.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      bumpMap: bedLinerPbr.bumpMap,
      bumpScale: 0.04,
      roughnessMap: bedLinerPbr.roughnessMap,
      metalnessMap: bedLinerPbr.metalnessMap,
      roughness: 0.72,
      metalness: 0.35,
      envMapIntensity: 0.85,
    }),
    leather: new THREE.MeshStandardMaterial({
      map: leatherPbr.map,
      normalMap: leatherPbr.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      bumpMap: leatherPbr.bumpMap,
      bumpScale: 0.018,
      roughnessMap: leatherPbr.roughnessMap,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.8,
    }),
    grilleMesh: new THREE.MeshStandardMaterial({
      map: grillePbr.map,
      normalMap: grillePbr.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      bumpMap: grillePbr.bumpMap,
      bumpScale: 0.02,
      roughnessMap: grillePbr.roughnessMap,
      metalnessMap: grillePbr.metalnessMap,
      roughness: 0.48,
      metalness: 0.72,
      envMapIntensity: 1.1,
    }),
    offRoadTire: new THREE.MeshStandardMaterial({
      map: offRoadTirePbr.map,
      normalMap: offRoadTirePbr.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      bumpMap: offRoadTirePbr.bumpMap,
      bumpScale: 0.24,
      roughnessMap: offRoadTirePbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.06,
      envMapIntensity: 0.65,
    }),
    sidewall: new THREE.MeshStandardMaterial({
      color: '#17191c',
      roughness: 0.84,
      metalness: 0.08,
      envMapIntensity: 0.6,
    }),
    sportTire: new THREE.MeshStandardMaterial({
      map: sportTirePbr.map,
      normalMap: sportTirePbr.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      bumpMap: sportTirePbr.bumpMap,
      bumpScale: 0.08,
      roughnessMap: sportTirePbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 0.85,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#9ec4dc',
      transparent: true,
      opacity: 0.34,
      roughness: 0.04,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 2.25,
      side: THREE.DoubleSide,
    }),
    tintedVisor: new THREE.MeshPhysicalMaterial({
      color: '#1b2634',
      transparent: true,
      opacity: 0.52,
      roughness: 0.03,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 2.3,
      side: THREE.DoubleSide,
    }),
    rotor: new THREE.MeshStandardMaterial({
      color: '#a8b0b8',
      roughness: 0.24,
      metalness: 0.92,
      envMapIntensity: 1.65,
    }),
    caliperRed: new THREE.MeshPhysicalMaterial({
      color: '#dc2626',
      roughness: 0.22,
      metalness: 0.45,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    }),
    orangeAccent: new THREE.MeshPhysicalMaterial({
      color: '#f97316',
      roughness: 0.24,
      metalness: 0.48,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5,
    }),
    kawasakiGreen: new THREE.MeshPhysicalMaterial({
      color: '#59d400',
      roughness: 0.2,
      metalness: 0.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.65,
    }),
    goldFork: new THREE.MeshPhysicalMaterial({
      color: '#d4a334',
      roughness: 0.16,
      metalness: 0.94,
      clearcoat: 0.85,
      envMapIntensity: 2.0,
    }),
    drl: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e0f2fe',
      emissiveIntensity: 2.2,
      roughness: 0.1,
    }),
    amberDrl: new THREE.MeshStandardMaterial({
      color: '#fff7ed',
      emissive: '#fb923c',
      emissiveIntensity: 2.0,
      roughness: 0.1,
    }),
    rimMat: new THREE.MeshStandardMaterial({
      color: '#343940',
      roughness: 0.2,
      metalness: 0.92,
      envMapIntensity: 1.75,
    }),
    beadlockMat: new THREE.MeshStandardMaterial({
      color: '#d96c1f',
      roughness: 0.26,
      metalness: 0.65,
      envMapIntensity: 1.45,
    }),
    boltMat: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.14,
      metalness: 0.96,
      envMapIntensity: 1.9,
    }),
  };

  return {
    materials,
    textures,
    dispose() {
      for (const tex of textures) tex.dispose();
      for (const mat of Object.values(materials)) {
        if (mat !== bodyPaintMat) mat.dispose();
      }
    },
  };
}

/**
 * Shared high-poly 64-segment tire + 3D instanced sidewall lugs + deep-dish beadlock wheel builder.
 */
export function buildOffRoadWheelGeometries(radius, width) {
  const rOuter = radius;
  const rRim = radius * 0.56;
  const hw = width * 0.5;

  // 64 radial segment rounded tire carcass
  const tireProfile = [
    new THREE.Vector2(rRim - 0.01, -hw * 0.9),
    new THREE.Vector2(rRim + 0.075, -hw * 1.04),
    new THREE.Vector2(rOuter * 0.87, -hw * 1.05),
    new THREE.Vector2(rOuter - 0.022, -hw * 0.88),
    new THREE.Vector2(rOuter, -hw * 0.48),
    new THREE.Vector2(rOuter, hw * 0.48),
    new THREE.Vector2(rOuter - 0.022, hw * 0.88),
    new THREE.Vector2(rOuter * 0.87, hw * 1.05),
    new THREE.Vector2(rRim + 0.075, hw * 1.04),
    new THREE.Vector2(rRim - 0.01, hw * 0.9),
  ];
  const sidewallLatheGeo = new THREE.LatheGeometry(tireProfile, 64);
  sidewallLatheGeo.rotateZ(Math.PI / 2);

  // 64 radial segment deep-tread outer sleeve
  const treadRingGeo = new THREE.CylinderGeometry(
    rOuter + 0.007,
    rOuter + 0.007,
    width * 0.82,
    64,
    1,
    true
  );
  treadRingGeo.rotateZ(Math.PI / 2);

  // 48-segment deep-dish curved alloy rim barrel
  const rimProfile = [
    new THREE.Vector2(rRim * 0.88, -hw * 0.86),
    new THREE.Vector2(rRim, -hw * 0.96),
    new THREE.Vector2(rRim, hw * 0.96),
    new THREE.Vector2(rRim * 0.88, hw * 0.96),
    new THREE.Vector2(rRim * 0.81, hw * 0.36),
    new THREE.Vector2(rRim * 0.81, -hw * 0.56),
  ];
  const rimBarrelGeo = new THREE.LatheGeometry(rimProfile, 48);
  rimBarrelGeo.rotateZ(Math.PI / 2);

  const lugGeo = new THREE.BoxGeometry(0.036, 0.072, 0.052);
  const boltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.025, 8).rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(rRim * 0.74, rRim * 0.74, 0.03, 32).rotateZ(Math.PI / 2);
  const beadlockGeo = new THREE.TorusGeometry(rRim * 0.985, 0.029, 12, 48);
  const centerCapGeo = new THREE.CylinderGeometry(0.105, 0.115, 0.085, 24).rotateZ(Math.PI / 2);

  return {
    rOuter,
    rRim,
    hw,
    sidewallLatheGeo,
    treadRingGeo,
    rimBarrelGeo,
    lugGeo,
    boltGeo,
    rotorGeo,
    beadlockGeo,
    centerCapGeo,
  };
}

/**
 * Instantiates a single 64-segment off-road wheel with 3D raised sidewall lugs,
 * beadlock bolts, ventilated brake rotor, and painted caliper.
 */
export function createOffRoadWheelMesh(geos, mats, { isLeft = true, caliperMat = mats.caliperRed } = {}) {
  const { rOuter, rRim, hw } = geos;
  const sideSign = isLeft ? 1 : -1;
  const outerX = sideSign * (hw - 0.01);

  const wheelGroup = new THREE.Group();

  const carcass = new THREE.Mesh(geos.sidewallLatheGeo, mats.sidewall);
  carcass.castShadow = true;
  carcass.receiveShadow = true;
  wheelGroup.add(carcass);

  const tread = new THREE.Mesh(geos.treadRingGeo, mats.offRoadTire);
  tread.receiveShadow = true;
  wheelGroup.add(tread);

  // 3D raised sidewall lugs around both tire shoulders (InstancedMesh for high FPS!)
  const lugsPerSide = 24;
  const lugMesh = new THREE.InstancedMesh(geos.lugGeo, mats.sidewall, lugsPerSide * 2);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const s of [-1, 1]) {
    for (let k = 0; k < lugsPerSide; k++) {
      const a = (k / lugsPerSide) * Math.PI * 2;
      const rad = rOuter * 0.88;
      dummy.position.set(s * (hw * 0.99), Math.cos(a) * rad, Math.sin(a) * rad);
      dummy.rotation.set(a, 0, 0);
      dummy.scale.set(1, k % 2 === 0 ? 1.05 : 0.82, 1);
      dummy.updateMatrix();
      lugMesh.setMatrixAt(idx++, dummy.matrix);
    }
  }
  lugMesh.instanceMatrix.needsUpdate = true;
  wheelGroup.add(lugMesh);

  const rim = new THREE.Mesh(geos.rimBarrelGeo, mats.rimMat);
  wheelGroup.add(rim);

  // Brake disc rotor + painted caliper
  const rotor = new THREE.Mesh(geos.rotorGeo, mats.rotor);
  rotor.position.x = outerX - sideSign * 0.1;
  wheelGroup.add(rotor);

  const caliper = new THREE.Mesh(
    makeRoundedSlab(0.085, rRim * 0.5, 0.145, 0.025, 0.012, 6),
    caliperMat
  );
  caliper.position.set(outerX - sideSign * 0.092, rRim * 0.34, 0.155);
  wheelGroup.add(caliper);

  // Beadlock accent ring + 16 chrome beadlock bolts
  const beadlock = new THREE.Mesh(geos.beadlockGeo, mats.beadlockMat);
  beadlock.rotation.y = Math.PI / 2;
  beadlock.position.x = outerX;
  wheelGroup.add(beadlock);

  const boltCount = 16;
  const bolts = new THREE.InstancedMesh(geos.boltGeo, mats.boltMat, boltCount);
  for (let b = 0; b < boltCount; b++) {
    const a = (b / boltCount) * Math.PI * 2;
    dummy.position.set(outerX + sideSign * 0.024, Math.cos(a) * rRim * 0.985, Math.sin(a) * rRim * 0.985);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bolts.setMatrixAt(b, dummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  wheelGroup.add(bolts);

  const spokeGroup = new THREE.Group();
  spokeGroup.position.x = outerX - sideSign * 0.02;
  wheelGroup.add(spokeGroup);

  const centerCap = new THREE.Mesh(geos.centerCapGeo, mats.boltMat);
  centerCap.position.x = outerX;
  wheelGroup.add(centerCap);

  return { group: wheelGroup, spokeGroup, caliper };
}

/**
 * 1. MAHINDRA THAR 4x4 — High-Poly Curved Iconic Indian Off-Road SUV
 */
export function buildMahindraTharModel(mats, sharedLights, wheelGeos) {
  const group = new THREE.Group();

  // Underbody skid plate & steel chassis rails
  const skid = new THREE.Mesh(makeRoundedSlab(1.58, 0.2, 3.92, 0.14, 0.04), mats.darkTrim);
  skid.position.set(0, -0.14, 0);
  skid.castShadow = true;
  skid.receiveShadow = true;
  group.add(skid);

  // Sculpted beveled lower body tub
  const tub = new THREE.Mesh(makeRoundedSlab(1.86, 0.56, 4.02, 0.17, 0.07, 14), mats.bodyPaint);
  tub.position.set(0, 0.21, 0);
  tub.castShadow = true;
  tub.receiveShadow = true;
  group.add(tub);

  // Contoured hood with rounded clamshell chamfer + raised power dome + side latches
  const hood = new THREE.Mesh(makeRoundedSlab(1.68, 0.25, 1.52, 0.2, 0.065, 14), mats.bodyPaint);
  hood.position.set(0, 0.52, 1.24);
  hood.rotation.x = 0.035;
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  const powerDome = new THREE.Mesh(makeRoundedSlab(0.94, 0.11, 1.15, 0.18, 0.045, 12), mats.bodyPaint);
  powerDome.position.set(0, 0.65, 1.18);
  powerDome.rotation.x = 0.03;
  powerDome.castShadow = true;
  group.add(powerDome);

  // Signature carbon-fiber side cowl vents + chrome hood latches & sculpted door handles
  for (const sx of [-0.78, 0.78]) {
    const latch = new THREE.Mesh(makeRoundedSlab(0.08, 0.11, 0.15, 0.025, 0.015), mats.chrome);
    latch.position.set(sx, 0.51, 1.72);
    group.add(latch);

    const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.16, 6, 12), mats.chrome);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(sx * 1.21, 0.36, -0.32);
    group.add(handle);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.06, 0.24), mats.chrome);
    badge.position.set(sx * 1.19, 0.42, 0.85);
    group.add(badge);
  }

  // Iconic 7-slot rounded front grille with hexagonal steel mesh backing
  const grille = buildSevenSlotGrille(mats, 1.58, 0.54, 0.14);
  grille.position.set(0, 0.34, 1.99);
  group.add(grille);

  // Curved front bumper + fog lamps + steel bull bar hoop + winch drum
  const fBumper = new THREE.Mesh(makeRoundedSlab(2.14, 0.25, 0.38, 0.14, 0.06, 14), mats.darkTrim);
  fBumper.position.set(0, -0.02, 2.2);
  fBumper.castShadow = true;
  group.add(fBumper);

  const skidLip = new THREE.Mesh(makeRoundedSlab(1.16, 0.09, 0.26, 0.05, 0.02), mats.diamondPlate);
  skidLip.position.set(0, -0.14, 2.22);
  skidLip.rotation.x = -0.35;
  group.add(skidLip);

  const winch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.46, 18).rotateZ(Math.PI / 2),
    mats.gunmetal
  );
  winch.position.set(0, 0.13, 2.27);
  group.add(winch);

  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 16, 36, Math.PI), mats.chrome);
  hoop.position.set(0, 0.11, 2.31);
  hoop.scale.set(1.24, 0.84, 1);
  hoop.castShadow = true;
  group.add(hoop);

  // Rear bumper, tow hooks & twin chrome exhaust tips
  const rBumper = new THREE.Mesh(makeRoundedSlab(2.1, 0.25, 0.32, 0.14, 0.055), mats.darkTrim);
  rBumper.position.set(0, -0.02, -2.14);
  rBumper.castShadow = true;
  group.add(rBumper);

  for (const sx of [-0.62, 0.62]) {
    const hookF = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 10, 20), mats.caliperRed);
    hookF.position.set(sx, -0.02, 2.41);
    group.add(hookF);
    const hookR = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 10, 20), mats.caliperRed);
    hookR.position.set(sx, -0.02, -2.33);
    group.add(hookR);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.42, 20), mats.chrome);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx * 0.88, -0.14, -2.26);
    group.add(pipe);
  }

  // Smooth beveled wheel arch flares hugging body tub cleanly over all 4 wheels
  const archGeo = new THREE.TorusGeometry(0.58, 0.125, 16, 36, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  for (const [fx, fy, fz] of [
    [0.9, -0.03, 1.46],
    [-0.9, -0.03, 1.46],
    [0.9, -0.03, -1.44],
    [-0.9, -0.03, -1.44],
  ]) {
    const arch = new THREE.Mesh(archGeo, mats.darkTrim);
    arch.position.set(fx, fy, fz);
    arch.scale.set(1.2, 0.82, 0.98);
    arch.castShadow = true;
    arch.receiveShadow = true;
    group.add(arch);
  }

  // Diamond-plate side footsteps (signature Thar off-road trim!)
  for (const sx of [-1.06, 1.06]) {
    const step = new THREE.Mesh(makeRoundedSlab(0.26, 0.06, 1.72, 0.05, 0.018), mats.diamondPlate);
    step.position.set(sx, -0.1, 0.02);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }

  // Round Projector LED Headlights with glowing DRL rings + Bumper fog lamps
  for (const sx of [-0.58, 0.58]) {
    const hl = buildProjectorHeadlight(mats, sharedLights.headlightMat, 0.16);
    hl.position.set(sx, 0.35, 2.06);
    group.add(hl);

    // Fog lamps in front bumper
    const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 18).rotateX(Math.PI / 2), mats.drl);
    fog.position.set(sx * 1.48, -0.02, 2.36);
    group.add(fog);

    // Rounded rectangular Thar LED tail bars
    const tailHousing = new THREE.Mesh(makeRoundedSlab(0.22, 0.32, 0.1, 0.055, 0.024), mats.darkTrim);
    tailHousing.position.set(sx * 1.33, 0.31, -2.01);
    group.add(tailHousing);

    const tailLens = new THREE.Mesh(makeRoundedSlab(0.15, 0.24, 0.05, 0.04, 0.014), sharedLights.taillightMat);
    tailLens.position.set(sx * 1.33, 0.31, -2.06);
    group.add(tailLens);

    const revLens = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.04), sharedLights.reverseLightMat);
    revLens.position.set(sx * 1.33, 0.12, -2.055);
    group.add(revLens);
  }

  // Raked windshield frame with reflective glass & wipers
  const wsGroup = new THREE.Group();
  wsGroup.position.set(0, 0.62, 0.56);
  wsGroup.rotation.x = -0.28;
  for (const sx of [-0.81, 0.81]) {
    const pillar = new THREE.Mesh(makeRoundedSlab(0.11, 0.86, 0.11, 0.03, 0.02), mats.bodyPaint);
    pillar.position.set(sx, 0.42, 0);
    pillar.castShadow = true;
    wsGroup.add(pillar);
  }
  const header = new THREE.Mesh(makeRoundedSlab(1.74, 0.11, 0.12, 0.04, 0.02), mats.bodyPaint);
  header.position.set(0, 0.84, 0);
  wsGroup.add(header);
  const cowl = new THREE.Mesh(makeRoundedSlab(1.74, 0.09, 0.12, 0.04, 0.02), mats.bodyPaint);
  cowl.position.set(0, 0.02, 0);
  wsGroup.add(cowl);
  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.75), mats.glass);
  wsGlass.position.set(0, 0.43, 0);
  wsGroup.add(wsGlass);
  // Windshield wipers
  for (const sx of [-0.36, 0.24]) {
    const wiper = makeTubeBetween([sx, 0.06, 0.03], [sx + 0.34, 0.18, 0.03], 0.012, mats.darkTrim, 6, false);
    wsGroup.add(wiper);
  }
  group.add(wsGroup);

  // Roof LED light bar
  const barHousing = new THREE.Mesh(makeRoundedSlab(1.38, 0.1, 0.14, 0.04, 0.02), mats.darkTrim);
  barHousing.position.set(0, 1.54, 0.34);
  group.add(barHousing);
  const barLed = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.055, 0.04), sharedLights.lightBarMat);
  barLed.position.set(0, 1.54, 0.42);
  group.add(barLed);

  // Tubular roll cage + curved arched hardtop roof canopy
  for (const sx of [-0.79, 0.79]) {
    group.add(makeTubeBetween([sx, 1.44, 0.32], [sx, 1.44, -1.78], 0.044, mats.darkTrim, 10));
    group.add(makeTubeBetween([sx, 0.46, -0.55], [sx, 1.44, -0.55], 0.044, mats.darkTrim, 10));
    group.add(makeTubeBetween([sx, 0.46, -1.78], [sx, 1.44, -1.78], 0.044, mats.darkTrim, 10));
    group.add(makeTubeBetween([sx, 1.44, -0.55], [sx, 0.5, -1.75], 0.04, mats.darkTrim, 10));
  }
  group.add(makeTubeBetween([-0.79, 1.44, -0.55], [0.79, 1.44, -0.55], 0.044, mats.darkTrim, 10));
  group.add(makeTubeBetween([-0.79, 1.44, -1.78], [0.79, 1.44, -1.78], 0.044, mats.darkTrim, 10));

  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-0.86, 0);
  canopyShape.quadraticCurveTo(0, 0.145, 0.86, 0);
  canopyShape.lineTo(0.86, 0.05);
  canopyShape.quadraticCurveTo(0, 0.195, -0.86, 0.05);
  canopyShape.closePath();
  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 2.06,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.022,
    bevelSegments: 3,
    curveSegments: 20,
  });
  const canopy = new THREE.Mesh(canopyGeo, mats.darkTrim);
  canopy.position.set(0, 1.44, -1.78);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  group.add(canopy);

  // Rounded side mirrors & off-road snorkel
  for (const sx of [-1, 1]) {
    const stalk = makeTubeBetween([sx * 0.88, 0.74, 0.48], [sx * 1.07, 0.76, 0.48], 0.024, mats.darkTrim, 8);
    group.add(stalk);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), mats.darkTrim);
    mirror.scale.set(1.0, 0.76, 0.56);
    mirror.position.set(sx * 1.1, 0.77, 0.48);
    mirror.castShadow = true;
    group.add(mirror);
  }

  group.add(makeTubeBetween([-0.94, 0.46, 0.86], [-0.94, 1.38, 0.45], 0.048, mats.darkTrim, 12));
  const snorkelHead = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.12, 6, 12), mats.darkTrim);
  snorkelHead.rotation.x = Math.PI / 2;
  snorkelHead.position.set(-0.94, 1.44, 0.42);
  group.add(snorkelHead);

  // Full-size 64-segment Rear Spare Wheel Carrier with 3D sidewall lugs
  const spareCarrier = new THREE.Mesh(makeRoundedSlab(0.56, 0.16, 0.18, 0.03, 0.015), mats.darkTrim);
  spareCarrier.position.set(0, 0.58, -2.04);
  group.add(spareCarrier);
  const spareWheel = createOffRoadWheelMesh(wheelGeos, mats, { isLeft: true });
  spareWheel.group.rotation.y = Math.PI / 2;
  spareWheel.group.scale.set(0.84, 0.84, 0.84);
  spareWheel.group.position.set(0, 0.58, -2.23);
  group.add(spareWheel.group);

  // === INTERIOR: Carbon Dash, Glowing Cluster, Perforated Leather Seats ===
  const dash = new THREE.Mesh(makeRoundedSlab(1.58, 0.34, 0.44, 0.06, 0.03), mats.darkTrim);
  dash.position.set(0, 0.56, 0.48);
  group.add(dash);

  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 0.04), mats.carbon);
  dashTrim.position.set(0, 0.62, 0.255);
  group.add(dashTrim);

  const dashTex = createDashboardTexture('suv');
  const gaugePanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.2),
    new THREE.MeshStandardMaterial({
      map: dashTex,
      emissive: '#ffffff',
      emissiveMap: dashTex,
      emissiveIntensity: 0.48,
      roughness: 0.35,
    })
  );
  gaugePanel.position.set(0.38, 0.64, 0.245);
  gaugePanel.rotation.y = Math.PI;
  gaugePanel.rotation.x = 0.12;
  group.add(gaugePanel);

  // Center console & gear lever
  const consoleBox = new THREE.Mesh(makeRoundedSlab(0.3, 0.3, 1.15, 0.06, 0.02), mats.carbon);
  consoleBox.position.set(0, 0.24, -0.1);
  group.add(consoleBox);
  const shifterPivot = new THREE.Group();
  shifterPivot.position.set(0, 0.38, 0.12);
  const stalkSh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 10), mats.chrome);
  stalkSh.position.y = 0.12;
  shifterPivot.add(stalkSh);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), mats.darkTrim);
  knob.position.y = 0.25;
  shifterPivot.add(knob);
  group.add(shifterPivot);

  // Animated steering wheel
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0.39, 0.68, 0.14);
  steeringWheelPivot.rotation.x = 0.42;
  steeringWheelPivot.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 12, 32), mats.leather));
  steeringWheelPivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.028), mats.gunmetal));
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 0.028), mats.gunmetal);
  spokeV.position.y = -0.08;
  steeringWheelPivot.add(spokeV);
  steeringWheelPivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.05, 16).rotateX(Math.PI / 2), mats.darkTrim));
  const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 0.056), mats.bodyPaint);
  topMark.position.y = 0.18;
  steeringWheelPivot.add(topMark);
  group.add(steeringWheelPivot);

  // Stitched Perforated Leather Seats
  for (const sx of [0.42, -0.42]) {
    const cushion = new THREE.Mesh(makeRoundedSlab(0.54, 0.16, 0.54, 0.06, 0.03), mats.leather);
    cushion.position.set(sx, 0.24, -0.34);
    group.add(cushion);
    const back = new THREE.Mesh(makeRoundedSlab(0.52, 0.64, 0.14, 0.06, 0.03), mats.leather);
    back.position.set(sx, 0.62, -0.56);
    back.rotation.x = -0.1;
    group.add(back);
    const head = new THREE.Mesh(makeRoundedSlab(0.28, 0.18, 0.12, 0.05, 0.025), mats.leather);
    head.position.set(sx, 1.0, -0.59);
    group.add(head);
  }
  const rearCushion = new THREE.Mesh(makeRoundedSlab(1.44, 0.18, 0.48, 0.06, 0.03), mats.leather);
  rearCushion.position.set(0, 0.26, -1.25);
  group.add(rearCushion);
  const rearBack = new THREE.Mesh(makeRoundedSlab(1.44, 0.52, 0.14, 0.06, 0.03), mats.leather);
  rearBack.position.set(0, 0.58, -1.52);
  group.add(rearBack);

  return { group, steeringWheelPivot, shifterMesh: shifterPivot, spareSpokeGroup: spareWheel.spokeGroup };
}

/**
 * 2. JEEP GLADIATOR MOJAVE — High-Poly 4-Door Off-Road Pickup Truck
 */
export function buildJeepGladiatorMojaveModel(mats, sharedLights, wheelGeos) {
  const group = new THREE.Group();

  // Longer reinforced pickup frame rails
  const frame = new THREE.Mesh(makeRoundedSlab(1.66, 0.22, 4.78, 0.14, 0.04), mats.darkTrim);
  frame.position.set(0, -0.14, -0.2);
  frame.castShadow = true;
  group.add(frame);

  // Front sculpted lower body + crew-cab lower section
  const frontCab = new THREE.Mesh(makeRoundedSlab(1.94, 0.56, 3.05, 0.17, 0.07, 14), mats.bodyPaint);
  frontCab.position.set(0, 0.22, 0.56);
  frontCab.castShadow = true;
  frontCab.receiveShadow = true;
  group.add(frontCab);

  // Sculpted aerodynamic hood with signature Mojave functional air scoop!
  const hood = new THREE.Mesh(makeRoundedSlab(1.76, 0.26, 1.56, 0.2, 0.065, 14), mats.bodyPaint);
  hood.position.set(0, 0.54, 1.32);
  hood.rotation.x = 0.035;
  hood.castShadow = true;
  group.add(hood);

  // Mojave center hood scoop + matte black decal strip + mesh vent intake
  const scoop = new THREE.Mesh(makeRoundedSlab(0.86, 0.14, 0.92, 0.14, 0.045, 12), mats.bodyPaint);
  scoop.position.set(0, 0.69, 1.24);
  scoop.castShadow = true;
  group.add(scoop);
  const scoopVent = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.085), mats.grilleMesh);
  scoopVent.position.set(0, 0.70, 1.69);
  group.add(scoopVent);

  // Contoured 4-door crew cab greenhouse (pillared frame + glass + sculpted hardtop)
  const cabRoof = new THREE.Mesh(makeRoundedSlab(1.82, 0.12, 1.88, 0.12, 0.04, 14), mats.darkTrim);
  cabRoof.position.set(0, 1.49, -0.26);
  cabRoof.castShadow = true;
  cabRoof.receiveShadow = true;
  group.add(cabRoof);

  // Pillars (A, B, C) around crew cab
  for (const sx of [-0.84, 0.84]) {
    const bPillar = new THREE.Mesh(makeRoundedSlab(0.11, 0.92, 0.14, 0.03, 0.02), mats.darkTrim);
    bPillar.position.set(sx, 0.98, -0.18);
    group.add(bPillar);
    const cPillar = new THREE.Mesh(makeRoundedSlab(0.14, 0.92, 0.24, 0.04, 0.02), mats.bodyPaint);
    cPillar.position.set(sx, 0.98, -1.06);
    cPillar.castShadow = true;
    group.add(cPillar);

    // Side window glass
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.72), mats.glass);
    sideGlass.rotation.y = Math.PI / 2;
    sideGlass.position.set(sx + (sx > 0 ? 0.02 : -0.02), 1.04, -0.24);
    group.add(sideGlass);

    // 4 door handles (front & rear crew doors!)
    for (const dz of [0.15, -0.68]) {
      const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.15, 6, 12), mats.darkTrim);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(sx * 1.18, 0.38, dz);
      group.add(handle);
    }

    // Rock slider side step bar
    const step = new THREE.Mesh(makeRoundedSlab(0.24, 0.06, 2.04, 0.05, 0.015), mats.diamondPlate);
    step.position.set(sx * 1.28, -0.1, -0.02);
    group.add(step);

    // Rounded mirrors
    group.add(makeTubeBetween([sx * 1.02, 0.78, 0.54], [sx * 1.22, 0.8, 0.54], 0.025, mats.darkTrim, 8));
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), mats.darkTrim);
    mirror.scale.set(1.0, 0.78, 0.56);
    mirror.position.set(sx * 1.26, 0.8, 0.54);
    group.add(mirror);
  }

  // Rear cab bulkhead + rear glass
  const cabBack = new THREE.Mesh(makeRoundedSlab(1.86, 0.52, 0.14, 0.06, 0.025), mats.bodyPaint);
  cabBack.position.set(0, 0.68, -1.1);
  group.add(cabBack);
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.52), mats.glass);
  rearGlass.position.set(0, 1.16, -1.12);
  group.add(rearGlass);

  // Windshield frame + reflective glass
  const wsGroup = new THREE.Group();
  wsGroup.position.set(0, 0.64, 0.64);
  wsGroup.rotation.x = -0.3;
  for (const sx of [-0.84, 0.84]) {
    const aPillar = new THREE.Mesh(makeRoundedSlab(0.12, 0.9, 0.12, 0.03, 0.02), mats.bodyPaint);
    aPillar.position.set(sx, 0.44, 0);
    wsGroup.add(aPillar);
  }
  const wsHeader = new THREE.Mesh(makeRoundedSlab(1.82, 0.11, 0.12, 0.04, 0.02), mats.bodyPaint);
  wsHeader.position.set(0, 0.88, 0);
  wsGroup.add(wsHeader);
  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.76), mats.glass);
  wsGlass.position.set(0, 0.44, 0);
  wsGroup.add(wsGlass);
  group.add(wsGroup);

  // === OPEN TRUCK BED WITH RIBBED DARK DIAMOND-PLATE LINER & TUBULAR ROLL BAR ===
  // Left & right sculpted bed side walls
  for (const sx of [-0.86, 0.86]) {
    const bedWall = new THREE.Mesh(makeRoundedSlab(0.24, 0.6, 1.72, 0.1, 0.04), mats.bodyPaint);
    bedWall.position.set(sx, 0.34, -1.86);
    bedWall.castShadow = true;
    bedWall.receiveShadow = true;
    group.add(bedWall);

    // Top protective black bed rail cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 1.66), mats.darkTrim);
    cap.position.set(sx, 0.645, -1.86);
    group.add(cap);
  }
  // Ribbed dark diamond-plate floor liner
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.1, 1.72), mats.bedLiner);
  bedFloor.position.set(0, 0.12, -1.86);
  bedFloor.receiveShadow = true;
  group.add(bedFloor);
  // 3D raised floor ribs
  for (let rx = -0.66; rx <= 0.66; rx += 0.22) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 1.56), mats.darkTrim);
    rib.position.set(rx, 0.18, -1.86);
    group.add(rib);
  }
  // Rear drop tailgate with brushed handle
  const tailgate = new THREE.Mesh(makeRoundedSlab(1.88, 0.56, 0.14, 0.06, 0.03), mats.bodyPaint);
  tailgate.position.set(0, 0.33, -2.68);
  tailgate.castShadow = true;
  group.add(tailgate);
  const tgHandle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.04), mats.darkTrim);
  tgHandle.position.set(0, 0.46, -2.755);
  group.add(tgHandle);

  // Tubular steel sport / roll bar arching cleanly over truck bed
  for (const sx of [-0.79, 0.79]) {
    group.add(makeTubeBetween([sx, 0.64, -1.2], [sx, 1.46, -1.26], 0.048, mats.darkTrim, 12));
    group.add(makeTubeBetween([sx, 1.46, -1.26], [sx, 0.64, -2.35], 0.044, mats.darkTrim, 12));
  }
  group.add(makeTubeBetween([-0.79, 1.46, -1.26], [0.79, 1.46, -1.26], 0.048, mats.darkTrim, 12));
  // Subtle roof light bar atop sport bar
  const sportBarHousing = new THREE.Mesh(makeRoundedSlab(1.18, 0.09, 0.12, 0.03, 0.015), mats.darkTrim);
  sportBarHousing.position.set(0, 1.54, -1.26);
  group.add(sportBarHousing);
  const sportBarLed = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.048, 0.035), sharedLights.lightBarMat);
  sportBarLed.position.set(0, 1.54, -1.19);
  group.add(sportBarLed);

  // Bed-mounted angled full-size spare tire
  const bedSpare = createOffRoadWheelMesh(wheelGeos, mats, { isLeft: true, caliperMat: mats.orangeAccent });
  bedSpare.group.rotation.z = Math.PI / 2;
  bedSpare.group.rotation.x = 0.25;
  bedSpare.group.scale.set(0.86, 0.86, 0.86);
  bedSpare.group.position.set(0, 0.56, -1.9);
  group.add(bedSpare.group);

  // Iconic 7-slot rounded grille with hex mesh
  const grille = buildSevenSlotGrille(mats, 1.66, 0.56, 0.15);
  grille.position.set(0, 0.36, 2.09);
  group.add(grille);

  // Mojave high-clearance steel front bumper + orange tow hooks + winch + skid plate
  const fBumper = new THREE.Mesh(makeRoundedSlab(2.28, 0.26, 0.4, 0.12, 0.055), mats.darkTrim);
  fBumper.position.set(0, 0.0, 2.28);
  fBumper.castShadow = true;
  group.add(fBumper);
  const silverSkid = new THREE.Mesh(makeRoundedSlab(1.22, 0.1, 0.34, 0.05, 0.02), mats.diamondPlate);
  silverSkid.position.set(0, -0.15, 2.28);
  silverSkid.rotation.x = -0.32;
  group.add(silverSkid);

  // Iconic Mojave orange front & rear tow hooks
  for (const sx of [-0.64, 0.64]) {
    const hookF = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.024, 12, 24), mats.orangeAccent);
    hookF.position.set(sx, 0.02, 2.5);
    group.add(hookF);
    const hookR = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.024, 12, 24), mats.orangeAccent);
    hookR.position.set(sx, -0.02, -2.84);
    group.add(hookR);

    // Orange Mojave hood decal accent stripe & front shock bypass reservoir hint
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.72), mats.orangeAccent);
    stripe.position.set(sx * 0.68, 0.77, 1.2);
    group.add(stripe);
  }

  // Rear steel bumper
  const rBumper = new THREE.Mesh(makeRoundedSlab(2.18, 0.24, 0.3, 0.12, 0.05), mats.darkTrim);
  rBumper.position.set(0, -0.02, -2.68);
  group.add(rBumper);

  // Wide high-clearance Mojave rounded wheel arch flares tucked flush to fenders
  const archGeo = new THREE.TorusGeometry(0.64, 0.135, 16, 36, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  for (const [fx, fy, fz] of [
    [0.98, 0.0, 1.48],
    [-0.98, 0.0, 1.48],
    [0.98, 0.0, -1.52],
    [-0.98, 0.0, -1.52],
  ]) {
    const arch = new THREE.Mesh(archGeo, mats.darkTrim);
    arch.position.set(fx, fy, fz);
    arch.scale.set(1.26, 0.8, 0.96);
    arch.castShadow = true;
    group.add(arch);
  }

  // Round projector LED headlights + Mojave amber fog markers + rear LED tail bars
  for (const sx of [-0.62, 0.62]) {
    const hl = buildProjectorHeadlight(mats, sharedLights.headlightMat, 0.165);
    hl.position.set(sx, 0.37, 2.16);
    group.add(hl);

    // Amber DRL marker strip on fender flare
    const amber = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.04), mats.amberDrl);
    amber.position.set(sx * 1.72, 0.44, 1.98);
    group.add(amber);

    // Rear LED taillights
    const tail = new THREE.Mesh(makeRoundedSlab(0.19, 0.34, 0.1, 0.05, 0.02), mats.darkTrim);
    tail.position.set(sx * 1.48, 0.34, -2.67);
    group.add(tail);
    const lens = new THREE.Mesh(makeRoundedSlab(0.14, 0.26, 0.05, 0.04, 0.012), sharedLights.taillightMat);
    lens.position.set(sx * 1.48, 0.34, -2.725);
    group.add(lens);
  }

  // Interior dash & stitched perforated leather seats
  const dash = new THREE.Mesh(makeRoundedSlab(1.66, 0.32, 0.44, 0.06, 0.03), mats.darkTrim);
  dash.position.set(0, 0.56, 0.56);
  group.add(dash);
  const dashTex = createDashboardTexture('mojave');
  const gaugePanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.2),
    new THREE.MeshStandardMaterial({
      map: dashTex,
      emissive: '#ffffff',
      emissiveMap: dashTex,
      emissiveIntensity: 0.48,
      roughness: 0.35,
    })
  );
  gaugePanel.position.set(0.39, 0.64, 0.33);
  gaugePanel.rotation.y = Math.PI;
  gaugePanel.rotation.x = 0.12;
  group.add(gaugePanel);

  for (const sx of [0.43, -0.43]) {
    const c = new THREE.Mesh(makeRoundedSlab(0.54, 0.16, 0.54, 0.06, 0.03), mats.leather);
    c.position.set(sx, 0.24, -0.2);
    group.add(c);
    const b = new THREE.Mesh(makeRoundedSlab(0.52, 0.64, 0.14, 0.06, 0.03), mats.leather);
    b.position.set(sx, 0.62, -0.42);
    group.add(b);
  }

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0.39, 0.68, 0.22);
  steeringWheelPivot.rotation.x = 0.42;
  steeringWheelPivot.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 12, 32), mats.leather));
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.056, 0.056), mats.orangeAccent);
  mark.position.y = 0.18;
  steeringWheelPivot.add(mark);
  group.add(steeringWheelPivot);

  return { group, steeringWheelPivot, bedSpareSpokeGroup: bedSpare.spokeGroup };
}

/**
 * Helper to create a 64-segment sculpted racing slick moto wheel for Kawasaki Ninja H2R.
 */
function buildSportMotoWheel(outerR, rimR, width, mats, isFront = true) {
  const wheel = new THREE.Group();
  const hw = width * 0.5;

  // Smooth rounded motorcycle tire crown profile (64 radial segments!)
  const tireProfile = [
    new THREE.Vector2(rimR - 0.008, -hw * 0.85),
    new THREE.Vector2(rimR + 0.045, -hw * 1.0),
    new THREE.Vector2(outerR * 0.9, -hw * 0.86),
    new THREE.Vector2(outerR * 0.985, -hw * 0.36),
    new THREE.Vector2(outerR, 0),
    new THREE.Vector2(outerR * 0.985, hw * 0.36),
    new THREE.Vector2(outerR * 0.9, hw * 0.86),
    new THREE.Vector2(rimR + 0.045, hw * 1.0),
    new THREE.Vector2(rimR - 0.008, hw * 0.85),
  ];
  const tireGeo = new THREE.LatheGeometry(tireProfile, 64);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, mats.sportTire);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheel.add(tireMesh);

  // Cast alloy rim barrel
  const rimProfile = [
    new THREE.Vector2(rimR * 0.86, -hw * 0.78),
    new THREE.Vector2(rimR, -hw * 0.84),
    new THREE.Vector2(rimR, hw * 0.84),
    new THREE.Vector2(rimR * 0.86, hw * 0.78),
    new THREE.Vector2(rimR * 0.78, 0),
  ];
  const rimGeo = new THREE.LatheGeometry(rimProfile, 48);
  rimGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(rimGeo, mats.rimMat));

  // Signature Kawasaki green rim pinstripes on both edges
  for (const s of [-1, 1]) {
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(rimR * 0.99, 0.009, 8, 48),
      mats.kawasakiGreen
    );
    stripe.rotation.y = Math.PI / 2;
    stripe.position.x = s * hw * 0.82;
    wheel.add(stripe);
  }

  // 5-spoke Y-split racing star spokes
  const spokeGeo = new THREE.BoxGeometry(0.03, rimR * 1.72, 0.024);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, mats.rimMat);
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    wheel.add(spoke);
  }

  // Center axle hub
  wheel.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, width * 0.92, 20).rotateZ(Math.PI / 2),
      mats.chrome
    )
  );

  // Floating Brembo-style drilled brake rotors (dual front, single rear)
  const rotorSides = isFront ? [-1, 1] : [-1];
  for (const s of rotorSides) {
    const rotorR = isFront ? rimR * 0.78 : rimR * 0.62;
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(rotorR, rotorR, 0.014, 36).rotateZ(Math.PI / 2),
      mats.rotor
    );
    rotor.position.x = s * (hw * 0.88);
    wheel.add(rotor);

    const carrier = new THREE.Mesh(
      new THREE.CylinderGeometry(rotorR * 0.56, rotorR * 0.56, 0.018, 12).rotateZ(Math.PI / 2),
      mats.goldFork
    );
    carrier.position.x = s * (hw * 0.89);
    wheel.add(carrier);
  }

  return wheel;
}

/**
 * 3. KAWASAKI NINJA H2R — Hyperbike with Sculpted Aero Fairings, Carbon Winglets,
 * Green Tubular Trellis Frame, Gold USD Forks, Single-Sided Swingarm & Heat-Tinted Titanium Exhaust.
 */
export function buildKawasakiNinjaH2RModel(mats, sharedLights) {
  const root = new THREE.Group();
  // Slight heroic scale so the hyperbike reads with commanding presence next to full-size 4x4 SUVs
  const bike = new THREE.Group();
  bike.scale.setScalar(1.22);
  bike.position.y = -0.05;
  root.add(bike);

  const frontZ = 0.92;
  const rearZ = -0.9;
  const axleY = -0.34;
  const wheelR = 0.36;

  // --- Sculpted Teardrop Fuel Tank (+X in 2D shape maps to +Z forward via rotateY(-PI/2)) ---
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.32, 0.02);
  tankShape.quadraticCurveTo(-0.08, 0.24, 0.14, 0.26);
  tankShape.quadraticCurveTo(0.32, 0.25, 0.42, 0.08);
  tankShape.lineTo(0.36, -0.04);
  tankShape.lineTo(-0.32, -0.04);
  tankShape.closePath();
  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.055,
    bevelSegments: 6,
    curveSegments: 28,
  });
  tankGeo.rotateY(-Math.PI / 2);
  tankGeo.center();
  const tank = new THREE.Mesh(tankGeo, mats.bodyPaint);
  tank.position.set(0, 0.34, 0.1);
  tank.castShadow = true;
  tank.receiveShadow = true;
  bike.add(tank);

  // Carbon-fiber central tank pad strip
  const tankPad = new THREE.Mesh(makeRoundedSlab(0.14, 0.025, 0.42, 0.04, 0.01), mats.carbon);
  tankPad.position.set(0, 0.47, 0.06);
  tankPad.rotation.x = -0.14;
  bike.add(tankPad);

  // --- Aggressive Sculpted Nose Fairing + Ram-Air Intake ---
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.18, 0.22);
  noseShape.quadraticCurveTo(0.28, 0.2, 0.5, 0.02);
  noseShape.quadraticCurveTo(0.28, -0.08, -0.18, -0.06);
  noseShape.closePath();
  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.045,
    bevelSegments: 5,
    curveSegments: 24,
  });
  noseGeo.rotateY(-Math.PI / 2);
  noseGeo.center();
  const nose = new THREE.Mesh(noseGeo, mats.bodyPaint);
  nose.position.set(0, 0.35, 0.64);
  nose.castShadow = true;
  bike.add(nose);

  // Sleek swept side aerodynamic carbon-fiber fairings hugging engine & nose flush
  for (const sx of [-1, 1]) {
    const fShape = new THREE.Shape();
    fShape.moveTo(-0.28, 0.08);
    fShape.lineTo(0.38, 0.22);
    fShape.quadraticCurveTo(0.46, 0.0, 0.26, -0.22);
    fShape.lineTo(-0.26, -0.16);
    fShape.closePath();
    const fGeo = new THREE.ExtrudeGeometry(fShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 16,
    });
    fGeo.rotateY(-Math.PI / 2);
    fGeo.center();
    const fairing = new THREE.Mesh(fGeo, mats.carbon);
    fairing.position.set(sx * 0.21, 0.14, 0.32);
    fairing.rotation.y = sx * -0.06;
    fairing.castShadow = true;
    bike.add(fairing);

    // Signature Multi-Plane CARBON-FIBER Front Downforce Winglets!
    const wingUpper = new THREE.Mesh(makeRoundedSlab(0.24, 0.018, 0.14, 0.03, 0.006), mats.carbon);
    wingUpper.position.set(sx * 0.31, 0.33, 0.66);
    wingUpper.rotation.set(0.26, sx * -0.2, sx * -0.24);
    wingUpper.castShadow = true;
    bike.add(wingUpper);

    const wingTip = new THREE.Mesh(makeRoundedSlab(0.018, 0.075, 0.11, 0.02, 0.004), mats.kawasakiGreen);
    wingTip.position.set(sx * 0.42, 0.33, 0.67);
    wingTip.rotation.y = sx * -0.2;
    bike.add(wingTip);

    const wingLower = new THREE.Mesh(makeRoundedSlab(0.18, 0.015, 0.12, 0.02, 0.005), mats.carbon);
    wingLower.position.set(sx * 0.28, 0.16, 0.6);
    wingLower.rotation.set(0.2, sx * -0.16, sx * -0.15);
    wingLower.castShadow = true;
    bike.add(wingLower);

    // Twin razor-sharp emissive LED DRL eyes inside nose scoop
    const drlEye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.04), mats.drl);
    drlEye.position.set(sx * 0.14, 0.33, 0.94);
    drlEye.rotation.z = sx * -0.25;
    bike.add(drlEye);
  }

  // Central LED projector eye
  const mainLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 12),
    sharedLights.headlightMat
  );
  mainLamp.position.set(0, 0.3, 0.96);
  bike.add(mainLamp);

  // Curved tinted racing windscreen bubble
  const screenShape = new THREE.Shape();
  screenShape.moveTo(-0.18, 0);
  screenShape.quadraticCurveTo(0, 0.14, 0.18, 0);
  screenShape.lineTo(0.16, 0.02);
  screenShape.quadraticCurveTo(0, 0.15, -0.16, 0.02);
  screenShape.closePath();
  const screenGeo = new THREE.ExtrudeGeometry(screenShape, {
    depth: 0.34,
    bevelEnabled: false,
    curveSegments: 20,
  });
  const windscreen = new THREE.Mesh(screenGeo, mats.tintedVisor);
  windscreen.position.set(0, 0.48, 0.42);
  windscreen.rotation.x = 0.62;
  bike.add(windscreen);

  // --- Signature Kawasaki Green Tubular Trellis Frame ---
  for (const sx of [-0.19, 0.19]) {
    bike.add(makeTubeBetween([sx * 0.72, 0.35, 0.44], [sx, 0.16, -0.12], 0.024, mats.kawasakiGreen, 10));
    bike.add(makeTubeBetween([sx * 0.72, 0.18, 0.44], [sx, 0.02, -0.05], 0.022, mats.kawasakiGreen, 10));
    bike.add(makeTubeBetween([sx * 0.72, 0.35, 0.44], [sx, 0.02, -0.05], 0.018, mats.kawasakiGreen, 8));
    bike.add(makeTubeBetween([sx, 0.16, -0.12], [sx, -0.1, -0.3], 0.024, mats.kawasakiGreen, 10));
    bike.add(makeTubeBetween([sx, 0.02, -0.05], [sx, -0.1, -0.3], 0.022, mats.kawasakiGreen, 10));
    // Subframe trellis tail struts
    bike.add(makeTubeBetween([sx, 0.16, -0.18], [sx * 0.7, 0.34, -0.78], 0.018, mats.kawasakiGreen, 8));
    bike.add(makeTubeBetween([sx * 0.9, -0.04, -0.26], [sx * 0.7, 0.34, -0.78], 0.016, mats.kawasakiGreen, 8));
  }

  // Inline-4 Engine block, metallic radiator & supercharger housing
  const engineBlock = new THREE.Mesh(makeRoundedSlab(0.32, 0.34, 0.48, 0.06, 0.03), mats.gunmetal);
  engineBlock.position.set(0, -0.06, 0.05);
  engineBlock.castShadow = true;
  bike.add(engineBlock);
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.05), mats.grilleMesh);
  radiator.position.set(0, -0.02, 0.38);
  radiator.rotation.x = 0.22;
  bike.add(radiator);
  // Supercharger scroll housing + glowing green badge
  const scScroll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 18).rotateZ(Math.PI / 2), mats.chrome);
  scScroll.position.set(-0.14, 0.12, -0.05);
  bike.add(scScroll);

  // Lower belly pan (carbon fiber)
  const belly = new THREE.Mesh(makeRoundedSlab(0.32, 0.14, 0.84, 0.08, 0.03), mats.carbon);
  belly.position.set(0, -0.28, 0.12);
  belly.rotation.x = -0.08;
  belly.castShadow = true;
  bike.add(belly);

  // Perforated leather racing saddle
  const seat = new THREE.Mesh(makeRoundedSlab(0.28, 0.09, 0.42, 0.08, 0.025), mats.leather);
  seat.position.set(0, 0.24, -0.34);
  bike.add(seat);

  // Sharp sculpted racing tail section + carbon fins + sweeping LED tail bar
  const tail = new THREE.Mesh(makeRoundedSlab(0.26, 0.16, 0.56, 0.08, 0.035), mats.bodyPaint);
  tail.position.set(0, 0.39, -0.78);
  tail.rotation.x = 0.24;
  tail.castShadow = true;
  bike.add(tail);

  const tailTip = new THREE.Mesh(makeRoundedSlab(0.2, 0.08, 0.24, 0.05, 0.02), mats.carbon);
  tailTip.position.set(0, 0.47, -1.0);
  tailTip.rotation.x = 0.24;
  bike.add(tailTip);

  const tailLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.042, 0.04), sharedLights.taillightMat);
  tailLed.position.set(0, 0.43, -1.08);
  bike.add(tailLed);

  // --- Single-Sided Rear Swingarm (left side) + Monoshock ---
  const swingarm = new THREE.Mesh(makeRoundedSlab(0.085, 0.13, 0.68, 0.04, 0.02), mats.gunmetal);
  swingarm.position.set(0.15, -0.22, -0.6);
  swingarm.rotation.x = -0.18;
  swingarm.castShadow = true;
  bike.add(swingarm);

  // Green coil rear monoshock
  bike.add(makeTubeBetween([0, 0.12, -0.32], [0, -0.2, -0.52], 0.038, mats.kawasakiGreen, 12));

  // Rear racing slick wheel (64 radial segments!)
  const rearWheel = buildSportMotoWheel(wheelR, wheelR * 0.64, 0.22, mats, false);
  rearWheel.position.set(0, axleY, rearZ);
  bike.add(rearWheel);

  // Rear caliper
  const rearCaliper = new THREE.Mesh(makeRoundedSlab(0.06, 0.08, 0.11, 0.02, 0.01), mats.caliperRed);
  rearCaliper.position.set(-0.1, axleY + 0.1, rearZ + 0.12);
  bike.add(rearCaliper);

  // --- Heat-Tinted Rainbow Titanium Exhaust Pipe (right side!) ---
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12, -0.22, 0.28),
    new THREE.Vector3(-0.2, -0.24, -0.14),
    new THREE.Vector3(-0.24, -0.16, -0.45),
    new THREE.Vector3(-0.25, -0.02, -0.78),
    new THREE.Vector3(-0.24, 0.09, -1.04),
  ]);
  const exhaustPipe = new THREE.Mesh(new THREE.TubeGeometry(exhaustCurve, 32, 0.046, 16, false), mats.titanium);
  exhaustPipe.castShadow = true;
  bike.add(exhaustPipe);
  // Larger megaphone canister & seamless carbon fiber end cap
  const mufflerGroup = new THREE.Group();
  mufflerGroup.position.set(-0.245, 0.04, -0.92);
  mufflerGroup.rotation.x = 0.34;
  const muffler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.052, 0.44, 24).rotateX(Math.PI / 2),
    mats.titanium
  );
  muffler.castShadow = true;
  mufflerGroup.add(muffler);
  const endCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.064, 0.11, 20).rotateX(Math.PI / 2),
    mats.carbon
  );
  endCap.position.set(0, 0, -0.25);
  mufflerGroup.add(endCap);
  bike.add(mufflerGroup);

  // --- Steering Head + Upside-Down Gold Front Forks + Clip-ons + TFT Dash + Front Wheel ---
  const frontForkPivot = new THREE.Group();
  frontForkPivot.position.set(0, 0.38, 0.46);
  bike.add(frontForkPivot);

  const localFrontZ = frontZ - 0.46; // 0.46
  const localAxleY = axleY - 0.38; // -0.72

  // Upper & lower triple clamps
  for (const ty of [0.06, -0.12]) {
    const clamp = new THREE.Mesh(makeRoundedSlab(0.28, 0.04, 0.12, 0.03, 0.01), mats.gunmetal);
    clamp.position.set(0, ty, 0.04);
    frontForkPivot.add(clamp);
  }

  // Anodized gold USD outer tubes + mirror chrome inner stanchions
  for (const sx of [-0.115, 0.115]) {
    frontForkPivot.add(
      makeTubeBetween([sx, 0.1, 0.05], [sx, -0.34, localFrontZ * 0.56], 0.031, mats.goldFork, 14)
    );
    frontForkPivot.add(
      makeTubeBetween([sx, -0.32, localFrontZ * 0.54], [sx, localAxleY, localFrontZ], 0.022, mats.chrome, 14)
    );
    // Radial Brembo-style front caliper
    const fCal = new THREE.Mesh(makeRoundedSlab(0.055, 0.11, 0.09, 0.02, 0.01), mats.caliperRed);
    fCal.position.set(sx * 0.9, localAxleY + 0.08, localFrontZ - 0.14);
    frontForkPivot.add(fCal);

    // Clip-on racing handlebars & grips
    frontForkPivot.add(
      makeTubeBetween([sx, 0.06, 0.04], [sx * 2.7, 0.01, -0.12], 0.016, mats.darkTrim, 10)
    );
    // Brake / clutch lever
    frontForkPivot.add(
      makeTubeBetween([sx * 2.1, 0.025, -0.04], [sx * 2.85, 0.01, 0.01], 0.008, mats.chrome, 6, false)
    );
  }

  // Digital TFT Racing Instrument Cluster
  const tftTex = createDashboardTexture('bike');
  const tft = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.095),
    new THREE.MeshStandardMaterial({
      map: tftTex,
      emissive: '#ffffff',
      emissiveMap: tftTex,
      emissiveIntensity: 0.72,
      roughness: 0.25,
    })
  );
  tft.position.set(0, 0.15, 0.16);
  tft.rotation.y = Math.PI;
  tft.rotation.x = 0.42;
  frontForkPivot.add(tft);

  // Sculpted carbon-fiber front fender hugging front tire
  const fFender = new THREE.Mesh(
    new THREE.TorusGeometry(wheelR + 0.025, 0.065, 10, 28, Math.PI * 0.62),
    mats.carbon
  );
  fFender.rotation.y = Math.PI / 2;
  fFender.rotation.z = 0.35;
  fFender.scale.set(1.1, 1.0, 1.0);
  fFender.position.set(0, localAxleY, localFrontZ);
  frontForkPivot.add(fFender);

  // Front racing slick wheel (64 radial segments!)
  const frontWheel = buildSportMotoWheel(wheelR, wheelR * 0.64, 0.145, mats, true);
  frontWheel.position.set(0, localAxleY, localFrontZ);
  frontForkPivot.add(frontWheel);

  return {
    group: root,
    leanGroup: bike,
    frontForkPivot,
    frontWheelMesh: frontWheel,
    rearWheelMesh: rearWheel,
  };
}
