import * as THREE from 'three';

export interface GameMaterialLibrary {
  dispose: () => void;
  // Ground & airport surfaces
  groundGrass: THREE.MeshStandardMaterial;
  asphaltWet: THREE.MeshStandardMaterial;
  asphaltRunwayH: THREE.MeshStandardMaterial;
  asphaltRunwayV: THREE.MeshStandardMaterial;
  taxiway: THREE.MeshStandardMaterial;
  apronConcrete: THREE.MeshStandardMaterial;
  driftPad: THREE.MeshStandardMaterial;
  repairBay: THREE.MeshStandardMaterial;
  // Architecture
  terminalGlass: THREE.MeshStandardMaterial;
  terminalConcrete: THREE.MeshStandardMaterial;
  hangarMetal: THREE.MeshStandardMaterial;
  towerConcrete: THREE.MeshStandardMaterial;
  towerGlass: THREE.MeshStandardMaterial;
  parkingConcrete: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  rampAsphalt: THREE.MeshStandardMaterial;
  rampStripe: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  destroyedRubble: THREE.MeshStandardMaterial;
  // Hero vehicles & creatures
  r32Paint: THREE.MeshPhysicalMaterial;
  r32Glass: THREE.MeshPhysicalMaterial;
  r32Trim: THREE.MeshStandardMaterial;
  r32Rim: THREE.MeshStandardMaterial;
  r32Tire: THREE.MeshStandardMaterial;
  r32Headlight: THREE.MeshBasicMaterial;
  r32Taillight: THREE.MeshBasicMaterial;
  weaponGunmetal: THREE.MeshStandardMaterial;
  weaponBrass: THREE.MeshStandardMaterial;
  weaponAccentRed: THREE.MeshStandardMaterial;
  godzillaSkin: THREE.MeshStandardMaterial;
  godzillaUnderbelly: THREE.MeshStandardMaterial;
  godzillaDorsal: THREE.MeshStandardMaterial;
  godzillaEye: THREE.MeshBasicMaterial;
  // Aircraft & Props
  jetWhite: THREE.MeshPhysicalMaterial;
  jetAccent: THREE.MeshStandardMaterial;
  cargoGray: THREE.MeshStandardMaterial;
  aircraftGlass: THREE.MeshStandardMaterial;
  propYellow: THREE.MeshStandardMaterial;
  propBlue: THREE.MeshStandardMaterial;
  propOrange: THREE.MeshStandardMaterial;
  // VFX & Decals
  contactShadow: THREE.MeshBasicMaterial;
  oilMaterial: THREE.MeshPhysicalMaterial;
  skidMaterial: THREE.MeshBasicMaterial;
  glowSpriteTex: THREE.CanvasTexture;
  // Perimeter Mountains, Water & Detail Structures
  mountainRock: THREE.MeshStandardMaterial;
  mountainRockTex: THREE.CanvasTexture;
  mountainRockBump: THREE.CanvasTexture;
  stormWater: THREE.MeshStandardMaterial;
  stormWaterTex: THREE.CanvasTexture;
  coastalGround: THREE.MeshStandardMaterial;
  hazardBarrier: THREE.MeshStandardMaterial;
  tunnelConcrete: THREE.MeshStandardMaterial;
  floodlightGlow: THREE.MeshBasicMaterial;
  // Visible Territorial Boundaries, Fences & Bridges
  chainLinkFence: THREE.MeshStandardMaterial;
  borderStripe: THREE.MeshBasicMaterial;
  bridgeDeck: THREE.MeshStandardMaterial;
  bridgeSteel: THREE.MeshStandardMaterial;
  gateCyanGlow: THREE.MeshBasicMaterial;
  gateAmberGlow: THREE.MeshBasicMaterial;
  gateRedGlow: THREE.MeshBasicMaterial;
  gateGreenGlow: THREE.MeshBasicMaterial;
  drainGrate: THREE.MeshStandardMaterial;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltTextures(maxAniso: number) {
  const S = 1024;
  const [cColor, ctx] = makeCanvas(S, S);
  const [cRough, rctx] = makeCanvas(S, S);
  const [cBump, bctx] = makeCanvas(S, S);

  // Rain-darkened midnight asphalt base
  ctx.fillStyle = '#141921';
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#5e5e5e'; // damp aggregate base roughness (~0.37)
  rctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // Broad weathered asphalt tonal variation & repaired darker/lighter patches
  for (let i = 0; i < 22; i++) {
    const px = Math.random() * S;
    const py = Math.random() * S;
    const pw = 64 + Math.random() * 190;
    const ph = 42 + Math.random() * 140;
    const darker = Math.random() < 0.55;
    ctx.fillStyle = darker ? 'rgba(9,12,17,0.34)' : 'rgba(34,41,52,0.28)';
    ctx.fillRect(px, py, pw, ph);
    rctx.fillStyle = darker ? 'rgba(58,58,58,0.45)' : 'rgba(112,112,112,0.35)';
    rctx.fillRect(px, py, pw, ph);
    // Tarred repair patch border
    if (i < 8) {
      ctx.strokeStyle = 'rgba(5,7,10,0.68)';
      ctx.lineWidth = 3;
      ctx.strokeRect(px, py, pw, ph);
      rctx.strokeStyle = 'rgba(22,22,22,0.8)';
      rctx.lineWidth = 3;
      rctx.strokeRect(px, py, pw, ph);
    }
  }

  // Fine mineral stone aggregate & bump micro-grain
  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const v = 16 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
    const bv = 92 + Math.floor(Math.random() * 76);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Faint longitudinal rubber tyre-wear tracks
  for (let lane = 0; lane < 3; lane++) {
    const lx = 140 + lane * 320;
    const g = ctx.createLinearGradient(lx - 42, 0, lx + 42, 0);
    g.addColorStop(0, 'rgba(4,6,9,0)');
    g.addColorStop(0.5, 'rgba(4,6,9,0.28)');
    g.addColorStop(1, 'rgba(4,6,9,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 42, 0, 84, S);
    const rg = rctx.createLinearGradient(lx - 42, 0, lx + 42, 0);
    rg.addColorStop(0, 'rgba(28,28,28,0)');
    rg.addColorStop(0.5, 'rgba(28,28,28,0.45)');
    rg.addColorStop(1, 'rgba(28,28,28,0)');
    rctx.fillStyle = rg;
    rctx.fillRect(lx - 42, 0, 84, S);
  }

  // Organic irregular puddles (ultra-low roughness mirror film + flat calm bump!)
  for (let i = 0; i < 26; i++) {
    const cx = Math.random() * S;
    const cy = Math.random() * S;
    const rx = 44 + Math.random() * 115;
    const ry = 34 + Math.random() * 92;
    const rot = Math.random() * Math.PI;
    const grad = rctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(8,8,8,0.96)');
    grad.addColorStop(0.55, 'rgba(24,24,24,0.82)');
    grad.addColorStop(0.84, 'rgba(65,65,65,0.4)');
    grad.addColorStop(1, 'rgba(94,94,94,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    rctx.fill();

    // Flatten bump inside puddle water film
    const bg = bctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(rx, ry));
    bg.addColorStop(0, 'rgba(128,128,128,0.95)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bctx.fillStyle = bg;
    bctx.beginPath();
    bctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    bctx.fill();

    // Darken wet standing-water asphalt albedo
    const aGrad = ctx.createRadialGradient(cx, cy, 6, cx, cy, Math.max(rx, ry));
    aGrad.addColorStop(0, 'rgba(5,8,14,0.52)');
    aGrad.addColorStop(1, 'rgba(5,8,14,0)');
    ctx.fillStyle = aGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hairline structural cracks & sealed tar seams
  for (let i = 0; i < 16; i++) {
    let cx = Math.random() * S;
    let cy = Math.random() * S;
    ctx.strokeStyle = i < 6 ? 'rgba(4,6,10,0.82)' : 'rgba(6,8,12,0.58)';
    ctx.lineWidth = i < 6 ? 2.4 : 1.1;
    bctx.strokeStyle = 'rgba(28,28,28,0.8)';
    bctx.lineWidth = ctx.lineWidth + 1;
    rctx.strokeStyle = 'rgba(18,18,18,0.75)';
    rctx.lineWidth = ctx.lineWidth + 2;
    ctx.beginPath();
    bctx.beginPath();
    rctx.beginPath();
    ctx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    rctx.moveTo(cx, cy);
    for (let s = 0; s < 8; s++) {
      cx += (Math.random() - 0.5) * 68;
      cy += (Math.random() - 0.5) * 68;
      ctx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
      rctx.lineTo(cx, cy);
    }
    ctx.stroke();
    bctx.stroke();
    rctx.stroke();
  }

  const map = configureTex(cColor, maxAniso, true, 14, 14);
  const roughMap = configureTex(cRough, maxAniso, false, 14, 14);
  const bumpMap = configureTex(cBump, maxAniso, false, 14, 14);
  return { map, roughMap, bumpMap };
}

function createRunwayTexture(maxAniso: number, vertical: boolean) {
  const w = vertical ? 512 : 1024;
  const h = vertical ? 1024 : 512;
  const [c, ctx] = makeCanvas(w, h);
  const [rc, rctx] = makeCanvas(w, h);

  // Soaked dark airport runway tarmac
  ctx.fillStyle = '#121821';
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#5c5c5c';
  rctx.fillRect(0, 0, w, h);

  // Expansion concrete/asphalt lane joints
  ctx.strokeStyle = 'rgba(6,9,14,0.48)';
  ctx.lineWidth = 2;
  if (!vertical) {
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  } else {
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  // Fine wet aggregate grain
  for (let i = 0; i < 11000; i++) {
    const v = 16 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  // Puddle gloss pockets along runway edges & touchdown dips
  for (let i = 0; i < 20; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h;
    const rx = 38 + Math.random() * 88;
    const ry = 26 + Math.random() * 68;
    const g = rctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(10,10,10,0.95)');
    g.addColorStop(0.65, 'rgba(30,30,30,0.7)');
    g.addColorStop(1, 'rgba(92,92,92,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    rctx.fill();
  }

  // Heavy rubber jet-touchdown skid marks
  if (!vertical) {
    for (let k = -3; k <= 3; k++) {
      ctx.fillStyle = `rgba(0,0,0,${0.18 + (k % 2 === 0 ? 0.14 : 0.06)})`;
      ctx.fillRect(96, h / 2 + k * 24 - 7, w - 192, 13);
    }
  } else {
    for (let k = -3; k <= 3; k++) {
      ctx.fillStyle = `rgba(0,0,0,${0.18 + (k % 2 === 0 ? 0.14 : 0.06)})`;
      ctx.fillRect(w / 2 + k * 24 - 7, 96, 13, h - 192);
    }
  }

  // Slightly worn, rain-wet painted runway markings (high contrast even in storm!)
  ctx.fillStyle = 'rgba(220,230,242,0.88)';
  if (!vertical) {
    ctx.fillRect(0, 18, w, 10);
    ctx.fillRect(0, h - 28, w, 10);
    for (let x = 140; x < w - 140; x += 68) {
      ctx.fillRect(x, h / 2 - 6, 38, 12);
    }
    // Threshold piano keys
    for (let y = 48; y < h - 48; y += 38) {
      ctx.fillRect(20, y, 56, 20);
      ctx.fillRect(w - 76, y, 56, 20);
    }
    // Aiming point blocks
    ctx.fillRect(230, h * 0.24, 92, 34);
    ctx.fillRect(230, h * 0.76 - 34, 92, 34);
    ctx.fillRect(w - 322, h * 0.24, 92, 34);
    ctx.fillRect(w - 322, h * 0.76 - 34, 92, 34);
    // Yellow stop/taxi hold bars at edges
    ctx.fillStyle = 'rgba(245,185,48,0.84)';
    ctx.fillRect(156, 32, 6, 56);
    ctx.fillRect(w - 162, h - 88, 6, 56);
    // Numerals
    ctx.fillStyle = 'rgba(232,240,250,0.92)';
    ctx.font = 'bold 64px Barlow Condensed, sans-serif';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(114, h / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillText('09L', 0, 18);
    ctx.restore();
    ctx.save();
    ctx.translate(w - 114, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('27R', 0, 18);
    ctx.restore();
  } else {
    ctx.fillRect(18, 0, 10, h);
    ctx.fillRect(w - 28, 0, 10, h);
    for (let y = 140; y < h - 140; y += 68) {
      ctx.fillRect(w / 2 - 6, y, 12, 38);
    }
    for (let x = 48; x < w - 48; x += 38) {
      ctx.fillRect(x, 20, 20, 56);
      ctx.fillRect(x, h - 76, 20, 56);
    }
    ctx.fillRect(w * 0.24, 230, 34, 92);
    ctx.fillRect(w * 0.76 - 34, 230, 34, 92);
    ctx.fillRect(w * 0.24, h - 322, 34, 92);
    ctx.fillRect(w * 0.76 - 34, h - 322, 34, 92);
    ctx.fillStyle = 'rgba(245,185,48,0.84)';
    ctx.fillRect(32, 156, 56, 6);
    ctx.fillRect(w - 88, h - 162, 56, 6);
    ctx.fillStyle = 'rgba(232,240,250,0.92)';
    ctx.font = 'bold 64px Barlow Condensed, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('18R', w / 2, 134);
    ctx.fillText('36L', w / 2, h - 98);
  }

  // Painted markings are slightly glossier when wet
  const tex = configureTex(c, maxAniso, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  const roughMap = configureTex(rc, maxAniso, false, 1, 1);
  roughMap.wrapS = THREE.ClampToEdgeWrapping;
  roughMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map: tex, roughMap };
}

function createTaxiwayAndApronTextures(maxAniso: number) {
  // Yellow-marked wet taxiway
  const S = 512;
  const [cT, tctx] = makeCanvas(S, S);
  const [cA, actx] = makeCanvas(S, S);
  const [cAR, arctx] = makeCanvas(S, S);

  tctx.fillStyle = '#171d26';
  tctx.fillRect(0, 0, S, S);
  actx.fillStyle = '#242b36';
  actx.fillRect(0, 0, S, S);
  arctx.fillStyle = '#686868';
  arctx.fillRect(0, 0, S, S);

  // Concrete slab expansion joints on apron
  actx.strokeStyle = 'rgba(9,13,19,0.68)';
  actx.lineWidth = 3;
  arctx.strokeStyle = 'rgba(24,24,24,0.85)';
  arctx.lineWidth = 4;
  for (let i = 0; i <= S; i += 128) {
    actx.beginPath();
    actx.moveTo(i, 0);
    actx.lineTo(i, S);
    actx.moveTo(0, i);
    actx.lineTo(S, i);
    actx.stroke();
    arctx.beginPath();
    arctx.moveTo(i, 0);
    arctx.lineTo(i, S);
    arctx.moveTo(0, i);
    arctx.lineTo(S, i);
    arctx.stroke();
  }

  // Fine mineral grain & weathering stains
  for (let i = 0; i < 8500; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const v = 18 + Math.floor(Math.random() * 24);
    tctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    tctx.fillRect(x, y, 2, 2);
    const av = 30 + Math.floor(Math.random() * 26);
    actx.fillStyle = `rgb(${av},${av + 4},${av + 8})`;
    actx.fillRect(x, y, 2, 2);
  }

  // Subtle oil & water stains on concrete apron
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = 20 + Math.random() * 58;
    const g = actx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, i < 6 ? 'rgba(6,8,12,0.48)' : 'rgba(12,18,26,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();

    const rg = arctx.createRadialGradient(x, y, 4, x, y, r);
    rg.addColorStop(0, 'rgba(14,14,14,0.9)');
    rg.addColorStop(1, 'rgba(104,104,104,0)');
    arctx.fillStyle = rg;
    arctx.beginPath();
    arctx.arc(x, y, r, 0, Math.PI * 2);
    arctx.fill();
  }

  // Taxiway yellow centerline + double edge stripe + direction chevron
  tctx.fillStyle = 'rgba(245,180,32,0.82)';
  tctx.fillRect(0, 12, S, 8);
  tctx.fillRect(0, S - 20, S, 8);
  for (let x = 20; x < S; x += 64) {
    tctx.fillRect(x, S / 2 - 4, 34, 8);
  }

  // Apron hazard & bay guidance stripes
  actx.strokeStyle = 'rgba(245,180,32,0.52)';
  actx.lineWidth = 5;
  actx.strokeRect(24, 24, S - 48, S - 48);
  actx.fillStyle = 'rgba(220,230,242,0.36)';
  actx.fillRect(S / 2 - 22, S / 2 - 4, 44, 8);
  actx.fillRect(S / 2 - 4, S / 2 - 22, 8, 44);

  return {
    taxiwayMap: configureTex(cT, maxAniso, true, 6, 2),
    apronMap: configureTex(cA, maxAniso, true, 6, 6),
    apronRough: configureTex(cAR, maxAniso, false, 6, 6),
  };
}

function createDrainGrateTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 128, 256);
  // Concrete drainage border
  ctx.strokeStyle = '#364152';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 246);
  // Wet steel grate bars
  ctx.fillStyle = '#475569';
  for (let y = 18; y < 240; y += 20) {
    ctx.fillRect(14, y, 100, 9);
  }
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(58, 12, 12, 232);
  return configureTex(c, maxAniso, true, 1, 1);
}

function createTerminalGlassTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 256);
  // Dark structural steel mullions
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 256);

  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const rh = 256 / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = Math.random() > 0.22;
      const x = col * cw + 3;
      const y = r * rh + 5;
      if (lit) {
        const g = ctx.createLinearGradient(x, y, x, y + rh - 10);
        if (Math.random() > 0.35) {
          g.addColorStop(0, '#fde68a');
          g.addColorStop(1, '#d97706');
        } else {
          g.addColorStop(0, '#bae6fd');
          g.addColorStop(1, '#0284c7');
        }
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = '#1e293b';
      }
      ctx.fillRect(x, y, cw - 6, rh - 10);
    }
  }

  // Horizontal concrete slab dividers
  ctx.fillStyle = '#334155';
  for (let r = 1; r < rows; r++) {
    ctx.fillRect(0, r * rh - 3, 512, 6);
  }

  return configureTex(c, maxAniso, true, 3, 1);
}

function createCorrugatedMetalTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, 0, 4, 256);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 4, 0, 4, 256);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 120, 256, 8);
  return configureTex(c, maxAniso, true, 4, 1);
}

function createGodzillaSkinTextures(maxAniso: number) {
  const [cColor, ctx] = makeCanvas(256, 256);
  const [cBump, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#1f2630';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, 256, 256);

  // Armored crocodilian osteoderm scales
  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 18; col++) {
      const offset = (row % 2) * 7;
      const x = col * 15 + offset;
      const y = row * 13;
      const shade = 24 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 12})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 6.2, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,10,16,0.75)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const bVal = 140 + Math.floor(Math.random() * 90);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.beginPath();
      bctx.ellipse(x, y, 5.2, 4.2, 0, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  return {
    map: configureTex(cColor, maxAniso, true, 3, 3),
    bumpMap: configureTex(cBump, maxAniso, false, 3, 3),
  };
}

function createParkingConcreteTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#252c36';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3500; i++) {
    const v = 32 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  ctx.strokeStyle = 'rgba(226,232,240,0.45)';
  ctx.lineWidth = 4;
  for (let x = 64; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 140);
    ctx.moveTo(x, 372);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  return configureTex(c, maxAniso, true, 2, 2);
}

function createContactShadowTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowSpriteTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(186,230,253,0.85)');
  g.addColorStop(0.65, 'rgba(14,165,233,0.32)');
  g.addColorStop(1, 'rgba(14,165,233,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRampStripeTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#242b35';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f59e0b';
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(40, y + 48);
    ctx.lineTo(128, y + 10);
    ctx.lineTo(216, y + 48);
    ctx.lineTo(192, y + 48);
    ctx.lineTo(128, y + 22);
    ctx.lineTo(64, y + 48);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(244, 0, 12, 256);
  return configureTex(c, maxAniso, true, 1, 2);
}

function createMountainRockTextures(maxAniso: number) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cBump, bctx] = makeCanvas(512, 512);

  // Deep storm-soaked coastal granite / basalt base (no corduroy stripes!)
  ctx.fillStyle = '#2d3540';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Large irregular overlapping rock slabs and shadow facets
  for (let i = 0; i < 220; i++) {
    const cx = Math.random() * 512;
    const cy = Math.random() * 512;
    const rw = 26 + Math.random() * 94;
    const rh = 18 + Math.random() * 72;
    const tone = 30 + Math.floor(Math.random() * 44);
    const warm = Math.random() < 0.2;
    const moss = Math.random() < 0.16;
    if (moss) {
      ctx.fillStyle = `rgba(${34 + Math.floor(Math.random() * 14)},${52 + Math.floor(Math.random() * 18)},${40 + Math.floor(Math.random() * 12)},0.34)`;
    } else if (warm) {
      ctx.fillStyle = `rgba(${tone + 14},${tone + 9},${tone},0.28)`;
    } else {
      ctx.fillStyle = `rgba(${tone},${tone + 5},${tone + 12},0.36)`;
    }
    ctx.beginPath();
    ctx.moveTo(cx - rw * 0.5, cy);
    ctx.lineTo(cx - rw * 0.22, cy - rh * 0.5);
    ctx.lineTo(cx + rw * 0.35, cy - rh * 0.38);
    ctx.lineTo(cx + rw * 0.52, cy + rh * 0.12);
    ctx.lineTo(cx + rw * 0.16, cy + rh * 0.52);
    ctx.lineTo(cx - rw * 0.36, cy + rh * 0.42);
    ctx.closePath();
    ctx.fill();

    const bv = 55 + Math.floor(Math.random() * 145);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.32)`;
    bctx.fill();
  }

  // Fine mineral grain so close-up cliff faces look detailed and rough
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 52);
    ctx.fillStyle = `rgba(${v},${v + 4},${v + 8},0.25)`;
    ctx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }

  // Crisp jagged geological fissures
  ctx.strokeStyle = 'rgba(10,14,20,0.58)';
  bctx.strokeStyle = 'rgba(14,14,14,0.72)';
  for (let i = 0; i < 34; i++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    const dir = (Math.random() - 0.5) * 2.2;
    ctx.lineWidth = 1.0 + Math.random() * 2.0;
    bctx.lineWidth = ctx.lineWidth + 1.0;
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += dir * (12 + Math.random() * 18) + (Math.random() - 0.5) * 26;
      cy += 16 + Math.random() * 26;
      ctx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
    }
    ctx.stroke();
    bctx.stroke();
  }

  // Repeat (1, 1): mountain ring UVs already tile in real world meters!
  return {
    map: configureTex(cColor, maxAniso, true, 1, 1),
    bumpMap: configureTex(cBump, maxAniso, false, 1, 1),
  };
}

function createStormWaterTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#0c1f2e';
  ctx.fillRect(0, 0, 512, 512);

  // Layered directional wind ripples & specular crests
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 28 + Math.random() * 96;
    const h = 3 + Math.random() * 9;
    const bright = Math.random() < 0.35;
    ctx.fillStyle = bright
      ? `rgba(110,165,205,${0.08 + Math.random() * 0.14})`
      : `rgba(5,16,26,${0.2 + Math.random() * 0.25})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, 0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle whitecap foam flecks
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = `rgba(186,225,248,${0.08 + Math.random() * 0.16})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 18, 2);
  }

  return configureTex(c, maxAniso, true, 28, 28);
}

function createCoastalGroundTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#152028';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 16 + Math.floor(Math.random() * 24);
    const moss = Math.random() < 0.25;
    ctx.fillStyle = moss ? `rgb(${v},${v + 14},${v + 6})` : `rgb(${v},${v + 6},${v + 14})`;
    ctx.fillRect(x, y, 3, 3);
  }
  return configureTex(c, maxAniso, true, 24, 24);
}

function createHazardBarrierTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 128);
  // Concrete base
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) {
    const v = 58 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 2, 2);
  }
  // Top warning chevron band
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 14, 256, 38);
  ctx.clip();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 14, 256, 38);
  ctx.fillStyle = '#111827';
  for (let x = -64; x < 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x + 18, 14);
    ctx.lineTo(x - 6, 52);
    ctx.lineTo(x - 24, 52);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Dark grime base line
  ctx.fillStyle = 'rgba(10,14,20,0.55)';
  ctx.fillRect(0, 102, 256, 26);
  return configureTex(c, maxAniso, true, 1, 1);
}

function createTunnelConcreteTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#262f3b';
  ctx.fillRect(0, 0, 256, 256);
  // Ribbed panel joints
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(148,163,184,0.08)';
    ctx.fillRect(x + 3, 0, 2, 256);
  }
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = 'rgba(8,12,18,0.45)';
    ctx.fillRect(0, y, 256, 3);
  }
  // Rain streaks
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = `rgba(10,15,24,${0.12 + Math.random() * 0.22})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 140, 2 + Math.random() * 5, 45 + Math.random() * 110);
  }
  return configureTex(c, maxAniso, true, 4, 2);
}

function createChainLinkFenceTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  // Crisp galvanized diamond wire mesh (alphaTest-friendly bold strokes)
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.98)';
  ctx.lineWidth = 6;
  const step = 32;
  for (let i = -256; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 256);
    ctx.lineTo(i + 256, 0);
    ctx.stroke();
  }
  // Subtle mid horizontal stiffener bar
  ctx.fillStyle = 'rgba(148, 163, 184, 1)';
  ctx.fillRect(0, 122, 256, 12);
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillRect(0, 244, 256, 12);
  return configureTex(c, maxAniso, true, 3, 1);
}

function createBorderStripeTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 128);
  // Bold diagonal red/white no-exit territorial shoulder chevrons
  for (let x = -128; x < 384; x += 64) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 32, 128);
    ctx.lineTo(x + 68, 0);
    ctx.lineTo(x + 36, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(x + 32, 128);
    ctx.lineTo(x + 64, 128);
    ctx.lineTo(x + 100, 0);
    ctx.lineTo(x + 68, 0);
    ctx.closePath();
    ctx.fill();
  }
  // Inner solid white safety line
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 108, 256, 14);
  return configureTex(c, maxAniso, true, 1, 1);
}

function createBridgeDeckTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#202834';
  ctx.fillRect(0, 0, 512, 256);
  // Subtle concrete/asphalt aggregate
  for (let i = 0; i < 3200; i++) {
    const v = 26 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  }
  // Transverse expansion joints
  ctx.fillStyle = 'rgba(10,14,20,0.6)';
  for (let x = 0; x < 512; x += 128) {
    ctx.fillRect(x, 0, 4, 256);
  }
  // Crisp outer white shoulder stripes
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 14, 512, 10);
  ctx.fillRect(0, 232, 512, 10);
  // Bold dashed amber centerline along bridge axis (X)
  ctx.fillStyle = '#f59e0b';
  for (let x = 16; x < 512; x += 64) {
    ctx.fillRect(x, 122, 34, 12);
  }
  return configureTex(c, maxAniso, true, 1, 1);
}

export function createMaterialLibrary(renderer: THREE.WebGLRenderer): GameMaterialLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const asphalt = createAsphaltTextures(maxAniso);
  trackTex(asphalt.map);
  trackTex(asphalt.roughMap);
  trackTex(asphalt.bumpMap);

  const rwyH = createRunwayTexture(maxAniso, false);
  const rwyV = createRunwayTexture(maxAniso, true);
  trackTex(rwyH.map);
  trackTex(rwyH.roughMap);
  trackTex(rwyV.map);
  trackTex(rwyV.roughMap);
  const taxiApron = createTaxiwayAndApronTextures(maxAniso);
  trackTex(taxiApron.taxiwayMap);
  trackTex(taxiApron.apronMap);
  trackTex(taxiApron.apronRough);
  const drainGrateTex = trackTex(createDrainGrateTexture(maxAniso));
  const termGlassTex = trackTex(createTerminalGlassTexture(maxAniso));
  const metalTex = trackTex(createCorrugatedMetalTexture(maxAniso));
  const gzSkin = createGodzillaSkinTextures(maxAniso);
  trackTex(gzSkin.map);
  trackTex(gzSkin.bumpMap);
  const parkingTex = trackTex(createParkingConcreteTexture(maxAniso));
  const shadowTex = trackTex(createContactShadowTexture());
  const glowSpriteTex = trackTex(createGlowSpriteTexture());
  const rampTex = trackTex(createRampStripeTexture(maxAniso));
  const mountainRockTextures = createMountainRockTextures(maxAniso);
  const mountainRockTex = trackTex(mountainRockTextures.map);
  const mountainRockBump = trackTex(mountainRockTextures.bumpMap);
  const stormWaterTex = trackTex(createStormWaterTexture(maxAniso));
  const coastalTex = trackTex(createCoastalGroundTexture(maxAniso));
  const barrierTex = trackTex(createHazardBarrierTexture(maxAniso));
  const tunnelTex = trackTex(createTunnelConcreteTexture(maxAniso));
  const chainLinkTex = trackTex(createChainLinkFenceTexture(maxAniso));
  const borderStripeTex = trackTex(createBorderStripeTexture(maxAniso));
  const bridgeDeckTex = trackTex(createBridgeDeckTexture(maxAniso));

  const groundGrass = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x091114,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  // Differentiated rain-soaked PBR surfaces (rough aggregate vs smoother puddle film!)
  const asphaltWet = trackMat(
    new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughMap,
      bumpMap: asphalt.bumpMap,
      bumpScale: 0.08,
      color: 0xc2cbd6,
      roughness: 0.56,
      metalness: 0.16,
      envMapIntensity: 1.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const asphaltRunwayH = trackMat(
    new THREE.MeshStandardMaterial({
      map: rwyH.map,
      roughnessMap: rwyH.roughMap,
      roughness: 0.46,
      metalness: 0.18,
      envMapIntensity: 1.45,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const asphaltRunwayV = trackMat(
    new THREE.MeshStandardMaterial({
      map: rwyV.map,
      roughnessMap: rwyV.roughMap,
      roughness: 0.46,
      metalness: 0.18,
      envMapIntensity: 1.45,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const taxiway = trackMat(
    new THREE.MeshStandardMaterial({
      map: taxiApron.taxiwayMap,
      roughnessMap: asphalt.roughMap,
      roughness: 0.5,
      metalness: 0.15,
      envMapIntensity: 1.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const apronConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      map: taxiApron.apronMap,
      roughnessMap: taxiApron.apronRough,
      roughness: 0.54,
      metalness: 0.14,
      envMapIntensity: 1.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const driftPad = trackMat(
    new THREE.MeshStandardMaterial({
      map: asphalt.map,
      color: 0x9aa8ba,
      roughnessMap: asphalt.roughMap,
      bumpMap: asphalt.bumpMap,
      bumpScale: 0.04,
      roughness: 0.28, // soaked mirror-like wet drift pad
      metalness: 0.3,
      envMapIntensity: 1.6,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const repairBay = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x059669,
      emissive: 0x10b981,
      emissiveIntensity: 0.55,
      roughness: 0.4,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const terminalGlass = trackMat(
    new THREE.MeshStandardMaterial({
      map: termGlassTex,
      emissiveMap: termGlassTex,
      emissive: 0xffd28a,
      emissiveIntensity: 0.9,
      roughness: 0.14,
      metalness: 0.65,
    })
  );

  const terminalConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4452,
      roughness: 0.78,
      metalness: 0.12,
    })
  );

  const hangarMetal = trackMat(
    new THREE.MeshStandardMaterial({
      map: metalTex,
      roughness: 0.48,
      metalness: 0.62,
    })
  );

  const towerConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.18,
    })
  );

  const towerGlass = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.8,
    })
  );

  const parkingConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      map: parkingTex,
      roughness: 0.75,
      metalness: 0.1,
    })
  );

  const roofMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.55,
      metalness: 0.55,
    })
  );

  const rampAsphalt = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222933,
      roughness: 0.52,
      metalness: 0.18,
    })
  );

  const rampStripe = trackMat(
    new THREE.MeshStandardMaterial({
      map: rampTex,
      roughness: 0.45,
      metalness: 0.25,
    })
  );

  const steelDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.42,
      metalness: 0.82,
    })
  );

  const destroyedRubble = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.96,
      metalness: 0.08,
    })
  );

  // Authentic gunmetal metallic Nissan Skyline GT-R R32 clearcoat paint (KH2 Gun Grey Metallic vibe!)
  const r32Paint = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6b7280,
      metalness: 0.78,
      roughness: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const r32Glass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.2,
      roughness: 0.06,
      transparent: true,
      opacity: 0.68,
      clearcoat: 1.0,
    })
  );

  const r32Trim = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111419,
      roughness: 0.62,
      metalness: 0.35,
    })
  );

  const r32Rim = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.22,
      metalness: 0.92,
    })
  );

  const r32Tire = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x121417,
      roughness: 0.9,
      metalness: 0.05,
    })
  );

  const r32Headlight = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff7e6,
    })
  );

  const r32Taillight = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff1f1f,
    })
  );

  const weaponGunmetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.3,
    })
  );

  const weaponBrass = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      metalness: 0.82,
      roughness: 0.34,
    })
  );

  const weaponAccentRed = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.4,
      roughness: 0.45,
      metalness: 0.4,
    })
  );

  const godzillaSkin = trackMat(
    new THREE.MeshStandardMaterial({
      map: gzSkin.map,
      bumpMap: gzSkin.bumpMap,
      bumpScale: 0.45,
      color: 0x3b4859,
      roughness: 0.86,
      metalness: 0.14,
    })
  );

  const godzillaUnderbelly = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26303d,
      roughness: 0.82,
      metalness: 0.1,
    })
  );

  const godzillaDorsal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d3557,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.25,
    })
  );

  const godzillaEye = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
    })
  );

  const jetWhite = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe4ee,
      roughness: 0.28,
      metalness: 0.45,
      clearcoat: 0.65,
    })
  );

  const jetAccent = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.35,
      metalness: 0.55,
    })
  );

  const cargoGray = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.64,
      metalness: 0.38,
    })
  );

  const aircraftGlass = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.88,
    })
  );

  const propYellow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.48,
      metalness: 0.32,
    })
  );

  const propBlue = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.5,
      metalness: 0.35,
    })
  );

  const propOrange = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xea580c,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.25,
      roughness: 0.55,
      metalness: 0.1,
    })
  );

  const contactShadow = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const oilMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x090b10,
      metalness: 0.88,
      roughness: 0.08,
      iridescence: 1.0,
      iridescenceIOR: 1.45,
      transparent: true,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );

  const skidMaterial = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x07090d,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const mountainRock = trackMat(
    new THREE.MeshStandardMaterial({
      map: mountainRockTex,
      bumpMap: mountainRockBump,
      bumpScale: 1.4,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );

  const stormWater = trackMat(
    new THREE.MeshStandardMaterial({
      map: stormWaterTex,
      color: 0x204763,
      roughness: 0.22,
      metalness: 0.34,
      transparent: true,
      opacity: 0.9,
    })
  );

  const coastalGround = trackMat(
    new THREE.MeshStandardMaterial({
      map: coastalTex,
      roughness: 0.94,
      metalness: 0.05,
    })
  );

  const hazardBarrier = trackMat(
    new THREE.MeshStandardMaterial({
      map: barrierTex,
      roughness: 0.72,
      metalness: 0.14,
    })
  );

  const tunnelConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      map: tunnelTex,
      roughness: 0.82,
      metalness: 0.12,
    })
  );

  const floodlightGlow = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf1f7ff,
    })
  );

  const chainLinkFence = trackMat(
    new THREE.MeshStandardMaterial({
      map: chainLinkTex,
      color: 0xcbd5e1,
      roughness: 0.42,
      metalness: 0.65,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    })
  );

  const borderStripe = trackMat(
    new THREE.MeshBasicMaterial({
      map: borderStripeTex,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    })
  );

  const bridgeDeck = trackMat(
    new THREE.MeshStandardMaterial({
      map: bridgeDeckTex,
      roughness: 0.7,
      metalness: 0.14,
    })
  );

  const bridgeSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4c63,
      roughness: 0.45,
      metalness: 0.62,
    })
  );

  const gateCyanGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const gateAmberGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const gateRedGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const gateGreenGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const drainGrate = trackMat(
    new THREE.MeshStandardMaterial({
      map: drainGrateTex,
      roughness: 0.26,
      metalness: 0.72,
      envMapIntensity: 1.4,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );

  return {
    groundGrass,
    asphaltWet,
    asphaltRunwayH,
    asphaltRunwayV,
    taxiway,
    apronConcrete,
    driftPad,
    repairBay,
    terminalGlass,
    terminalConcrete,
    hangarMetal,
    towerConcrete,
    towerGlass,
    parkingConcrete,
    roofMetal,
    rampAsphalt,
    rampStripe,
    steelDark,
    destroyedRubble,
    r32Paint,
    r32Glass,
    r32Trim,
    r32Rim,
    r32Tire,
    r32Headlight,
    r32Taillight,
    weaponGunmetal,
    weaponBrass,
    weaponAccentRed,
    godzillaSkin,
    godzillaUnderbelly,
    godzillaDorsal,
    godzillaEye,
    jetWhite,
    jetAccent,
    cargoGray,
    aircraftGlass,
    propYellow,
    propBlue,
    propOrange,
    contactShadow,
    oilMaterial,
    skidMaterial,
    glowSpriteTex,
    mountainRock,
    mountainRockTex,
    mountainRockBump,
    stormWater,
    stormWaterTex,
    coastalGround,
    hazardBarrier,
    tunnelConcrete,
    floodlightGlow,
    chainLinkFence,
    borderStripe,
    bridgeDeck,
    bridgeSteel,
    gateCyanGlow,
    gateAmberGlow,
    gateRedGlow,
    gateGreenGlow,
    drainGrate,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
