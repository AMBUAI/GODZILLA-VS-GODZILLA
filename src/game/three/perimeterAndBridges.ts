import * as THREE from 'three';
import {
  getPlayableYRangeAtX,
  isInsidePavedConnectorOrPlaza,
  PLAYABLE_BOUNDS,
} from '../airport';
import { WATER_SURFACE_Y_M } from '../terrainTypes';
import type { GameMaterialLibrary } from './materials';
import type { AirportTerrainCollider } from './terrainCollider';

export interface PerimeterAndBridgesResult {
  visualGroup: THREE.Group;
  colliderGroup: THREE.Group;
  beacons: THREE.Mesh[];
  bridgeCount: number;
}

interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  inwardX: number;
  inwardZ: number;
}

function makeOverheadSignMaterial(text: string, accentHex: string, subText?: string): THREE.MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1320';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Crisp top & bottom accent borders
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, canvas.width, 16);
  ctx.fillRect(0, canvas.height - 16, canvas.width, 16);
  ctx.fillRect(0, 0, 16, canvas.height);
  ctx.fillRect(canvas.width - 16, 0, 16, canvas.height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 68px Barlow Condensed, sans-serif';
  ctx.fillText(text, canvas.width / 2, subText ? 76 : 98);
  if (subText) {
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 34px Barlow Condensed, sans-serif';
    ctx.fillText(subText, canvas.width / 2, 138);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
}

function makeGroundStencilMaterial(text: string, colorHex: string, arrow?: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN'): THREE.MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle dashed frame
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 8;
  ctx.setLineDash([28, 18]);
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
  ctx.setLineDash([]);

  ctx.fillStyle = colorHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 58px Barlow Condensed, sans-serif';
  ctx.fillText(text, 256, arrow ? 96 : 128);

  if (arrow) {
    ctx.save();
    ctx.translate(256, 178);
    if (arrow === 'LEFT') ctx.rotate(Math.PI);
    else if (arrow === 'UP') ctx.rotate(-Math.PI / 2);
    else if (arrow === 'DOWN') ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-64, -14);
    ctx.lineTo(18, -14);
    ctx.lineTo(18, -34);
    ctx.lineTo(68, 0);
    ctx.lineTo(18, 34);
    ctx.lineTo(18, 14);
    ctx.lineTo(-64, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
}

function buildTerritoryGateArch(
  label: string,
  subLabel: string,
  accentHex: string,
  glowMat: THREE.MeshBasicMaterial,
  mats: GameMaterialLibrary,
  spanWidth: number,
  clearHeight: number
): THREE.Group {
  const g = new THREE.Group();
  const half = spanWidth / 2;

  // Heavy concrete & steel side pylons grounded 1.5m below terrain with sleek low plinths
  const pylonH = clearHeight + 4.7;
  const pylonGeo = new THREE.BoxGeometry(1.9, pylonH, 2.2);
  const baseGeo = new THREE.BoxGeometry(2.4, 1.2, 2.8);
  const stripGeo = new THREE.BoxGeometry(0.4, clearHeight - 1.2, 2.4);
  for (const side of [-1, 1]) {
    const px = side * half;
    const pylon = new THREE.Mesh(pylonGeo, mats.towerConcrete);
    pylon.position.set(px, pylonH / 2 - 1.5, 0);
    pylon.castShadow = true;
    pylon.receiveShadow = true;
    g.add(pylon);

    const base = new THREE.Mesh(baseGeo, mats.hazardBarrier);
    base.position.set(px, 0.3, 0);
    g.add(base);

    const strip = new THREE.Mesh(stripGeo, glowMat);
    strip.position.set(px - side * 1.0, (clearHeight + 0.6) / 2, 0);
    g.add(strip);
  }

  // Overhead steel gantry beam
  const beam = new THREE.Mesh(new THREE.BoxGeometry(spanWidth + 3.6, 1.6, 2.2), mats.bridgeSteel);
  beam.position.set(0, clearHeight + 1.0, 0);
  beam.castShadow = true;
  g.add(beam);

  // Double-sided high-contrast sign board mounted cleanly ABOVE the steel gantry beam
  // (beam spans clearHeight+0.2 .. clearHeight+1.8, sign spans clearHeight+1.85 .. clearHeight+6.25)
  const signMat = makeOverheadSignMaterial(label, accentHex, subLabel);
  const signW = Math.min(26, spanWidth - 2);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(signW, 4.4, 0.5), signMat);
  signBoard.position.set(0, clearHeight + 4.05, 0);
  g.add(signBoard);

  // Top amber/cyan beacon lamps
  const lampGeo = new THREE.SphereGeometry(0.42, 8, 6);
  for (const lx of [-half, 0, half]) {
    const lamp = new THREE.Mesh(lampGeo, glowMat);
    lamp.position.set(lx, clearHeight + (lx === 0 ? 6.65 : 3.6), 0);
    g.add(lamp);
  }

  return g;
}

function buildSteelArchBridge(
  x1: number,
  z1: number,
  y1: number,
  x2: number,
  z2: number,
  y2: number,
  width: number,
  mats: GameMaterialLibrary,
  beacons: THREE.Mesh[]
): { visual: THREE.Group; collider: THREE.Group } {
  const visual = new THREE.Group();
  const collider = new THREE.Group();

  const dx = x2 - x1;
  const dz = z2 - z1;
  const totalLen = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dz, dx);
  const midX = (x1 + x2) / 2;
  const midZ = (z1 + z2) / 2;

  visual.position.set(midX, 0, midZ);
  visual.rotation.y = yaw;
  collider.position.set(midX, 0, midZ);
  collider.rotation.y = yaw;

  const deckY = Math.max(y1, y2, WATER_SURFACE_Y_M + 10.5, 1.4);
  const rampLen = Math.min(totalLen * 0.24, Math.max(14, Math.abs(deckY - Math.min(y1, y2)) * 6.5));
  const flatLen = Math.max(8, totalLen - rampLen * 2);
  const halfTotal = totalLen / 2;
  const halfFlat = flatLen / 2;
  const halfW = width / 2;
  const deckThick = 1.1;

  // Helper to place a sloped or flat solid slab in local X from lx1..lx2
  const addDeckSlab = (lx1: number, ly1: number, lx2: number, ly2: number, withGuardrail: boolean) => {
    const segDx = lx2 - lx1;
    const segDy = ly2 - ly1;
    const segLen = Math.hypot(segDx, segDy);
    const pitch = Math.atan2(segDy, segDx);
    const cx = (lx1 + lx2) / 2;
    const cy = (ly1 + ly2) / 2;

    // Visual thick concrete slab (no vertical end-cap wall triangles in collider!)
    const slabGeo = new THREE.BoxGeometry(segLen + 0.5, deckThick, width);
    const slab = new THREE.Mesh(slabGeo, mats.bridgeDeck);
    slab.position.set(cx, cy - deckThick / 2, 0);
    slab.rotation.z = pitch;
    slab.receiveShadow = true;
    slab.castShadow = true;
    visual.add(slab);

    // Zero-lip drivable top-surface plane for smooth ramp & bridge transitions!
    const colPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(segLen + 1.2, width + 0.4),
      mats.bridgeDeck
    );
    colPlane.rotation.order = 'ZYX';
    colPlane.rotation.x = -Math.PI / 2;
    colPlane.rotation.z = pitch;
    colPlane.position.set(cx, cy, 0);
    colPlane.userData.isRamp = true;
    colPlane.userData.isBridge = true;
    colPlane.visible = false;
    collider.add(colPlane);

    if (withGuardrail) {
      const railH = 1.85;
      const railT = 0.9;
      // Pull rail ends slightly back from flared approach lips so angled turns onto bridges never snag
      const railLen = Math.max(2, segLen - 1.2);
      const railGeo = new THREE.BoxGeometry(railLen, railH, railT);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, mats.hazardBarrier);
        rail.position.set(cx, cy + railH / 2 - 0.15, side * (halfW - railT / 2));
        rail.rotation.z = pitch;
        rail.castShadow = true;
        rail.receiveShadow = true;
        collider.add(rail);
      }
    }
  };

  // West approach ramp -> Flat steel deck -> East approach ramp (generous 4.5m overlap onto both dry banks!)
  addDeckSlab(-halfTotal - 4.5, y1, -halfFlat, deckY, true);
  addDeckSlab(-halfFlat, deckY, halfFlat, deckY, true);
  addDeckSlab(halfFlat, deckY, halfTotal + 4.5, y2, true);

  // Solid underside abutment wedges plugging both shoreline ends firmly into seabed (-20m)
  const abutmentH = Math.max(18, deckY - (-20.0));
  const abGeo = new THREE.BoxGeometry(6.5, abutmentH, width + 1.2);
  for (const side of [-1, 1]) {
    const ab = new THREE.Mesh(abGeo, mats.tunnelConcrete);
    ab.position.set(side * (halfFlat + 2), deckY - deckThick - abutmentH / 2, 0);
    visual.add(ab);
  }

  // Reinforced concrete support piers down to seabed (-18m)
  const pierCount = Math.max(2, Math.floor(flatLen / 28) + 1);
  const pierGeo = new THREE.BoxGeometry(2.6, abutmentH, width - 2.4);
  for (let i = 0; i < pierCount; i++) {
    const t = pierCount === 1 ? 0.5 : i / (pierCount - 1);
    const px = -halfFlat + t * flatLen;
    const pier = new THREE.Mesh(pierGeo, mats.tunnelConcrete);
    pier.position.set(px, deckY - deckThick - abutmentH / 2, 0);
    visual.add(pier);
  }

  // Dramatic twin steel truss arches curving over the flat span + vertical suspender cables
  const archHeight = Math.min(20, Math.max(9.5, flatLen * 0.2));
  const segCount = Math.max(10, Math.min(20, Math.round(flatLen / 7)));
  const chordGeo = new THREE.BoxGeometry(1, 0.9, 0.85);
  const cableGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 6);
  for (const side of [-1, 1]) {
    const az = side * (halfW - 0.5);
    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount;
      const t1 = (i + 1) / segCount;
      const ax0 = -halfFlat + t0 * flatLen;
      const ax1 = -halfFlat + t1 * flatLen;
      const ay0 = deckY + Math.sin(t0 * Math.PI) * archHeight;
      const ay1 = deckY + Math.sin(t1 * Math.PI) * archHeight;
      const len = Math.hypot(ax1 - ax0, ay1 - ay0);
      const rib = new THREE.Mesh(chordGeo, mats.bridgeSteel);
      rib.scale.set(len + 0.35, 1, 1);
      rib.position.set((ax0 + ax1) / 2, (ay0 + ay1) / 2, az);
      rib.rotation.z = Math.atan2(ay1 - ay0, ax1 - ax0);
      rib.castShadow = true;
      visual.add(rib);

      if (i > 0 && i % 2 === 0) {
        const h = ay0 - deckY;
        const cab = new THREE.Mesh(cableGeo, mats.steelDark);
        cab.scale.set(1, h, 1);
        cab.position.set(ax0, deckY + h / 2, az);
        visual.add(cab);
      }
    }
  }

  // Overhead steel cross-bracing tie beams at arch crown
  const braceGeo = new THREE.BoxGeometry(0.75, 0.75, width - 0.6);
  for (const t of [0.25, 0.5, 0.75]) {
    const bx = -halfFlat + t * flatLen;
    const by = deckY + Math.sin(t * Math.PI) * archHeight;
    if (by - deckY > 6.5) {
      const br = new THREE.Mesh(braceGeo, mats.bridgeSteel);
      br.position.set(bx, by, 0);
      visual.add(br);
    }
  }

  // Deck-edge cyan guide lamps & approach amber warning beacons
  const lampGeo = new THREE.BoxGeometry(0.55, 0.35, 0.35);
  const lampStep = Math.max(12, flatLen / 8);
  for (let lx = -halfFlat; lx <= halfFlat; lx += lampStep) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lampGeo, mats.gateCyanGlow);
      lamp.position.set(lx, deckY + 1.38, side * (halfW - 0.42));
      visual.add(lamp);
    }
  }
  const entryBeaconGeo = new THREE.SphereGeometry(0.45, 8, 6);
  for (const ex of [-halfTotal, halfTotal]) {
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(entryBeaconGeo, mats.gateAmberGlow);
      b.position.set(ex, (ex < 0 ? y1 : y2) + 2.4, side * (halfW + 0.5));
      visual.add(b);
      beacons.push(b);
    }
  }

  return { visual, collider };
}

export function buildPerimeterAndBridges(
  mats: GameMaterialLibrary,
  baseCollider: AirportTerrainCollider | null
): PerimeterAndBridgesResult {
  const visualGroup = new THREE.Group();
  visualGroup.name = 'perimeter_walls_fences_and_bridges';
  const colliderGroup = new THREE.Group();
  colliderGroup.name = 'bridges_solid_collider';
  const beacons: THREE.Mesh[] = [];

  const sampleDryGroundY = (x: number, z: number): { y: number; ny: number; isWater: boolean } => {
    if (!baseCollider) {
      return { y: 0, ny: 1, isWater: !isInsidePavedConnectorOrPlaza(x * 10, z * 10) };
    }
    const g = baseCollider.sampleGround(x, z, 36, 48);
    if (!g.hit) {
      return isInsidePavedConnectorOrPlaza(x * 10, z * 10)
        ? { y: 0, ny: 1, isWater: false }
        : { y: WATER_SURFACE_Y_M, ny: 1, isWater: true };
    }
    if (g.y < WATER_SURFACE_Y_M + 1.25) {
      return { y: WATER_SURFACE_Y_M, ny: g.ny, isWater: true };
    }
    return { y: g.y, ny: g.ny, isWater: false };
  };

  // === 1. COMPLETE VISIBLE PERIMETER WALL, SECURITY FENCE & RED/WHITE BORDER STRIP ===
  // Hugs the EXACT PLAYABLE_BOUNDS + getPlayableYRangeAtX(x) contour so zero invisible walls exist!
  const b = PLAYABLE_BOUNDS;
  const inset = 1.0; // meters inside PLAYABLE_BOUNDS (matches engine.ts car margin = 2.4m)
  const xMin = b.westMinX / 10 + inset;
  const xMax = b.eastMaxX / 10 - inset;
  const northMinZ = b.westMinY / 10 + inset;
  const southMaxZ = b.westMaxY / 10 - inset;
  const eastNorthZ = b.eastMinY / 10 + inset;
  const eastSouthZ = b.eastMaxY / 10 - inset;
  const splitStart = (b.splitX - 500) / 10;
  const splitEnd = b.splitX / 10;

  const perimeterSegments: Segment[] = [
    // West border (International Airport west edge)
    { ax: xMin, az: northMinZ, bx: xMin, bz: southMaxZ, inwardX: 1, inwardZ: 0 },
    // North border (West flat -> diagonal cliff shoulder -> East Beaver north edge)
    { ax: xMin, az: northMinZ, bx: splitStart, bz: northMinZ, inwardX: 0, inwardZ: 1 },
    { ax: splitStart, az: northMinZ, bx: splitEnd, bz: eastNorthZ, inwardX: -0.38, inwardZ: 0.92 },
    { ax: splitEnd, az: eastNorthZ, bx: xMax, bz: eastNorthZ, inwardX: 0, inwardZ: 1 },
    // East border (Beaver County east edge)
    { ax: xMax, az: eastNorthZ, bx: xMax, bz: eastSouthZ, inwardX: -1, inwardZ: 0 },
    // South border (West flat -> diagonal cliff shoulder -> East Beaver south edge)
    { ax: xMin, az: southMaxZ, bx: splitStart, bz: southMaxZ, inwardX: 0, inwardZ: -1 },
    { ax: splitStart, az: southMaxZ, bx: splitEnd, bz: eastSouthZ, inwardX: -0.38, inwardZ: -0.92 },
    { ax: splitEnd, az: eastSouthZ, bx: xMax, bz: eastSouthZ, inwardX: 0, inwardZ: -1 },
  ];

  // Skip placing solid fence panels straight across tunnel portal mouths (portals seal them cleanly)
  const isInsidePortalOpening = (x: number, z: number): boolean => {
    if (Math.abs(x - 1272) < 23 && (Math.abs(z - 122) < 22 || Math.abs(z - 1122) < 22)) return true;
    if (Math.abs(x - 1640) < 28 && Math.abs(z - 166) < 22) return true;
    return false;
  };

  interface PanelPose { x: number; y: number; z: number; yaw: number; len: number; baseDepth: number; inwardX: number; inwardZ: number }
  const panels: PanelPose[] = [];
  const posts: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  const stripePoses: Array<{ x: number; y: number; z: number; yaw: number; len: number }> = [];

  const panelStep = 12.0;
  for (const seg of perimeterSegments) {
    const segLen = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az);
    const count = Math.max(1, Math.round(segLen / panelStep));
    const stepLen = segLen / count;
    const yaw = Math.atan2(-(seg.bz - seg.az), seg.bx - seg.ax);
    const dirX = (seg.bx - seg.ax) / segLen;
    const dirZ = (seg.bz - seg.az) / segLen;

    for (let i = 0; i < count; i++) {
      const mx = seg.ax + dirX * (i + 0.5) * stepLen;
      const mz = seg.az + dirZ * (i + 0.5) * stepLen;
      if (isInsidePortalOpening(mx, mz)) continue;

      const g = sampleDryGroundY(mx, mz);
      const wallBottom = g.isWater ? WATER_SURFACE_Y_M - 3.5 : g.y - 0.8;
      const wallTop = g.isWater ? 1.8 : g.y + 1.85;
      panels.push({
        x: mx,
        y: (wallBottom + wallTop) / 2,
        z: mz,
        yaw,
        len: stepLen + 0.2,
        baseDepth: Math.max(2.0, wallTop - wallBottom),
        inwardX: seg.inwardX,
        inwardZ: seg.inwardZ,
      });

      if (!g.isWater) {
        stripePoses.push({
          x: mx + seg.inwardX * 3.1,
          y: g.y + 0.14,
          z: mz + seg.inwardZ * 3.1,
          yaw,
          len: stepLen + 0.15,
        });
      }

      const px = seg.ax + dirX * i * stepLen;
      const pz = seg.az + dirZ * i * stepLen;
      if (!isInsidePortalOpening(px, pz)) {
        const pg = sampleDryGroundY(px, pz);
        posts.push({ x: px, y: pg.isWater ? 1.8 : pg.y + 1.85, z: pz, yaw });
      }
    }
  }

  const dummy = new THREE.Object3D();

  // Instanced Concrete Jersey Base Wall (hazard yellow/black chevrons)
  if (panels.length > 0) {
    const wallInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1.5),
      mats.hazardBarrier,
      panels.length
    );
    const fenceInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 3.6),
      mats.chainLinkFence,
      panels.length
    );
    const topRailInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.22, 0.22),
      mats.steelDark,
      panels.length
    );
    panels.forEach((p, idx) => {
      const topY = p.y + p.baseDepth / 2;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.len, p.baseDepth, 1);
      dummy.updateMatrix();
      wallInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, topY + 1.8, p.z);
      dummy.scale.set(p.len, 1, 1);
      dummy.updateMatrix();
      fenceInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, topY + 3.62, p.z);
      dummy.scale.set(p.len, 1, 1);
      dummy.updateMatrix();
      topRailInst.setMatrixAt(idx, dummy.matrix);
    });
    wallInst.instanceMatrix.needsUpdate = true;
    fenceInst.instanceMatrix.needsUpdate = true;
    topRailInst.instanceMatrix.needsUpdate = true;
    wallInst.computeBoundingSphere();
    fenceInst.computeBoundingSphere();
    topRailInst.computeBoundingSphere();
    wallInst.frustumCulled = false;
    fenceInst.frustumCulled = false;
    topRailInst.frustumCulled = false;
    visualGroup.add(wallInst, fenceInst, topRailInst);
  }

  // Instanced Vertical Steel Fence Posts + flashing warning beacons every 4th post
  if (posts.length > 0) {
    const postInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.28, 4.1, 0.28),
      mats.steelDark,
      posts.length
    );
    const armInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.2, 0.95, 0.2),
      mats.steelDark,
      posts.length
    );
    const beaconGeo = new THREE.SphereGeometry(0.36, 7, 5);
    posts.forEach((pt, idx) => {
      dummy.position.set(pt.x, pt.y + 1.9, pt.z);
      dummy.rotation.set(0, pt.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pt.x, pt.y + 4.1, pt.z);
      dummy.rotation.set(0.38, pt.yaw, 0);
      dummy.updateMatrix();
      armInst.setMatrixAt(idx, dummy.matrix);

      if (idx % 4 === 0) {
        const bMesh = new THREE.Mesh(beaconGeo, idx % 8 === 0 ? mats.gateRedGlow : mats.gateAmberGlow);
        bMesh.position.set(pt.x, pt.y + 4.55, pt.z);
        visualGroup.add(bMesh);
        beacons.push(bMesh);
      }
    });
    postInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    postInst.frustumCulled = false;
    armInst.frustumCulled = false;
    visualGroup.add(postInst, armInst);
  }

  // Instanced Red/White "BORDER / NO EXIT" Ground Shoulder Markings inside every dry wall
  if (stripePoses.length > 0) {
    const stripeGeo = new THREE.PlaneGeometry(1, 4.2);
    stripeGeo.rotateX(-Math.PI / 2);
    const stripeInst = new THREE.InstancedMesh(stripeGeo, mats.borderStripe, stripePoses.length);
    stripePoses.forEach((sp, idx) => {
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.set(sp.len, 1, 1);
      dummy.updateMatrix();
      stripeInst.setMatrixAt(idx, dummy.matrix);
    });
    stripeInst.instanceMatrix.needsUpdate = true;
    stripeInst.computeBoundingSphere();
    stripeInst.frustumCulled = false;
    visualGroup.add(stripeInst);
  }

  // === 2. INTERNAL TERRITORIAL GUIDE CURBS, OPEN GATEWAYS & OVERHEAD PORTALS ===
  // Define all overhead territorial gateways FIRST so curb runs automatically leave wide-open
  // barricade-free entrances in front of EVERY single gate and the Repair Bay pad!
  const gateSpecs: Array<{
    x: number; z: number; rotY: number; span: number; h: number;
    label: string; sub: string; hex: string; mat: THREE.MeshBasicMaterial;
  }> = [
    {
      x: 1244, z: 610, rotY: Math.PI / 2, span: 36, h: 11,
      label: 'INTERNATIONAL AIRPORT', sub: '◀ WEST RUNWAYS & TERMINALS',
      hex: '#38bdf8', mat: mats.gateCyanGlow,
    },
    {
      x: 1298, z: 610, rotY: -Math.PI / 2, span: 21.6, h: 11,
      label: 'BEAVER AIRFIELD', sub: 'EAST VALLEYS & BRIDGES ▶',
      hex: '#f59e0b', mat: mats.gateAmberGlow,
    },
    {
      x: 1244, z: 990, rotY: Math.PI / 2, span: 34, h: 10.5,
      label: 'SOUTH STUNT PLAZA', sub: 'LOOPS • ARCHES • RAMPS',
      hex: '#22c55e', mat: mats.gateGreenGlow,
    },
    {
      x: 1244, z: 215, rotY: Math.PI / 2, span: 34, h: 10.5,
      label: 'NORTH STUNT PLAZA', sub: 'LOOPS • ARCHES • RAMPS',
      hex: '#22c55e', mat: mats.gateGreenGlow,
    },
    {
      x: 1298, z: 400, rotY: -Math.PI / 2, span: 19.6, h: 10.5,
      label: 'BEAVER NORTH BRIDGE', sub: 'OVERWATER CROSSING ▶',
      hex: '#f59e0b', mat: mats.gateAmberGlow,
    },
    {
      x: 1298, z: 895, rotY: -Math.PI / 2, span: 19.6, h: 10.5,
      label: 'BEAVER SOUTH ENTRY', sub: 'OPEN ROUTE ▶',
      hex: '#f59e0b', mat: mats.gateAmberGlow,
    },
    {
      x: 1230, z: 847, rotY: Math.PI / 2, span: 22, h: 8.5,
      label: 'REPAIR BAY', sub: 'HEAL & RELOAD',
      hex: '#22c55e', mat: mats.gateGreenGlow,
    },
  ];

  // Verified landmark bridges linking Connector Boulevard cleanly onto flat dry Beaver County terrain
  // (North Bridge at z=400 -> X=1492 lands on 100% flat wall-free tarmac with 60m+ clear exit!)
  const landmarkBridges: Array<[number, number, number, number, number]> = [
    // 1. Inter-Airport North Scenic Overwater Arch Bridge (Connector -> Beaver north dry apron)
    [1298, 400, 1492, 400, 16],
    // 2. Inter-Airport Mid Grand Steel-Arch Bridge (Connector -> Beaver main entry)
    [1298, 610, 1438, 610, 18],
    // 3. Inter-Airport South Bay Arch Bridge (Connector -> Beaver south tarmac)
    [1298, 895, 1438, 895, 16],
  ];

  // Carve any raw curb run around every gate opening on the same side + Repair Bay pad + bridge mouths
  const rawCurbRuns: Array<{ x: number; z1: number; z2: number }> = [
    // West flank of Connector Boulevard (open gaps at North Plaza, Mid Gate, Repair Bay, South Plaza)
    { x: 1246, z1: 300, z2: 530 },
    { x: 1246, z1: 690, z2: 895 },
    // East flank of Connector Boulevard (seals north open ocean drop-off; wide open at all 3 bridges!)
    { x: 1298, z1: 150, z2: 378 },
    { x: 1298, z1: 422, z2: 530 },
    { x: 1298, z1: 700, z2: 820 },
    { x: 1298, z1: 970, z2: 1095 },
  ];
  const carveRange = (
    segs: Array<{ x: number; z1: number; z2: number }>,
    sideWest: boolean,
    cutMinZ: number,
    cutMaxZ: number
  ): Array<{ x: number; z1: number; z2: number }> => {
    const out: Array<{ x: number; z1: number; z2: number }> = [];
    for (const s of segs) {
      if ((s.x < 1272) !== sideWest || s.z2 <= cutMinZ || s.z1 >= cutMaxZ) {
        out.push(s);
        continue;
      }
      if (s.z1 < cutMinZ) out.push({ x: s.x, z1: s.z1, z2: cutMinZ });
      if (s.z2 > cutMaxZ) out.push({ x: s.x, z1: cutMaxZ, z2: s.z2 });
    }
    return out;
  };
  let curbRuns = rawCurbRuns;
  for (const gs of gateSpecs) {
    const pad = 7.0; // extra clearance past outer pylons so zero barricade ever crowds a gate
    curbRuns = carveRange(curbRuns, gs.x < 1272, gs.z - gs.span / 2 - pad, gs.z + gs.span / 2 + pad);
  }
  for (const [, z1, , , bw] of landmarkBridges) {
    curbRuns = carveRange(curbRuns, false, z1 - bw * 0.5 - 6.5, z1 + bw * 0.5 + 6.5);
  }
  // Ensure the full green Repair Bay pad (x: 1210..1252, z: 834..860) plus entry margins stay 100% clear
  curbRuns = carveRange(curbRuns, true, 826, 868);
  // Keep segments long enough to look intentional (skip tiny leftover stubs < 10m)
  curbRuns = curbRuns.filter((r) => r.z2 - r.z1 >= 10);

  const curbBlockGeo = new THREE.BoxGeometry(1.15, 0.9, 6.2);
  const curbReflectorGeo = new THREE.BoxGeometry(0.45, 0.24, 0.75);
  const curbBlocks: Array<{ x: number; y: number; z: number; rotY: number; isWest: boolean }> = [];
  for (const run of curbRuns) {
    const isWest = run.x < 1272;
    for (let z = run.z1 + 3.1; z <= run.z2 - 3.1; z += 6.9) {
      const g = sampleDryGroundY(run.x, z);
      curbBlocks.push({ x: run.x, y: (g.isWater ? 0 : g.y) + 0.45, z, rotY: 0, isWest });
    }
  }
  if (curbBlocks.length > 0) {
    const curbInst = new THREE.InstancedMesh(curbBlockGeo, mats.hazardBarrier, curbBlocks.length);
    curbBlocks.forEach((cb, i) => {
      dummy.position.set(cb.x, cb.y, cb.z);
      dummy.rotation.set(0, cb.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      curbInst.setMatrixAt(i, dummy.matrix);

      // Subtle glowing reflector marker on top edge (cyan = INTL west, amber = BEAVER east)
      const cap = new THREE.Mesh(curbReflectorGeo, cb.isWest ? mats.gateCyanGlow : mats.gateAmberGlow);
      cap.position.set(cb.x + (cb.isWest ? 0.25 : -0.25), cb.y + 0.56, cb.z);
      visualGroup.add(cap);
    });
    curbInst.instanceMatrix.needsUpdate = true;
    curbInst.computeBoundingSphere();
    curbInst.frustumCulled = false;
    visualGroup.add(curbInst);
    // Solid box colliders matching each carved curb run (AirportTerrainCollider bakes regular Mesh, not InstancedMesh)
    for (const run of curbRuns) {
      const len = Math.max(2, run.z2 - run.z1);
      const midZ = (run.z1 + run.z2) / 2;
      const g = sampleDryGroundY(run.x, midZ);
      const colBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.95, len),
        mats.hazardBarrier
      );
      colBox.position.set(run.x, (g.isWater ? 0 : g.y) + 0.85, midZ);
      colBox.visible = false;
      colliderGroup.add(colBox);
    }
  }

  // Grand Territorial Overhead Arch Gateways marking EVERY real path between airports & plazas!
  for (const gs of gateSpecs) {
    const g = sampleDryGroundY(gs.x, gs.z);
    const arch = buildTerritoryGateArch(gs.label, gs.sub, gs.hex, gs.mat, mats, gs.span, gs.h);
    arch.position.set(gs.x, g.isWater ? 0 : g.y, gs.z);
    arch.rotation.y = gs.rotY;
    visualGroup.add(arch);
  }

  // Painted Territorial Field Boxes (South Plaza, North Plaza, Repair Bay) & Road Guide Arrows
  const paintBorderBox = (cx: number, cz: number, w: number, h: number, mat: THREE.MeshBasicMaterial, yOff = 0.14) => {
    const t = 1.1;
    const parts: Array<[number, number, number, number]> = [
      [cx, cz - h / 2, w, t],
      [cx, cz + h / 2, w, t],
      [cx - w / 2, cz, t, h],
      [cx + w / 2, cz, t, h],
    ];
    for (const [px, pz, pw, ph] of parts) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(px, yOff, pz);
      visualGroup.add(m);
    }
  };
  paintBorderBox(1106, 1006, 276, 198, mats.gateAmberGlow, 0.14);
  paintBorderBox(1106, 211, 276, 162, mats.gateCyanGlow, 0.14);
  paintBorderBox(1231, 847, 42, 26, mats.gateGreenGlow, 0.16);

  const stencils: Array<{ x: number; z: number; w: number; h: number; rotY: number; text: string; color: string; arrow?: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' }> = [
    { x: 1261, z: 792, w: 16, h: 9, rotY: 0, text: 'INTL', color: '#38bdf8', arrow: 'LEFT' },
    { x: 1283, z: 792, w: 16, h: 9, rotY: 0, text: 'BEAVER', color: '#f59e0b', arrow: 'RIGHT' },
    { x: 1261, z: 710, w: 16, h: 9, rotY: 0, text: 'INTL', color: '#38bdf8', arrow: 'LEFT' },
    { x: 1283, z: 710, w: 16, h: 9, rotY: 0, text: 'BEAVER', color: '#f59e0b', arrow: 'RIGHT' },
    { x: 1261, z: 460, w: 16, h: 9, rotY: 0, text: 'INTL', color: '#38bdf8', arrow: 'LEFT' },
    { x: 1283, z: 460, w: 16, h: 9, rotY: 0, text: 'BEAVER', color: '#f59e0b', arrow: 'RIGHT' },
    { x: 1272, z: 610, w: 22, h: 11, rotY: 0, text: 'CROSSING', color: '#f8fafc', arrow: 'UP' },
    { x: 1106, z: 990, w: 30, h: 14, rotY: 0, text: 'STUNT ZONE', color: '#f59e0b' },
    { x: 1106, z: 225, w: 30, h: 14, rotY: 0, text: 'STUNT ZONE', color: '#38bdf8' },
  ];
  for (const st of stencils) {
    const g = sampleDryGroundY(st.x, st.z);
    const mat = makeGroundStencilMaterial(st.text, st.color, st.arrow);
    mat.polygonOffsetFactor = -8;
    mat.polygonOffsetUnits = -8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(st.w, st.h), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = st.rotY;
    m.position.set(st.x, (g.isWater ? 0 : g.y) + 0.24, st.z);
    visualGroup.add(m);
  }

  // === 3. SOLID DRIVABLE STEEL-ARCH BRIDGES SPANNING ABOVE WATER BODIES ===
  let bridgeCount = 0;
  const placedBridges: Array<{ x1: number; z1: number; x2: number; z2: number }> = [];

  const addBridge = (x1: number, z1: number, x2: number, z2: number, width = 16) => {
    const g1 = sampleDryGroundY(x1, z1);
    const g2 = sampleDryGroundY(x2, z2);
    const y1 = g1.isWater ? 0.5 : g1.y;
    const y2 = g2.isWater ? 0.5 : g2.y;
    const built = buildSteelArchBridge(x1, z1, y1, x2, z2, y2, width, mats, beacons);
    visualGroup.add(built.visual);
    colliderGroup.add(built.collider);
    placedBridges.push({ x1, z1, x2, z2 });
    bridgeCount++;
  };

  // Place verified landmark steel-arch bridges FIRST so auto-scanner never overlaps their approaches
  for (const [x1, z1, x2, z2, w] of landmarkBridges) {
    addBridge(x1, z1, x2, z2, w);
  }

  // Auto-scan the interior map for real water channels/gaps and bridge them cleanly onto FLAT dry banks!
  if (baseCollider) {
    const candidates: Array<{ x1: number; z1: number; x2: number; z2: number; span: number; midX: number; midZ: number }> = [];

    // Horizontal (East-West) scans for N-S rivers/gaps (strictly skip cliffs & connector seam!)
    for (let z = 240; z <= 980; z += 55) {
      let inWater = false;
      let prevDryX = 0;
      let hasPrevDry = false;
      for (let x = 1420; x <= 1980; x += 18) {
        const yr = getPlayableYRangeAtX(x * 10);
        if (z * 10 < yr.minY + 180 || z * 10 > yr.maxY - 180) {
          inWater = false;
          hasPrevDry = false;
          continue;
        }
        const g = sampleDryGroundY(x, z);
        const isFlatDry = !g.isWater && g.ny >= 0.85 && g.y >= -0.5 && g.y <= 4.5;
        if (isFlatDry) {
          if (inWater && hasPrevDry) {
            const span = x - prevDryX;
            if (span >= 28 && span <= 220) {
              candidates.push({
                x1: prevDryX - 5,
                z1: z,
                x2: x + 5,
                z2: z,
                span,
                midX: (prevDryX + x) / 2,
                midZ: z,
              });
            }
          }
          inWater = false;
          prevDryX = x;
          hasPrevDry = true;
        } else if (g.isWater && hasPrevDry && !inWater) {
          inWater = true;
        }
      }
    }

    // Sort longest first & pick non-overlapping crossings spaced at least 110m apart
    candidates.sort((a, b) => b.span - a.span);
    for (const cand of candidates) {
      if (bridgeCount >= 6) break;
      const tooClose = placedBridges.some(
        (pb) => Math.hypot((pb.x1 + pb.x2) / 2 - cand.midX, (pb.z1 + pb.z2) / 2 - cand.midZ) < 105
      );
      if (tooClose) continue;
      // Confirm center is genuinely open water and BOTH landing pads + 28m exit corridors are flat & wall-free
      const midG = sampleDryGroundY(cand.midX, cand.midZ);
      if (!midG.isWater) continue;
      const g1 = sampleDryGroundY(cand.x1, cand.z1);
      const g2 = sampleDryGroundY(cand.x2, cand.z2);
      if (g1.isWater || g2.isWater || g1.ny < 0.85 || g2.ny < 0.85) continue;
      let pathBlocked = false;
      for (const tx of [cand.x1 - 28, cand.x1 - 14, cand.x1, cand.x2, cand.x2 + 14, cand.x2 + 28]) {
        const tg = sampleDryGroundY(tx, cand.z1);
        if (tg.isWater || tg.ny < 0.82 || tg.y < -0.5 || tg.y > 4.5) {
          pathBlocked = true;
          break;
        }
        const tw = baseCollider.resolveWallCircle(tx, cand.z1, tg.y + 1.0, 5.5);
        if (tw.hit) {
          pathBlocked = true;
          break;
        }
      }
      if (pathBlocked) continue;
      addBridge(cand.x1, cand.z1, cand.x2, cand.z2, 16.0);
    }
  }

  return { visualGroup, colliderGroup, beacons, bridgeCount };
}
