import * as THREE from 'three';
import type { AirportAircraft, AirportProp } from '../types';
import type { GameMaterialLibrary } from './materials';

export const WORLD_SCALE = 0.1; // 10 engine units = 1 meter in Three.js

export interface R32Rig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[]; // 4 wheel spin pivots [FL, FR, RL, RR]
  frontSteerPivots: THREE.Object3D[]; // [FL, FR]
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  brakeLights: THREE.Mesh[];
  // All 6 real 3D mounted weapons
  heavyGunGroup: THREE.Group;
  heavyGunBarrel: THREE.Mesh;
  heavyGunFlash: THREE.Mesh;
  launcherLeft: THREE.Group;
  launcherRight: THREE.Group;
  missilePodGroup: THREE.Group;
  mineHatchGroup: THREE.Group;
  oilNozzleGroup: THREE.Group;
  minigunLeftGroup: THREE.Group;
  minigunRightGroup: THREE.Group;
  minigunBarrelLeft: THREE.Group;
  minigunBarrelRight: THREE.Group;
  minigunFlashLeft: THREE.Mesh;
  minigunFlashRight: THREE.Mesh;
  interiorWheel: THREE.Group;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  contactShadow: THREE.Mesh;
}

export interface GodzillaRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  tailSegments: THREE.Group[]; // 4 progressive articulated tail segments
  dorsalPlates: Array<{ mesh: THREE.Mesh; order: number; mat: THREE.MeshStandardMaterial }>;
  jawAnchor: THREE.Object3D;
  mouthOrb: THREE.Mesh;
  mouthLight: THREE.PointLight;
  eyeLeftMat: THREE.MeshBasicMaterial;
  eyeRightMat: THREE.MeshBasicMaterial;
  skinMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
}

export function buildR32Model(mats: GameMaterialLibrary): R32Rig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Clone car paint material so damage stages darken/scorch independently
  const bodyPaintMat = mats.r32Paint.clone();

  // Contact shadow grounding plane
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.0), mats.contactShadow);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // === Primary R32 Coupe Silhouette (nose facing +X, length ~4.6m, width ~1.88m) ===
  const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.56, 1.84), bodyPaintMat);
  lowerChassis.position.set(0, 0.58, 0);
  lowerChassis.castShadow = true;
  lowerChassis.receiveShadow = true;
  bodyGroup.add(lowerChassis);

  // Sculpted front hood sloping slightly down toward grille
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.16, 1.72), bodyPaintMat);
  hood.position.set(1.42, 0.87, 0);
  hood.rotation.z = -0.055;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Front aero bumper + GT-R intercooler intake
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 1.9), bodyPaintMat);
  frontBumper.position.set(2.15, 0.44, 0);
  bodyGroup.add(frontBumper);
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 1.92), mats.r32Trim);
  frontLip.position.set(2.26, 0.24, 0);
  bodyGroup.add(frontLip);
  const intercooler = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.96), mats.r32Rim);
  intercooler.position.set(2.34, 0.4, 0);
  bodyGroup.add(intercooler);
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.94), mats.r32Trim);
  frontGrille.position.set(2.29, 0.72, 0);
  bodyGroup.add(frontGrille);

  // Cabin greenhouse (distinctive boxy-sleek R32 profile!)
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.5), bodyPaintMat);
  cabinRoof.position.set(-0.22, 1.38, 0);
  cabinRoof.castShadow = true;
  bodyGroup.add(cabinRoof);

  // Windshield & rear glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 1.48), mats.r32Glass);
  windshield.position.set(0.84, 1.15, 0);
  windshield.rotation.z = -0.58;
  bodyGroup.add(windshield);
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 1.46), mats.r32Glass);
  rearGlass.position.set(-1.26, 1.15, 0);
  rearGlass.rotation.z = 0.56;
  bodyGroup.add(rearGlass);
  // Side glass band
  const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.42, 0.05), mats.r32Glass);
  sideGlassL.position.set(-0.2, 1.13, -0.74);
  bodyGroup.add(sideGlassL);
  const sideGlassR = sideGlassL.clone();
  sideGlassR.position.z = 0.74;
  bodyGroup.add(sideGlassR);

  // Rear pillars (C-pillars) & A-pillars
  const pillarGeo = new THREE.BoxGeometry(0.1, 0.52, 0.1);
  for (const [px, pz, rz] of [
    [0.64, -0.72, -0.55],
    [0.64, 0.72, -0.55],
    [-1.08, -0.72, 0.52],
    [-1.08, 0.72, 0.52],
  ] as Array<[number, number, number]>) {
    const p = new THREE.Mesh(pillarGeo, bodyPaintMat);
    p.position.set(px, 1.14, pz);
    p.rotation.z = rz;
    bodyGroup.add(p);
  }

  // Visible Interior (dashboard, seats, steering wheel!)
  const interiorDash = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 1.42), mats.r32Trim);
  interiorDash.position.set(0.55, 0.92, 0);
  bodyGroup.add(interiorDash);
  const seatGeo = new THREE.BoxGeometry(0.46, 0.62, 0.44);
  const seatL = new THREE.Mesh(seatGeo, mats.r32Trim);
  seatL.position.set(-0.28, 0.86, -0.36);
  const seatR = seatL.clone();
  seatR.position.z = 0.36;
  bodyGroup.add(seatL, seatR);
  const interiorWheel = new THREE.Group();
  interiorWheel.position.set(0.32, 0.98, 0.36); // RHD Skyline GT-R!
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 16), mats.r32Trim);
  rim.rotation.y = Math.PI / 2;
  interiorWheel.add(rim);
  bodyGroup.add(interiorWheel);

  // Side skirts & side mirrors
  const skirtGeo = new THREE.BoxGeometry(2.55, 0.14, 0.12);
  const skirtL = new THREE.Mesh(skirtGeo, mats.r32Trim);
  skirtL.position.set(0, 0.27, -0.94);
  const skirtR = skirtL.clone();
  skirtR.position.z = 0.94;
  bodyGroup.add(skirtL, skirtR);

  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.12, 0.22);
  const mirrorL = new THREE.Mesh(mirrorGeo, bodyPaintMat);
  mirrorL.position.set(0.66, 0.94, -0.98);
  const mirrorR = mirrorL.clone();
  mirrorR.position.z = 0.98;
  bodyGroup.add(mirrorL, mirrorR);

  // Rear trunk deck + Iconic GT-R Rear Wing Spoiler!
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 1.72), bodyPaintMat);
  trunk.position.set(-1.82, 0.88, 0);
  bodyGroup.add(trunk);
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 1.76), bodyPaintMat);
  wingBlade.position.set(-2.12, 1.24, 0);
  wingBlade.rotation.z = 0.12;
  wingBlade.castShadow = true;
  bodyGroup.add(wingBlade);
  const wingPostGeo = new THREE.BoxGeometry(0.24, 0.34, 0.08);
  const postL = new THREE.Mesh(wingPostGeo, bodyPaintMat);
  postL.position.set(-2.1, 1.07, -0.72);
  const postR = postL.clone();
  postR.position.z = 0.72;
  bodyGroup.add(postL, postR);

  // Iconic Rectangular R32 Headlights + Real SpotLights!
  const hlGeo = new THREE.BoxGeometry(0.08, 0.16, 0.4);
  const hlL = new THREE.Mesh(hlGeo, mats.r32Headlight);
  hlL.position.set(2.3, 0.72, -0.68);
  const hlR = hlL.clone();
  hlR.position.z = 0.68;
  bodyGroup.add(hlL, hlR);

  const headlightLeft = new THREE.SpotLight(0xfff4d6, 95, 110, Math.PI / 5.2, 0.55, 1.35);
  headlightLeft.position.set(2.35, 0.72, -0.68);
  headlightLeft.target.position.set(32, -0.4, -0.8);
  bodyGroup.add(headlightLeft, headlightLeft.target);

  const headlightRight = new THREE.SpotLight(0xfff4d6, 95, 110, Math.PI / 5.2, 0.55, 1.35);
  headlightRight.position.set(2.35, 0.72, 0.68);
  headlightRight.target.position.set(32, -0.4, 0.8);
  bodyGroup.add(headlightRight, headlightRight.target);

  // Iconic QUAD Circular Red R32 Taillights!
  const brakeLights: THREE.Mesh[] = [];
  const tlGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.07, 16);
  tlGeo.rotateZ(Math.PI / 2);
  for (const tz of [-0.72, -0.44, 0.44, 0.72]) {
    const matClone = mats.r32Taillight.clone();
    const ring = new THREE.Mesh(tlGeo, matClone);
    ring.position.set(-2.29, 0.73, tz);
    bodyGroup.add(ring);
    brakeLights.push(ring);
  }

  // Twin rear exhaust tips
  const exhaustGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.25, 10);
  exhaustGeo.rotateZ(Math.PI / 2);
  const ex1 = new THREE.Mesh(exhaustGeo, mats.r32Rim);
  ex1.position.set(-2.34, 0.28, -0.58);
  const ex2 = ex1.clone();
  ex2.position.z = -0.44;
  bodyGroup.add(ex1, ex2);

  // === 4 Rotating Wheels with Multi-Spoke Rims & Brake Discs ===
  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.27, 18);
  tireGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.285, 12);
  rimGeo.rotateX(Math.PI / 2);
  const discGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12);
  discGeo.rotateX(Math.PI / 2);

  const wheelPositions: Array<[number, number, number, boolean]> = [
    [1.36, 0.36, -0.92, true],
    [1.36, 0.36, 0.92, true],
    [-1.34, 0.36, -0.92, false],
    [-1.34, 0.36, 0.92, false],
  ];

  for (const [wx, wy, wz, isFront] of wheelPositions) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    const spinPivot = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, mats.r32Tire);
    tire.castShadow = true;
    const wRim = new THREE.Mesh(rimGeo, mats.r32Rim);
    const disc = new THREE.Mesh(discGeo, mats.weaponAccentRed);
    // Visual spokes so rotation reads crisply
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.3), mats.r32Trim);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.3), mats.r32Trim);
    spinPivot.add(tire, wRim, disc, spoke, spoke2);
    steerPivot.add(spinPivot);
    root.add(steerPivot);
    wheels.push(spinPivot);
    if (isFront) frontSteerPivots.push(steerPivot);
  }

  // === ALL 6 REAL 3D VEHICLE-MOUNTED WEAPONS ===
  // 1. Central Roof Heavy Gun
  const heavyGunGroup = new THREE.Group();
  heavyGunGroup.position.set(-0.22, 1.48, 0);
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.2, 12), mats.weaponGunmetal);
  const turretHousing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.38), mats.weaponGunmetal);
  turretHousing.position.y = 0.2;
  const heavyGunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.35, 10), mats.steelDark);
  heavyGunBarrel.rotation.z = -Math.PI / 2;
  heavyGunBarrel.position.set(0.75, 0.22, 0);
  const heavyGunFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.7, 8),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 })
  );
  heavyGunFlash.rotation.z = -Math.PI / 2;
  heavyGunFlash.position.set(1.62, 0.22, 0);
  heavyGunFlash.visible = false;
  heavyGunGroup.add(turretBase, turretHousing, heavyGunBarrel, heavyGunFlash);
  bodyGroup.add(heavyGunGroup);

  // 2. Dual Side Rocket / Grenade Launchers
  const makeLauncher = (zSign: number) => {
    const g = new THREE.Group();
    g.position.set(0.05, 1.18, zSign * 1.05);
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.26, 0.28), mats.weaponGunmetal);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.24), mats.weaponAccentRed);
    cap.position.x = 0.46;
    g.add(pod, cap);
    return g;
  };
  const launcherLeft = makeLauncher(-1);
  const launcherRight = makeLauncher(1);
  bodyGroup.add(launcherLeft, launcherRight);

  // 3. Rear Landmine Deploy Hatch
  const mineHatchGroup = new THREE.Group();
  mineHatchGroup.position.set(-2.15, 0.42, 0);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.62), mats.weaponGunmetal);
  const warningStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.52), mats.propOrange);
  warningStripe.position.x = -0.16;
  mineHatchGroup.add(hatch, warningStripe);
  bodyGroup.add(mineHatchGroup);

  // 4. Roof 10-Missile Salvo Pod
  const missilePodGroup = new THREE.Group();
  missilePodGroup.position.set(-0.92, 1.5, 0);
  const podBox = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.3, 1.15), mats.weaponGunmetal);
  missilePodGroup.add(podBox);
  for (let i = 0; i < 5; i++) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), mats.weaponAccentRed);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(0.42, 0.05, -0.4 + i * 0.2);
    const tip2 = tip.clone();
    tip2.position.y = -0.07;
    missilePodGroup.add(tip, tip2);
  }
  missilePodGroup.rotation.z = 0.18;
  bodyGroup.add(missilePodGroup);

  // 5. Rear Oil Spill Nozzle & Tank
  const oilNozzleGroup = new THREE.Group();
  oilNozzleGroup.position.set(-2.0, 0.34, 0.56);
  const oilTank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 10), mats.propYellow);
  oilTank.rotation.z = Math.PI / 2;
  oilNozzleGroup.add(oilTank);
  bodyGroup.add(oilNozzleGroup);

  // 6. Twin 6-Barrel Rotary Miniguns!
  const makeMinigun = (zSign: number) => {
    const g = new THREE.Group();
    g.position.set(1.22, 0.96, zSign * 0.88);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.24), mats.weaponGunmetal);
    const barrelCluster = new THREE.Group();
    barrelCluster.position.set(0.58, 0, 0);
    const singleBarrel = new THREE.CylinderGeometry(0.022, 0.022, 0.88, 6);
    singleBarrel.rotateZ(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(singleBarrel, mats.weaponBrass);
      b.position.set(0, Math.sin(a) * 0.068, Math.cos(a) * 0.068);
      barrelCluster.add(b);
    }
    const flash = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.52, 7),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
    );
    flash.rotation.z = -Math.PI / 2;
    flash.position.set(1.22, 0, 0);
    flash.visible = false;
    g.add(housing, barrelCluster, flash);
    return { g, barrelCluster, flash };
  };
  const mgL = makeMinigun(-1);
  const mgR = makeMinigun(1);
  bodyGroup.add(mgL.g, mgR.g);

  return {
    root,
    bodyGroup,
    wheels,
    frontSteerPivots,
    headlightLeft,
    headlightRight,
    brakeLights,
    heavyGunGroup,
    heavyGunBarrel,
    heavyGunFlash,
    launcherLeft,
    launcherRight,
    missilePodGroup,
    mineHatchGroup,
    oilNozzleGroup,
    minigunLeftGroup: mgL.g,
    minigunRightGroup: mgR.g,
    minigunBarrelLeft: mgL.barrelCluster,
    minigunBarrelRight: mgR.barrelCluster,
    minigunFlashLeft: mgL.flash,
    minigunFlashRight: mgR.flash,
    interiorWheel,
    bodyPaintMat,
    contactShadow,
  };
}

export function buildGodzillaModel(mats: GameMaterialLibrary): GodzillaRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = mats.godzillaSkin.clone();
  const eyeLeftMat = mats.godzillaEye.clone();
  const eyeRightMat = mats.godzillaEye.clone();

  // Giant grounding contact shadow
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), mats.contactShadow);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.08;
  root.add(contactShadow);

  // Colossal height ~38m (38 Three.js units) vs 4.6m R32!
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 18.5, 0);
  bodyPivot.add(torsoGroup);

  // Massive Armored Lower Hips & Barrel Chest
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.4, 9.5, 10), skinMat);
  pelvis.position.set(-1.5, -2.5, 0);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  torsoGroup.add(pelvis);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.6, 13.5, 10), skinMat);
  chest.position.set(1.8, 5.8, 0);
  chest.rotation.z = -0.22; // iconic slight forward predator hunch!
  chest.castShadow = true;
  torsoGroup.add(chest);

  const bellyPlates = new THREE.Mesh(new THREE.BoxGeometry(5.4, 14.5, 7.2), mats.godzillaUnderbelly);
  bellyPlates.position.set(5.4, 2.2, 0);
  bellyPlates.rotation.z = -0.22;
  torsoGroup.add(bellyPlates);

  // Thick Muscular Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 5.1, 7.2, 10), skinMat);
  neck.position.set(4.5, 13.2, 0);
  neck.rotation.z = -0.3;
  neck.castShadow = true;
  torsoGroup.add(neck);

  // === Iconic 2019 Blocky Head + Articulated Jaw + Glowing Blue Eyes ===
  const headGroup = new THREE.Group();
  headGroup.position.set(6.5, 16.5, 0);
  torsoGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.8, 4.4), skinMat);
  cranium.position.set(0.8, 0.8, 0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 3.4), skinMat);
  upperSnout.position.set(4.8, 0.5, 0);
  headGroup.add(upperSnout);

  const browRidgeL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 1.3), skinMat);
  browRidgeL.position.set(2.8, 2.35, -1.65);
  browRidgeL.rotation.x = 0.2;
  const browRidgeR = browRidgeL.clone();
  browRidgeR.position.z = 1.65;
  browRidgeR.rotation.x = -0.2;
  headGroup.add(browRidgeL, browRidgeR);

  // Glowing electric-blue eyes
  const eyeGeo = new THREE.SphereGeometry(0.45, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeLeftMat);
  eyeL.position.set(3.4, 1.35, -1.88);
  const eyeR = new THREE.Mesh(eyeGeo, eyeRightMat);
  eyeR.position.set(3.4, 1.35, 1.88);
  headGroup.add(eyeL, eyeR);

  // Articulated Lower Jaw
  const jawGroup = new THREE.Group();
  jawGroup.position.set(1.2, -0.5, 0);
  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 3.1), skinMat);
  lowerJaw.position.set(2.8, -0.4, 0);
  jawGroup.add(lowerJaw);
  headGroup.add(jawGroup);

  // Mouth Energy Core Anchor + Charging Plasma Orb + Dynamic Blue Point Light!
  const jawAnchor = new THREE.Object3D();
  jawAnchor.position.set(5.4, -0.1, 0);
  headGroup.add(jawAnchor);

  const mouthOrb = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95 })
  );
  mouthOrb.visible = false;
  jawAnchor.add(mouthOrb);

  const mouthLight = new THREE.PointLight(0x38bdf8, 0, 180, 1.2);
  jawAnchor.add(mouthLight);

  // === Massive Muscular Legs & Clawed Feet ===
  const buildLeg = (zSign: number) => {
    const leg = new THREE.Group();
    leg.position.set(-0.6, 16.5, zSign * 5.8);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.6, 10.5, 9), skinMat);
    thigh.position.set(0.4, -4.5, 0);
    thigh.rotation.z = -0.14;
    thigh.castShadow = true;
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 9.2, 9), skinMat);
    calf.position.set(-0.6, -12.0, 0);
    calf.rotation.z = 0.14;
    calf.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.2, 5.2), skinMat);
    foot.position.set(1.4, -15.4, 0);
    leg.add(thigh, calf, foot);
    // Heavy claws
    const clawGeo = new THREE.ConeGeometry(0.65, 2.2, 6);
    clawGeo.rotateZ(-Math.PI / 2);
    for (const cz of [-1.7, 0, 1.7]) {
      const c = new THREE.Mesh(clawGeo, mats.r32Trim);
      c.position.set(5.4, -15.9, cz);
      leg.add(c);
    }
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // === Muscular Forearms & Claws ===
  const buildArm = (zSign: number) => {
    const arm = new THREE.Group();
    arm.position.set(4.5, 8.6, zSign * 6.8);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.8, 7.5, 8), skinMat);
    upper.position.set(1.8, -2.5, zSign * 0.5);
    upper.rotation.z = 0.55;
    upper.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.5, 6.2, 8), skinMat);
    forearm.position.set(4.8, -5.0, zSign * 0.8);
    forearm.rotation.z = 0.9;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.4), skinMat);
    hand.position.set(7.4, -5.6, zSign * 0.8);
    arm.add(upper, forearm, hand);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoGroup.add(leftArm, rightArm);

  // === Articulated 4-Segment Heavy Tail (fluid sway & sweeping attack!) ===
  const tailSegments: THREE.Group[] = [];
  const dorsalPlates: Array<{ mesh: THREE.Mesh; order: number; mat: THREE.MeshStandardMaterial }> = [];
  let parentObj: THREE.Object3D = torsoGroup;
  const segSpecs: Array<{ len: number; r1: number; r2: number; pos: [number, number, number] }> = [
    { len: 12.5, r1: 4.8, r2: 3.4, pos: [-6.0, -5.2, 0] },
    { len: 12.0, r1: 3.4, r2: 2.3, pos: [-11.5, -2.2, 0] },
    { len: 11.5, r1: 2.3, r2: 1.4, pos: [-11.2, -1.0, 0] },
    { len: 10.5, r1: 1.4, r2: 0.45, pos: [-10.6, 0.2, 0] },
  ];

  segSpecs.forEach((sp, idx) => {
    const seg = new THREE.Group();
    seg.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(sp.r2, sp.r1, sp.len, 9), skinMat);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.x = -sp.len * 0.48;
    mesh.castShadow = idx < 2;
    seg.add(mesh);

    // Tail dorsal spines (ignite FIRST during atomic charge-up!)
    const pMat = mats.godzillaDorsal.clone();
    const plate = new THREE.Mesh(new THREE.ConeGeometry(sp.r1 * 0.48, sp.r1 * 1.35, 5), pMat);
    plate.position.set(-sp.len * 0.42, sp.r1 * 0.95, 0);
    plate.rotation.z = 0.35;
    seg.add(plate);
    dorsalPlates.push({ mesh: plate, order: (3 - idx) / 10, mat: pMat }); // tail ignites 0.0 -> 0.3

    parentObj.add(seg);
    tailSegments.push(seg);
    parentObj = seg;
  });

  // === Maple-Leaf Back Dorsal Plates (ignite progressively toward head 0.35 -> 1.0!) ===
  const backPlates: Array<[number, number, number]> = [
    [-4.2, -1.2, 2.8],
    [-3.6, 1.5, 4.2],
    [-2.8, 4.6, 5.4],
    [-1.8, 7.6, 6.2],
    [-0.4, 10.5, 5.0],
    [1.4, 12.8, 3.6],
  ];
  backPlates.forEach(([px, py, size], idx) => {
    const pMat = mats.godzillaDorsal.clone();
    const shape = new THREE.Shape();
    shape.moveTo(-size * 0.45, 0);
    shape.lineTo(-size * 0.15, size * 0.85);
    shape.lineTo(size * 0.05, size * 1.15);
    shape.lineTo(size * 0.28, size * 0.72);
    shape.lineTo(size * 0.45, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.75, bevelEnabled: true, bevelSize: 0.18, bevelThickness: 0.18, bevelSegments: 1 });
    geo.translate(0, 0, -0.375);
    const mesh = new THREE.Mesh(geo, pMat);
    mesh.position.set(px, py, 0);
    mesh.rotation.z = 0.52;
    torsoGroup.add(mesh);
    dorsalPlates.push({ mesh, order: 0.38 + (idx / backPlates.length) * 0.62, mat: pMat });
  });

  return {
    root,
    bodyPivot,
    torsoGroup,
    headGroup,
    jawGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    tailSegments,
    dorsalPlates,
    jawAnchor,
    mouthOrb,
    mouthLight,
    eyeLeftMat,
    eyeRightMat,
    skinMat,
    contactShadow,
  };
}

export function buildAircraftModel(ac: AirportAircraft, mats: GameMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const isCargo = ac.kind === 'CARGO_PLANE';
  const isPrivate = ac.kind === 'PRIVATE_JET_1' || ac.kind === 'PRIVATE_JET_2';
  const bodyMat = isCargo ? mats.cargoGray : mats.jetWhite;

  const length = isPrivate ? 14 : isCargo ? 25 : 26;
  const radius = isPrivate ? 1.25 : isCargo ? 2.45 : 2.1;
  const span = isPrivate ? 12 : isCargo ? 24 : 23;
  const liftY = isPrivate ? 2.3 : 3.4;

  // Contact shadow
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(length * 1.15, span * 1.05), mats.contactShadow);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.05;
  g.add(sh);

  // Fuselage
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.92, length * 0.78, 14), bodyMat);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.position.y = liftY;
  fuselage.castShadow = true;
  g.add(fuselage);

  // Nose cone + Cockpit windows
  const nose = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), bodyMat);
  nose.scale.set(1.5, 0.92, 0.96);
  nose.position.set(length * 0.39, liftY - 0.1, 0);
  g.add(nose);
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, radius * 1.25), mats.aircraftGlass);
  cockpit.position.set(length * 0.42, liftY + radius * 0.42, 0);
  g.add(cockpit);

  // Tail cone + Vertical/Horizontal stabilizers
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.92, length * 0.25, 12), bodyMat);
  tailCone.rotation.z = Math.PI / 2;
  tailCone.position.set(-length * 0.5, liftY + 0.18, 0);
  g.add(tailCone);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(isPrivate ? 3.2 : 5.2, isPrivate ? 3.0 : 5.6, 0.35), isCargo ? mats.cargoGray : mats.jetAccent);
  fin.position.set(-length * 0.48, liftY + (isPrivate ? 2.4 : 4.2), 0);
  fin.rotation.z = 0.28;
  fin.castShadow = true;
  g.add(fin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(isPrivate ? 2.0 : 3.2, 0.25, span * 0.38), bodyMat);
  hStab.position.set(-length * 0.5, isPrivate ? liftY + 3.6 : liftY + 0.6, 0);
  g.add(hStab);

  // Swept Main Wings
  const wing = new THREE.Mesh(new THREE.BoxGeometry(isPrivate ? 2.8 : 4.4, 0.38, span), bodyMat);
  wing.position.set(isCargo ? 1.5 : 0.2, isCargo ? liftY + radius * 0.65 : liftY - radius * 0.3, 0);
  wing.castShadow = true;
  g.add(wing);

  // Wingtip Nav Lights (Red left / Green right)
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.26, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  navL.position.set(wing.position.x, wing.position.y, -span * 0.5);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.26, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  navR.position.set(wing.position.x, wing.position.y, span * 0.5);
  g.add(navL, navR);

  // Engine Nacelles
  const engGeo = new THREE.CylinderGeometry(isPrivate ? 0.45 : 0.78, isPrivate ? 0.42 : 0.72, isPrivate ? 2.4 : 3.6, 10);
  engGeo.rotateZ(Math.PI / 2);
  const engOffsets = isPrivate ? [-2.2, 2.2] : isCargo ? [-8.5, -4.5, 4.5, 8.5] : [-5.8, 5.8];
  for (const ez of engOffsets) {
    const e = new THREE.Mesh(engGeo, mats.steelDark);
    if (isPrivate) e.position.set(-length * 0.34, liftY + 0.5, ez * 0.85);
    else e.position.set(wing.position.x + 0.6, wing.position.y - 0.9, ez);
    g.add(e);
  }

  // Landing gear struts & tires
  const strutGeo = new THREE.CylinderGeometry(0.16, 0.16, liftY, 6);
  for (const [gx, gz] of [
    [length * 0.32, 0],
    [0, -radius * 1.45],
    [0, radius * 1.45],
  ] as Array<[number, number]>) {
    const st = new THREE.Mesh(strutGeo, mats.steelDark);
    st.position.set(gx, liftY * 0.5, gz);
    g.add(st);
  }

  return g;
}

export function buildPropModel(p: AirportProp, mats: GameMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  switch (p.kind) {
    case 'FUEL_TRUCK': {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 3.2), mats.jetWhite);
      cab.position.set(4.1, 1.85, 0);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 7.6, 12), mats.propYellow);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(-1.7, 2.15, 0);
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.75, 3.1), mats.steelDark);
      chassis.position.set(0, 0.75, 0);
      cab.castShadow = true;
      tank.castShadow = true;
      g.add(cab, tank, chassis);
      break;
    }
    case 'BUS': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.2, 2.8), mats.propBlue);
      body.position.y = 2.05;
      body.castShadow = true;
      const win = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.15, 2.86), mats.towerGlass);
      win.position.y = 2.35;
      g.add(body, win);
      break;
    }
    case 'BAGGAGE_CART': {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 1.65), mats.steelDark);
      bed.position.y = 0.5;
      const bag1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 1.2), mats.propOrange);
      bag1.position.set(-0.6, 1.12, 0);
      const bag2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.72, 1.1), mats.propBlue);
      bag2.position.set(0.7, 1.06, 0);
      g.add(bed, bag1, bag2);
      break;
    }
    case 'TOWER_VAN':
    case 'POLICE_VAN':
    case 'FIRE_VAN':
    case 'MAIL_VAN':
    case 'TRANSPORT_VAN': {
      const vanLen = p.kind === 'TRANSPORT_VAN' ? 7.0 : 6.4;
      const vanMat =
        p.kind === 'FIRE_VAN'
          ? mats.propOrange
          : p.kind === 'POLICE_VAN'
            ? mats.propBlue
            : p.kind === 'MAIL_VAN'
              ? mats.propYellow
              : mats.jetWhite;
      const body = new THREE.Mesh(new THREE.BoxGeometry(vanLen, 2.45, 2.5), vanMat);
      body.position.y = 1.5;
      body.castShadow = true;
      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.28, 1.05),
        p.kind === 'POLICE_VAN' ? mats.propBlue : mats.propOrange
      );
      beacon.position.y = 2.86;
      g.add(body, beacon);
      break;
    }
    case 'CONTAINER': {
      const num = parseInt(p.id.replace(/\D+/g, ''), 10) || 0;
      const cMat = num % 3 === 0 ? mats.cargoGray : num % 3 === 1 ? mats.propBlue : mats.propOrange;
      const box = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.6, 2.5), cMat);
      box.position.y = 1.3;
      box.castShadow = true;
      g.add(box);
      break;
    }
    case 'CRATE': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 2.2), mats.weaponBrass);
      box.position.y = 1.0;
      box.castShadow = true;
      g.add(box);
      break;
    }
    case 'BARRIER': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.95, 0.65), mats.terminalConcrete);
      bar.position.y = 0.48;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.2, 0.68), mats.propOrange);
      stripe.position.y = 0.72;
      g.add(bar, stripe);
      break;
    }
    case 'SIGN': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), mats.steelDark);
      post.position.y = 1.2;
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.18), mats.propYellow);
      board.position.y = 2.45;
      g.add(post, board);
      break;
    }
    case 'LIGHT_POLE': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 11.5, 8), mats.steelDark);
      pole.position.y = 5.75;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.35), mats.steelDark);
      arm.position.set(1.1, 11.4, 0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.65), mats.r32Headlight);
      bulb.position.set(2.0, 11.2, 0);
      g.add(pole, arm, bulb);
      break;
    }
    case 'CONE': {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.05, 8), mats.propOrange);
      cone.position.y = 0.52;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), mats.steelDark);
      base.position.y = 0.06;
      g.add(cone, base);
      break;
    }
  }
  return g;
}
