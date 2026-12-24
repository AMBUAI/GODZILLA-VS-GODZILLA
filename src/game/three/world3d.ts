import * as THREE from 'three';
import { WORLD_HEIGHT, WORLD_WIDTH, type AirportWorld } from '../airport';
import type { AirportBuilding, AirportRamp } from '../types';
import {
  instantiateBeaverAirport,
  instantiateCessna,
  instantiateInternationalAirport,
} from './assetLoader';
import type { GameMaterialLibrary } from './materials';
import { buildAircraftModel, buildPropModel, WORLD_SCALE } from './models';

export interface WorldExtraAssets {
  intlAirportTemplate: THREE.Group;
  beaverAirportTemplate: THREE.Group;
  cessnaTemplate: THREE.Group;
}

export interface World3DRig {
  root: THREE.Group;
  buildingMeshes: Map<string, { intact: THREE.Group; rubble: THREE.Group; baseHeight: number }>;
  aircraftMeshes: Map<string, THREE.Group>;
  propMeshes: Map<string, THREE.Group>;
  radarDish: THREE.Object3D | null;
  beaconLight: THREE.Mesh | null;
  radarDishes: THREE.Object3D[];
  beaconLights: THREE.Mesh[];
  update: (world: AirportWorld, timeSec: number) => void;
}

function createRampWedge(r: AirportRamp, mats: GameMaterialLibrary): THREE.Mesh {
  const s = WORLD_SCALE;
  const w = r.w * s;
  const d = r.h * s;
  const y0 = r.startZ * s;
  const y1 = r.endZ * s;

  // Height of each corner in world (local) coords centered at (0,0,0)
  // x: -w/2..+w/2, z: -d/2..+d/2 (where -d/2 is North, +d/2 is South)
  let hNW = y0, hNE = y0, hSW = y0, hSE = y0;
  if (r.direction === 'N') { hNW = y1; hNE = y1; }
  else if (r.direction === 'S') { hSW = y1; hSE = y1; }
  else if (r.direction === 'E') { hNE = y1; hSE = y1; }
  else if (r.direction === 'W') { hNW = y1; hSW = y1; }

  const hw = w / 2;
  const hd = d / 2;
  // Build solid triangular-prism wedge vertices (top slope + sides)
  const positions = new Float32Array([
    // Top sloped face (2 triangles)
    -hw, hNW, -hd,  -hw, hSW, hd,  hw, hSE, hd,
    -hw, hNW, -hd,   hw, hSE, hd,  hw, hNE, -hd,
    // North side
    -hw, 0, -hd,    -hw, hNW, -hd,  hw, hNE, -hd,
    -hw, 0, -hd,     hw, hNE, -hd,  hw, 0, -hd,
    // South side
    -hw, 0, hd,      hw, 0, hd,     hw, hSE, hd,
    -hw, 0, hd,      hw, hSE, hd,  -hw, hSW, hd,
    // West side
    -hw, 0, -hd,    -hw, 0, hd,    -hw, hSW, hd,
    -hw, 0, -hd,    -hw, hSW, hd,  -hw, hNW, -hd,
    // East side
    hw, 0, -hd,      hw, hNE, -hd,  hw, hSE, hd,
    hw, 0, -hd,      hw, hSE, hd,   hw, 0, hd,
  ]);

  const uvs = new Float32Array([
    0, 1, 0, 0, 1, 0,   0, 1, 1, 0, 1, 1,
    0, 0, 0, 1, 1, 1,   0, 0, 1, 1, 1, 0,
    0, 0, 1, 0, 1, 1,   0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,   0, 0, 1, 1, 0, 1,
    0, 0, 0, 1, 1, 1,   0, 0, 1, 1, 1, 0,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, r.isJump ? mats.rampStripe : mats.rampAsphalt);
  mesh.position.set((r.x + r.w / 2) * s, 0, (r.y + r.h / 2) * s);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function buildBuildingGroup(
  b: AirportBuilding,
  mats: GameMaterialLibrary
): { intact: THREE.Group; rubble: THREE.Group; radarDish: THREE.Object3D | null; beaconLight: THREE.Mesh | null } {
  const s = WORLD_SCALE;
  const w = b.w * s;
  const d = b.h * s;
  const h = b.height * s;
  const intact = new THREE.Group();
  let radarDish: THREE.Object3D | null = null;
  let beaconLight: THREE.Mesh | null = null;

  if (b.kind === 'TERMINAL') {
    // Grand multi-level international terminal with glass concourse & canopy pillars
    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.85, d * 0.82), mats.terminalGlass);
    core.position.y = h * 0.425;
    core.castShadow = true;
    core.receiveShadow = true;
    intact.add(core);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, h * 0.16, d * 1.08), mats.roofMetal);
    roof.position.y = h * 0.92;
    roof.castShadow = true;
    intact.add(roof);

    // Concrete horizontal bands & entrance canopy pillars
    const baseBand = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 0.12, d * 0.86), mats.terminalConcrete);
    baseBand.position.y = h * 0.06;
    intact.add(baseBand);

    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.48, h * 0.85, 8);
    for (let i = -4; i <= 4; i++) {
      const pFront = new THREE.Mesh(pillarGeo, mats.terminalConcrete);
      pFront.position.set(i * (w / 9.2), h * 0.425, d * 0.48);
      intact.add(pFront);
    }

    // Rooftop HVAC structures
    for (let i = -2; i <= 2; i++) {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.8, 4.2), mats.towerConcrete);
      hvac.position.set(i * 18, h + 0.9, -2);
      intact.add(hvac);
    }
  } else if (b.kind === 'TOWER') {
    // Tall prominent international control tower
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.24, w * 0.34, h * 0.78, 10), mats.towerConcrete);
    shaft.position.y = h * 0.39;
    shaft.castShadow = true;
    intact.add(shaft);

    const base = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, h * 0.16, d * 0.95), mats.terminalConcrete);
    base.position.y = h * 0.08;
    intact.add(base);

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.34, h * 0.14, 12), mats.towerGlass);
    deck.position.y = h * 0.84;
    intact.add(deck);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.52, w * 0.48, h * 0.05, 12), mats.roofMetal);
    cap.position.y = h * 0.935;
    intact.add(cap);

    // Rotating radar dish + mast beacon
    const radarGroup = new THREE.Group();
    radarGroup.position.set(0, h * 0.99, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 4.2, 6), mats.steelDark);
    mast.position.y = 2.1;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.7, 0.5), mats.r32Rim);
    bar.position.y = 3.2;
    radarGroup.add(mast, bar);
    intact.add(radarGroup);
    radarDish = radarGroup;

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2b2b })
    );
    beacon.position.set(0, h * 0.99 + 4.4, 0);
    intact.add(beacon);
    beaconLight = beacon;
  } else if (b.kind === 'HANGAR') {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.78, d), mats.hangarMetal);
    shell.position.y = h * 0.39;
    shell.castShadow = true;
    shell.receiveShadow = true;
    intact.add(shell);

    // Arched curved hangar roof
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(d * 0.5, d * 0.5, w * 1.02, 12, 1, false, 0, Math.PI),
      mats.roofMetal
    );
    arch.rotation.z = Math.PI / 2;
    arch.rotation.x = Math.PI / 2;
    arch.position.y = h * 0.78;
    intact.add(arch);

    // Recessed hangar door & warm service light band
    const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, h * 0.58, 0.6), mats.steelDark);
    door.position.set(0, h * 0.29, d * 0.505);
    intact.add(door);
    const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.55, 0.65), mats.r32Headlight);
    doorGlow.position.set(0, h * 0.6, d * 0.505);
    intact.add(doorGlow);
  } else if (b.kind === 'PARKING_DECK') {
    // Multi-level parking structure (3 open floors + concrete pillars + safety curbs!)
    const floors = 3;
    for (let f = 1; f <= floors; f++) {
      const fy = (h / floors) * f;
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.7, d),
        f === floors ? mats.parkingConcrete : mats.terminalConcrete
      );
      slab.position.y = fy - 0.35;
      slab.castShadow = true;
      slab.receiveShadow = true;
      intact.add(slab);
    }
    const colGeo = new THREE.BoxGeometry(1.1, h, 1.1);
    for (const cx of [-w * 0.44, 0, w * 0.44]) {
      for (const cz of [-d * 0.42, 0, d * 0.42]) {
        const col = new THREE.Mesh(colGeo, mats.terminalConcrete);
        col.position.set(cx, h / 2, cz);
        intact.add(col);
      }
    }
    // Concrete perimeter guard curbs (leaving West ramp entrance open!)
    const curbN = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.55), mats.terminalConcrete);
    curbN.position.set(0, h + 0.45, -d * 0.48);
    const curbS = curbN.clone();
    curbS.position.z = d * 0.48;
    intact.add(curbN, curbS);
  } else if (b.kind === 'HIGH_ROOF') {
    // Tall Sky Deck launch building reaching Godzilla eye level!
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.terminalConcrete);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    intact.add(body);

    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, h * 0.16, d + 0.25), mats.towerGlass);
    glassBand.position.y = h * 0.62;
    intact.add(glassBand);

    // Top deck driving surface & glowing cyan guide strips
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), mats.asphaltWet);
    deck.position.y = h - 0.1;
    deck.receiveShadow = true;
    intact.add(deck);

    const railMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, d * 0.96), railMat);
    railL.position.set(-w * 0.48, h + 0.28, 0);
    const railR = railL.clone();
    railR.position.x = w * 0.48;
    intact.add(railL, railR);
  } else if (b.kind === 'OVERPASS') {
    // True elevated road bridge with open space underneath for driving!
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), mats.asphaltWet);
    deck.position.y = h - 0.55;
    deck.castShadow = true;
    deck.receiveShadow = true;
    intact.add(deck);

    const curbGeo = new THREE.BoxGeometry(w, 0.75, 0.55);
    const cN = new THREE.Mesh(curbGeo, mats.terminalConcrete);
    cN.position.set(0, h + 0.35, -d * 0.47);
    const cS = cN.clone();
    cS.position.z = d * 0.47;
    intact.add(cN, cS);

    // Support piers positioned cleanly at edges so middle lanes stay open underneath!
    const pierGeo = new THREE.CylinderGeometry(1.1, 1.25, h - 1.0, 8);
    for (const px of [-w * 0.44, 0, w * 0.44]) {
      for (const pz of [-d * 0.42, d * 0.42]) {
        const pier = new THREE.Mesh(pierGeo, mats.terminalConcrete);
        pier.position.set(px, (h - 1.0) / 2, pz);
        pier.castShadow = true;
        intact.add(pier);
      }
    }
  } else {
    // Destructible Cargo Shed
    const shed = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.hangarMetal);
    shed.position.y = h / 2;
    shed.castShadow = true;
    shed.receiveShadow = true;
    intact.add(shed);
  }

  // Rubble group revealed when destroyed
  const rubble = new THREE.Group();
  rubble.visible = false;
  for (let i = 0; i < 6; i++) {
    const rw = w * (0.2 + Math.random() * 0.25);
    const rd = d * (0.2 + Math.random() * 0.25);
    const rh = 0.8 + Math.random() * 1.6;
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), mats.destroyedRubble);
    chunk.position.set((Math.random() - 0.5) * w * 0.7, rh / 2, (Math.random() - 0.5) * d * 0.7);
    chunk.rotation.y = Math.random() * Math.PI;
    rubble.add(chunk);
  }

  return { intact, rubble, radarDish, beaconLight };
}

export function buildWorld3D(
  world: AirportWorld,
  mats: GameMaterialLibrary,
  extraAssets?: WorldExtraAssets | null
): World3DRig {
  const s = WORLD_SCALE;
  const root = new THREE.Group();

  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(3800, 3800), mats.groundGrass);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set((WORLD_WIDTH * s) / 2, -0.18, (WORLD_HEIGHT * s) / 2);
  outerGround.receiveShadow = true;
  root.add(outerGround);

  const tarmacBase = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_WIDTH * s, WORLD_HEIGHT * s),
    new THREE.MeshStandardMaterial({ color: 0x101720, roughness: 0.9, metalness: 0.05 })
  );
  tarmacBase.rotation.x = -Math.PI / 2;
  tarmacBase.position.set((WORLD_WIDTH * s) / 2, 0, (WORLD_HEIGHT * s) / 2);
  tarmacBase.receiveShadow = true;
  root.add(tarmacBase);

  if (extraAssets?.intlAirportTemplate) {
    const intl = instantiateInternationalAirport(extraAssets.intlAirportTemplate, 390);
    intl.position.set(228, 0, 92);
    root.add(intl);
  }
  if (extraAssets?.beaverAirportTemplate) {
    const beaver = instantiateBeaverAirport(extraAssets.beaverAirportTemplate, 4.5);
    beaver.position.set(655, 0, 100);
    root.add(beaver);
  }

  // === Painted & Wet Textured Airport Zones (staggered Y to prevent Z-fighting!) ===
  for (const z of world.zones) {
    let mat = mats.asphaltWet;
    let y = 0.04;
    if (z.kind === 'RUNWAY') {
      mat = z.orientation === 'V' ? mats.asphaltRunwayV : mats.asphaltRunwayH;
      y = 0.08;
    } else if (z.kind === 'TAXIWAY') {
      mat = mats.taxiway;
      y = 0.05;
    } else if (z.kind === 'APRON' || z.kind === 'PARKING') {
      mat = mats.apronConcrete;
      y = 0.03;
    } else if (z.kind === 'DRIFT_PAD') {
      mat = mats.driftPad;
      y = 0.06;
    } else if (z.kind === 'REPAIR_BAY') {
      mat = mats.repairBay;
      y = 0.1;
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(z.w * s, z.h * s), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((z.x + z.w / 2) * s, y, (z.y + z.h / 2) * s);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // === Buildings, Terminal, Control Tower, Hangars, Parking, Sky Deck, Overpass ===
  const buildingMeshes = new Map<string, { intact: THREE.Group; rubble: THREE.Group; baseHeight: number }>();
  const radarDishes: THREE.Object3D[] = [];
  const beaconLights: THREE.Mesh[] = [];

  for (const b of world.buildings) {
    const container = new THREE.Group();
    container.position.set((b.x + b.w / 2) * s, 0, (b.y + b.h / 2) * s);
    const built = buildBuildingGroup(b, mats);
    container.add(built.intact, built.rubble);
    root.add(container);
    buildingMeshes.set(b.id, { intact: built.intact, rubble: built.rubble, baseHeight: b.height });
    if (built.radarDish) radarDishes.push(built.radarDish);
    if (built.beaconLight) beaconLights.push(built.beaconLight);
  }
  const radarDish = radarDishes[0] ?? null;
  const beaconLight = beaconLights[0] ?? null;

  // === Ramps & Stunt Jumps ===
  for (const r of world.ramps) {
    root.add(createRampWedge(r, mats));
  }

  const aircraftMeshes = new Map<string, THREE.Group>();
  for (const ac of world.aircraft) {
    const m =
      ac.kind === 'CESSNA' && extraAssets?.cessnaTemplate
        ? instantiateCessna(extraAssets.cessnaTemplate)
        : buildAircraftModel(ac, mats);
    m.position.set(ac.x * s, 0, ac.y * s);
    m.rotation.y = -ac.angle;
    root.add(m);
    aircraftMeshes.set(ac.id, m);
  }

  // === Ground Support Equipment & Destructible Props ===
  const propMeshes = new Map<string, THREE.Group>();
  for (const p of world.props) {
    const m = buildPropModel(p, mats);
    m.position.set(p.x * s, 0, p.y * s);
    m.rotation.y = -p.angle;
    root.add(m);
    propMeshes.set(p.id, m);
  }

  // === InstancedMesh Airport Runway & Taxiway Lights (only 4 draw calls!) ===
  const lightGeo = new THREE.SphereGeometry(0.28, 6, 6);
  const colorGroups: Record<'BLUE' | 'RED' | 'AMBER' | 'WHITE', Array<{ x: number; y: number }>> = {
    BLUE: [],
    RED: [],
    AMBER: [],
    WHITE: [],
  };
  for (const l of world.lights) {
    colorGroups[l.color].push({ x: l.x, y: l.y });
  }
  const colorHex = {
    BLUE: 0x38bdf8,
    RED: 0xff2b2b,
    AMBER: 0xf59e0b,
    WHITE: 0xf8fafc,
  };
  const dummy = new THREE.Object3D();
  (['BLUE', 'RED', 'AMBER', 'WHITE'] as const).forEach((k) => {
    const list = colorGroups[k];
    if (list.length === 0) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex[k] });
    const inst = new THREE.InstancedMesh(lightGeo, mat, list.length);
    list.forEach((pt, idx) => {
      dummy.position.set(pt.x * s, 0.35, pt.y * s);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  });

  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x09111a, roughness: 0.95 });
  const ridgeGeo = new THREE.ConeGeometry(62, 54, 5);
  const ridgeInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rx = 680 + (i % 3) * 85;
    const rz = 540 + (i % 3) * 75;
    dummy.position.set(
      (WORLD_WIDTH * s) / 2 + Math.cos(a) * rx,
      22,
      (WORLD_HEIGHT * s) / 2 + Math.sin(a) * rz
    );
    dummy.scale.set(1.3 + (i % 4) * 0.35, 0.85 + (i % 3) * 0.55, 1.05 + (i % 2) * 0.4);
    dummy.rotation.y = i * 0.9;
    dummy.updateMatrix();
    ridgeInst.setMatrixAt(i, dummy.matrix);
  }
  ridgeInst.instanceMatrix.needsUpdate = true;
  ridgeInst.computeBoundingSphere();
  root.add(ridgeInst);

  const update = (w: AirportWorld, timeSec: number) => {
    for (let i = 0; i < radarDishes.length; i++) {
      radarDishes[i].rotation.y = timeSec * (1.05 + i * 0.25) + i * 1.4;
    }
    for (let i = 0; i < beaconLights.length; i++) {
      beaconLights[i].visible = Math.sin(timeSec * 4.2 + i * 1.7) > -0.2;
    }
    for (const b of w.buildings) {
      const entry = buildingMeshes.get(b.id);
      if (!entry) continue;
      entry.intact.visible = !b.destroyed;
      entry.rubble.visible = b.destroyed;
    }
    for (const ac of w.aircraft) {
      const m = aircraftMeshes.get(ac.id);
      if (!m) continue;
      if (ac.destroyed) {
        m.scale.set(1, 0.32, 1);
        m.rotation.z = 0.08;
      }
    }
    for (const p of w.props) {
      const m = propMeshes.get(p.id);
      if (!m) continue;
      m.visible = !p.destroyed;
    }
  };

  return {
    root,
    buildingMeshes,
    aircraftMeshes,
    propMeshes,
    radarDish,
    beaconLight,
    radarDishes,
    beaconLights,
    update,
  };
}
