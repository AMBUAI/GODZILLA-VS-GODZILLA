import * as THREE from 'three';

export interface CockpitTelemetry {
  steerVisual: number;
  wiperAngle: number;
  speedKmh: number;
  rpm: number;
  gear: number; // -1 = R, 0 = N, 1..5
  throttle: number;
  brake: number;
  handbrake: boolean;
  isDrifting: boolean;
  damageStage: number; // 0..3
  atomicGlow: number; // 0..1 blue glow from Godzilla breath
  lightningFlash: number; // 0..1 white-blue flash
  rainIntensity?: number; // 0.5..1.0
  windStrength?: number; // 0.25..1.0
  time: number;
}

export interface CockpitRig {
  root: THREE.Group;
  steeringWheel: THREE.Group;
  wiperLeft: THREE.Group;
  wiperRight: THREE.Group;
  setMirrorTexture: (tex: THREE.Texture | null) => void;
  update: (state: CockpitTelemetry) => void;
  dispose: () => void;
}

// ---------- High-Resolution Procedural PBR Textures (Zero External 404s) ----------

function makePebbleLeatherMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#181b20';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);

  // Authentic Nissan soft-touch pebble grain vinyl / matte leather
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 24000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 1.9;
    const lum = 20 + Math.floor(rand() * 26);
    cCtx.fillStyle = `rgb(${lum},${lum + 1},${lum + 3})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const bl = 95 + Math.floor(rand() * 130);
    bCtx.fillStyle = `rgb(${bl},${bl},${bl})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bCtx.fill();
  }
  // Subtle micro-pores & crease shadows
  for (let i = 0; i < 4000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    cCtx.fillStyle = 'rgba(6,8,10,0.45)';
    cCtx.fillRect(x, y, 2, 1.2);
    bCtx.fillStyle = 'rgba(20,20,20,0.6)';
    bCtx.fillRect(x, y, 2, 1.2);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 2.5);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 2.5);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function makeGloveLeatherMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colC = document.createElement('canvas');
  colC.width = size;
  colC.height = size;
  const cCtx = colC.getContext('2d')!;
  const bmpC = document.createElement('canvas');
  bmpC.width = size;
  bmpC.height = size;
  const bCtx = bmpC.getContext('2d')!;

  cCtx.fillStyle = '#1d2025';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  let s = 9187;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 6000; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const v = 22 + Math.floor(rnd() * 24);
    cCtx.fillStyle = `rgb(${v},${v},${v + 2})`;
    cCtx.fillRect(x, y, 1.8, 1.8);
    const b = 80 + Math.floor(rnd() * 140);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(x, y, 1.6, 1.6);
  }
  // Leather knuckle folds & stitching creases
  cCtx.strokeStyle = 'rgba(8,10,12,0.55)';
  bCtx.strokeStyle = '#1c1c1c';
  for (let i = 0; i < 24; i++) {
    const y = (i / 24) * size + rnd() * 6;
    cCtx.lineWidth = 1.4;
    bCtx.lineWidth = 2.0;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.bezierCurveTo(size * 0.33, y + (rnd() - 0.5) * 14, size * 0.66, y + (rnd() - 0.5) * 14, size, y);
    cCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.bezierCurveTo(size * 0.33, y + (rnd() - 0.5) * 14, size * 0.66, y + (rnd() - 0.5) * 14, size, y);
    bCtx.stroke();
  }
  // Subtle knuckle perforations
  cCtx.fillStyle = '#090b0e';
  bCtx.fillStyle = '#101010';
  for (let gx = 16; gx < size; gx += 18) {
    for (let gy = 16; gy < size * 0.45; gy += 18) {
      cCtx.beginPath();
      cCtx.arc(gx, gy, 1.6, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.beginPath();
      bCtx.arc(gx, gy, 1.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bmpC);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function makeGtrHornTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Matte grained leather horn pad base
  const bg = ctx.createRadialGradient(256, 220, 30, 256, 256, 260);
  bg.addColorStop(0, '#2a2d34');
  bg.addColorStop(0.65, '#191c21');
  bg.addColorStop(1, '#101216');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Fine pebble noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgba(${v},${v},${v + 2},0.42)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Recessed emblem plaque
  ctx.fillStyle = '#0d1014';
  ctx.beginPath();
  ctx.roundRect(146, 152, 220, 208, 18);
  ctx.fill();
  ctx.strokeStyle = '#3b4250';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Iconic silver metallic "GT"
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const gtGrad = ctx.createLinearGradient(0, 175, 0, 255);
  gtGrad.addColorStop(0, '#f8fafc');
  gtGrad.addColorStop(0.45, '#cbd5e1');
  gtGrad.addColorStop(1, '#64748b');
  ctx.font = 'italic 900 108px sans-serif';
  ctx.fillStyle = '#05070a';
  ctx.fillText('GT', 258, 224);
  ctx.fillStyle = gtGrad;
  ctx.fillText('GT', 254, 219);

  // Iconic crimson red "R"
  const rGrad = ctx.createLinearGradient(0, 252, 0, 340);
  rGrad.addColorStop(0, '#ff6464');
  rGrad.addColorStop(0.5, '#dc2626');
  rGrad.addColorStop(1, '#7f1d1d');
  ctx.font = 'italic 900 112px sans-serif';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 5;
  ctx.strokeText('R', 256, 304);
  ctx.fillStyle = rGrad;
  ctx.fillText('R', 256, 304);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeSkylineBadgePanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c0f14';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#2d333d';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);

  // Subtle brushed aluminum sheen stripe
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(8, 8, 496, 112);

  // SKYLINE silver lettering
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 44px sans-serif';
  ctx.fillText('SKYLINE', 42, 66);

  // GT silver + R crimson emblem stacked on right
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'italic 900 42px sans-serif';
  ctx.fillText('GT', 392, 46);
  ctx.fillStyle = '#ef4444';
  ctx.font = 'italic 900 48px sans-serif';
  ctx.fillText('R', 392, 86);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeMirrorFallbackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Moody midnight rainy airport runway reflection fallback
  const sky = ctx.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, '#0c1624');
  sky.addColorStop(1, '#263448');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 128);
  const road = ctx.createLinearGradient(0, 128, 0, 256);
  road.addColorStop(0, '#1e2734');
  road.addColorStop(1, '#090d14');
  ctx.fillStyle = road;
  ctx.fillRect(0, 128, 512, 128);

  // Distant terminal silhouette & glowing runway lights reflected across wet tarmac
  ctx.fillStyle = '#0f1622';
  ctx.fillRect(0, 108, 220, 24);
  ctx.fillRect(310, 114, 202, 18);
  const lights = [
    [60, 112, '#fbbf24'], [95, 112, '#fbbf24'], [140, 112, '#fff7ed'],
    [185, 112, '#38bdf8'], [345, 116, '#fbbf24'], [395, 116, '#e2e8f0'],
    [445, 116, '#38bdf8'], [240, 124, '#f8fafc'], [278, 124, '#f8fafc'],
  ] as const;
  for (const [lx, ly, col] of lights) {
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 18);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 20, ly - 18, 40, 36);
    // Wet tarmac mirror streak
    const streak = ctx.createLinearGradient(lx, 128, lx, 246);
    streak.addColorStop(0, col);
    streak.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = streak;
    ctx.fillRect(lx - 5, 128, 10, 118);
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawAnalogGauge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  value: number,
  maxVal: number,
  label: string,
  opts?: {
    redlineFrom?: number;
    majorStep?: number;
    minorDivs?: number;
    unitDiv?: number;
    startAngle?: number;
    sweepAngle?: number;
    showNums?: boolean;
    needleColor?: string;
    numScale?: number;
  }
): void {
  const startA = opts?.startAngle ?? Math.PI * 0.72;
  const sweep = opts?.sweepAngle ?? Math.PI * 1.56;
  const majorStep = opts?.majorStep ?? maxVal / 5;
  const minorDivs = opts?.minorDivs ?? 2;
  const unitDiv = opts?.unitDiv ?? 1;
  const showNums = opts?.showNums ?? r >= 48;
  const needleCol = opts?.needleColor ?? '#ff3d2e';

  ctx.save();
  // Deep charcoal recessed dial face
  const bg = ctx.createRadialGradient(cx, cy - r * 0.1, r * 0.08, cx, cy, r);
  bg.addColorStop(0, '#13161b');
  bg.addColorStop(0.84, '#080a0d');
  bg.addColorStop(1, '#030405');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Outer bezel ring
  ctx.strokeStyle = '#383e48';
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.stroke();

  // Optional redline band
  if (opts?.redlineFrom !== undefined) {
    const rlA = startA + (opts.redlineFrom / maxVal) * sweep;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(3, r * 0.075);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.87, rlA, startA + sweep);
    ctx.stroke();
  }

  // Crisp glowing backlit ticks & numerals
  const totalSteps = Math.round((maxVal / majorStep) * minorDivs);
  for (let i = 0; i <= totalSteps; i++) {
    const frac = i / totalSteps;
    const val = frac * maxVal;
    const a = startA + frac * sweep;
    const isMajor = i % minorDivs === 0;
    const inRed = opts?.redlineFrom !== undefined && val >= opts.redlineFrom;
    const inner = r * (isMajor ? 0.78 : 0.85);
    const outer = r * 0.92;
    ctx.strokeStyle = inRed ? '#f87171' : '#f1f5f9';
    ctx.lineWidth = isMajor ? Math.max(1.8, r * 0.03) : Math.max(1.0, r * 0.015);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();

    if (showNums && isMajor) {
      const nTxt = String(Math.round(val / unitDiv));
      ctx.fillStyle = inRed ? '#fca5a5' : '#f8fafc';
      ctx.font = `700 ${Math.round(r * (opts?.numScale ?? 0.2))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nTxt, cx + Math.cos(a) * (r * 0.62), cy + Math.sin(a) * (r * 0.62));
    }
  }

  if (label) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${Math.max(9, Math.round(r * 0.135))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + r * 0.44);
  }

  // Softly glowing red-orange BNR32 analog needle
  const frac = Math.max(0, Math.min(1, value / maxVal));
  const na = startA + frac * sweep;
  ctx.shadowColor = needleCol;
  ctx.shadowBlur = r * 0.14;
  ctx.strokeStyle = needleCol;
  ctx.lineWidth = Math.max(2.2, r * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * (r * 0.14), cy - Math.sin(na) * (r * 0.14));
  ctx.lineTo(cx + Math.cos(na) * (r * 0.84), cy + Math.sin(na) * (r * 0.84));
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Gloss black center needle cap
  ctx.fillStyle = '#181c22';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(4, r * 0.12), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

// ---------- Sculpted Hand / Glove Helper ----------

function makeGlovedHandGroup(
  xSign: number,
  gloveMat: THREE.MeshStandardMaterial,
  sleeveMat: THREE.MeshStandardMaterial,
  skinMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  // Positioned right on the outer wheel rim at 9 o'clock (-1) or 3 o'clock (+1)
  g.position.set(xSign * 0.195, -0.015, 0.012);
  g.rotation.z = xSign * 0.12;

  // Sculpted gloved palm gripping outer rim
  const palmGeo = new THREE.BoxGeometry(0.056, 0.088, 0.048);
  const palm = new THREE.Mesh(palmGeo, gloveMat);
  palm.position.set(xSign * 0.014, 0, 0.008);
  g.add(palm);

  // 4 curled articulated leather fingers wrapping across front of rim
  const fingerGeo = new THREE.CapsuleGeometry(0.0105, 0.028, 4, 8);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fingerGeo, gloveMat);
    f.position.set(-xSign * 0.012, 0.032 - i * 0.021, 0.028);
    f.rotation.z = Math.PI / 2 - xSign * 0.12;
    f.rotation.y = xSign * 0.28;
    g.add(f);
  }
  // Thumb resting inside the upper spoke crotch
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.032, 4, 8), gloveMat);
  thumb.position.set(-xSign * 0.026, 0.024, 0.022);
  thumb.rotation.set(0.35, xSign * 0.4, xSign * 0.65);
  g.add(thumb);

  // Ribbed leather wrist cuff + glimpse of forearm skin + dark jacket sleeve curving downward
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.045, 12), gloveMat);
  cuff.position.set(xSign * 0.036, -0.068, 0.036);
  cuff.rotation.set(0.65, 0, xSign * -0.45);
  g.add(cuff);

  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.038, 12), skinMat);
  wrist.position.set(xSign * 0.056, -0.098, 0.06);
  wrist.rotation.set(0.75, 0, xSign * -0.48);
  g.add(wrist);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.34, 14), sleeveMat);
  sleeve.position.set(xSign * 0.145, -0.215, 0.145);
  sleeve.rotation.set(0.86, 0, xSign * -0.52);
  g.add(sleeve);

  return g;
}

// ---------- Main Photorealistic BNR32 RHD Cockpit Builder ----------

export function buildCockpitRig(): CockpitRig {
  const root = new THREE.Group();
  root.visible = false;

  const leather = makePebbleLeatherMaps();
  const gloveMaps = makeGloveLeatherMaps();
  const hornTex = makeGtrHornTexture();
  const skylineTex = makeSkylineBadgePanelTexture();
  const fallbackMirrorTex = makeMirrorFallbackTexture();

  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    map: leather.map,
    bumpMap: leather.bumpMap,
    bumpScale: 0.008,
    roughness: 0.72,
    metalness: 0.08,
  });
  const dashTopMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf2,
    map: leather.map,
    bumpMap: leather.bumpMap,
    bumpScale: 0.007,
    roughness: 0.52,
    metalness: 0.14,
  });
  const wheelLeatherMat = new THREE.MeshStandardMaterial({
    color: 0xd5dae2,
    map: leather.map,
    bumpMap: leather.bumpMap,
    bumpScale: 0.006,
    roughness: 0.44,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e222a,
    roughness: 0.46,
    metalness: 0.28,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    roughness: 0.94,
    metalness: 0.05,
  });
  const headlinerMat = new THREE.MeshStandardMaterial({
    color: 0x111419,
    map: leather.map,
    bumpMap: leather.bumpMap,
    bumpScale: 0.004,
    roughness: 0.88,
    metalness: 0.04,
  });
  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: 0x8590a0,
    roughness: 0.34,
    metalness: 0.78,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xc2c7ce,
    map: gloveMaps.map,
    bumpMap: gloveMaps.bumpMap,
    bumpScale: 0.009,
    roughness: 0.54,
    metalness: 0.12,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x171b22,
    bumpMap: leather.bumpMap,
    bumpScale: 0.004,
    roughness: 0.88,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x7c5540,
    roughness: 0.72,
    metalness: 0.02,
  });
  const glassSheenMat = new THREE.MeshPhysicalMaterial({
    color: 0x94b8d8,
    transparent: true,
    opacity: 0.08,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    depthWrite: false,
  });

  // Live reflective mirror material (updated by GameRenderer3D's rear-view render target!)
  const mirrorMat = new THREE.MeshBasicMaterial({
    map: fallbackMirrorTex,
    color: 0xcbd5e1,
  });

  // Dynamic interior storm lighting (catches pebble leather grain, AC louvers, wheel rim & gloves!)
  const cabinAmbient = new THREE.HemisphereLight(0x88a8cc, 0x161922, 0.58);
  root.add(cabinAmbient);

  const windshieldLight = new THREE.DirectionalLight(0xaac8eb, 0.72);
  windshieldLight.position.set(0.25, 0.9, -1.2);
  root.add(windshieldLight);

  const gaugeGlowLight = new THREE.PointLight(0xffeedd, 0.24, 1.4, 1.8);
  gaugeGlowLight.position.set(0.05, -0.22, -0.45);
  root.add(gaugeGlowLight);

  const cabinStormFlash = new THREE.PointLight(0x7cc8ff, 0.3, 3.8, 1.4);
  cabinStormFlash.position.set(0.0, 0.32, -0.35);
  root.add(cabinStormFlash);

  // === 1. WIDE SCULPTED BNR32 RHD DASHBOARD (Edge-to-edge panoramic framing!) ===
  // Notice: top cowl sits around y = -0.175 so the windshield stays SUPER open & dramatic!
  const dashUpperShape = new THREE.Shape();
  dashUpperShape.moveTo(-1.32, -0.24);
  dashUpperShape.lineTo(-1.26, 0.06);
  dashUpperShape.lineTo(-0.34, 0.055);
  dashUpperShape.quadraticCurveTo(0.04, 0.125, 0.42, 0.055); // Iconic sculpted driver binnacle hump!
  dashUpperShape.lineTo(1.22, 0.06);
  dashUpperShape.lineTo(1.3, -0.24);
  dashUpperShape.closePath();

  const dashGeo = new THREE.ExtrudeGeometry(dashUpperShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 4,
  });
  dashGeo.translate(0, 0, -0.23);
  const dashMain = new THREE.Mesh(dashGeo, dashTopMat);
  dashMain.position.set(-0.04, -0.22, -0.82);
  dashMain.rotation.x = 0.06;
  root.add(dashMain);

  // Recessed front fascia panel extending down smoothly across entire lower viewport
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.56, 0.36), dashMat);
  fascia.position.set(-0.04, -0.46, -0.74);
  root.add(fascia);

  // Crisp stitched rubber windshield cowl & defroster vent slots along base of glass
  const cowlLip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.032, 0.09), darkRecessMat);
  cowlLip.position.set(-0.04, -0.145, -0.98);
  root.add(cowlLip);
  for (let i = -5; i <= 5; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.03), darkRecessMat);
    slot.position.set(i * 0.14, -0.142, -0.92);
    root.add(slot);
  }

  // Sculpted matte-black instrument binnacle cowl surrounding cluster (slightly deeper on driver side x=+0.02)
  const binnacleShape = new THREE.Shape();
  binnacleShape.moveTo(-0.34, -0.14);
  binnacleShape.lineTo(-0.31, 0.105);
  binnacleShape.quadraticCurveTo(0, 0.155, 0.31, 0.105);
  binnacleShape.lineTo(0.34, -0.14);
  binnacleShape.closePath();
  const binnacleGeo = new THREE.ExtrudeGeometry(binnacleShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 3,
  });
  binnacleGeo.translate(0, 0, -0.12);
  const binnacle = new THREE.Mesh(binnacleGeo, dashTopMat);
  binnacle.position.set(0.02, -0.255, -0.68);
  root.add(binnacle);

  // Inner dark cluster surround recess
  const clusterBack = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.22), darkRecessMat);
  clusterBack.position.set(0.02, -0.262, -0.556);
  root.add(clusterBack);

  // === 2. LIVE HIGH-RESOLUTION BNR32 ANALOG INSTRUMENT CLUSTER (1024×384!) ===
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 1024;
  clusterCanvas.height = 384;
  const clusterCtx = clusterCanvas.getContext('2d')!;
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  clusterTex.anisotropy = 4;

  const clusterPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.205),
    new THREE.MeshBasicMaterial({ map: clusterTex })
  );
  clusterPlane.position.set(0.02, -0.262, -0.552);
  root.add(clusterPlane);

  const clusterGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.21), glassSheenMat);
  clusterGlass.position.set(0.02, -0.262, -0.546);
  root.add(clusterGlass);

  // === 3. AUTHENTIC BNR32 LOUVERED AC VENTS (Left, Center Pair, Driver Right) ===
  const makeVent = (vx: number, vy: number, vz: number, vw: number, vh: number, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(vx, vy, vz);
    g.rotation.y = rotY;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(vw, vh, 0.028), trimMat);
    const recess = new THREE.Mesh(new THREE.BoxGeometry(vw * 0.9, vh * 0.82, 0.032), darkRecessMat);
    g.add(housing, recess);
    const slats = 4;
    for (let i = 0; i < slats; i++) {
      const f = (i / (slats - 1)) * 2 - 1;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(vw * 0.86, 0.0045, 0.038), trimMat);
      slat.position.y = f * vh * 0.28;
      g.add(slat);
    }
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.012, vh * 0.22, 0.042), brushedMetalMat);
    g.add(tab);
    return g;
  };
  root.add(
    makeVent(-0.92, -0.295, -0.56, 0.14, 0.072, 0.1),
    makeVent(-0.56, -0.265, -0.556, 0.135, 0.068, 0.06),
    makeVent(-0.405, -0.265, -0.556, 0.135, 0.068, 0.04),
    makeVent(0.42, -0.295, -0.558, 0.115, 0.078, -0.14)
  );

  // Small R32 dash rocker switch pod between center vents and cluster
  const switchPod = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.074, 0.024), trimMat);
  switchPod.position.set(-0.29, -0.268, -0.558);
  const hazardBtn = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.016, 0.028),
    new THREE.MeshBasicMaterial({ color: 0xb91c1c })
  );
  hazardBtn.position.set(-0.29, -0.252, -0.556);
  root.add(switchPod, hazardBtn);

  // === 4. LEFT CENTER STACK: "SKYLINE GT-R" PANEL + LIVE TRIPLE CENTER GAUGES + SHIFTER ===
  const stackGroup = new THREE.Group();
  stackGroup.position.set(-0.48, -0.44, -0.57);
  stackGroup.rotation.y = 0.08;

  const stackBezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.06), trimMat);
  stackGroup.add(stackBezel);

  const skylinePanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.07),
    new THREE.MeshBasicMaterial({ map: skylineTex })
  );
  skylinePanel.position.set(0, 0.078, 0.032);
  stackGroup.add(skylinePanel);

  // Live BNR32 triple center gauges (Boost / Oil Temp / Volt)
  const triCanvas = document.createElement('canvas');
  triCanvas.width = 512;
  triCanvas.height = 170;
  const triCtx = triCanvas.getContext('2d')!;
  const triTex = new THREE.CanvasTexture(triCanvas);
  triTex.colorSpace = THREE.SRGBColorSpace;
  triTex.anisotropy = 4;

  const triPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.094),
    new THREE.MeshBasicMaterial({ map: triTex })
  );
  triPanel.position.set(0, -0.048, 0.032);
  stackGroup.add(triPanel);
  root.add(stackGroup);

  // Lower left R32 shift boot & knob
  const shifterGroup = new THREE.Group();
  shifterGroup.position.set(-0.46, -0.62, -0.48);
  const boot = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.1, 10), gloveMat);
  boot.position.y = 0.04;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.12, 8), brushedMetalMat);
  rod.position.y = 0.1;
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.065, 14), gloveMat);
  knob.position.y = 0.16;
  shifterGroup.add(boot, rod, knob);
  root.add(shifterGroup);

  // === 5. FOOT PEDALS (visible subtly below steering column) ===
  const pedalGroup = new THREE.Group();
  pedalGroup.position.set(0.0, -0.66, -0.62);
  const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.088, 0.014), brushedMetalMat);
  brakePedal.position.set(-0.04, 0, 0);
  const throttlePedal = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.125, 0.014), brushedMetalMat);
  throttlePedal.position.set(0.08, -0.012, 0);
  pedalGroup.add(brakePedal, throttlePedal);
  root.add(pedalGroup);

  // === 6. ICONIC 3-SPOKE BNR32 GT-R STEERING WHEEL + GLOVED HANDS ===
  // Positioned lower so the upper hoop frames the live Tachometer & Speedometer cleanly!
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.24, 14), trimMat);
  column.rotation.x = Math.PI / 2 - 0.18;
  column.position.set(0.02, -0.37, -0.58);
  root.add(column);

  // Turn signal & wiper stalks behind the steering hub
  const stalkGeo = new THREE.CylinderGeometry(0.007, 0.009, 0.15, 8);
  stalkGeo.rotateZ(Math.PI / 2);
  const stalkL = new THREE.Mesh(stalkGeo, trimMat);
  stalkL.position.set(-0.11, -0.33, -0.52);
  stalkL.rotation.z = -0.14;
  const stalkR = new THREE.Mesh(stalkGeo, trimMat);
  stalkR.position.set(0.15, -0.33, -0.52);
  stalkR.rotation.z = 0.14;
  root.add(stalkL, stalkR);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.02, -0.365, -0.45);
  steeringWheel.rotation.x = -0.18;

  // Thick contoured leather-wrapped BNR32 steering rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.0235, 18, 48), wheelLeatherMat);
  // Subtle moulded thumb grips at 10 & 2
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.052, 6, 10), wheelLeatherMat);
    grip.position.set(s * 0.175, 0.082, 0.006);
    grip.rotation.z = s * 0.48;
    steeringWheel.add(grip);
  }

  // Sculpted wide horizontal & vertical BNR32 spokes
  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.054, 0.024), wheelLeatherMat);
  spokeL.position.set(-0.105, -0.026, -0.004);
  spokeL.rotation.z = 0.1;
  const spokeR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.054, 0.024), wheelLeatherMat);
  spokeR.position.set(0.105, -0.026, -0.004);
  spokeR.rotation.z = -0.1;
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.165, 0.024), wheelLeatherMat);
  spokeB.position.set(0, -0.108, -0.004);

  // Rounded padded center horn pad with crisp silver/red GT-R emblem
  const padGeo = new THREE.BoxGeometry(0.145, 0.125, 0.044);
  const pad = new THREE.Mesh(padGeo, wheelLeatherMat);
  pad.position.set(0, -0.032, 0.004);

  const badgePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.105, 0.105),
    new THREE.MeshBasicMaterial({ map: hornTex })
  );
  badgePlane.position.set(0, -0.032, 0.028);

  steeringWheel.add(rim, spokeL, spokeR, spokeB, pad, badgePlane);
  // Articulated leather-gloved driver hands gripping 9 and 3 o'clock!
  steeringWheel.add(
    makeGlovedHandGroup(-1, gloveMat, sleeveMat, skinMat),
    makeGlovedHandGroup(1, gloveMat, sleeveMat, skinMat)
  );
  root.add(steeringWheel);

  // === 7. HEADLINER, ANGLED A-PILLARS, RIGHT DOOR FRAME & REAL REFLECTIVE MIRRORS ===
  const header = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.44), headlinerMat);
  header.position.set(-0.04, 0.56, -0.82);
  root.add(header);

  // Rubber windshield seal strip along top edge
  const topSeal = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.024, 0.08), darkRecessMat);
  topSeal.position.set(-0.04, 0.48, -0.85);
  root.add(topSeal);

  // Left A-pillar (tucked wide to far left edge for massive panoramic view)
  const pillarGeo = new THREE.BoxGeometry(0.082, 1.18, 0.11);
  const pL = new THREE.Mesh(pillarGeo, headlinerMat);
  pL.position.set(-1.14, 0.06, -0.78);
  pL.rotation.z = -0.22;
  root.add(pL);

  // Right A-pillar (framing the driver-side window & right wing mirror just like reference!)
  const pR = new THREE.Mesh(new THREE.BoxGeometry(0.095, 1.18, 0.13), headlinerMat);
  pR.position.set(0.62, 0.06, -0.76);
  pR.rotation.z = 0.24;
  root.add(pR);

  // Right interior door sill, trim card & window frame
  const doorSillR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.92), dashMat);
  doorSillR.position.set(0.96, -0.34, -0.52);
  doorSillR.rotation.y = 0.22;
  const doorFrameTopR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), headlinerMat);
  doorFrameTopR.position.set(0.84, 0.46, -0.45);
  doorFrameTopR.rotation.y = 0.22;
  root.add(doorSillR, doorFrameTopR);

  // Right Exterior Wing Mirror (beveled aerodynamic housing outside right A-pillar)
  const wingMirrorGroup = new THREE.Group();
  wingMirrorGroup.position.set(0.88, -0.1, -0.74);
  wingMirrorGroup.rotation.y = -0.18;
  const wmShape = new THREE.Shape();
  wmShape.moveTo(-0.145, -0.068);
  wmShape.quadraticCurveTo(0, -0.086, 0.145, -0.062);
  wmShape.quadraticCurveTo(0.168, 0.01, 0.125, 0.072);
  wmShape.quadraticCurveTo(0, 0.092, -0.13, 0.072);
  wmShape.quadraticCurveTo(-0.165, 0.01, -0.145, -0.068);
  const wmShellGeo = new THREE.ExtrudeGeometry(wmShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3,
  });
  wmShellGeo.translate(0, 0, -0.028);
  const wmShell = new THREE.Mesh(wmShellGeo, trimMat);
  const wmGlassGeo = new THREE.ShapeGeometry(wmShape);
  wmGlassGeo.scale(0.86, 0.84, 1);
  // Normalize UVs [0..1] for clean reflection mapping
  const wmUv = wmGlassGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < wmUv.count; i++) {
    const ux = (wmUv.getX(i) + 0.145) / 0.29;
    const uy = (wmUv.getY(i) + 0.075) / 0.15;
    wmUv.setXY(i, 1 - THREE.MathUtils.clamp(ux, 0, 1), THREE.MathUtils.clamp(uy, 0, 1));
  }
  const wmGlass = new THREE.Mesh(wmGlassGeo, mirrorMat);
  wmGlass.position.z = 0.036;
  const wmStalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), trimMat);
  wmStalk.position.set(-0.16, -0.04, 0);
  wmStalk.rotation.z = 0.28;
  wingMirrorGroup.add(wmShell, wmGlass, wmStalk);
  root.add(wingMirrorGroup);

  // Interior Rearview Mirror (top-left of driver's center, exact position of reference!)
  const rvGroup = new THREE.Group();
  rvGroup.position.set(-0.46, 0.305, -0.68);
  const rvStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.14, 8), trimMat);
  rvStem.position.set(0, 0.1, -0.02);
  rvStem.rotation.x = 0.35;
  const rvHousing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.098, 0.034), trimMat);
  const rvGlassGeo = new THREE.PlaneGeometry(0.352, 0.076);
  const rvUv = rvGlassGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < rvUv.count; i++) {
    rvUv.setX(i, 1 - rvUv.getX(i));
  }
  const rvGlass = new THREE.Mesh(rvGlassGeo, mirrorMat);
  rvGlass.position.z = 0.019;
  const rvTab = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.024), darkRecessMat);
  rvTab.position.set(0, -0.055, 0.006);
  rvGroup.add(rvStem, rvHousing, rvGlass, rvTab);
  root.add(rvGroup);

  // === 8. PHOTOREALISTIC GLSL WINDSHIELD RAIN DROPLETS + WIPER SWEEP ARCS ===
  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uWiperAngle: { value: 0 },
      uSpeed: { value: 0 },
      uRain: { value: 0.9 },
      uWind: { value: 0.6 },
      uAtomicGlow: { value: 0 },
      uLightning: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vLocal;
      void main() {
        // Plane spans x: -1.18..0.68, y: -0.18..0.52 centered at (-0.25, 0.17, -0.84)
        vLocal = position.xy + vec2(-0.25, 0.17);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vLocal;

      uniform float uTime;
      uniform float uWiperAngle;
      uniform float uSpeed;
      uniform float uRain;
      uniform float uWind;
      uniform float uAtomicGlow;
      uniform float uLightning;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      // Crisp refractive glass raindrops with specular crescent rim & running rivulet trail
      vec2 rainLayer(vec2 uv, float t, float scaleX, float scaleY) {
        vec2 aspect = vec2(scaleX, scaleY);
        vec2 gv = fract(uv * aspect) - 0.5;
        vec2 id = floor(uv * aspect);
        float n = hash21(id);
        float spd = 0.24 + n * 0.34;
        float tt = t * spd + n * 12.0;

        float sway = sin(uv.y * 16.0 + n * 9.0) * 0.14;
        float dropY = -0.36 + 0.72 * (1.0 - fract(tt));
        vec2 pos = vec2((n - 0.5) * 0.58 + sway, dropY);
        vec2 d = gv - pos;
        d.x *= 1.45;
        float dist = length(d);

        float dropBody = smoothstep(0.16, 0.04, dist);
        // Bright upper-edge specular highlight rim like wet airport lights refracting inside droplets
        float rim = smoothstep(0.15, 0.10, dist) * smoothstep(0.05, 0.10, dist) * smoothstep(-0.05, 0.12, d.y);

        float trailMask = step(dropY, gv.y) * smoothstep(0.46, 0.0, gv.y - dropY);
        float trail = smoothstep(0.068, 0.015, abs(d.x)) * trailMask * 0.42;

        return vec2(max(dropBody * 0.85, trail), rim * 1.4);
      }

      // Dense clinging stationary beads across glass (heaviest near corners & edges!)
      vec2 clingingBeads(vec2 uv, float t) {
        vec2 p = uv * vec2(46.0, 28.0);
        vec2 gv = fract(p) - 0.5;
        vec2 id = floor(p);
        float n = hash21(id);
        if (n < 0.32) return vec2(0.0);
        float pulse = smoothstep(0.0, 0.25, fract(n * 9.1 + t * 0.05));
        float r = mix(0.06, 0.22, n) * (0.6 + 0.4 * pulse);
        vec2 offs = vec2(hash21(id + 3.1) - 0.5, hash21(id - 4.7) - 0.5) * 0.52;
        vec2 d = gv - offs;
        float dist = length(d);
        float body = smoothstep(r, r * 0.25, dist);
        float spec = smoothstep(r * 0.9, r * 0.55, dist) * smoothstep(0.0, r * 0.55, d.y);
        return vec2(body * 0.72, spec * 1.1);
      }

      // Physical wiper clearing arcs matching both 3D blades
      float wiperWetness(vec2 p, vec2 pivot, float wAngle) {
        vec2 rel = p - pivot;
        float dist = length(rel);
        if (dist < 0.06 || dist > 0.72) return 1.0;
        float ang = atan(rel.y, rel.x); // 0 = right, PI/2 = up
        float sweepMin = 0.04;
        float sweepMax = 2.38;
        if (ang < sweepMin - 0.06 || ang > sweepMax + 0.06) return 1.0;
        float bladeAng = 1.65 + wAngle * 0.72;
        float diff = abs(ang - bladeAng);
        float freshlyWiped = 1.0 - smoothstep(0.03, 0.36, diff);
        float zonePartial = 0.62 * smoothstep(sweepMin, sweepMin + 0.14, ang) * (1.0 - smoothstep(sweepMax - 0.14, sweepMax, ang));
        return clamp(1.0 - max(freshlyWiped * 0.94, zonePartial * 0.7), 0.06, 1.0);
      }

      void main() {
        vec2 p = vLocal;
        float spd = clamp(uSpeed / 220.0, 0.0, 1.0);
        // Wind pushes angled streaks gently outward/sideways
        vec2 uv = p + vec2(p.y * (0.08 + uWind * 0.16), 0.0);

        // Concentrate heavy beads along outer perimeter, upper header & A-pillar corners!
        float nx = (p.x + 0.25) / 0.93;
        float ny = (p.y - 0.17) / 0.35;
        float edgeMask = smoothstep(0.28, 0.96, length(vec2(nx * 0.92, ny * 0.85)));

        float t = uTime * (1.0 + spd * 1.15);
        vec2 r1 = rainLayer(uv, t, 12.0, 8.0);
        vec2 r2 = rainLayer(uv + vec2(0.41, 0.23), t * 1.28, 22.0, 14.0) * 0.78;
        vec2 b = clingingBeads(uv, uTime) * (0.55 + edgeMask * 1.15);

        float wL = wiperWetness(p, vec2(-0.68, -0.17), uWiperAngle);
        float wR = wiperWetness(p, vec2(-0.08, -0.17), uWiperAngle);
        float wet = min(wL, wR);

        float density = (max(max(r1.x, r2.x), b.x)) * mix(0.22, 1.0, edgeMask) * (0.42 + 0.58 * wet) * (0.65 + 0.55 * uRain);
        float spec = (max(max(r1.y, r2.y), b.y)) * (0.35 + 0.65 * edgeMask) * (0.35 + 0.65 * wet);

        // Subtle atmospheric storm tint + crisp glints from lightning, headlights & Godzilla breath
        vec3 baseCol = vec3(0.55, 0.66, 0.80) * (0.38 + uLightning * 1.1);
        baseCol += vec3(0.95, 0.98, 1.0) * spec * (0.75 + uLightning * 1.25);
        baseCol += vec3(0.16, 0.74, 1.0) * uAtomicGlow * 0.78;
        // Subtle warm ground reflection near lower windshield cowl
        baseCol += vec3(1.0, 0.86, 0.62) * smoothstep(0.05, -0.22, p.y) * density * 0.3;

        float fogBorder = smoothstep(0.76, 1.05, max(abs(nx), abs(ny))) * 0.24;
        float alpha = clamp(density * 0.58 + spec * 0.42 + fogBorder * (0.5 + 0.5 * wet), 0.0, 0.78);
        gl_FragColor = vec4(baseCol, alpha);
      }
    `,
  });
  const rainPane = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.72), rainMat);
  rainPane.position.set(-0.25, 0.17, -0.84);
  rainPane.renderOrder = 2;
  root.add(rainPane);

  // === 9. LONG REALISTIC DUAL 3D WIPER BLADES ===
  const makeWiper = (pivotX: number, bladeLen: number) => {
    const g = new THREE.Group();
    g.position.set(pivotX, -0.155, -0.815);
    const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.025, 10), darkRecessMat);
    baseCap.rotation.x = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(bladeLen * 0.58, 0.012, 0.012), trimMat);
    arm.position.set(bladeLen * 0.29, 0.012, 0.004);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeLen * 0.78, 0.014, 0.016), darkRecessMat);
    blade.position.set(bladeLen * 0.62, 0.014, 0.008);
    g.add(baseCap, arm, blade);
    return g;
  };
  const wiperLeft = makeWiper(-0.68, 0.56);
  const wiperRight = makeWiper(-0.08, 0.62);
  root.add(wiperLeft, wiperRight);

  // ---------- Live Cluster & Triple Center Gauge Rendering ----------
  let lastDraw = 0;

  const drawClusterAndTri = (s: CockpitTelemetry) => {
    // 1. Main BNR32 1024×384 Instrument Cluster (left mini gauges, central Tacho, right Speedo, Temp!)
    const ctx = clusterCtx;
    ctx.fillStyle = '#06080b';
    ctx.fillRect(0, 0, 1024, 384);

    // Subtle carbon-matte inner mask ring
    const gMask = ctx.createLinearGradient(0, 0, 0, 384);
    gMask.addColorStop(0, '#0f1318');
    gMask.addColorStop(1, '#040507');
    ctx.fillStyle = gMask;
    ctx.beginPath();
    ctx.roundRect(12, 12, 1000, 360, 48);
    ctx.fill();

    // Left mini stacked gauges: Oil Pressure (top) & Fuel (bottom)
    drawAnalogGauge(ctx, 118, 126, 56, 0.58 + (s.rpm / 9000) * 0.24, 1, 'OIL', {
      majorStep: 0.5, minorDivs: 2, showNums: false, needleColor: '#ff4b3a',
    });
    drawAnalogGauge(ctx, 118, 266, 56, 0.72, 1, 'FUEL', {
      majorStep: 0.5, minorDivs: 2, showNums: false, needleColor: '#ff4b3a',
    });

    // Big Center-Left Iconic BNR32 Tachometer (0–9 × 1000 RPM, redline 7.5k–9k!)
    drawAnalogGauge(ctx, 358, 194, 152, s.rpm, 9000, 'x1000 r/min', {
      redlineFrom: 7500, majorStep: 1000, minorDivs: 2, unitDiv: 1000, numScale: 0.19,
    });

    // Big Center-Right Speedometer (0–240 km/h)
    drawAnalogGauge(ctx, 686, 194, 152, s.speedKmh, 240, 'km/h', {
      majorStep: 40, minorDivs: 2, unitDiv: 1, numScale: 0.165,
    });
    // Authentic tiny odometer box inside lower speedometer
    ctx.fillStyle = '#0f141a';
    ctx.fillRect(634, 294, 104, 24);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(634, 294, 104, 24);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 15px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('084217', 686, 306);

    // Right mini gauge: Water Temp
    drawAnalogGauge(ctx, 908, 262, 56, 0.48 + s.damageStage * 0.14, 1, 'TEMP', {
      redlineFrom: 0.82, majorStep: 0.5, minorDivs: 2, showNums: false, needleColor: '#ff4b3a',
    });

    // Tiny glowing warning indicator dots across top bridge (CHK / BRK / ATTESA)
    const warn = (x: number, y: number, col: string, on: boolean) => {
      if (!on) return;
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    };
    warn(522, 118, '#f59e0b', s.damageStage >= 2);
    warn(522, 146, '#ef4444', s.handbrake || s.brake > 0.4);
    warn(522, 174, '#38bdf8', s.isDrifting);

    clusterTex.needsUpdate = true;

    // 2. Iconic Center Triple Gauges (Boost / Oil Temp / Volt)
    triCtx.fillStyle = '#0b0e12';
    triCtx.fillRect(0, 0, 512, 170);
    const boostVal = 0.25 + Math.min(1, s.throttle * 0.65 + (s.rpm / 9000) * 0.35) * 0.7;
    drawAnalogGauge(triCtx, 92, 85, 68, boostVal, 1, 'BOOST', {
      redlineFrom: 0.84, majorStep: 0.5, minorDivs: 2, showNums: false, needleColor: '#ff3b2f',
    });
    drawAnalogGauge(triCtx, 256, 85, 68, 0.45 + s.damageStage * 0.15, 1, 'OIL T', {
      redlineFrom: 0.82, majorStep: 0.5, minorDivs: 2, showNums: false, needleColor: '#ff3b2f',
    });
    drawAnalogGauge(triCtx, 420, 85, 68, 0.64 + (s.throttle * 0.08), 1, 'VOLT', {
      majorStep: 0.5, minorDivs: 2, showNums: false, needleColor: '#ff3b2f',
    });
    triTex.needsUpdate = true;
  };

  const setMirrorTexture = (tex: THREE.Texture | null) => {
    const nextMap = tex ?? fallbackMirrorTex;
    if (mirrorMat.map !== nextMap) {
      mirrorMat.map = nextMap;
      mirrorMat.needsUpdate = true;
    }
  };

  const update = (s: CockpitTelemetry) => {
    steeringWheel.rotation.z = -s.steerVisual * 1.45;
    // Sweep both long wiper blades cleanly diagonally across the glass just like reference!
    wiperLeft.rotation.z = 1.65 + s.wiperAngle * 0.72;
    wiperRight.rotation.z = 1.65 + s.wiperAngle * 0.72;

    // Shifter & pedals respond smoothly
    const shiftTiltZ = s.gear < 0 ? 0.16 : s.gear <= 2 ? -0.1 : s.gear >= 5 ? 0.12 : 0;
    const shiftTiltX = s.gear % 2 === 1 ? -0.1 : 0.1;
    shifterGroup.rotation.set(shiftTiltX, 0, shiftTiltZ);
    brakePedal.rotation.x = -s.brake * 0.35;
    throttlePedal.rotation.x = -s.throttle * 0.38;

    // Rain droplet & wiper clearing shader uniforms
    rainMat.uniforms.uTime.value = s.time;
    rainMat.uniforms.uWiperAngle.value = s.wiperAngle;
    rainMat.uniforms.uSpeed.value = s.speedKmh;
    rainMat.uniforms.uRain.value = s.rainIntensity ?? 0.9;
    rainMat.uniforms.uWind.value = s.windStrength ?? 0.6;
    rainMat.uniforms.uAtomicGlow.value = s.atomicGlow;
    rainMat.uniforms.uLightning.value = s.lightningFlash;

    // Dynamic interior storm light highlights from lightning & Godzilla breath
    const flash = s.lightningFlash * 3.4;
    const atomic = s.atomicGlow * 2.2;
    cabinStormFlash.color.setHex(flash > 0.45 ? 0xdbeafe : 0x38bdf8);
    cabinStormFlash.intensity = 0.25 + flash + atomic;
    windshieldLight.intensity = 0.65 + flash * 0.85 + atomic * 0.45;
    cabinAmbient.intensity = 0.56 + flash * 0.22;

    // Slight chassis vibration scaled to road speed
    const vib = (s.speedKmh / 240) * 0.0038;
    root.position.y = Math.sin(s.time * 54) * vib;

    // Refresh live cluster + triple gauges at ~30 Hz
    const now = performance.now();
    if (now - lastDraw > 32) {
      lastDraw = now;
      drawClusterAndTri(s);
    }
  };

  const dispose = () => {
    leather.map.dispose();
    leather.bumpMap.dispose();
    gloveMaps.map.dispose();
    gloveMaps.bumpMap.dispose();
    hornTex.dispose();
    skylineTex.dispose();
    fallbackMirrorTex.dispose();
    clusterTex.dispose();
    triTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
  };

  return { root, steeringWheel, wiperLeft, wiperRight, setMirrorTexture, update, dispose };
}
