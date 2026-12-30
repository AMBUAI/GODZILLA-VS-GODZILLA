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
  update: (state: CockpitTelemetry) => void;
  dispose: () => void;
}

function makeLeatherTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#12161f';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 14 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural windshield rain is rendered via custom GLSL shader in buildCockpitRig().

function makeGtrHornTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GT', 64, 48);
  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('R', 64, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRadioTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d1118';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 120);
  // Amber/cyan retro LCD frequency bar
  ctx.fillStyle = '#082f49';
  ctx.fillRect(20, 18, 152, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('89.9 FM  SKYLINE', 28, 41);
  // Buttons
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i === 0 ? '#ef4444' : '#1e293b';
    ctx.fillRect(20 + i * 26, 72, 20, 18);
  }
  // Volume knob
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(214, 52, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(198, 92, 32, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawAnalogDial(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  value: number,
  maxVal: number,
  label: string,
  redlineFrom?: number,
  majorStep = 40
): void {
  const startA = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;

  // Dial face
  ctx.save();
  const bg = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#030712');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Optional redline arc
  if (redlineFrom !== undefined) {
    const rlA = startA + (redlineFrom / maxVal) * sweep;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 9, rlA, startA + sweep);
    ctx.stroke();
  }

  // Ticks & numerals
  const steps = Math.round(maxVal / (majorStep / 2));
  for (let i = 0; i <= steps; i++) {
    const v = (i / steps) * maxVal;
    const a = startA + (v / maxVal) * sweep;
    const isMajor = i % 2 === 0;
    const inner = r - (isMajor ? 16 : 9);
    ctx.strokeStyle = redlineFrom !== undefined && v >= redlineFrom ? '#f87171' : '#e2e8f0';
    ctx.lineWidth = isMajor ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.stroke();

    if (isMajor && r > 40) {
      ctx.fillStyle = redlineFrom !== undefined && v >= redlineFrom ? '#fca5a5' : '#cbd5e1';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const txt = maxVal > 100 ? String(Math.round(v)) : String(Math.round(v / 1000));
      ctx.fillText(txt, cx + Math.cos(a) * (r - 28), cy + Math.sin(a) * (r - 28));
    }
  }

  // Label
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.45);

  // Glowing needle
  const frac = Math.max(0, Math.min(1, value / maxVal));
  const na = startA + frac * sweep;
  ctx.strokeStyle = '#ff4438';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
  ctx.lineTo(cx + Math.cos(na) * (r - 12), cy + Math.sin(na) * (r - 12));
  ctx.stroke();

  // Center cap
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * High-detail First-Person Nissan Skyline GT-R R32 cockpit attached to the camera.
 * Features contoured leatherette dash, working live 240 km/h speedo + RPM + gear + warning lights,
 * visual-only fuel/temp gauges, AC vents, center console & audio head unit, animated shifter & handbrake,
 * 3-spoke GT-R steering wheel with stalks, bucket seats & belts, door panels & side mirrors,
 * rearview mirror, headliner, pedals, twin 3D wipers, windshield rain streaks, and atomic/lightning glow.
 */
export function buildCockpitRig(): CockpitRig {
  const root = new THREE.Group();
  root.visible = false;

  const leatherTex = makeLeatherTexture();
  const hornTex = makeGtrHornTexture();
  const radioTex = makeRadioTexture();

  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leatherTex,
    roughness: 0.78,
    metalness: 0.1,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x202734, roughness: 0.45, metalness: 0.42 });
  const aluminumMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 });
  const darkFabricMat = new THREE.MeshStandardMaterial({ color: 0x0e1117, roughness: 0.92, metalness: 0.04 });
  const redAccentMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.5, roughness: 0.35 });
  const mirrorGlassMat = new THREE.MeshStandardMaterial({ color: 0x0a1c30, roughness: 0.08, metalness: 0.9, emissive: 0x0a2540, emissiveIntensity: 0.45 });

  // Dynamic cockpit interior illumination (lightning & Godzilla blue atomic breath reflections!)
  const cabinLight = new THREE.PointLight(0x38bdf8, 0.45, 4.2, 1.4);
  cabinLight.position.set(0, 0.28, -0.3);
  root.add(cabinLight);

  const dashRimLight = new THREE.DirectionalLight(0x93c5fd, 0.35);
  dashRimLight.position.set(0.3, 0.6, -1.0);
  root.add(dashRimLight);

  // === Contoured Multi-Piece R32 Dashboard ===
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 0.56), dashMat);
  dashUpper.position.set(0, -0.36, -0.8);
  dashUpper.rotation.x = 0.12;
  root.add(dashUpper);

  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.36, 0.48), dashMat);
  dashLower.position.set(0, -0.58, -0.74);
  root.add(dashLower);

  // Driver-focused R32 curved instrument binnacle hood
  const binnacleShape = new THREE.Shape();
  binnacleShape.moveTo(-0.37, -0.14);
  binnacleShape.lineTo(-0.34, 0.12);
  binnacleShape.quadraticCurveTo(0, 0.19, 0.34, 0.12);
  binnacleShape.lineTo(0.37, -0.14);
  binnacleShape.closePath();
  const binnacleGeo = new THREE.ExtrudeGeometry(binnacleShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  binnacleGeo.translate(0, 0, -0.16);
  const clusterHood = new THREE.Mesh(binnacleGeo, dashMat);
  clusterHood.position.set(0, -0.24, -0.72);
  root.add(clusterHood);

  // Dark inner recess inside binnacle
  const clusterRecess = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.26), darkFabricMat);
  clusterRecess.position.set(0, -0.245, -0.565);
  root.add(clusterRecess);

  // === LIVE WORKING R32 INSTRUMENT CLUSTER (512×256 CanvasTexture!) ===
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 512;
  clusterCanvas.height = 256;
  const clusterCtx = clusterCanvas.getContext('2d')!;
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const clusterScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.24),
    new THREE.MeshBasicMaterial({ map: clusterTex })
  );
  clusterScreen.position.set(0, -0.242, -0.556);
  root.add(clusterScreen);

  // === Sculpted AC Vents (left, center pair, right) ===
  const makeVent = (vx: number, vy: number, vz: number, vw: number, vh: number) => {
    const g = new THREE.Group();
    g.position.set(vx, vy, vz);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(vw, vh, 0.03), trimMat);
    const recess = new THREE.Mesh(new THREE.BoxGeometry(vw * 0.88, vh * 0.78, 0.035), darkFabricMat);
    g.add(housing, recess);
    for (let i = -1; i <= 1; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(vw * 0.84, 0.006, 0.042), aluminumMat);
      slat.position.y = i * (vh * 0.22);
      g.add(slat);
    }
    return g;
  };
  root.add(
    makeVent(-0.56, -0.32, -0.54, 0.16, 0.09),
    makeVent(-0.22, -0.39, -0.535, 0.15, 0.075),
    makeVent(0.22, -0.39, -0.535, 0.15, 0.075),
    makeVent(0.62, -0.32, -0.54, 0.16, 0.09)
  );

  // === Center Console + Radio Head Unit + Gear Selector + Handbrake ===
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(-0.46, -0.52, -0.62);
  consoleGroup.rotation.y = 0.2;
  const consoleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.28), dashMat);
  const radioFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.13),
    new THREE.MeshBasicMaterial({ map: radioTex })
  );
  radioFace.position.set(0, 0.06, 0.143);
  consoleGroup.add(consoleFrame, radioFace);
  root.add(consoleGroup);

  // Lower center tunnel + 5-speed shifter
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.86), dashMat);
  tunnel.position.set(-0.46, -0.68, -0.32);
  root.add(tunnel);

  const shifterGroup = new THREE.Group();
  shifterGroup.position.set(-0.44, -0.56, -0.44);
  const boot = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.1, 8), darkFabricMat);
  boot.position.y = 0.04;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.13, 8), aluminumMat);
  rod.position.y = 0.1;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), trimMat);
  knob.position.y = 0.165;
  knob.scale.set(1, 1.15, 1);
  shifterGroup.add(boot, rod, knob);
  root.add(shifterGroup);

  // Handbrake lever
  const handbrakeGroup = new THREE.Group();
  handbrakeGroup.position.set(-0.49, -0.56, -0.24);
  const hbGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.24), trimMat);
  hbGrip.position.set(0, 0.03, -0.08);
  const hbButton = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.03, 8), aluminumMat);
  hbButton.rotation.x = Math.PI / 2;
  hbButton.position.set(0, 0.03, -0.205);
  handbrakeGroup.add(hbGrip, hbButton);
  root.add(handbrakeGroup);

  // === Animated Metallic Foot Pedals (Clutch, Brake, Throttle) ===
  const pedalGroup = new THREE.Group();
  pedalGroup.position.set(0, -0.74, -0.66);
  const clutchPedal = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.018), aluminumMat);
  clutchPedal.position.set(-0.14, 0, 0);
  const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.018), aluminumMat);
  brakePedal.position.set(-0.02, 0, 0);
  const throttlePedal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.018), aluminumMat);
  throttlePedal.position.set(0.11, -0.01, 0);
  pedalGroup.add(clutchPedal, brakePedal, throttlePedal);
  root.add(pedalGroup);

  // === Steering Column, Stalks & Authentic 3-Spoke GT-R Steering Wheel ===
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.22, 12), dashMat);
  column.rotation.x = Math.PI / 2 - 0.24;
  column.position.set(0, -0.35, -0.62);
  root.add(column);

  // Indicator & wiper stalks
  const stalkGeo = new THREE.CylinderGeometry(0.008, 0.01, 0.14, 6);
  stalkGeo.rotateZ(Math.PI / 2);
  const stalkL = new THREE.Mesh(stalkGeo, trimMat);
  stalkL.position.set(-0.12, -0.31, -0.57);
  stalkL.rotation.z = -0.15;
  const stalkR = new THREE.Mesh(stalkGeo, trimMat);
  stalkR.position.set(0.12, -0.31, -0.57);
  stalkR.rotation.z = 0.15;
  root.add(stalkL, stalkR);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, -0.33, -0.51);
  steeringWheel.rotation.x = -0.24;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.023, 12, 32), darkFabricMat);
  const topMarker = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 8, 8, 0.14), redAccentMat);
  topMarker.rotation.z = Math.PI / 2 - 0.07;
  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.018), trimMat);
  spokeL.position.set(-0.095, -0.01, 0);
  spokeL.rotation.z = 0.08;
  const spokeR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.018), trimMat);
  spokeR.position.set(0.095, -0.01, 0);
  spokeR.rotation.z = -0.08;
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.175, 0.018), trimMat);
  spokeB.position.set(0, -0.095, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.04, 18), trimMat);
  hub.rotation.x = Math.PI / 2;
  const badge = new THREE.Mesh(
    new THREE.CircleGeometry(0.038, 18),
    new THREE.MeshBasicMaterial({ map: hornTex })
  );
  badge.position.z = 0.022;
  steeringWheel.add(rim, topMarker, spokeL, spokeR, spokeB, hub, badge);

  // Subtle driver hands gripping wheel at 9 & 3 o'clock in 1st-person view
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.85, metalness: 0.08 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.9 });
  const makeHand = (xSign: number) => {
    const h = new THREE.Group();
    h.position.set(xSign * 0.185, 0, 0.015);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.095, 0.056), gloveMat);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.28, 8), cuffMat);
    arm.position.set(xSign * 0.08, -0.13, 0.09);
    arm.rotation.set(0.9, 0, xSign * -0.45);
    h.add(palm, arm);
    return h;
  };
  steeringWheel.add(makeHand(-1), makeHand(1));
  root.add(steeringWheel);

  // === Bolstered Seats, Seat Belts & Door Panels ===
  const passengerSeatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.12), darkFabricMat);
  passengerSeatBack.position.set(-0.98, -0.34, -0.14);
  passengerSeatBack.rotation.y = 0.12;
  const seatBeltStrap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.012), trimMat);
  seatBeltStrap.position.set(-0.88, -0.2, -0.26);
  seatBeltStrap.rotation.z = -0.32;
  root.add(passengerSeatBack, seatBeltStrap);

  const doorPanelL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 1.1), dashMat);
  doorPanelL.position.set(-1.12, -0.38, -0.46);
  const doorPanelR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 1.1), dashMat);
  doorPanelR.position.set(0.92, -0.38, -0.46);
  const doorHandleR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.11), aluminumMat);
  doorHandleR.position.set(0.84, -0.25, -0.52);
  root.add(doorPanelL, doorPanelR, doorHandleR);

  // === Headliner, Angled A-Pillars & Side Mirrors ===
  const header = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 0.42), darkFabricMat);
  header.position.set(0, 0.54, -0.82);
  root.add(header);

  const pillarGeo = new THREE.BoxGeometry(0.085, 1.18, 0.11);
  const pL = new THREE.Mesh(pillarGeo, darkFabricMat);
  pL.position.set(-0.98, 0.06, -0.78);
  pL.rotation.z = -0.19;
  const pR = new THREE.Mesh(pillarGeo, darkFabricMat);
  pR.position.set(0.86, 0.06, -0.78);
  pR.rotation.z = 0.19;
  root.add(pL, pR);

  // Side mirrors visible outside A-pillars!
  const makeSideMirror = (mx: number) => {
    const g = new THREE.Group();
    g.position.set(mx, -0.06, -0.76);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), trimMat);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.09), mirrorGlassMat);
    glass.position.z = 0.032;
    g.add(shell, glass);
    return g;
  };
  root.add(makeSideMirror(-1.08), makeSideMirror(0.98));

  // Rearview mirror suspended from center windshield header
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.13, 0.018), trimMat);
  stem.position.set(-0.1, 0.42, -0.68);
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.088, 0.032), trimMat);
  mirrorFrame.position.set(-0.1, 0.34, -0.66);
  const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.285, 0.068), mirrorGlassMat);
  mirrorGlass.position.set(-0.1, 0.34, -0.642);
  root.add(stem, mirrorFrame, mirrorGlass);

  // Photorealistic GLSL windshield rain with clinging droplets, running rivulets & physical wiper clearing arcs!
  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uWiperAngle: { value: 0 },
      uSpeed: { value: 0 },
      uRain: { value: 0.85 },
      uWind: { value: 0.6 },
      uAtomicGlow: { value: 0 },
      uLightning: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vLocal;
      void main() {
        // Plane is 2.1 x 1.05 centered at (0, 0.1, -0.86)
        vLocal = position.xy + vec2(0.0, 0.1);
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
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      // Single layer of sliding droplets + trailing wet rivulet
      float dropLayer(vec2 uv, float t, float scale) {
        vec2 aspect = vec2(scale * 1.9, scale);
        vec2 gv = fract(uv * aspect) - 0.5;
        vec2 id = floor(uv * aspect);
        float n = hash21(id);
        float tt = t * (0.65 + n * 0.65) + n * 6.2831;

        // Lateral wind/speed sway as droplet glides down glass
        float sway = sin(uv.y * 14.0 + n * 10.0) * 0.14;
        float dropY = -0.35 + 0.7 * (1.0 - fract(tt * 0.22));
        vec2 pos = vec2((n - 0.5) * 0.55 + sway, dropY);
        vec2 d = gv - pos;
        d.x *= 1.6;
        float drop = smoothstep(0.16, 0.04, length(d));

        // Thin trailing wet rivulet above the sliding bead
        float trailMask = step(dropY, gv.y) * smoothstep(0.45, 0.0, gv.y - dropY);
        float trail = smoothstep(0.075, 0.015, abs(d.x)) * trailMask * 0.55;
        return max(drop, trail);
      }

      // Clinging static micro-beads that shimmer in headlights/lightning
      float staticBeads(vec2 uv, float t) {
        vec2 p = uv * vec2(44.0, 26.0);
        vec2 gv = fract(p) - 0.5;
        vec2 id = floor(p);
        float n = hash21(id);
        float pulse = fract(n * 7.3 + t * 0.08);
        float r = mix(0.05, 0.18, smoothstep(0.0, 0.3, pulse));
        vec2 offs = vec2(hash21(id + 1.7) - 0.5, hash21(id - 2.9) - 0.5) * 0.52;
        return smoothstep(r, r * 0.25, length(gv - offs)) * step(0.42, n);
      }

      // Compute cleared factor (0 = freshly wiped, 1 = wet) for a single wiper pivot
      float wiperWetness(vec2 p, vec2 pivot, float wAngle) {
        vec2 rel = p - pivot;
        float dist = length(rel);
        // Blade arm covers ~0.07m to ~0.52m from pivot
        if (dist < 0.07 || dist > 0.53) return 1.0;
        float ang = atan(rel.y, rel.x); // 0 = right, PI/2 = up
        float sweepMin = 0.02;
        float sweepMax = 2.08;
        if (ang < sweepMin - 0.05 || ang > sweepMax + 0.05) return 1.0;
        float diff = abs(ang - wAngle);
        // Smooth clear wake right behind the active wiper blade, slowly re-wetting
        float bladeClear = 1.0 - smoothstep(0.04, 0.22, diff);
        float zoneClear = 0.58 * smoothstep(sweepMin, sweepMin + 0.1, ang) * (1.0 - smoothstep(sweepMax - 0.1, sweepMax, ang));
        return clamp(1.0 - max(bladeClear * 0.92, zoneClear * 0.55), 0.08, 1.0);
      }

      void main() {
        vec2 p = vLocal;
        float spd = clamp(uSpeed / 200.0, 0.0, 1.0);
        // Wind pushes rain streaks subtly across the glass
        vec2 uv = p + vec2(p.y * (0.12 + uWind * 0.18), 0.0);

        float t = uTime * (1.0 + spd * 1.15);
        float d1 = dropLayer(uv, t, 9.0);
        float d2 = dropLayer(uv + vec2(0.37, 0.19), t * 1.32, 16.0) * 0.72;
        float beads = staticBeads(uv, uTime) * 0.65;

        // Wetness mask from both physical windshield wipers
        float wL = wiperWetness(p, vec2(-0.52, -0.27), uWiperAngle);
        float wR = wiperWetness(p, vec2(0.06, -0.27), uWiperAngle);
        float wet = min(wL, wR);

        float water = (max(max(d1, d2), beads)) * wet * (0.55 + 0.65 * uRain);
        // Subtle condensation edge mist around outer windshield border
        float edgeDist = max(abs(p.x) / 1.05, abs(p.y - 0.1) / 0.525);
        float fogRim = smoothstep(0.66, 1.02, edgeDist) * 0.18 * (0.6 + 0.4 * uRain);

        // Glass reflections react to Godzilla atomic blue light, lightning & headlights
        vec3 baseCol = vec3(0.66, 0.80, 0.95) * (0.38 + uLightning * 0.95);
        baseCol += vec3(0.14, 0.72, 1.0) * uAtomicGlow * 0.85;
        baseCol += vec3(1.0, 0.94, 0.80) * smoothstep(0.15, -0.35, p.y) * 0.16;

        float alpha = clamp(water * 0.52 + fogRim * (0.55 + 0.45 * wet), 0.0, 0.68);
        gl_FragColor = vec4(baseCol, alpha);
      }
    `,
  });
  const rainPane = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.05), rainMat);
  rainPane.position.set(0, 0.1, -0.86);
  rainPane.renderOrder = 10;
  root.add(rainPane);

  // === Working 3D Twin Windshield Wipers ===
  const makeWiper = (pivotX: number) => {
    const g = new THREE.Group();
    g.position.set(pivotX, -0.27, -0.82);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.014), trimMat);
    arm.position.set(0.12, 0.02, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.018), darkFabricMat);
    blade.position.set(0.28, 0.02, 0.008);
    g.add(arm, blade);
    return g;
  };
  const wiperLeft = makeWiper(-0.52);
  const wiperRight = makeWiper(0.06);
  root.add(wiperLeft, wiperRight);

  let lastClusterDraw = 0;

  const drawCluster = (s: CockpitTelemetry) => {
    const ctx = clusterCtx;
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, 512, 256);

    // Subtle glowing amber/blue R32 perimeter line
    ctx.strokeStyle = s.atomicGlow > 0.25 ? '#38bdf8' : '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 248);

    // Fuel & Temp visual-only side mini-dials (no fuel gameplay mechanic)
    drawAnalogDial(ctx, 50, 178, 36, 0.72, 1, 'FUEL');
    drawAnalogDial(ctx, 462, 178, 36, 0.48 + (s.damageStage * 0.14), 1, 'TEMP', 0.82);

    // Main Speedometer (0–240 km/h)
    drawAnalogDial(ctx, 162, 128, 86, s.speedKmh, 240, 'km/h', undefined, 40);

    // Main Tachometer (0–9000 RPM, redline at 8000!)
    drawAnalogDial(ctx, 350, 128, 86, s.rpm, 9000, 'x1000 RPM', 8000, 2000);

    // Center Digital Gear & Speed Box
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(228, 52, 56, 72);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(228, 52, 56, 72);
    const gearTxt = s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : String(s.gear);
    ctx.fillStyle = s.gear < 0 ? '#f87171' : '#f8fafc';
    ctx.font = 'bold 46px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gearTxt, 256, 89);

    // Digital km/h beneath gear
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(String(Math.round(s.speedKmh)).padStart(3, '0'), 256, 152);
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('KM/H', 256, 172);

    // Bottom Warning Lights
    const drawWarn = (wx: number, wy: number, label: string, active: boolean, col: string) => {
      ctx.fillStyle = active ? col : '#1e293b';
      ctx.fillRect(wx - 22, wy - 9, 44, 18);
      ctx.fillStyle = active ? '#020617' : '#475569';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, wx, wy);
    };
    drawWarn(210, 212, 'CHK', s.damageStage >= 2, '#f59e0b');
    drawWarn(256, 212, 'BRK', s.handbrake || s.brake > 0.4, '#ef4444');
    drawWarn(302, 212, 'ATT', s.isDrifting, '#38bdf8');

    clusterTex.needsUpdate = true;
  };

  const update = (s: CockpitTelemetry) => {
    steeringWheel.rotation.z = -s.steerVisual * 1.5;
    wiperLeft.rotation.z = s.wiperAngle;
    wiperRight.rotation.z = s.wiperAngle;

    // Shifter & handbrake response
    const shiftTiltZ = s.gear < 0 ? 0.16 : s.gear <= 2 ? -0.1 : s.gear >= 5 ? 0.12 : 0;
    const shiftTiltX = s.gear % 2 === 1 ? -0.12 : 0.12;
    shifterGroup.rotation.set(shiftTiltX, 0, shiftTiltZ);
    handbrakeGroup.rotation.x = s.handbrake ? 0.48 : 0.04;

    // Pedals press dynamically
    brakePedal.rotation.x = -s.brake * 0.35;
    throttlePedal.rotation.x = -s.throttle * 0.38;

    // Update GLSL windshield rain & physical wiper clearing uniforms
    rainMat.uniforms.uTime.value = s.time;
    rainMat.uniforms.uWiperAngle.value = s.wiperAngle;
    rainMat.uniforms.uSpeed.value = s.speedKmh;
    rainMat.uniforms.uRain.value = s.rainIntensity ?? 0.85;
    rainMat.uniforms.uWind.value = s.windStrength ?? 0.6;
    rainMat.uniforms.uAtomicGlow.value = s.atomicGlow;
    rainMat.uniforms.uLightning.value = s.lightningFlash;

    // Dynamic cabin lighting from Godzilla atomic breath & lightning!
    const blueBoost = s.atomicGlow * 2.2;
    const flashBoost = s.lightningFlash * 3.0;
    cabinLight.color.setHex(flashBoost > 0.6 ? 0xe0f2fe : 0x38bdf8);
    cabinLight.intensity = 0.4 + blueBoost + flashBoost;
    dashRimLight.intensity = 0.35 + blueBoost * 0.6 + flashBoost * 0.9;
    mirrorGlassMat.emissive.setHex(blueBoost > 0.5 ? 0x0ea5e9 : 0x0a2540);
    mirrorGlassMat.emissiveIntensity = 0.4 + blueBoost * 0.9 + flashBoost;

    // Slight cabin vibration scaled to real vehicle speed
    const vib = (s.speedKmh / 240) * 0.0045;
    root.position.y = Math.sin(s.time * 56) * vib;

    // Refresh live instrument canvas at ~30 Hz (silky & zero waste!)
    const now = performance.now();
    if (now - lastClusterDraw > 32) {
      lastClusterDraw = now;
      drawCluster(s);
    }
  };

  const dispose = () => {
    leatherTex.dispose();
    hornTex.dispose();
    radioTex.dispose();
    clusterTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
  };

  return { root, steeringWheel, wiperLeft, wiperRight, update, dispose };
}
