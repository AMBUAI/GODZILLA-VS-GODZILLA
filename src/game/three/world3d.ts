import * as THREE from 'three';
import {
  BEAVER_AIRPORT_CENTER,
  BEAVER_SLOT_SIZE,
  getPlayableYRangeAtX,
  INTL_AIRPORT_CENTER,
  INTL_SLOT_SIZE,
  isInsidePavedConnectorOrPlaza,
  PLAYABLE_BOUNDS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type AirportWorld,
} from '../airport';
import { WATER_SURFACE_Y_M, type StuntLoopVolume } from '../terrainTypes';
import type { AirportBuilding, AirportRamp } from '../types';
import {
  buildBeaverAssetCatalog,
  extractAsphalt8RampPrototypes,
  extractHeroMountainPart,
  extractRampPrototype,
  extractVanServiceCatalog,
  instantiateAirportTower,
  instantiateBeaverAirport,
  instantiateBeaverAsset,
  instantiateCessna,
  instantiateFuelTruck,
  instantiateInternationalAirport,
  instantiateRampPrototype,
  instantiateServiceVan,
  type NormalizedRampPrototype,
} from './assetLoader';
import type { GameMaterialLibrary } from './materials';
import { buildAircraftModel, buildPropModel, WORLD_SCALE } from './models';
import { buildPerimeterAndBridges } from './perimeterAndBridges';
import { AirportTerrainCollider } from './terrainCollider';

export interface WorldExtraAssets {
  intlAirportTemplate: THREE.Group;
  beaverAirportTemplate: THREE.Group;
  beaverAssetsTemplate?: THREE.Group;
  cessnaTemplate: THREE.Group;
  heroMountainTemplate?: THREE.Group;
  asphalt8RampsTemplate?: THREE.Group;
  carRacingRampTemplate?: THREE.Group;
  circleRampTemplate?: THREE.Group;
  roundShapeRampTemplate?: THREE.Group;
  tonyHawksLoopTemplate?: THREE.Group;
  fuelTruckTemplate?: THREE.Group;
  vanServicesTemplate?: THREE.Group;
  airportTowerTemplate?: THREE.Group;
}

export interface World3DRig {
  root: THREE.Group;
  mountainBorderGroup: THREE.Group;
  collider: AirportTerrainCollider | null;
  buildingMeshes: Map<string, { intact: THREE.Group; rubble: THREE.Group; baseHeight: number }>;
  aircraftMeshes: Map<string, THREE.Group>;
  propMeshes: Map<string, THREE.Group>;
  radarDish: THREE.Object3D | null;
  beaconLight: THREE.Mesh | null;
  radarDishes: THREE.Object3D[];
  beaconLights: THREE.Mesh[];
  update: (world: AirportWorld, timeSec: number) => void;
}

// Deterministic pseudo-noise helper for organic cliff ridges (zero runtime flicker!)
function fbmRidge(t: number, seed: number): number {
  return (
    Math.sin(t * 2.0 + seed) * 0.42 +
    Math.sin(t * 5.0 + seed * 1.73) * 0.28 +
    Math.cos(t * 11.0 - seed * 0.91) * 0.18 +
    Math.sin(t * 23.0 + seed * 2.41) * 0.12
  );
}

/**
 * Builds the continuous 360° contoured mountain range sealing ALL open endpoints
 * of both airports (including Beaver County's north canyon mouth & south cliff edge).
 * Isolated cleanly in its own THREE.Group so a custom mountain GLB model can swap/augment it later.
 */
function buildMountainBorder(
  mats: GameMaterialLibrary,
  heroMountainTemplate?: THREE.Group
): {
  group: THREE.Group;
  beacons: THREE.Mesh[];
} {
  const s = WORLD_SCALE;
  const group = new THREE.Group();
  group.name = 'mountain_border_group';
  const beacons: THREE.Mesh[] = [];

  const b = PLAYABLE_BOUNDS;
  const minX = b.westMinX * s - 6;      // ~58 m
  const splitX = b.splitX * s;          // ~1375 m
  const maxX = b.eastMaxX * s + 10;     // ~2032 m
  const wMinZ = b.westMinY * s - 6;     // ~126 m
  const wMaxZ = b.westMaxY * s + 6;     // ~1120 m
  const eMinZ = b.eastMinY * s - 6;     // ~170 m
  const eMaxZ = b.eastMaxY * s + 6;     // ~1040 m

  // Closed clockwise polygon hugging the exact contoured outer edge of BOTH joined airports
  const anchorPts: Array<[number, number]> = [
    [minX, wMinZ],
    [splitX - 65, wMinZ],
    [splitX + 12, eMinZ],
    [maxX, eMinZ],
    [maxX, eMaxZ],
    [splitX + 12, eMaxZ],
    [splitX - 65, wMaxZ],
    [minX, wMaxZ],
  ];

  // Subdivide polygon edges into dense uniform perimeter stations with smooth outward normals
  const stations: Array<{ x: number; z: number; nx: number; nz: number; u: number }> = [];
  const stepLen = 28; // ~28 m between mountain stations = crisp rocky silhouette
  let accumU = 0;

  for (let i = 0; i < anchorPts.length; i++) {
    const [x0, z0] = anchorPts[i];
    const [x1, z1] = anchorPts[(i + 1) % anchorPts.length];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const segs = Math.max(4, Math.round(len / stepLen));
    // Clockwise in XZ (+X right, +Z down): outward normal is (dz/len, -dx/len)
    const nx = dz / len;
    const nz = -dx / len;
    for (let k = 0; k < segs; k++) {
      const f = k / segs;
      stations.push({
        x: x0 + dx * f,
        z: z0 + dz * f,
        nx,
        nz,
        u: accumU + len * f,
      });
    }
    accumU += len;
  }

  // Smooth outward normals around corners so cliff walls wrap seamlessly with zero creases/tears
  const N = stations.length;
  const smoothNx = new Float32Array(N);
  const smoothNz = new Float32Array(N);
  const win = 3;
  for (let i = 0; i < N; i++) {
    let sx = 0;
    let sz = 0;
    for (let o = -win; o <= win; o++) {
      const st = stations[(i + o + N) % N];
      sx += st.nx;
      sz += st.nz;
    }
    const l = Math.max(1e-4, Math.hypot(sx, sz));
    smoothNx[i] = sx / l;
    smoothNz[i] = sz / l;
  }

  // When real hero_mountain.glb peaks are active, keep the continuous ring lower as a
  // watertight rocky cliff skirt so zero water/void seams ever appear between peaks.
  const hasHeroMountains = Boolean(heroMountainTemplate);
  const skirtScale = hasHeroMountains ? 0.52 : 1.0;
  // 7 radial height-profile rows from deep sunken inner toe -> solid skirt/ridge -> sunken outer floor
  const profile = [
    { off: 2, baseY: -22, ampY: 0, v: 0.0 },
    { off: 16, baseY: 8 * skirtScale + 3, ampY: 6 * skirtScale, v: 0.16 },
    { off: 52, baseY: 42 * skirtScale, ampY: 18 * skirtScale, v: 0.34 },
    { off: 116, baseY: 86 * skirtScale, ampY: 32 * skirtScale, v: 0.54 },
    { off: 204, baseY: 128 * skirtScale, ampY: 46 * skirtScale, v: 0.72 },
    { off: 332, baseY: 94 * skirtScale, ampY: 36 * skirtScale, v: 0.88 },
    { off: 516, baseY: -24, ampY: 0, v: 1.0 },
  ];
  const R = profile.length;

  const positions = new Float32Array(N * R * 3);
  const uvs = new Float32Array(N * R * 2);
  const colors = new Float32Array(N * R * 3);
  const indices: number[] = [];

  const cBase = new THREE.Color(0x1e2830);
  const cMid = new THREE.Color(0x4b5664);
  const cMoss = new THREE.Color(0x3a4d41);
  const cPeak = new THREE.Color(0x7c8ea4);
  const cTmp = new THREE.Color();

  for (let i = 0; i < N; i++) {
    const st = stations[i];
    const nx = smoothNx[i];
    const nz = smoothNz[i];
    const theta = (i / N) * Math.PI * 2;
    const ridge1 = fbmRidge(theta * 3.0, 0.7);
    const ridge2 = fbmRidge(theta * 6.0, 2.3);
    const peakBoost = Math.pow(0.5 + 0.5 * Math.sin(theta * 14.0 + ridge1 * 2.2), 1.4);

    for (let r = 0; r < R; r++) {
      const pf = profile[r];
      const cragOff = r === 0 || r === R - 1 ? 0 : ridge2 * (8 + r * 5.5);
      const dist = pf.off + cragOff;
      const vx = st.x + nx * dist;
      const vz = st.z + nz * dist;

      let vy = pf.baseY + (ridge1 * 0.65 + ridge2 * 0.35) * pf.ampY;
      if (r === 4) vy += peakBoost * 46;
      if (r === 3) vy += peakBoost * 22;
      if (r === 2) vy += Math.max(0, ridge1) * 16;

      const idx = i * R + r;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;

      uvs[idx * 2] = st.u / 340;
      uvs[idx * 2 + 1] = pf.v * 2.2;

      // Height & noise driven natural rock tinting
      if (vy < 4) {
        cTmp.copy(cBase);
      } else if (vy < 46) {
        const t = (vy - 4) / 42;
        cTmp.copy(cBase).lerp(ridge2 > 0.15 ? cMoss : cMid, t);
      } else if (vy < 112) {
        const t = (vy - 46) / 66;
        cTmp.copy(cMid).lerp(cPeak, t * 0.65);
      } else {
        const t = Math.min(1, (vy - 112) / 70);
        cTmp.copy(cMid).lerp(cPeak, 0.65 + t * 0.35);
      }
      colors[idx * 3] = cTmp.r;
      colors[idx * 3 + 1] = cTmp.g;
      colors[idx * 3 + 2] = cTmp.b;
    }
  }

  for (let i = 0; i < N; i++) {
    const iNext = (i + 1) % N;
    for (let r = 0; r < R - 1; r++) {
      const a = i * R + r;
      const b0 = iNext * R + r;
      const c = iNext * R + (r + 1);
      const d = i * R + (r + 1);
      indices.push(a, b0, c, a, c, d);
    }
  }

  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  ringGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  ringGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ringGeo.setIndex(indices);
  ringGeo.computeVertexNormals();

  const ringMesh = new THREE.Mesh(ringGeo, mats.mountainRock);
  ringMesh.receiveShadow = true;
  ringMesh.frustumCulled = false;
  group.add(ringMesh);

  // Additional craggy faceted basalt cliff buttresses directly plugging Beaver County's north canyon mouth
  // and side corners so zero white/open endpoint seam is ever visible!
  const buttressMat = mats.mountainRock;
  const rawRock = new THREE.DodecahedronGeometry(1, 2);
  const posAttr = rawRock.attributes.position as THREE.BufferAttribute;
  for (let vi = 0; vi < posAttr.count; vi++) {
    let x = posAttr.getX(vi);
    let y = posAttr.getY(vi);
    let z = posAttr.getZ(vi);
    const n = fbmRidge(x * 3.1 + z * 2.7, 1.4) * 0.24 + Math.cos(y * 5.2 + x * 4.1) * 0.12;
    const taper = y > 0 ? Math.max(0.28, 1.0 - y * 0.58) : 1.15;
    x *= taper * (1 + n);
    z *= taper * (1 + n);
    y = y > 0 ? y * (1.2 + Math.abs(n) * 0.5) : y * 0.72;
    posAttr.setXYZ(vi, x, y, z);
  }
  const rockBaseGeo = rawRock.index ? rawRock.toNonIndexed() : rawRock.clone();
  rawRock.dispose();
  rockBaseGeo.computeVertexNormals();
  // Pre-bake neutral height-graded vertex color attribute so vertexColors: true material renders cleanly
  const rPos = rockBaseGeo.attributes.position as THREE.BufferAttribute;
  const rCol = new Float32Array(rPos.count * 3);
  for (let vi = 0; vi < rPos.count; vi++) {
    const h = Math.max(0, Math.min(1, (rPos.getY(vi) + 0.72) / 2.0));
    cTmp.copy(cBase).lerp(cMid, h).lerp(cPeak, h * h * 0.45);
    rCol[vi * 3] = cTmp.r;
    rCol[vi * 3 + 1] = cTmp.g;
    rCol[vi * 3 + 2] = cTmp.b;
  }
  rockBaseGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
  const buttressSpots: Array<[number, number, number, number, number, number]> = [
    // Beaver north canyon & waterfall mouth seal (strictly north of PLAYABLE_BOUNDS eastMinY=176m!)
    [1415, 14, 118, 44, 38, 32],
    [1500, 18, 116, 52, 44, 32],
    [1585, 16, 118, 46, 42, 30],
    [1730, 18, 118, 50, 46, 32],
    [1830, 22, 116, 56, 48, 34],
    [1930, 20, 118, 54, 46, 34],
    [2035, 22, 128, 52, 50, 38],
    // Beaver south edge cliff seal (strictly south of PLAYABLE_BOUNDS eastMaxY=1034m!)
    [1420, 14, 1088, 50, 38, 34],
    [1525, 18, 1094, 58, 44, 36],
    [1645, 16, 1094, 60, 44, 36],
    [1770, 20, 1092, 60, 48, 36],
    [1895, 18, 1092, 56, 44, 36],
    [2025, 22, 1084, 52, 50, 38],
    // Transition shoulders where West Central joins East Beaver (outside diagonal cliff shoulder!)
    [1362, 14, 96, 40, 34, 32],
    [1362, 14, 1134, 42, 34, 34],
  ];
  const buttressInst = new THREE.InstancedMesh(rockBaseGeo, buttressMat, buttressSpots.length);
  const bDummy = new THREE.Object3D();
  buttressSpots.forEach(([bx, by, bz, sx, sy, sz], i) => {
    bDummy.position.set(bx, by, bz);
    bDummy.scale.set(sx, sy, sz);
    bDummy.rotation.set(i * 0.21, i * 1.13, i * 0.17);
    bDummy.updateMatrix();
    buttressInst.setMatrixAt(i, bDummy.matrix);
  });
  buttressInst.instanceMatrix.needsUpdate = true;
  buttressInst.computeBoundingSphere();
  buttressInst.frustumCulled = false;
  group.add(buttressInst);

  // Varied hero_mountain.glb range ringing ALL sides of the dual-airport perimeter + outer horizon massif
  const heroPart = heroMountainTemplate ? extractHeroMountainPart(heroMountainTemplate) : null;
  if (heroPart) {
    interface PeakSpec {
      x: number;
      y: number;
      z: number;
      rx: number;
      sy: number;
      rz: number;
      rotX: number;
      rotY: number;
      rotZ: number;
      tint: THREE.Color;
    }

    const tintPalette = [
      new THREE.Color(0xffffff), // authentic textured alpine granite & snow
      new THREE.Color(0xe6eef6), // cool storm slate
      new THREE.Color(0xf2efe8), // weathered warm peak
      new THREE.Color(0xdde8e0), // subtle mossy ridge
      new THREE.Color(0xd5e2ee), // crisp blue-grey stone
      new THREE.Color(0xedf2f7), // bright misty crest
    ];
    const farTintPalette = [
      new THREE.Color(0xc4d4e6),
      new THREE.Color(0xb6c8dc),
      new THREE.Color(0xd0dceb),
    ];

    const hash01 = (n: number): number => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return v - Math.floor(v);
    };

    const specs: PeakSpec[] = [];

    // 1. Primary contoured perimeter ring: orient each mountain tangent along the border ridge
    //    and push outward by rz * 0.86 + 24 so NO slope ever intrudes onto playable tarmac!
    const innerStep = Math.max(4, Math.floor(N / 30));
    let pIdx = 0;
    for (let i = 0; i < N; i += innerStep) {
      const st = stations[i];
      const nx = smoothNx[i];
      const nz = smoothNz[i];
      const rA = hash01(pIdx * 3.1 + 1.0);
      const rB = hash01(pIdx * 5.7 + 2.3);
      const rC = hash01(pIdx * 7.3 + 4.9);
      const rD = hash01(pIdx * 11.9 + 0.7);

      const rx = 175 + rA * 155; // half-width along ridge -> 350–660 m wide!
      const rz = 125 + rB * 100; // half-depth perpendicular -> 250–450 m deep!
      const sy = 96 + rC * 128;  // height -> 96–224 m tall!
      const yawJitter = (rB - 0.5) * 0.42;
      const outDist = rz * 1.05 + 28 + Math.abs(Math.sin(yawJitter)) * rx * 0.55 + rD * 42;
      const tangentYaw = Math.atan2(-nx, nz) + yawJitter;

      specs.push({
        x: st.x + nx * outDist,
        y: -22 - rA * 6,
        z: st.z + nz * outDist,
        rx,
        sy,
        rz,
        rotX: (rC - 0.5) * 0.08,
        rotY: tangentYaw + (pIdx % 2 === 0 ? 0 : Math.PI),
        rotZ: (rD - 0.5) * 0.07,
        tint: tintPalette[pIdx % tintPalette.length],
      });
      pIdx++;
    }

    // 2. Hero-framed signature peaks behind the North/South connector portals & Beaver canyon
    const heroAnchors: Array<[number, number, number, number, number, number]> = [
      [1272, -135, 320, 220, 185, 0.08],   // towering north connector backdrop
      [1272, 1370, 310, 205, 180, -0.06],  // dramatic south connector backdrop
      [1640, -145, 360, 240, 195, 0.2],    // Beaver north canyon guardian peak
      [1945, -90, 290, 188, 175, -0.32],   // northeast coastal massif
      [-150, 620, 330, 215, 205, 1.52],    // west international backdrop ridge
      [2260, 600, 320, 205, 195, -1.6],    // east beaver horizon ridge
    ];
    heroAnchors.forEach(([hx, hz, rx, sy, rz, rotY], idx) => {
      specs.push({
        x: hx,
        y: -22,
        z: hz,
        rx,
        sy,
        rz,
        rotX: (idx % 2 === 0 ? 1 : -1) * 0.03,
        rotY,
        rotZ: (idx % 3 === 0 ? -1 : 1) * 0.03,
        tint: tintPalette[(idx + 2) % tintPalette.length],
      });
    });

    // 3. Distant outer horizon mountain massif for rich atmospheric parallax depth
    const outerCount = 16;
    const cxWorld = (WORLD_WIDTH * s) / 2;
    const czWorld = (WORLD_HEIGHT * s) / 2;
    for (let i = 0; i < outerCount; i++) {
      const a = (i / outerCount) * Math.PI * 2 + 0.11;
      const rA = hash01(i * 4.3 + 19.0);
      const rB = hash01(i * 6.9 + 27.0);
      const distX = 1620 + (i % 2) * 280 + rA * 180;
      const distZ = 1040 + (i % 2) * 210 + rB * 140;
      specs.push({
        x: cxWorld + Math.cos(a) * distX,
        y: -26,
        z: czWorld + Math.sin(a) * distZ,
        rx: 340 + rA * 190,
        sy: 185 + rB * 145,
        rz: 260 + rA * 140,
        rotX: (rA - 0.5) * 0.05,
        rotY: -a + Math.PI / 2 + (rB - 0.5) * 0.6,
        rotZ: (rB - 0.5) * 0.05,
        tint: farTintPalette[i % farTintPalette.length],
      });
    }

    const heroInst = new THREE.InstancedMesh(heroPart.geometry, heroPart.material, specs.length);
    heroInst.name = 'hero_mountains_instanced';
    heroInst.receiveShadow = true;
    heroInst.castShadow = false;
    specs.forEach((sp, i) => {
      bDummy.position.set(sp.x, sp.y, sp.z);
      bDummy.rotation.set(sp.rotX, sp.rotY, sp.rotZ);
      bDummy.scale.set(sp.rx, sp.sy, sp.rz);
      bDummy.updateMatrix();
      heroInst.setMatrixAt(i, bDummy.matrix);
      heroInst.setColorAt(i, sp.tint);
    });
    heroInst.instanceMatrix.needsUpdate = true;
    if (heroInst.instanceColor) heroInst.instanceColor.needsUpdate = true;
    heroInst.computeBoundingSphere();
    heroInst.frustumCulled = false;
    group.add(heroInst);
  } else {
    // Fallback procedural distant peaks shown only before GLBs finish loading
    const peakInst = new THREE.InstancedMesh(rockBaseGeo, buttressMat, 30);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const rx = 1480 + (i % 3) * 185;
      const rz = 940 + (i % 3) * 140;
      bDummy.position.set(
        (WORLD_WIDTH * s) / 2 + Math.cos(a) * rx,
        46 + (i % 4) * 18,
        (WORLD_HEIGHT * s) / 2 + Math.sin(a) * rz
      );
      bDummy.scale.set(170 + (i % 4) * 35, 110 + (i % 3) * 42, 130 + (i % 2) * 35);
      bDummy.rotation.set(0.12, i * 0.85, 0.08);
      bDummy.updateMatrix();
      peakInst.setMatrixAt(i, bDummy.matrix);
    }
    peakInst.instanceMatrix.needsUpdate = true;
    peakInst.computeBoundingSphere();
    peakInst.frustumCulled = false;
    group.add(peakInst);
  }

  // Aviation red obstruction beacons marking ridge portals
  const beaconGeo = new THREE.SphereGeometry(0.95, 8, 8);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const ridgeBeaconCoords: Array<[number, number, number]> = [
    [1272, 24, wMinZ + 4],
    [1272, 24, wMaxZ - 4],
    [1640, 22, eMinZ + 4],
    [1362, 50, 134],
    [1362, 50, 1078],
    [2015, 74, 164],
  ];
  for (const [bx, by, bz] of ridgeBeaconCoords) {
    const m = new THREE.Mesh(beaconGeo, beaconMat);
    m.position.set(bx, by, bz);
    group.add(m);
    beacons.push(m);
  }

  return { group, beacons };
}

/**
 * Detailed highway tunnel portal & road-closed barrier structure plugging open road endpoints.
 */
function buildTunnelPortal(
  width: number,
  mats: GameMaterialLibrary
): { group: THREE.Group; amberLights: THREE.Mesh[] } {
  const group = new THREE.Group();
  const amberLights: THREE.Mesh[] = [];
  const wallH = 18;
  const openW = Math.max(18, width * 0.62);
  const sideW = (width - openW) * 0.5 + 10;

  // Heavy deep concrete wing retaining walls anchored well below the river floor (-18m)
  const totalH = wallH + 18;
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(sideW, totalH, 12), mats.tunnelConcrete);
  leftWall.position.set(-openW * 0.5 - sideW * 0.5, totalH * 0.5 - 18, 0);
  const rightWall = leftWall.clone();
  rightWall.position.x = -leftWall.position.x;

  // Top lintel & cornice beam over tunnel opening
  const header = new THREE.Mesh(new THREE.BoxGeometry(width + 20, 7.5, 13), mats.tunnelConcrete);
  header.position.set(0, wallH - 2.2, 0.5);
  const coping = new THREE.Mesh(new THREE.BoxGeometry(width + 24, 1.4, 14.5), mats.towerConcrete);
  coping.position.set(0, wallH + 2.1, 0.5);

  // Dark recessed tunnel void plane so the road continues convincingly into the mountain
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x05080d });
  const voidBox = new THREE.Mesh(new THREE.BoxGeometry(openW, wallH - 5.5, 10), voidMat);
  voidBox.position.set(0, (wallH - 5.5) * 0.5, -3.5);

  // Overhead highway steel gantry bar with amber warning lamps
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(openW + 2, 1.2, 0.9), mats.steelDark);
  gantry.position.set(0, 10.6, 7.2);
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const lampGeo = new THREE.SphereGeometry(0.65, 8, 8);
  for (let i = -2; i <= 2; i++) {
    const lamp = new THREE.Mesh(lampGeo, amberMat);
    lamp.position.set(i * (openW * 0.18), 10.6, 7.8);
    group.add(lamp);
    amberLights.push(lamp);
  }

  // Row of chevron concrete Jersey barriers closing the tunnel mouth safely
  const bCount = Math.max(4, Math.floor(openW / 5.4));
  const bGeo = new THREE.BoxGeometry(4.6, 1.9, 1.15);
  for (let i = 0; i < bCount; i++) {
    const bx = -openW * 0.5 + (i + 0.5) * (openW / bCount);
    const bar = new THREE.Mesh(bGeo, mats.hazardBarrier);
    bar.position.set(bx, 0.95, 8.8);
    group.add(bar);
  }

  group.add(leftWall, rightWall, header, coping, voidBox, gantry);
  return { group, amberLights };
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

  // Deep coastal seabed floor placed below Beaver County's real river valley (-17.5m)
  const seabed = new THREE.Mesh(
    new THREE.PlaneGeometry(9200, 9200),
    mats.coastalGround
  );
  seabed.rotation.x = -Math.PI / 2;
  seabed.position.set((WORLD_WIDTH * s) / 2, -17.5, (WORLD_HEIGHT * s) / 2);
  seabed.receiveShadow = true;
  root.add(seabed);

  // Shimmering animated storm water surrounding the coastal airport complex and filling Beaver's river!
  const stormWater = new THREE.Mesh(
    new THREE.PlaneGeometry(9200, 9200),
    mats.stormWater
  );
  stormWater.rotation.x = -Math.PI / 2;
  stormWater.position.set((WORLD_WIDTH * s) / 2, WATER_SURFACE_Y_M, (WORLD_HEIGHT * s) / 2);
  stormWater.receiveShadow = true;
  root.add(stormWater);

  // Solid deep retaining embankment foundation beneath the central connector corridor & plazas
  // (extends down to y = -18m so ZERO floating tarmac edges can ever appear from any camera angle!)
  const connectorEmbankment = new THREE.Mesh(
    new THREE.BoxGeometry(380, 18.0, 1020),
    [
      mats.tunnelConcrete,
      mats.tunnelConcrete,
      mats.asphaltWet,
      mats.tunnelConcrete,
      mats.tunnelConcrete,
      mats.tunnelConcrete,
    ]
  );
  connectorEmbankment.position.set(1150, -9.08, 622);
  connectorEmbankment.receiveShadow = true;
  root.add(connectorEmbankment);

  // Build extracted Beaver County 3D model catalog (27 real models from 355KB GLB!)
  const beaverCatalog = extraAssets?.beaverAssetsTemplate
    ? buildBeaverAssetCatalog(extraAssets.beaverAssetsTemplate)
    : null;
  const vanCatalog = extraAssets?.vanServicesTemplate
    ? extractVanServiceCatalog(extraAssets.vanServicesTemplate)
    : null;

  // === INTEGRATED 1:1 HUMAN-SCALE DUAL-AIRPORT COMPLEX ===
  const colliderRoots: THREE.Object3D[] = [];
  if (extraAssets?.intlAirportTemplate) {
    const intl = instantiateInternationalAirport(
      extraAssets.intlAirportTemplate,
      INTL_SLOT_SIZE.maxX,
      INTL_SLOT_SIZE.maxZ
    );
    intl.group.position.set(INTL_AIRPORT_CENTER.x * s, 0, INTL_AIRPORT_CENTER.y * s);
    root.add(intl.group);
    colliderRoots.push(intl.group);
  }
  if (extraAssets?.beaverAirportTemplate) {
    const beaver = instantiateBeaverAirport(
      extraAssets.beaverAirportTemplate,
      BEAVER_SLOT_SIZE.maxX,
      BEAVER_SLOT_SIZE.maxZ,
      { map: mats.mountainRockTex, bumpMap: mats.mountainRockBump }
    );
    beaver.group.position.set(BEAVER_AIRPORT_CENTER.x * s, 0, BEAVER_AIRPORT_CENTER.y * s);
    root.add(beaver.group);
    colliderRoots.push(beaver.group);
  }

  // Bake base airport terrain heightfield FIRST so bridges, perimeter curbs & ramps snap cleanly!
  const baseCollider = colliderRoots.length > 0 ? new AirportTerrainCollider(colliderRoots) : null;

  // === VISIBLE PERIMETER WALLS, SECURITY FENCES, TERRITORIAL GATES & OVERWATER BRIDGES ===
  // Built BEFORE stunt ramps so NO ramp can ever spawn inside divider curbs, gate pylons, or bridge mouths!
  const perimeterBuilt = buildPerimeterAndBridges(mats, baseCollider);
  root.add(perimeterBuilt.visualGroup);
  root.add(perimeterBuilt.colliderGroup);
  colliderRoots.push(perimeterBuilt.colliderGroup);

  // === Extracted Real 3D Flagship ATC Control Tower (58m tall vs 48m Godzilla!) ===
  const towerBeacons: THREE.Mesh[] = [];
  if (extraAssets?.airportTowerTemplate) {
    const heroTower = instantiateAirportTower(extraAssets.airportTowerTemplate, 58);
    heroTower.group.position.set(1216, 0, 400);
    root.add(heroTower.group);
    colliderRoots.push(heroTower.group);
    towerBeacons.push(heroTower.beacon);
  }

  // === Elevated Inter-Airport Monorail Bridge Pillars (baked into collider BEFORE ramp placement!) ===
  const railZ = 185; // spans the north approach across both real airports
  const railY = 20.0;
  const railCenterX = 1272;
  const monorailPillarCoords: number[] = [];
  const monorailPillarGroup = new THREE.Group();
  monorailPillarGroup.name = 'monorail_pillars_group';
  // Extend every monorail pillar & end-pier solidly down to y=-20m (below seabed -17.5m)
  // so zero pillars ever float above ocean/river banks!
  const pillarTopY = railY - 0.8;
  const pillarBotY = -20.0;
  const pillarH = pillarTopY - pillarBotY;
  const pillarGeo = new THREE.CylinderGeometry(1.25, 1.55, pillarH, 8);
  const pillarXs: number[] = [railCenterX - 455];
  for (let px = 840; px <= 1700; px += 86) {
    if (px > 1230 && px < 1315) continue; // Keep central Connector Highway 100% clear!
    pillarXs.push(px);
  }
  pillarXs.push(railCenterX + 455);
  for (const px of pillarXs) {
    const p = new THREE.Mesh(pillarGeo, mats.towerConcrete);
    p.position.set(px, pillarBotY + pillarH / 2, railZ);
    p.castShadow = true;
    monorailPillarGroup.add(p);
    monorailPillarCoords.push(px);
  }
  root.add(monorailPillarGroup);
  colliderRoots.push(monorailPillarGroup);

  // Combined placement collider includes BOTH airports + divider curbs + bridges + hero ATC tower + monorail pillars!
  const placementCollider = colliderRoots.length > 0 ? new AirportTerrainCollider(colliderRoots) : null;

  // === INTEGRATED STUNT RAMP NETWORK (All 5 full-res compressed ramp GLB packs!) ===
  const rampGroup = new THREE.Group();
  rampGroup.name = 'stunt_ramps_group';
  const stuntLoops: StuntLoopVolume[] = [];

  if (
    extraAssets?.asphalt8RampsTemplate ||
    extraAssets?.carRacingRampTemplate ||
    extraAssets?.circleRampTemplate ||
    extraAssets?.roundShapeRampTemplate ||
    extraAssets?.tonyHawksLoopTemplate
  ) {
    const asphalt8 = extraAssets.asphalt8RampsTemplate
      ? extractAsphalt8RampPrototypes(extraAssets.asphalt8RampsTemplate)
      : new Map<string, NormalizedRampPrototype>();

    // Normalize ALL 4 standalone ramps so their track runs cleanly along local +X, base flush at y = 0!
    const carArchProto = extraAssets.carRacingRampTemplate
      ? extractRampPrototype(extraAssets.carRacingRampTemplate, {
          rotY: Math.PI / 2,
          targetSize: [56, 8.8, 12.6],
        })
      : null;

    const circleLoopProto = extraAssets.circleRampTemplate
      ? extractRampPrototype(extraAssets.circleRampTemplate, {
          rotY: 0,
          targetSize: [64, 24.0, 14.8],
        })
      : null;

    const roundLoopProto = extraAssets.roundShapeRampTemplate
      ? extractRampPrototype(extraAssets.roundShapeRampTemplate, {
          rotY: Math.PI / 2,
          targetSize: [34, 24.5, 16.5],
        })
      : null;

    // Strip surrounding ground/grass/building walls from Tony Hawk's loop scene -> clean standalone mega-loop!
    const tonyLoopProto = extraAssets.tonyHawksLoopTemplate
      ? extractRampPrototype(extraAssets.tonyHawksLoopTemplate, {
          excludePattern: /ground_bse|grass_base|building_wall|concrete1/i,
          rotY: Math.PI / 2,
          targetSize: [56, 19.2, 16.8],
        })
      : null;

    const activeCollider = placementCollider ?? baseCollider;

    const isClearOfProtectedRoads = (x: number, z: number, margin = 10): boolean => {
      // Keep the entire 44m Connector Boulevard & both curb dividers (X: 1244..1300) unobstructed!
      if (x > 1236 - margin * 0.5 && x < 1308 + margin * 0.5) return false;
      // Keep repair bay clear (west edge near south plaza)
      if (x > 1196 && x < 1260 && z > 822 && z < 872) return false;
      // Keep north/south tunnel portals and Beaver canyon portal clear
      if (Math.hypot(x - 1272, z - 122) < 38 + margin * 0.5) return false;
      if (Math.hypot(x - 1272, z - 1122) < 38 + margin * 0.5) return false;
      if (Math.hypot(x - 1640, z - 166) < 44 + margin * 0.5) return false;
      // Keep hero ATC Tower pad clear (1216, 400)
      if (Math.hypot(x - 1216, z - 400) < 26 + margin * 0.4) return false;
      // Keep ALL 3 Steel-Arch Bridge mouths & spans clear!
      if (x > 1278 && x < 1520 && Math.abs(z - 400) < 22 + margin * 0.3) return false;
      if (x > 1278 && x < 1468 && Math.abs(z - 610) < 24 + margin * 0.3) return false;
      if (x > 1278 && x < 1468 && Math.abs(z - 895) < 22 + margin * 0.3) return false;
      // Keep monorail pillars clear!
      if (Math.abs(z - railZ) < 12 + margin * 0.3) {
        for (const px of monorailPillarCoords) {
          if (Math.abs(x - px) < 12 + margin * 0.3) return false;
        }
      }
      return true;
    };

    const isClearOfAircraft = (x: number, z: number, pad = 14): boolean => {
      for (const ac of world.aircraft) {
        const ax = ac.x * s;
        const az = ac.y * s;
        const r = Math.max(ac.w, ac.h) * s * 0.65 + pad;
        if (Math.hypot(x - ax, z - az) < r) return false;
      }
      return true;
    };

    interface PlacedRampFootprint {
      x: number;
      z: number;
      y: number;
      yaw: number;
      halfLen: number;
      halfWid: number;
      r: number;
    }
    const placedRamps: PlacedRampFootprint[] = [];

    const obbOverlaps = (
      ax: number,
      az: number,
      ayaw: number,
      ahLen: number,
      ahWid: number,
      b: PlacedRampFootprint,
      pad: number
    ): boolean => {
      const dx = b.x - ax;
      const dz = b.z - az;
      const maxR = Math.hypot(ahLen, ahWid) + b.r + pad;
      if (dx * dx + dz * dz > maxR * maxR) return false;
      const aCos = Math.cos(ayaw);
      const aSin = -Math.sin(ayaw);
      const bCos = Math.cos(b.yaw);
      const bSin = -Math.sin(b.yaw);
      const axes: Array<[number, number]> = [
        [aCos, aSin],
        [-aSin, aCos],
        [bCos, bSin],
        [-bSin, bCos],
      ];
      for (const [ux, uz] of axes) {
        const dist = Math.abs(dx * ux + dz * uz);
        const projA =
          (ahLen + pad * 0.5) * Math.abs(aCos * ux + aSin * uz) +
          (ahWid + pad * 0.5) * Math.abs(-aSin * ux + aCos * uz);
        const projB =
          (b.halfLen + pad * 0.5) * Math.abs(bCos * ux + bSin * uz) +
          (b.halfWid + pad * 0.5) * Math.abs(-bSin * ux + bCos * uz);
        if (dist > projA + projB) return false;
      }
      return true;
    };

    const resolveRampBaseY = (
      x: number,
      z: number,
      yaw: number,
      halfLen: number,
      halfWid: number,
      isRoof: boolean,
      forcedY?: number
    ): number | null => {
      if (forcedY !== undefined) return forcedY;
      if (!activeCollider) return 0;
      const dirX = Math.cos(yaw);
      const dirZ = -Math.sin(yaw);
      const sideX = -dirZ;
      const sideZ = dirX;
      // Sample entry, center, exit & side edges so NO entry lip floats above sloped tarmac!
      const probes: Array<[number, number]> = [
        [x, z],
        [x - dirX * halfLen * 0.9, z - dirZ * halfLen * 0.9],
        [x + dirX * halfLen * 0.9, z + dirZ * halfLen * 0.9],
        [x + sideX * halfWid * 0.75, z + sideZ * halfWid * 0.75],
        [x - sideX * halfWid * 0.75, z - sideZ * halfWid * 0.75],
      ];
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [px, pz] of probes) {
        const g = activeCollider.sampleGround(px, pz, 36, 40);
        if (!g.hit) {
          if (!isInsidePavedConnectorOrPlaza(px * 10, pz * 10)) return null;
          minY = Math.min(minY, 0);
          maxY = Math.max(maxY, 0);
        } else {
          if (g.y < WATER_SURFACE_Y_M + 2.2) return null;
          minY = Math.min(minY, g.y);
          maxY = Math.max(maxY, g.y);
        }
      }
      if (!Number.isFinite(minY)) return null;
      if (maxY - minY > (isRoof ? 0.5 : 0.95)) return null;
      return minY;
    };

    const isRampFootprintClear = (
      x: number,
      z: number,
      yaw: number,
      halfLen: number,
      halfWid: number,
      baseY: number,
      isRoof: boolean
    ): boolean => {
      if (!Number.isFinite(baseY)) return false;
      if (!isRoof && baseY < WATER_SURFACE_Y_M + 2.2) return false;

      const approachPad = isRoof ? 2.5 : 9.0;
      const sidePad = isRoof ? 1.2 : 3.0;
      const dirX = Math.cos(yaw);
      const dirZ = -Math.sin(yaw);
      const sideX = -dirZ;
      const sideZ = dirX;

      const totalHalfLen = halfLen + approachPad;
      const totalHalfWid = halfWid + sidePad;
      const xSamples = isRoof ? [-1, -0.5, 0, 0.5, 1] : [-1, -0.68, -0.34, 0, 0.34, 0.68, 1];
      const zSamples = [-1, 0, 1];

      for (const tx of xSamples) {
        const lx = tx * totalHalfLen;
        const inApproach = Math.abs(lx) > halfLen;
        for (const tz of zSamples) {
          const lz = tz * totalHalfWid;
          const wx = x + dirX * lx + sideX * lz;
          const wz = z + dirZ * lx + sideZ * lz;

          // Keep strictly inside contoured playable border
          const ex = wx * 10;
          const ey = wz * 10;
          if (ex < PLAYABLE_BOUNDS.westMinX + 85 || ex > PLAYABLE_BOUNDS.eastMaxX - 85) return false;
          const yRange = getPlayableYRangeAtX(ex);
          if (ey < yRange.minY + 95 || ey > yRange.maxY - 95) return false;

          if (!isRoof && !isClearOfProtectedRoads(wx, wz, 4)) return false;
          if (!isRoof && !isClearOfAircraft(wx, wz, 6)) return false;

          if (activeCollider) {
            const g = activeCollider.sampleGround(wx, wz, baseY + 6.5, 11);
            if (isRoof) {
              if (!g.hit || g.ny < 0.94 || Math.abs(g.y - baseY) > 0.6) return false;
            } else if (!g.hit) {
              if (!isInsidePavedConnectorOrPlaza(ex, ey) || Math.abs(baseY) > 1.2) return false;
            } else {
              if (g.isBridge) return false; // Never place stunt ramps onto bridge decks!
              if (g.y < WATER_SURFACE_Y_M + 2.2) return false;
              const maxDelta = inApproach ? 1.8 : 1.1;
              if (Math.abs(g.y - baseY) > maxDelta) return false;
              if (g.ny < 0.78) return false;
            }

            // Reject ANY wall, building facade, hangar, tower, curb divider, guardrail, or cliff inside footprint/approach!
            const wallProbeRadius = isRoof ? 1.8 : 3.4;
            const wallCheck = activeCollider.resolveWallCircle(wx, wz, baseY + 0.75, wallProbeRadius);
            if (wallCheck.hit) return false;
            if (!isRoof) {
              const highWallCheck = activeCollider.resolveWallCircle(wx, wz, baseY + 3.2, 2.4);
              if (highWallCheck.hit) return false;
            }
          }
        }
      }

      // Reject overlap with any previously placed ramp (different floor/roof levels exempt)
      for (const other of placedRamps) {
        if (Math.abs(other.y - baseY) > 12) continue;
        if (obbOverlaps(x, z, yaw, halfLen, halfWid, other, isRoof ? 3.5 : 6.5)) return false;
      }
      return true;
    };

    let loopSeq = 1;
    const placeProto = (
      proto: NormalizedRampPrototype | null | undefined,
      x: number,
      z: number,
      yaw: number,
      opts?: {
        y?: number;
        sx?: number;
        sy?: number;
        sz?: number;
        isRoof?: boolean;
        allowAdjust?: boolean;
        castShadow?: boolean;
        loop?: { radius: number; halfWidth: number; entryDist: number; centerOffsetX?: number; helixOffset?: number };
      }
    ): boolean => {
      if (!proto) return false;
      const sx = opts?.sx ?? 1;
      const sy = opts?.sy ?? 1;
      const sz = opts?.sz ?? 1;
      const halfLen = proto.size.x * sx * 0.5;
      const halfWid = proto.size.z * sz * 0.5;
      const isRoof = Boolean(opts?.isRoof);

      const tryAt = (cx: number, cz: number, cyaw: number): number | null => {
        const by = resolveRampBaseY(cx, cz, cyaw, halfLen, halfWid, isRoof, opts?.y);
        if (by === null) return null;
        if (!isRampFootprintClear(cx, cz, cyaw, halfLen, halfWid, by, isRoof)) return null;
        return by;
      };

      let finalX = x;
      let finalZ = z;
      let finalYaw = yaw;
      let finalY = tryAt(x, z, yaw);

      if (finalY === null && opts?.allowAdjust !== false && !isRoof) {
        const offsets: Array<[number, number, number]> = [
          [0, 0, yaw + Math.PI / 2],
          [18, 0, yaw], [-18, 0, yaw], [0, 18, yaw], [0, -18, yaw],
          [32, 0, yaw], [-32, 0, yaw], [0, 32, yaw], [0, -32, yaw],
          [24, 24, yaw], [-24, 24, yaw], [24, -24, yaw], [-24, -24, yaw],
          [0, 28, yaw + Math.PI / 2], [0, -28, yaw + Math.PI / 2],
        ];
        for (const [ox, oz, oyaw] of offsets) {
          const candY = tryAt(x + ox, z + oz, oyaw);
          if (candY !== null) {
            finalX = x + ox;
            finalZ = z + oz;
            finalYaw = oyaw;
            finalY = candY;
            break;
          }
        }
      }

      if (finalY === null) return false;

      const inst = instantiateRampPrototype(proto, {
        scaleX: sx,
        scaleY: sy,
        scaleZ: sz,
        castShadow: opts?.castShadow ?? true,
      });
      inst.position.set(finalX, finalY, finalZ);
      inst.rotation.y = finalYaw;
      rampGroup.add(inst);

      placedRamps.push({
        x: finalX,
        z: finalZ,
        y: finalY,
        yaw: finalYaw,
        halfLen,
        halfWid,
        r: Math.hypot(halfLen, halfWid),
      });

      if (opts?.loop) {
        const dirX = Math.cos(finalYaw);
        const dirZ = -Math.sin(finalYaw);
        const off = opts.loop.centerOffsetX ?? 0;
        stuntLoops.push({
          id: `loop-${loopSeq++}`,
          x: finalX + dirX * off,
          z: finalZ + dirZ * off,
          baseY: finalY,
          dirX,
          dirZ,
          radius: opts.loop.radius,
          halfWidth: opts.loop.halfWidth,
          entryDist: opts.loop.entryDist,
          helixOffset: opts.loop.helixOffset ?? 0,
        });
      }
      return true;
    };

    const a8Keys = [
      'metal', 'wood', 'roll_china', 'roll_china_rev',
      'roll_metal', 'roll_metal_inv', 'roll_wood', 'roll_wood_inv',
      'short_metal', 'short_metal_inv', 'short_wood', 'short_wood_inv',
    ];
    const getA8 = (k: string) => asphalt8.get(k) || asphalt8.get('metal') || null;
    const a8ScaleFor = (k: string, mult = 1): [number, number, number] => {
      if (k.startsWith('short_')) return [1.65 * mult, 1.15 * mult, 1.68 * mult];
      if (k.startsWith('roll_')) return [1.55 * mult, 1.35 * mult, 1.65 * mult];
      return [1.85 * mult, 1.75 * mult, 1.85 * mult];
    };

    const circleLoopSpec = { radius: 10.6, halfWidth: 5.5, entryDist: 16, centerOffsetX: 1.8, helixOffset: 4.45 };
    const roundLoopSpec = { radius: 11.4, halfWidth: 6.4, entryDist: 14, centerOffsetX: 0, helixOffset: 2.8 };
    const tonyLoopSpec = { radius: 6.2, halfWidth: 6.0, entryDist: 12, centerOffsetX: 12.0, helixOffset: 0 };

    // 1. SOUTH STUNT PLAZA (showcase right beside spawn — wide spacing, zero curb/gate/aircraft overlap!)
    placeProto(tonyLoopProto, 1082, 1020, 0, { loop: tonyLoopSpec });
    placeProto(roundLoopProto, 1170, 1024, Math.PI / 2, { loop: roundLoopSpec });
    placeProto(circleLoopProto, 1102, 956, 0, { loop: circleLoopSpec });
    placeProto(carArchProto, 1192, 962, Math.PI / 2);
    if (asphalt8.size > 0) {
      const [sx, sy, sz] = a8ScaleFor('roll_china');
      placeProto(getA8('roll_china'), 1014, 1060, 0, { sx, sy, sz });
      const [m1x, m1y, m1z] = a8ScaleFor('metal');
      placeProto(getA8('metal'), 1188, 1076, Math.PI / 2, { sx: m1x, sy: m1y, sz: m1z });
      const [w1x, w1y, w1z] = a8ScaleFor('short_wood');
      placeProto(getA8('short_wood'), 1054, 1076, Math.PI * 0.25, { sx: w1x, sy: w1y, sz: w1z });
      const [rw1x, rw1y, rw1z] = a8ScaleFor('wood');
      placeProto(getA8('wood'), 1126, 1074, Math.PI / 2, { sx: rw1x, sy: rw1y, sz: rw1z });
    }

    // 2. NORTH APRON STUNT PLAZA (X: 980..1220, Z: 155..280 — clear of monorail pillars at Z=185!)
    placeProto(circleLoopProto, 1078, 240, 0, { loop: circleLoopSpec });
    placeProto(roundLoopProto, 1174, 242, Math.PI / 2, { loop: roundLoopSpec });
    placeProto(carArchProto, 1008, 250, Math.PI / 2);
    if (asphalt8.size > 0) {
      const [rx, ry, rz] = a8ScaleFor('roll_metal_inv');
      placeProto(getA8('roll_metal_inv'), 1128, 152, Math.PI, { sx: rx, sy: ry, sz: rz });
      const [wx, wy, wz] = a8ScaleFor('wood');
      placeProto(getA8('wood'), 1204, 272, -Math.PI / 2, { sx: wx, sy: wy, sz: wz });
    }

    // (Removed misplaced connector curb/divider & highway-centerline ramps so the 44m Connector Boulevard
    // stays 100% clear from North Tunnel to South Tunnel and every gate/bridge mouth stays wide open!)

    // 3. MIDDLE OF WEST INTERNATIONAL AIRPORT (open runways, aprons & taxiways only!)
    const intlHeroSpots: Array<{ kind: 'arch' | 'circle' | 'round' | 'tony'; x: number; z: number; yaw: number }> = [
      { kind: 'tony', x: 520, z: 540, yaw: 0 },
      { kind: 'circle', x: 340, z: 420, yaw: Math.PI / 2 },
      { kind: 'round', x: 760, z: 470, yaw: 0 },
      { kind: 'arch', x: 640, z: 690, yaw: Math.PI / 2 },
      { kind: 'arch', x: 260, z: 760, yaw: 0 },
      { kind: 'circle', x: 840, z: 810, yaw: Math.PI / 2 },
      { kind: 'round', x: 430, z: 880, yaw: Math.PI / 2 },
      { kind: 'tony', x: 890, z: 320, yaw: -Math.PI / 2 },
    ];
    for (const sp of intlHeroSpots) {
      if (sp.kind === 'arch') placeProto(carArchProto, sp.x, sp.z, sp.yaw);
      else if (sp.kind === 'circle') placeProto(circleLoopProto, sp.x, sp.z, sp.yaw, { loop: circleLoopSpec });
      else if (sp.kind === 'round') placeProto(roundLoopProto, sp.x, sp.z, sp.yaw, { loop: roundLoopSpec });
      else placeProto(tonyLoopProto, sp.x, sp.z, sp.yaw, { loop: tonyLoopSpec });
    }

    const intlA8Spots: Array<[number, number, number, string]> = [
      [210, 320, 0, 'metal'],
      [390, 290, Math.PI / 2, 'roll_china'],
      [590, 310, Math.PI, 'wood'],
      [790, 270, -Math.PI / 2, 'short_metal'],
      [190, 600, 0, 'roll_metal'],
      [410, 650, Math.PI / 2, 'short_wood'],
      [620, 440, 0.35, 'roll_wood_inv'],
      [880, 620, Math.PI, 'roll_china_rev'],
      [330, 960, 0, 'metal'],
      [560, 950, Math.PI / 2, 'roll_metal_inv'],
      [740, 940, -Math.PI / 4, 'short_metal_inv'],
      [910, 950, Math.PI, 'wood'],
      [470, 430, Math.PI * 0.15, 'short_wood_inv'],
      [690, 810, 0, 'roll_wood'],
    ];
    for (const [x, z, yaw, k] of intlA8Spots) {
      const [sx, sy, sz] = a8ScaleFor(k);
      placeProto(getA8(k), x, z, yaw, { sx, sy, sz });
    }

    // 4. MIDDLE OF EAST BEAVER COUNTY AIRPORT (open twin runways & aprons — clear of walls, bridges & water!)
    const beaverHeroSpots: Array<{ kind: 'arch' | 'circle' | 'round' | 'tony'; x: number; z: number; yaw: number }> = [
      { kind: 'tony', x: 1620, z: 540, yaw: Math.PI / 2 },
      { kind: 'circle', x: 1580, z: 420, yaw: 0 },
      { kind: 'round', x: 1790, z: 460, yaw: Math.PI / 2 },
      { kind: 'arch', x: 1660, z: 740, yaw: 0 },
      { kind: 'arch', x: 1495, z: 810, yaw: Math.PI / 2 },
      { kind: 'circle', x: 1850, z: 790, yaw: Math.PI / 2 },
      { kind: 'round', x: 1560, z: 910, yaw: 0 },
    ];
    for (const sp of beaverHeroSpots) {
      if (sp.kind === 'arch') placeProto(carArchProto, sp.x, sp.z, sp.yaw);
      else if (sp.kind === 'circle') placeProto(circleLoopProto, sp.x, sp.z, sp.yaw, { loop: circleLoopSpec });
      else if (sp.kind === 'round') placeProto(roundLoopProto, sp.x, sp.z, sp.yaw, { loop: roundLoopSpec });
      else placeProto(tonyLoopProto, sp.x, sp.z, sp.yaw, { loop: tonyLoopSpec });
    }

    const beaverA8Spots: Array<[number, number, number, string]> = [
      [1580, 290, 0, 'roll_china'],
      [1680, 310, Math.PI / 2, 'metal'],
      [1820, 290, Math.PI, 'wood'],
      [1490, 560, Math.PI / 2, 'short_metal'],
      [1740, 610, 0, 'roll_metal'],
      [1910, 580, -Math.PI / 2, 'short_wood'],
      [1540, 690, Math.PI / 4, 'roll_wood_inv'],
      [1770, 890, Math.PI, 'roll_china_rev'],
      [1650, 940, 0, 'roll_metal_inv'],
      [1890, 920, Math.PI / 2, 'short_metal_inv'],
      [1490, 920, 0, 'wood'],
      [1900, 360, -Math.PI / 2, 'short_wood_inv'],
    ];
    for (const [x, z, yaw, k] of beaverA8Spots) {
      const [sx, sy, sz] = a8ScaleFor(k);
      placeProto(getA8(k), x, z, yaw, { sx, sy, sz });
    }

    // 5. ON TOP OF REAL FLAT BUILDING ROOFTOPS (strict full-footprint roof check!)
    if (baseCollider) {
      const intlRoofs = baseCollider.findFlatRooftopSpots({
        minX: 110,
        maxX: 1140,
        minZ: 180,
        maxZ: 1040,
        minY: 7.5,
        maxY: 36,
        gridStep: 20,
        clearRadius: 11.5,
        minSpacing: 52,
        maxCount: 16,
      });
      const beaverRoofs = baseCollider.findFlatRooftopSpots({
        minX: 1400,
        maxX: 1960,
        minZ: 220,
        maxZ: 980,
        minY: 6.5,
        maxY: 28,
        gridStep: 22,
        clearRadius: 10.5,
        minSpacing: 48,
        maxCount: 10,
      });

      const allRoofs = [...intlRoofs, ...beaverRoofs];
      allRoofs.forEach((roof, i) => {
        const yawA = (i * Math.PI * 0.5) % (Math.PI * 2);
        const yawB = yawA + Math.PI * 0.5;
        if (i % 4 === 0 && carArchProto) {
          const placed =
            placeProto(carArchProto, roof.x, roof.z, yawA, {
              y: roof.y, sx: 0.68, sy: 0.62, sz: 0.82, isRoof: true, allowAdjust: false, castShadow: false,
            }) ||
            placeProto(carArchProto, roof.x, roof.z, yawB, {
              y: roof.y, sx: 0.68, sy: 0.62, sz: 0.82, isRoof: true, allowAdjust: false, castShadow: false,
            });
          if (placed) return;
        }
        const rk = a8Keys[i % a8Keys.length];
        const [sx, sy, sz] = a8ScaleFor(rk, 0.7);
        if (!placeProto(getA8(rk), roof.x, roof.z, yawA, {
          y: roof.y, sx, sy, sz, isRoof: true, allowAdjust: false, castShadow: false,
        })) {
          placeProto(getA8(rk), roof.x, roof.z, yawB, {
            y: roof.y, sx, sy, sz, isRoof: true, allowAdjust: false, castShadow: false,
          });
        }
      });
    }

    root.add(rampGroup);
    colliderRoots.push(rampGroup);
  }

  // Bake FINAL solid 3D triangle collider covering BOTH airports + ALL stunt ramps + 360° loops + ALL solid bridges + curbs + ATC tower + monorail pillars!
  const collider = colliderRoots.length > 0 ? new AirportTerrainCollider(colliderRoots, stuntLoops) : null;

  // === Elevated Inter-Airport Monorail Bridge Deck & Shuttle ===
  let monorailShuttle: THREE.Group | null = null;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(920, 1.5, 3.8), mats.terminalConcrete);
  beam.position.set(railCenterX, railY - 0.75, railZ);
  beam.receiveShadow = true;
  beam.castShadow = true;
  root.add(beam);
  const railEdgeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const railLine = new THREE.Mesh(new THREE.BoxGeometry(920, 0.35, 0.45), railEdgeMat);
  railLine.position.set(railCenterX, railY - 0.1, railZ + 1.95);
  root.add(railLine);
  const railLineN = railLine.clone();
  railLineN.position.z = railZ - 1.95;
  root.add(railLineN);
  if (beaverCatalog) {
    const train = new THREE.Group();
    const eng = instantiateBeaverAsset(beaverCatalog, 'monorail_engine', 4.4, 'height', { castShadow: true });
    const car1 = instantiateBeaverAsset(beaverCatalog, 'monorail_car', 4.4, 'height', { castShadow: true });
    const car2 = instantiateBeaverAsset(beaverCatalog, 'monorail_car', 4.4, 'height', { castShadow: true });
    if (eng) {
      eng.position.set(14.5, railY, 0);
      train.add(eng);
    }
    if (car1) {
      car1.position.set(0, railY, 0);
      train.add(car1);
    }
    if (car2) {
      car2.position.set(-14.5, railY, 0);
      train.add(car2);
    }
    train.position.set(railCenterX, 0, railZ);
    root.add(train);
    monorailShuttle = train;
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

  // === Full Real-GLB Aircraft Fleet (Boeing 747, Learjet, Helicopter, Cessna!) ===
  const aircraftMeshes = new Map<string, THREE.Group>();
  for (const ac of world.aircraft) {
    let m: THREE.Group | null = null;
    if (ac.kind === 'CESSNA' && extraAssets?.cessnaTemplate) {
      m = instantiateCessna(extraAssets.cessnaTemplate);
    } else if (ac.kind === 'PASSENGER_JET' && beaverCatalog) {
      m = instantiateBeaverAsset(beaverCatalog, 'boeing_747', 68, 'lengthX', { rotY: Math.PI / 2 });
    } else if ((ac.kind === 'PRIVATE_JET_1' || ac.kind === 'PRIVATE_JET_2') && beaverCatalog) {
      m = instantiateBeaverAsset(beaverCatalog, 'learjet', 19.5, 'lengthX', { rotY: Math.PI / 2 });
    } else if (ac.kind === 'HELICOPTER' && beaverCatalog) {
      m = instantiateBeaverAsset(beaverCatalog, 'helicopter', 16.0, 'lengthX', { rotY: Math.PI / 2 });
    }
    if (!m) m = buildAircraftModel(ac, mats);
    m.position.set(ac.x * s, 0, ac.y * s);
    m.rotation.y = -ac.angle;
    root.add(m);
    aircraftMeshes.set(ac.id, m);
  }

  // === Ground Support Equipment & Extracted Beaver County 3D Airport Props ===
  const propMeshes = new Map<string, THREE.Group>();
  const rotatingPropRadars: THREE.Object3D[] = [];
  for (const p of world.props) {
    let m: THREE.Group | null = null;
    if (p.kind === 'FUEL_TRUCK' && extraAssets?.fuelTruckTemplate) {
      m = instantiateFuelTruck(extraAssets.fuelTruckTemplate);
    } else if (vanCatalog) {
      if (p.kind === 'POLICE_VAN') {
        m = instantiateServiceVan(vanCatalog, 'police', 6.4);
      } else if (p.kind === 'FIRE_VAN') {
        m = instantiateServiceVan(vanCatalog, 'fire', 6.4);
      } else if (p.kind === 'MAIL_VAN') {
        m = instantiateServiceVan(vanCatalog, 'mail', 6.4);
      } else if (p.kind === 'TRANSPORT_VAN') {
        m = instantiateServiceVan(vanCatalog, 'transport', 7.0);
      } else if (p.kind === 'TOWER_VAN') {
        m = instantiateServiceVan(vanCatalog, 'transport', 6.4);
      }
    }
    if (!m && beaverCatalog) {
      const idx = parseInt(p.id.replace(/\D+/g, ''), 10) || 0;
      switch (p.kind) {
        case 'STAIRS':
          m = instantiateBeaverAsset(beaverCatalog, 'mobile_stairs', 5.8, 'height');
          break;
        case 'RADAR':
          m = instantiateBeaverAsset(beaverCatalog, 'radar_dish', 9.5, 'height');
          if (m) rotatingPropRadars.push(m);
          break;
        case 'ANTENNA':
          m = instantiateBeaverAsset(beaverCatalog, 'antenna', 16.5, 'height');
          break;
        case 'HUT':
          m = instantiateBeaverAsset(
            beaverCatalog,
            idx % 2 === 0 ? 'hut_ops' : 'hut_security',
            6.5,
            'height'
          );
          break;
        case 'JETWASH':
          m = instantiateBeaverAsset(beaverCatalog, 'jetwash', 16.0, 'maxSpan');
          break;
        case 'DEFLECTOR':
          m = instantiateBeaverAsset(beaverCatalog, 'deflector', 4.6, 'height');
          break;
        case 'GATE':
          m = instantiateBeaverAsset(beaverCatalog, 'barrier_gate', 8.2, 'maxSpan');
          break;
        case 'BARRIER':
          m = instantiateBeaverAsset(beaverCatalog, 'barrier', 4.2, 'maxSpan');
          break;
        case 'OIL_DRUM':
          m = instantiateBeaverAsset(
            beaverCatalog,
            idx % 3 === 0 ? 'oil_drum_green' : idx % 3 === 1 ? 'oil_drum_yellow' : 'oil_drum_silver',
            1.65,
            'height'
          );
          break;
        case 'CRATE':
          m = instantiateBeaverAsset(
            beaverCatalog,
            idx % 2 === 0 ? 'crate_wood' : 'crate_ammo',
            2.1,
            'height'
          );
          break;
        case 'LUGGAGE':
          m = instantiateBeaverAsset(
            beaverCatalog,
            idx % 2 === 0 ? 'luggage_1' : 'luggage_2',
            1.5,
            'height'
          );
          break;
        case 'TROLLEY':
          m = instantiateBeaverAsset(beaverCatalog, 'trolley', 2.2, 'height');
          break;
        case 'ADBOARD':
          m = instantiateBeaverAsset(beaverCatalog, 'adboard', 5.8, 'height');
          break;
        case 'PALM_TREE':
          m = instantiateBeaverAsset(beaverCatalog, 'palm_tree', 13.5, 'height', {
            alphaTest: true,
            castShadow: false,
          });
          break;
        case 'SHRUB':
          m = instantiateBeaverAsset(beaverCatalog, 'shrub', 3.4, 'height', {
            alphaTest: true,
            castShadow: false,
          });
          break;
        case 'KIOSK':
          m = instantiateBeaverAsset(beaverCatalog, 'kiosk', 4.8, 'height');
          break;
        case 'PLANT':
          m = instantiateBeaverAsset(beaverCatalog, 'plant', 2.4, 'height', {
            alphaTest: true,
            castShadow: false,
          });
          break;
      }
    }
    if (!m) m = buildPropModel(p, mats);
    m.position.set(p.x * s, 0, p.y * s);
    m.rotation.y = -p.angle;
    root.add(m);
    propMeshes.set(p.id, m);
  }

  // === Crisp Highway Edge Lines & Dashed Centerline down the 44m Connector Boulevard ===
  const lineMatWhite = new THREE.MeshBasicMaterial({
    color: 0xdbe4ef,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const lineMatAmber = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const edgeW = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 986), lineMatWhite);
  edgeW.rotation.x = -Math.PI / 2;
  edgeW.position.set(1251.5, 0.14, 620);
  const edgeE = edgeW.clone();
  edgeE.position.x = 1292.5;
  root.add(edgeW, edgeE);
  const dashGeo = new THREE.PlaneGeometry(0.44, 6.5);
  dashGeo.rotateX(-Math.PI / 2);
  const dashCount = 62;
  const dummy = new THREE.Object3D();
  const dashInst = new THREE.InstancedMesh(dashGeo, lineMatAmber, dashCount);
  for (let i = 0; i < dashCount; i++) {
    dummy.position.set(1272, 0.14, 134 + i * 15.8);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(i, dummy.matrix);
  }
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  dashInst.frustumCulled = false;
  root.add(dashInst);

  // === InstancedMesh Airport Runway & Taxiway Flush Stud Lights (only 4 draw calls!) ===
  const lightGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.14, 8);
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
    WHITE: 0xe2e8f0,
  };
  (['BLUE', 'RED', 'AMBER', 'WHITE'] as const).forEach((k) => {
    const list = colorGroups[k];
    if (list.length === 0) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex[k] });
    const inst = new THREE.InstancedMesh(lightGeo, mat, list.length);
    list.forEach((pt, idx) => {
      dummy.position.set(pt.x * s, 0.16, pt.y * s);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.frustumCulled = false;
    root.add(inst);
  });

  // Soft wet additive glow halos around runway/taxiway lights so they bloom through storm mist
  if (world.lights.length > 0) {
    const haloGeo = new THREE.PlaneGeometry(3.2, 3.2);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      map: mats.glowSpriteTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xffffff,
    });
    const haloInst = new THREE.InstancedMesh(haloGeo, haloMat, world.lights.length);
    const haloColor = new THREE.Color();
    world.lights.forEach((pt, idx) => {
      dummy.position.set(pt.x * s, 0.145, pt.y * s);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      haloInst.setMatrixAt(idx, dummy.matrix);
      haloColor.setHex(colorHex[pt.color]);
      haloInst.setColorAt(idx, haloColor);
    });
    haloInst.instanceMatrix.needsUpdate = true;
    if (haloInst.instanceColor) haloInst.instanceColor.needsUpdate = true;
    haloInst.computeBoundingSphere();
    haloInst.frustumCulled = false;
    root.add(haloInst);
  }

  // === Continuous Contoured Mountain Border & Endpoint-Sealing Tunnel Portals ===
  const borderBuilt = buildMountainBorder(mats, extraAssets?.heroMountainTemplate);
  const mountainBorderGroup = borderBuilt.group;
  root.add(mountainBorderGroup);
  beaconLights.push(...borderBuilt.beacons, ...perimeterBuilt.beacons, ...towerBeacons);

  const portalLights: THREE.Mesh[] = [];
  // North connector highway tunnel portal
  const northPortal = buildTunnelPortal(46, mats);
  northPortal.group.position.set(1272, 0, 122);
  root.add(northPortal.group);
  portalLights.push(...northPortal.amberLights);

  // South connector highway tunnel portal
  const southPortal = buildTunnelPortal(46, mats);
  southPortal.group.position.set(1272, 0, 1122);
  southPortal.group.rotation.y = Math.PI;
  root.add(southPortal.group);
  portalLights.push(...southPortal.amberLights);

  // Beaver County north canyon road-closed portal (plugs exact open cut-off from user screenshot!)
  const beaverNorthPortal = buildTunnelPortal(58, mats);
  beaverNorthPortal.group.position.set(1640, 0, 166);
  root.add(beaverNorthPortal.group);
  portalLights.push(...beaverNorthPortal.amberLights);

  // (Complete visible perimeter walls, security fences, hazard curbs & gateways are built by buildPerimeterAndBridges above!)

  // === High-Mast Airport Floodlight Towers along Connector Highway & Ramp Plazas ===
  const mastCoords: Array<[number, number]> = [
    [1246, 178], [1298, 220],
    [1246, 400], [1298, 356],
    [1246, 580], [1298, 580],
    [1246, 760], [1298, 760],
    [1246, 940], [1298, 940],
    [1246, 1080], [1298, 1080],
    [972, 916], [1120, 916], [1120, 1086],
    [972, 148], [1120, 148], [1120, 276],
  ];
  const poleInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.28, 0.44, 23, 6),
    mats.steelDark,
    mastCoords.length
  );
  const armInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.2, 0.55, 0.9),
    mats.towerConcrete,
    mastCoords.length
  );
  const headInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.6, 0.72, 0.65),
    mats.floodlightGlow,
    mastCoords.length
  );
  mastCoords.forEach(([mx, mz], i) => {
    const faceX = mx < 1272 ? 1 : -1;
    // Sink pole base to y=-4m so zero floodlight masts ever float above terrain dips
    dummy.position.set(mx, 7.5, mz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(mx + faceX * 1.4, 19.0, mz);
    dummy.updateMatrix();
    armInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(mx + faceX * 1.9, 18.6, mz);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  armInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  armInst.computeBoundingSphere();
  headInst.computeBoundingSphere();
  poleInst.frustumCulled = false;
  armInst.frustumCulled = false;
  headInst.frustumCulled = false;
  root.add(poleInst, armInst, headInst);

  // Volumetric storm-mist floodlight cones hanging beneath all 18 high-mast tower heads
  const floodConeGeo = new THREE.ConeGeometry(16, 20, 14, 1, true);
  const floodConeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec2 vUv;
      void main() {
        // vUv.y = 1 at apex (lamp), 0 at base (ground)
        float vert = pow(max(0.0, vUv.y), 1.55) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
        float alpha = vert * 0.115;
        gl_FragColor = vec4(vec3(0.84, 0.91, 1.0), alpha);
      }
    `,
  });
  const floodConeInst = new THREE.InstancedMesh(floodConeGeo, floodConeMat, mastCoords.length);
  mastCoords.forEach(([mx, mz], i) => {
    const faceX = mx < 1272 ? 1 : -1;
    dummy.position.set(mx + faceX * 4.4, 9.2, mz);
    dummy.rotation.set(0, 0, faceX * -0.18);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    floodConeInst.setMatrixAt(i, dummy.matrix);
  });
  floodConeInst.instanceMatrix.needsUpdate = true;
  floodConeInst.computeBoundingSphere();
  floodConeInst.frustumCulled = false;
  root.add(floodConeInst);

  // Roadside drainage grates along connector highway edges & plaza curb lines
  const grateCoords: Array<[number, number]> = [];
  for (let z = 160; z <= 1090; z += 44) {
    grateCoords.push([1253.2, z], [1290.8, z]);
  }
  const grateGeo = new THREE.PlaneGeometry(1.15, 2.2);
  grateGeo.rotateX(-Math.PI / 2);
  const grateInst = new THREE.InstancedMesh(grateGeo, mats.drainGrate, grateCoords.length);
  grateCoords.forEach(([gx, gz], i) => {
    dummy.position.set(gx, 0.115, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    grateInst.setMatrixAt(i, dummy.matrix);
  });
  grateInst.instanceMatrix.needsUpdate = true;
  grateInst.computeBoundingSphere();
  root.add(grateInst);

  const update = (w: AirportWorld, timeSec: number) => {
    // Gentle storm wave UV scroll on water surface (zero GC!)
    mats.stormWaterTex.offset.x = (timeSec * 0.018) % 1;
    mats.stormWaterTex.offset.y = (timeSec * 0.011) % 1;

    for (let i = 0; i < radarDishes.length; i++) {
      radarDishes[i].rotation.y = timeSec * (1.05 + i * 0.25) + i * 1.4;
    }
    for (let i = 0; i < rotatingPropRadars.length; i++) {
      rotatingPropRadars[i].rotation.y = timeSec * (0.85 + i * 0.2);
    }
    if (monorailShuttle) {
      // Smooth inter-airport shuttle gliding between West International & East Beaver!
      monorailShuttle.position.x = 1272 + Math.sin(timeSec * 0.08) * 380;
    }
    for (let i = 0; i < beaconLights.length; i++) {
      beaconLights[i].visible = Math.sin(timeSec * 4.2 + i * 1.7) > -0.2;
    }
    for (let i = 0; i < portalLights.length; i++) {
      portalLights[i].visible = Math.sin(timeSec * 6.0 + i * 0.85) > -0.35;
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
    mountainBorderGroup,
    collider,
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
