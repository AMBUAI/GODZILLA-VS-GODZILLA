import * as THREE from 'three';
import type { GameAudio } from '../audio';
import type { GodzillaState, PlayerCar, WeatherState } from '../types';
import { WORLD_SCALE } from './models';

// ── Shared deterministic puddle noise (mirrors GLSL samplePuddleField) ───────
function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function vnoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/**
 * Shared puddle depth sample (0..1) in world meters.
 * Matches the GLSL puddle overlay shader so splashes/ripples happen exactly inside visible puddles.
 */
export function samplePuddleDepth(wx: number, wz: number): number {
  // Paved dual-airport + connector bounds (outside stays dry/coastal)
  if (wx < 62 || wx > 2022 || wz < 128 || wz > 1118) return 0;

  // Domain-warped organic multi-octave field
  const warpX = vnoise(wx * 0.011 + 3.7, wz * 0.011 - 1.9) * 14;
  const warpZ = vnoise(wx * 0.011 - 5.2, wz * 0.011 + 4.1) * 14;
  const n1 = vnoise((wx + warpX) * 0.016, (wz + warpZ) * 0.016);
  const n2 = vnoise(wx * 0.043 + 11.3, wz * 0.043 - 7.8);
  const base = n1 * 0.68 + n2 * 0.32;

  // Subtle drain/edge pooling along connector boulevard edges (X≈1252, X≈1292)
  const edgeW = Math.exp(-Math.pow((wx - 1254) / 6.5, 2));
  const edgeE = Math.exp(-Math.pow((wx - 1290) / 6.5, 2));
  const drainBoost = Math.max(edgeW, edgeE) * 0.24;

  // Fade gently near airport outer borders
  const fx = Math.min(1, Math.min(wx - 62, 2022 - wx) / 36);
  const fz = Math.min(1, Math.min(wz - 128, 1118 - wz) / 36);
  const raw = (base + drainBoost - 0.48) / 0.34;
  return Math.max(0, Math.min(1, raw)) * Math.max(0, Math.min(fx, fz));
}

// ── Pre-allocated math helpers (zero GC in render loop) ─────────────────────
const _dummy = new THREE.Object3D();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _color = new THREE.Color();
const _quat = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

const MAX_RIPPLES = 24;
const MAX_SPRAY = 320;
const MIST_COUNT = 68;
const RAIN_COUNT = 1550;
const BOLT_MAIN_SEGS = 14;
const BOLT_BRANCH_COUNT = 4;
const BOLT_BRANCH_SEGS = 6;

interface SprayParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size0: number;
  size1: number;
  tint: number; // 0 = cool spray, 1 = blue-lit mist, 2 = bright splash foam
}

function makeSoftPuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(235, 246, 255, 0.92)');
  g.addColorStop(0.32, 'rgba(195, 224, 248, 0.56)');
  g.addColorStop(0.68, 'rgba(148, 186, 222, 0.18)');
  g.addColorStop(1.0, 'rgba(120, 160, 200, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMistTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  // Layered soft horizontal wisps so mist cards never look like hard circles
  const blobs = [
    [68, 72, 62, 0.24],
    [132, 64, 78, 0.3],
    [186, 74, 58, 0.22],
    [104, 52, 54, 0.16],
    [160, 54, 50, 0.15],
  ];
  for (const [bx, by, br, ba] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, br);
    g.addColorStop(0, `rgba(182, 208, 232, ${ba})`);
    g.addColorStop(0.55, `rgba(130, 162, 196, ${ba * 0.42})`);
    g.addColorStop(1, 'rgba(90, 120, 155, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, br, br * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface StormUpdateParams {
  dt: number;
  time: number;
  weather: WeatherState;
  camera: THREE.PerspectiveCamera;
  cameraMode: 'FIRST_PERSON' | 'THIRD_PERSON' | 'TOP_DOWN';
  car: PlayerCar;
  carBraking: boolean;
  gz: GodzillaState;
  gzWorldPos: THREE.Vector3;
  gzMouthPos: THREE.Vector3;
  gzBreathImpactPos: THREE.Vector3;
  gzBreathActive: boolean;
  gzDorsalIntensity: number; // 0..1+
}

export class StormSystem {
  public readonly skyMesh: THREE.Mesh;
  public readonly puddleMesh: THREE.Mesh;
  public readonly rainLines: THREE.LineSegments;
  public readonly mistInst: THREE.InstancedMesh;
  public readonly sprayInst: THREE.InstancedMesh;
  public readonly boltGroup: THREE.Group;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly puddleMat: THREE.ShaderMaterial;
  private readonly rainMat: THREE.ShaderMaterial;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly sprayMat: THREE.MeshBasicMaterial;
  private readonly puffTex: THREE.CanvasTexture;
  private readonly mistTex: THREE.CanvasTexture;

  // Branching lightning bolts
  private readonly boltMainLine: THREE.Line;
  private readonly boltGlowLine: THREE.Line;
  private readonly boltBranches: THREE.Line[] = [];
  private readonly boltMainMat: THREE.LineBasicMaterial;
  private readonly boltGlowMat: THREE.LineBasicMaterial;
  private lastBoltActive = false;

  // Live 24-slot ripple ring buffer sent to puddle shader
  private readonly ripples: THREE.Vector4[];
  private rippleCursor = 0;

  // Mist seeds
  private readonly mistOffsets: Float32Array;
  private readonly mistScales: Float32Array;
  private readonly mistSpeeds: Float32Array;

  // Spray ring buffer
  private readonly sprays: SprayParticle[];
  private sprayCursor = 0;

  // Water physics tracking
  private prevCarAirborne = false;
  private prevCarY = 0;
  private carSplashCooldown = 0;
  private carSplashSoundCooldown = 0;
  private carSprayAccum = 0;
  private prevLeftFootY = 99;
  private prevRightFootY = 99;
  private leftFootPlanted = true;
  private rightFootPlanted = true;
  private gzStepCooldown = 0;
  private prevStompActive = false;

  // Headlight cones attached externally to carBodyGroup
  private readonly headlightConeMat: THREE.ShaderMaterial;
  private readonly headlightCones: THREE.Mesh[] = [];

  constructor() {
    this.puffTex = makeSoftPuffTexture();
    this.mistTex = makeMistTexture();

    // ── 1. Volumetric Midnight Storm Sky Dome ──────────────────────────────
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uLightning: { value: 0 },
        uLightningDir: { value: new THREE.Vector3(0.4, 0.55, -0.7) },
        uWindDir: { value: new THREE.Vector2(0.85, 0.35) },
        uGzDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uGzGlow: { value: 0 },
        uRain: { value: 0.85 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vDir;
        uniform float uTime;
        uniform float uLightning;
        uniform vec3 uLightningDir;
        uniform vec2 uWindDir;
        uniform vec3 uGzDir;
        uniform float uGzGlow;
        uniform float uRain;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = m * p * 2.03 + vec2(11.3, 7.1);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);

          // Deep midnight atmospheric gradient (charcoal zenith -> stormy slate-navy horizon)
          vec3 zenith = vec3(0.018, 0.028, 0.052);
          vec3 midSky = vec3(0.042, 0.068, 0.112);
          vec3 horizon = vec3(0.088, 0.125, 0.175);
          vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.24, h));
          col = mix(col, zenith, smoothstep(0.18, 0.85, h));

          // Subtle airport horizon light-pollution glow band
          float band = exp(-h * 11.0);
          col += vec3(0.055, 0.072, 0.105) * band * (0.7 + 0.3 * sin(atan(d.z, d.x) * 3.0 + 1.2));

          // Two parallaxed volumetric storm cloud layers above the horizon
          if (d.y > -0.04) {
            float elev = max(d.y, 0.065);
            vec2 uv1 = (d.xz / (elev + 0.18)) * 1.15 - uWindDir * uTime * 0.018;
            vec2 warp = vec2(fbm(uv1 * 0.8 + 4.1), fbm(uv1 * 0.8 - 2.3));
            float c1 = fbm(uv1 * 1.2 + warp * 0.85);
            float c1Edge = fbm(uv1 * 1.2 + warp * 0.85 + normalize(uLightningDir.xz + 0.001) * 0.22);

            vec2 uv2 = (d.xz / (elev + 0.09)) * 2.15 - uWindDir * uTime * 0.032 + vec2(7.3, -4.2);
            float c2 = fbm(uv2);

            float cloudMask = smoothstep(-0.02, 0.19, d.y);
            float density = smoothstep(0.32, 0.78, c1 * 0.72 + c2 * 0.28) * cloudMask;
            float underside = smoothstep(0.42, 0.82, c1Edge);

            // Dark charcoal undersides + cool slate-blue upper rims
            vec3 darkUnder = vec3(0.022, 0.032, 0.048);
            vec3 rimSlate = vec3(0.105, 0.15, 0.215);
            vec3 cloudCol = mix(rimSlate, darkUnder, underside);

            // Internal cloud lightning scattering near strike direction
            float lAlign = max(0.0, dot(d, normalize(uLightningDir)));
            float cloudGlow = pow(lAlign, 2.6) * 0.85 + pow(lAlign, 10.0) * 1.4;
            float internalLight = (1.0 - underside * 0.65) * (0.25 + cloudGlow) * uLightning;
            cloudCol += vec3(0.68, 0.84, 1.0) * internalLight * (0.45 + c1 * 0.75);

            // Subtle moonlit silver-blue break behind higher clouds
            float moonGlow = pow(max(0.0, dot(d, normalize(vec3(0.55, 0.48, -0.68)))), 14.0);
            cloudCol += vec3(0.24, 0.34, 0.48) * moonGlow * (1.0 - density * 0.7);

            // Localized cyan underglow in clouds above Godzilla during charge / breath
            float gzAlign = max(0.0, dot(d, normalize(uGzDir)));
            float gzScatter = pow(gzAlign, 7.0) * exp(-h * 3.8) * uGzGlow * (0.45 + density * 0.9);
            cloudCol += vec3(0.06, 0.56, 0.96) * gzScatter * 0.8;

            col = mix(col, cloudCol, density * (0.76 + 0.18 * uRain));

            // Distant fog fade right along horizon seam
            float hFade = smoothstep(0.0, 0.14, d.y);
            col = mix(horizon * (1.0 + uLightning * 0.85), col, hFade);
          } else {
            col = vec3(0.02, 0.032, 0.052) * (1.0 + uLightning * 0.4);
          }

          // Ambient flash lift across whole sky dome
          col += vec3(0.18, 0.27, 0.40) * uLightning * 0.38;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4200, 32, 18), this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -10;

    // ── 2. Branching 3D Lightning Bolts ────────────────────────────────────
    this.boltGroup = new THREE.Group();
    this.boltGroup.visible = false;
    this.boltMainMat = new THREE.LineBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.boltGlowMat = new THREE.LineBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mainGeo = new THREE.BufferGeometry();
    mainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BOLT_MAIN_SEGS + 1) * 3), 3));
    this.boltMainLine = new THREE.Line(mainGeo, this.boltMainMat);
    this.boltGlowLine = new THREE.Line(mainGeo.clone(), this.boltGlowMat);
    this.boltGroup.add(this.boltMainLine, this.boltGlowLine);

    for (let b = 0; b < BOLT_BRANCH_COUNT; b++) {
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BOLT_BRANCH_SEGS + 1) * 3), 3));
      const bLine = new THREE.Line(bGeo, this.boltGlowMat);
      this.boltBranches.push(bLine);
      this.boltGroup.add(bLine);
    }

    // ── 3. Standing Water Puddles & Dynamic Reflection Overlay ─────────────
    this.ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(-9999, -9999, 99, 0));
    const puddleGeo = new THREE.PlaneGeometry(1972, 998, 1, 1);
    puddleGeo.rotateX(-Math.PI / 2);
    this.puddleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uCamPos: { value: new THREE.Vector3() },
        uCarPos: { value: new THREE.Vector3() },
        uCarDir: { value: new THREE.Vector2(1, 0) },
        uCarBraking: { value: 0 },
        uGzPos: { value: new THREE.Vector3() },
        uGzGlow: { value: 0 },
        uBreathImpact: { value: new THREE.Vector3() },
        uBreathActive: { value: 0 },
        uLightning: { value: 0 },
        uWind: { value: new THREE.Vector2(0.8, 0.3) },
        uWindStrength: { value: 0.6 },
        uRain: { value: 0.85 },
        uRipples: { value: this.ripples },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vWorldPos;

        uniform float uTime;
        uniform vec3 uCamPos;
        uniform vec3 uCarPos;
        uniform vec2 uCarDir;
        uniform float uCarBraking;
        uniform vec3 uGzPos;
        uniform float uGzGlow;
        uniform vec3 uBreathImpact;
        uniform float uBreathActive;
        uniform float uLightning;
        uniform vec2 uWind;
        uniform float uWindStrength;
        uniform float uRain;
        uniform vec4 uRipples[${MAX_RIPPLES}];

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
            mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // Exact match with CPU samplePuddleDepth(wx, wz)
        float puddleField(vec2 p) {
          if (p.x < 62.0 || p.x > 2022.0 || p.y < 128.0 || p.y > 1118.0) return 0.0;
          float warpX = vnoise(p * 0.011 + vec2(3.7, -1.9)) * 14.0;
          float warpZ = vnoise(p * 0.011 + vec2(-5.2, 4.1)) * 14.0;
          float n1 = vnoise((p + vec2(warpX, warpZ)) * 0.016);
          float n2 = vnoise(p * 0.043 + vec2(11.3, -7.8));
          float base = n1 * 0.68 + n2 * 0.32;
          float dxW = (p.x - 1254.0) / 6.5;
          float dxE = (p.x - 1290.0) / 6.5;
          float edgeW = exp(-(dxW * dxW));
          float edgeE = exp(-(dxE * dxE));
          float drainBoost = max(edgeW, edgeE) * 0.24;
          float fx = clamp(min(p.x - 62.0, 2022.0 - p.x) / 36.0, 0.0, 1.0);
          float fz = clamp(min(p.y - 128.0, 1118.0 - p.y) / 36.0, 0.0, 1.0);
          return clamp((base + drainBoost - 0.48) / 0.34, 0.0, 1.0) * min(fx, fz);
        }

        // Animated raindrop impact rings inside puddles
        float rainRings(vec2 p) {
          vec2 cell = floor(p * 0.85);
          vec2 f = fract(p * 0.85) - 0.5;
          float sum = 0.0;
          for (int i = -1; i <= 0; i++) {
            for (int j = -1; j <= 0; j++) {
              vec2 g = cell + vec2(float(i), float(j));
              float seed = hash2(g);
              float phase = fract(uTime * (1.25 + seed * 0.65) + seed * 13.7);
              vec2 offs = vec2(hash2(g + 3.1) - 0.5, hash2(g - 4.7) - 0.5) * 0.55;
              vec2 q = f - vec2(float(i), float(j)) - offs;
              float dist = length(q);
              float ringR = phase * 0.52;
              float dr = (dist - ringR) * 28.0;
              float ring = exp(-(dr * dr)) * (1.0 - phase) * sin(dist * 45.0 - phase * 12.0);
              sum += ring;
            }
          }
          return sum * uRain;
        }

        void main() {
          vec2 wp = vWorldPos.xz;
          vec3 toCam = uCamPos - vWorldPos;
          float camDist = length(toCam);
          if (camDist > 420.0) discard;

          float depth = puddleField(wp);
          float distFade = 1.0 - smoothstep(230.0, 415.0, camDist);

          // Live physical ripples from R32 wheels, landings, Godzilla footsteps & stomps
          vec2 rippleGrad = vec2(0.0);
          float rippleGlow = 0.0;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            if (rp.w <= 0.001) continue;
            vec2 d = wp - rp.xy;
            float dist = length(d);
            float age = rp.z;
            float radius = age * (6.5 + rp.w * 4.5);
            float band = abs(dist - radius);
            if (band < 4.5) {
              float fade = exp(-age * 0.9) * rp.w * exp(-band * 0.85);
              float wave = sin((dist - radius) * 3.8);
              rippleGrad += normalize(d + 0.001) * wave * fade * 0.6;
              rippleGlow += abs(wave) * fade * 0.35;
            }
          }

          // Wind micro-ripples & raindrop rings (only crisp close to camera)
          float rainAmp = (1.0 - smoothstep(28.0, 125.0, camDist)) * depth;
          float rRing = rainAmp > 0.01 ? rainRings(wp) * 0.14 * rainAmp : 0.0;
          vec2 windUv = wp * 0.38 - uWind * uTime * (1.2 + uWindStrength * 2.2);
          float windRip = (vnoise(windUv) - 0.5) * 0.045 * uWindStrength * depth;

          vec3 N = normalize(vec3(rippleGrad.x + windRip + rRing, 1.0, rippleGrad.y + windRip * 0.7 - rRing));
          vec3 V = normalize(toCam);
          float fresnel = pow(max(0.0, 1.0 - max(dot(N, V), 0.0)), 3.6);

          // ── Dynamic wet-surface reflection color ──
          vec3 skyRefl = mix(vec3(0.055, 0.088, 0.135), vec3(0.14, 0.21, 0.31), fresnel);
          skyRefl += vec3(0.45, 0.62, 0.84) * uLightning * (0.45 + fresnel * 0.9);

          vec3 refl = skyRefl * (0.45 + 0.75 * depth);

          // Stretched warm-white R32 headlight reflections on wet tarmac/puddles
          vec2 relCar = wp - uCarPos.xz;
          float fwd = dot(relCar, uCarDir);
          float side = abs(dot(relCar, vec2(-uCarDir.y, uCarDir.x)));
          if (fwd > 0.5 && fwd < 90.0 && side < 16.0) {
            float beamWidth = 2.4 + fwd * 0.18;
            float beamW = side / beamWidth;
            float beamMask = exp(-(beamW * beamW)) * exp(-fwd / 38.0);
            float wetBoost = mix(0.28, 1.15, depth);
            float shimmer = 0.85 + 0.15 * sin(fwd * 0.8 + rippleGrad.x * 8.0);
            refl += vec3(1.0, 0.94, 0.78) * beamMask * wetBoost * shimmer * 0.95;
          }

          // Stretched ruby-red R32 taillight / brake light reflection
          if (fwd < 0.0 && fwd > -24.0 && side < 8.0) {
            float tailW = side / (1.8 + abs(fwd) * 0.12);
            float tailMask = exp(-(tailW * tailW)) * exp(fwd / 9.5);
            float brkMul = mix(0.32, 1.25, uCarBraking);
            refl += vec3(1.0, 0.12, 0.10) * tailMask * brkMul * mix(0.28, 1.0, depth);
          }

          // Airport high-mast floodlight pools along connector boulevard (X=1254..1290)
          float bx = (wp.x - 1272.0) / 26.0;
          float blvdX = exp(-(bx * bx));
          if (blvdX > 0.04) {
            float mastMod = pow(max(0.0, cos((wp.y - 220.0) * (3.14159 / 180.0))), 6.0);
            refl += vec3(0.76, 0.86, 1.0) * blvdX * mastMod * (0.18 + depth * 0.42);
          }

          // Subtle shimmering cyan glow from Godzilla's dorsal plates
          float gzDist = length(wp - uGzPos.xz);
          if (gzDist < 185.0) {
            float gzMask = exp(-gzDist / 68.0) * uGzGlow;
            refl += vec3(0.08, 0.62, 1.0) * gzMask * mix(0.26, 0.92, depth);
          }

          // Vivid atomic breath impact reflection across wet asphalt & puddles
          if (uBreathActive > 0.01) {
            float biDist = length(wp - uBreathImpact.xz);
            if (biDist < 145.0) {
              float biMask = exp(-biDist / 42.0) * uBreathActive;
              refl += vec3(0.32, 0.84, 1.0) * biMask * mix(0.45, 1.35, depth) * 1.45;
            }
          }

          // Crisp ring highlight for live splashes and raindrop impacts
          refl += vec3(0.68, 0.84, 0.98) * (rippleGlow + max(0.0, rRing) * 1.8) * (0.4 + 0.6 * depth);

          // Rough damp asphalt gets faint broad reflection; deeper puddles get sharper mirror alpha
          float puddleAlpha = smoothstep(0.02, 0.45, depth) * (0.28 + fresnel * 0.44);
          float dampFilmAlpha = 0.055 + fresnel * 0.06;
          float alpha = max(dampFilmAlpha, puddleAlpha) * distFade;

          // Subtle darkening inside deep puddles like wet asphalt absorbing light
          vec3 baseWater = mix(vec3(0.015, 0.022, 0.032), refl, 0.65 + 0.35 * fresnel);

          gl_FragColor = vec4(baseWater, clamp(alpha, 0.0, 0.78));
        }
      `,
    });
    this.puddleMesh = new THREE.Mesh(puddleGeo, this.puddleMat);
    this.puddleMesh.position.set(1042, 0.11, 623);
    this.puddleMesh.renderOrder = 2;

    // ── 4. GPU 3-Depth Wind-Driven 3D Rain ─────────────────────────────────
    const rainPos = new Float32Array(RAIN_COUNT * 2 * 3);
    const rainSeed = new Float32Array(RAIN_COUNT * 2 * 3);
    const rainEnd = new Float32Array(RAIN_COUNT * 2);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const layer = i < 450 ? 0 : i < 1100 ? 1 : 2; // near, mid, far
      const sx = Math.random();
      const sy = Math.random();
      const sz = Math.random();
      const i6 = i * 6;
      const i2 = i * 2;
      rainPos[i6] = rainPos[i6 + 3] = 0;
      rainPos[i6 + 1] = rainPos[i6 + 4] = 0;
      rainPos[i6 + 2] = rainPos[i6 + 5] = 0;
      rainSeed[i6] = rainSeed[i6 + 3] = sx;
      rainSeed[i6 + 1] = rainSeed[i6 + 4] = sy;
      rainSeed[i6 + 2] = rainSeed[i6 + 5] = sz;
      rainEnd[i2] = layer;       // head: integer layer (0, 1, 2)
      rainEnd[i2 + 1] = layer + 10.0; // tail flag (+10)
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rainSeed, 3));
    rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEnd, 1));

    this.rainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCamPos: { value: new THREE.Vector3() },
        uCarPos: { value: new THREE.Vector3() },
        uCarDir: { value: new THREE.Vector2(1, 0) },
        uGzPos: { value: new THREE.Vector3() },
        uGzGlow: { value: 0 },
        uWind: { value: new THREE.Vector2(0.85, 0.3) },
        uWindStrength: { value: 0.65 },
        uLightning: { value: 0 },
        uRain: { value: 0.85 },
        uOpacityMul: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        attribute float aEnd;
        uniform float uTime;
        uniform vec3 uCamPos;
        uniform vec3 uCarPos;
        uniform vec2 uCarDir;
        uniform vec3 uGzPos;
        uniform float uGzGlow;
        uniform vec2 uWind;
        uniform float uWindStrength;
        uniform float uLightning;
        uniform float uRain;

        varying float vAlpha;
        varying vec3 vColor;

        void main() {
          float isTail = step(5.0, aEnd);
          float layer = aEnd - isTail * 10.0;

          float boxXZ = layer < 0.5 ? 42.0 : (layer < 1.5 ? 86.0 : 155.0);
          float boxY  = layer < 0.5 ? 26.0 : (layer < 1.5 ? 48.0 : 78.0);
          float speed = (layer < 0.5 ? 42.0 : (layer < 1.5 ? 54.0 : 66.0)) * (0.85 + 0.35 * uRain);
          float streakLen = (layer < 0.5 ? 1.8 : (layer < 1.5 ? 2.8 : 4.2)) * (0.8 + 0.5 * uRain);

          vec3 windVec = vec3(uWind.x, 0.0, uWind.y) * (8.0 + uWindStrength * 22.0);
          vec3 drift = vec3(windVec.x * uTime, -speed * uTime, windVec.z * uTime);

          vec3 base = vec3(
            aSeed.x * boxXZ,
            aSeed.y * boxY,
            aSeed.z * boxXZ
          ) + drift;

          vec3 rel = mod(base - uCamPos + vec3(boxXZ * 0.5, boxY * 0.35, boxXZ * 0.5), vec3(boxXZ, boxY, boxXZ))
                   - vec3(boxXZ * 0.5, boxY * 0.35, boxXZ * 0.5);
          vec3 wp = uCamPos + rel;
          if (wp.y < 0.1) wp.y += boxY;

          vec3 velDir = normalize(vec3(windVec.x, -speed, windVec.z));
          wp += velDir * streakLen * isTail;

          // Fade rain cleanly right around camera lens so it never obscures sightlines
          float dCam = length(wp - uCamPos);
          float nearFade = smoothstep(2.4, 6.5, dCam);
          float farFade = 1.0 - smoothstep(boxXZ * 0.32, boxXZ * 0.52, dCam);

          // Illumination from R32 headlights
          vec2 toDrop = wp.xz - uCarPos.xz;
          float fwd = dot(toDrop, uCarDir);
          float side = abs(dot(toDrop, vec2(-uCarDir.y, uCarDir.x)));
          float hlHit = 0.0;
          if (fwd > 1.0 && fwd < 68.0 && wp.y < 14.0) {
            float hw = side / (2.2 + fwd * 0.18);
            hlHit = exp(-(hw * hw)) * exp(-fwd / 32.0);
          }

          // Illumination from Godzilla's cyan dorsal/breath glow
          float gzDist = length(wp - uGzPos);
          float gzHit = exp(-gzDist / 72.0) * uGzGlow;

          vec3 col = vec3(0.46, 0.62, 0.80) * (0.35 + uLightning * 1.15);
          col += vec3(1.0, 0.94, 0.78) * hlHit * 1.85;
          col += vec3(0.18, 0.74, 1.0) * gzHit * 1.25;

          float baseA = layer < 0.5 ? 0.34 : (layer < 1.5 ? 0.24 : 0.16);
          vAlpha = baseA * (0.65 + 0.55 * uRain) * nearFade * farFade * (1.0 - isTail * 0.72) + hlHit * 0.35 + gzHit * 0.18 + uLightning * 0.1;
          vColor = col;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform float uOpacityMul;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          gl_FragColor = vec4(vColor, clamp(vAlpha * uOpacityMul, 0.0, 0.85));
        }
      `,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.renderOrder = 6;

    // ── 5. Drifting Ground-Level Volumetric Mist Cards ─────────────────────
    this.mistOffsets = new Float32Array(MIST_COUNT * 3);
    this.mistScales = new Float32Array(MIST_COUNT * 2);
    this.mistSpeeds = new Float32Array(MIST_COUNT);
    for (let i = 0; i < MIST_COUNT; i++) {
      this.mistOffsets[i * 3] = (Math.random() - 0.5) * 320;
      this.mistOffsets[i * 3 + 1] = 1.2 + Math.random() * 4.4;
      this.mistOffsets[i * 3 + 2] = (Math.random() - 0.5) * 320;
      this.mistScales[i * 2] = 28 + Math.random() * 44;
      this.mistScales[i * 2 + 1] = 5.5 + Math.random() * 7.5;
      this.mistSpeeds[i] = 1.8 + Math.random() * 3.8;
    }
    this.mistMat = new THREE.MeshBasicMaterial({
      map: this.mistTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.mistInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mistMat, MIST_COUNT);
    this.mistInst.frustumCulled = false;
    this.mistInst.renderOrder = 3;

    // ── 6. Physical Water Spray / Splash / Mist Pool ───────────────────────
    this.sprays = Array.from({ length: MAX_SPRAY }, () => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 1, size0: 0.5, size1: 1.5, tint: 0,
    }));
    this.sprayMat = new THREE.MeshBasicMaterial({
      map: this.puffTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      color: 0xffffff,
    });
    this.sprayInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.sprayMat, MAX_SPRAY);
    this.sprayInst.frustumCulled = false;
    this.sprayInst.count = 0;
    this.sprayInst.renderOrder = 5;

    // ── 7. Dual Volumetric R32 Headlight Cone Material ─────────────────────
    this.headlightConeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 1.0 },
      },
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
        uniform float uOpacity;
        void main() {
          float along = vUv.y; // 1 = lamp, 0 = far end
          float fade = pow(max(0.0, along), 2.2) * (1.0 - smoothstep(0.92, 1.0, along));
          float alpha = fade * 0.17 * uOpacity;
          gl_FragColor = vec4(vec3(1.0, 0.94, 0.78), alpha);
        }
      `,
    });
  }

  public attachToScene(scene: THREE.Scene): void {
    scene.add(
      this.skyMesh,
      this.boltGroup,
      this.puddleMesh,
      this.mistInst,
      this.sprayInst,
      this.rainLines
    );
  }

  public attachHeadlightCones(carBodyGroup: THREE.Group): void {
    const coneGeo = new THREE.ConeGeometry(4.6, 36, 16, 1, true);
    // Tip sits at origin, cone opens toward +X (R32 forward axis)
    coneGeo.rotateZ(Math.PI / 2);
    coneGeo.translate(18, 0, 0);

    for (const zOff of [-0.68, 0.68]) {
      const m = new THREE.Mesh(coneGeo, this.headlightConeMat);
      m.position.set(2.26, 0.66, zOff);
      m.rotation.z = -0.04;
      m.renderOrder = 4;
      carBodyGroup.add(m);
      this.headlightCones.push(m);
    }
  }

  public addRipple(wx: number, wz: number, strength = 1.0): void {
    const slot = this.ripples[this.rippleCursor];
    slot.set(wx, wz, 0.0, Math.min(2.2, Math.max(0.25, strength)));
    this.rippleCursor = (this.rippleCursor + 1) % MAX_RIPPLES;
  }

  private emitSpray(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    size0: number, size1: number,
    maxAge: number, tint = 0
  ): void {
    const p = this.sprays[this.sprayCursor];
    this.sprayCursor = (this.sprayCursor + 1) % MAX_SPRAY;
    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0; p.maxAge = maxAge;
    p.size0 = size0; p.size1 = size1;
    p.tint = tint;
  }

  public updateCarWater(
    car: PlayerCar,
    carBraking: boolean,
    dt: number,
    audio: GameAudio | null
  ): void {
    const s = WORLD_SCALE;
    const cx = car.x * s;
    const cy = car.z * s;
    const cz = car.y * s;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const spd = car.speedKmh;
    const airborne = cy > 0.65 && !car.inLoop;

    this.carSplashCooldown = Math.max(0, this.carSplashCooldown - dt);
    this.carSplashSoundCooldown = Math.max(0, this.carSplashSoundCooldown - dt);

    // Detect jump landing into wet road/puddles
    if (this.prevCarAirborne && !airborne && this.prevCarY > 0.9 && !car.inLoop) {
      const pDepth = samplePuddleDepth(cx, cz);
      const amp = 0.55 + pDepth * 0.65;
      this.addRipple(cx, cz, 1.35 + pDepth * 0.6);
      const burst = 14 + Math.round(pDepth * 14);
      for (let i = 0; i < burst; i++) {
        const a = (i / burst) * Math.PI * 2 + Math.random() * 0.3;
        const rSpeed = 4.5 + Math.random() * (6 + pDepth * 5);
        this.emitSpray(
          cx + Math.cos(a) * 1.4,
          0.25,
          cz + Math.sin(a) * 1.4,
          Math.cos(a) * rSpeed + cos * spd * 0.04,
          2.6 + Math.random() * (3.8 + pDepth * 3),
          Math.sin(a) * rSpeed + sin * spd * 0.04,
          0.9, 3.8 + pDepth * 2.5,
          0.55 + Math.random() * 0.35,
          2
        );
      }
      if (audio && this.carSplashSoundCooldown <= 0) {
        audio.playWaterSplash(Math.min(1, amp), pDepth > 0.35);
        this.carSplashSoundCooldown = 0.28;
      }
    }
    this.prevCarAirborne = airborne;
    this.prevCarY = cy;

    if (airborne || car.inLoop || spd < 14) return;

    // 4 wheel world offsets around R32 chassis (FL, FR, RL, RR)
    const wheelOffsets: ReadonlyArray<[number, number]> = [
      [1.38, -0.86],
      [1.38, 0.86],
      [-1.36, -0.86],
      [-1.36, 0.86],
    ];

    const speedFrac = Math.min(1, spd / 200);
    const driftMul = car.isDrifting ? 1.85 : 1.0;
    const brakeMul = carBraking ? 1.4 : 1.0;
    this.carSprayAccum += dt * (12 + speedFrac * 34 * driftMul * brakeMul);

    while (this.carSprayAccum >= 1) {
      this.carSprayAccum -= 1;
      // Pick one wheel per emission to keep density lush and cost tiny
      const idx = Math.floor(Math.random() * 4);
      const [lx, lz] = wheelOffsets[idx];
      const wx = cx + cos * lx - sin * lz;
      const wz = cz + sin * lx + cos * lz;
      const pDepth = samplePuddleDepth(wx, wz);

      // Rear wheels throw taller rooster tails; drifting throws wide sideways fans
      const isRear = idx >= 2;
      const outSign = lz < 0 ? -1 : 1;
      const sideX = -sin * outSign;
      const sideZ = cos * outSign;
      const sprayScale = (0.38 + pDepth * 1.15) * (0.45 + speedFrac * 0.9);
      const backSpd = (isRear ? -3.2 : -1.4) * speedFrac;
      const sideSpd = (1.6 + (car.isDrifting ? 4.8 : 0.9) + pDepth * 2.8) * speedFrac;

      this.emitSpray(
        wx,
        0.18 + Math.random() * 0.16,
        wz,
        cos * backSpd + sideX * sideSpd * (0.5 + Math.random() * 0.7),
        (1.1 + pDepth * 2.4 + (isRear ? 0.9 : 0.2)) * (0.45 + speedFrac * 0.85),
        sin * backSpd + sideZ * sideSpd * (0.5 + Math.random() * 0.7),
        0.48 * sprayScale,
        (isRear ? 2.4 : 1.65) * sprayScale * driftMul,
        0.32 + Math.random() * 0.28 + pDepth * 0.18,
        pDepth > 0.3 ? 2 : 0
      );

      if (pDepth > 0.26 && this.carSplashCooldown <= 0 && speedFrac > 0.22) {
        this.addRipple(wx, wz, 0.38 + pDepth * 0.52 * speedFrac);
        this.carSplashCooldown = 0.085;
        if (audio && this.carSplashSoundCooldown <= 0 && pDepth > 0.42 && speedFrac > 0.42) {
          audio.playWaterSplash(0.24 + pDepth * 0.36 * speedFrac, false);
          this.carSplashSoundCooldown = 0.42;
        }
      }
    }
  }

  public updateGodzillaWater(
    gz: GodzillaState,
    leftFootPos: THREE.Vector3 | null,
    rightFootPos: THREE.Vector3 | null,
    dt: number,
    audio: GameAudio | null
  ): void {
    this.gzStepCooldown = Math.max(0, this.gzStepCooldown - dt);

    const emitFootSplash = (wx: number, wz: number, power: number, isStomp: boolean) => {
      const pDepth = samplePuddleDepth(wx, wz);
      const rippleAmp = isStomp ? 2.15 : 0.95 + pDepth * 0.85;
      this.addRipple(wx, wz, rippleAmp);
      const count = isStomp ? 34 : 14 + Math.round(pDepth * 10);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.25;
        const spd = (isStomp ? 11 : 5.5) + Math.random() * (isStomp ? 13 : 6.5);
        this.emitSpray(
          wx + Math.cos(a) * (isStomp ? 3.5 : 2.2),
          0.4,
          wz + Math.sin(a) * (isStomp ? 3.5 : 2.2),
          Math.cos(a) * spd,
          (isStomp ? 6.5 : 3.2) + Math.random() * (isStomp ? 8 : 4.2),
          Math.sin(a) * spd,
          isStomp ? 2.6 : 1.5,
          isStomp ? 9.5 : 5.6 + pDepth * 3.0,
          isStomp ? 0.95 + Math.random() * 0.4 : 0.6 + Math.random() * 0.35,
          gz.dorsalGlow > 0.35 ? 1 : 2
        );
      }
      if (audio && (isStomp || pDepth > 0.15)) {
        audio.playWaterSplash(Math.min(1, power * (0.45 + pDepth * 0.55)), true);
      }
    };

    // Colossal stomp eruption!
    if (gz.stompActive && !this.prevStompActive) {
      emitFootSplash(gz.x * WORLD_SCALE, gz.y * WORLD_SCALE, 1.0, true);
    }
    this.prevStompActive = gz.stompActive;

    // Live foot bone landing detection
    if (gz.action !== 'DEFEATED' && this.gzStepCooldown <= 0) {
      if (leftFootPos) {
        const ly = leftFootPos.y;
        const plantedNow = ly < 3.6;
        if (!this.leftFootPlanted && plantedNow && this.prevLeftFootY > ly) {
          emitFootSplash(leftFootPos.x, leftFootPos.z, 0.72, false);
          this.gzStepCooldown = 0.25;
        }
        this.leftFootPlanted = plantedNow;
        this.prevLeftFootY = ly;
      }
      if (rightFootPos) {
        const ry = rightFootPos.y;
        const plantedNow = ry < 3.6;
        if (!this.rightFootPlanted && plantedNow && this.prevRightFootY > ry) {
          emitFootSplash(rightFootPos.x, rightFootPos.z, 0.72, false);
          this.gzStepCooldown = 0.25;
        }
        this.rightFootPlanted = plantedNow;
        this.prevRightFootY = ry;
      }
    }
  }

  private rebuildBolt(anchorX: number, anchorZ: number, dirAngle: number, distanceFrac: number): void {
    const distM = 280 + distanceFrac * 860;
    const baseX = anchorX + Math.cos(dirAngle) * distM;
    const baseZ = anchorZ + Math.sin(dirAngle) * distM;
    const topY = 440 + Math.random() * 140;

    const mainArr = this.boltMainLine.geometry.attributes.position.array as Float32Array;
    const glowArr = this.boltGlowLine.geometry.attributes.position.array as Float32Array;

    let bx = baseX;
    let bz = baseZ;
    for (let i = 0; i <= BOLT_MAIN_SEGS; i++) {
      const f = i / BOLT_MAIN_SEGS;
      const by = topY * (1 - f);
      if (i > 0 && i < BOLT_MAIN_SEGS) {
        bx += (Math.random() - 0.5) * 44;
        bz += (Math.random() - 0.5) * 38;
      }
      mainArr[i * 3] = glowArr[i * 3] = bx;
      mainArr[i * 3 + 1] = glowArr[i * 3 + 1] = by;
      mainArr[i * 3 + 2] = glowArr[i * 3 + 2] = bz;
    }
    this.boltMainLine.geometry.attributes.position.needsUpdate = true;
    this.boltGlowLine.geometry.attributes.position.needsUpdate = true;

    // 4 branching forks off the main trunk
    for (let b = 0; b < this.boltBranches.length; b++) {
      const bLine = this.boltBranches[b];
      const bArr = bLine.geometry.attributes.position.array as Float32Array;
      const attachIdx = 2 + Math.floor((b / this.boltBranches.length) * (BOLT_MAIN_SEGS - 5));
      let fx = mainArr[attachIdx * 3];
      let fy = mainArr[attachIdx * 3 + 1];
      let fz = mainArr[attachIdx * 3 + 2];
      const forkX = (Math.random() - 0.5) * 34;
      const forkZ = (Math.random() - 0.5) * 28;
      for (let k = 0; k <= BOLT_BRANCH_SEGS; k++) {
        bArr[k * 3] = fx;
        bArr[k * 3 + 1] = fy;
        bArr[k * 3 + 2] = fz;
        fx += forkX + (Math.random() - 0.5) * 18;
        fy -= 22 + Math.random() * 18;
        fz += forkZ + (Math.random() - 0.5) * 16;
      }
      bLine.geometry.attributes.position.needsUpdate = true;
    }
  }

  public update(params: StormUpdateParams): void {
    const {
      dt, time, weather, camera, cameraMode, car, carBraking,
      gzWorldPos, gzMouthPos, gzBreathImpactPos, gzBreathActive, gzDorsalIntensity,
    } = params;

    const camPos = camera.position;
    const carDirX = Math.cos(car.angle);
    const carDirZ = Math.sin(car.angle);
    const carWX = car.x * WORLD_SCALE;
    const carWY = car.z * WORLD_SCALE;
    const carWZ = car.y * WORLD_SCALE;
    const windAngle = weather.windAngle ?? 0.34;
    const windStrength = weather.windStrength ?? 0.65;
    const windX = Math.cos(windAngle);
    const windZ = Math.sin(windAngle);
    const lf = weather.lightningFlash;
    const lAngle = weather.lightningDirAngle ?? -1.1;
    const lDist = weather.lightningDistance ?? 0.48;
    const gzGlow = Math.min(2.2, gzDorsalIntensity + (gzBreathActive ? 1.15 : 0));

    // ── 1. Sky Dome ────────────────────────────────────────────────────────
    this.skyMesh.position.set(camPos.x, 0, camPos.z);
    this.skyMat.uniforms.uTime.value = time;
    this.skyMat.uniforms.uLightning.value = lf;
    this.skyMat.uniforms.uLightningDir.value.set(
      Math.cos(lAngle),
      0.42 + (1 - lDist) * 0.28,
      Math.sin(lAngle)
    ).normalize();
    this.skyMat.uniforms.uWindDir.value.set(windX, windZ);
    _vA.subVectors(gzMouthPos, camPos).normalize();
    this.skyMat.uniforms.uGzDir.value.copy(_vA);
    this.skyMat.uniforms.uGzGlow.value = gzGlow;
    this.skyMat.uniforms.uRain.value = weather.rainIntensity;

    // ── 2. Branching Lightning ─────────────────────────────────────────────
    const boltNow = Boolean(weather.lightningBolt && lf > 0.08);
    if (boltNow && !this.lastBoltActive) {
      this.rebuildBolt(carWX, carWZ, lAngle, lDist);
    }
    this.lastBoltActive = boltNow;
    this.boltGroup.visible = boltNow;
    if (boltNow) {
      this.boltMainMat.opacity = Math.min(1, lf * 1.25);
      this.boltGlowMat.opacity = Math.min(0.85, lf * 0.72);
    }

    // ── 3. Standing Water Ripples & Reflections ────────────────────────────
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const rp = this.ripples[i];
      if (rp.w > 0) {
        rp.z += dt;
        if (rp.z > 4.2) {
          rp.w = 0;
        }
      }
    }
    const pm = this.puddleMat.uniforms;
    pm.uTime.value = time;
    pm.uCamPos.value.copy(camPos);
    pm.uCarPos.value.set(carWX, carWY, carWZ);
    pm.uCarDir.value.set(carDirX, carDirZ);
    pm.uCarBraking.value = carBraking ? 1.0 : 0.0;
    pm.uGzPos.value.copy(gzWorldPos);
    pm.uGzGlow.value = gzGlow;
    pm.uBreathImpact.value.copy(gzBreathImpactPos);
    pm.uBreathActive.value = gzBreathActive ? 1.0 : 0.0;
    pm.uLightning.value = lf;
    pm.uWind.value.set(windX, windZ);
    pm.uWindStrength.value = windStrength;
    pm.uRain.value = weather.rainIntensity;

    // ── 4. GPU Rain Streaks ────────────────────────────────────────────────
    const rm = this.rainMat.uniforms;
    rm.uTime.value = time;
    rm.uCamPos.value.copy(camPos);
    rm.uCarPos.value.set(carWX, carWY, carWZ);
    rm.uCarDir.value.set(carDirX, carDirZ);
    rm.uGzPos.value.copy(gzWorldPos);
    rm.uGzGlow.value = gzGlow;
    rm.uWind.value.set(windX, windZ);
    rm.uWindStrength.value = windStrength;
    rm.uLightning.value = lf;
    rm.uRain.value = weather.rainIntensity;
    rm.uOpacityMul.value =
      cameraMode === 'TOP_DOWN' ? 0.58 : cameraMode === 'FIRST_PERSON' ? 0.72 : 1.0;

    // ── 5. Volumetric Ground-Level Mist (billboards facing camera horizontally) ─
    const mistSpan = 320;
    const halfMist = mistSpan * 0.5;
    this.mistMat.opacity = cameraMode === 'TOP_DOWN' ? 0.14 : 0.24 + lf * 0.12;
    _quat.setFromAxisAngle(_up, Math.atan2(camPos.x - carWX, camPos.z - carWZ));
    for (let i = 0; i < MIST_COUNT; i++) {
      const spd = this.mistSpeeds[i] * (0.6 + windStrength * 0.8);
      let ox = this.mistOffsets[i * 3] + windX * spd * time;
      let oz = this.mistOffsets[i * 3 + 2] + windZ * spd * time;
      // Wrap smoothly around camera XZ
      ox = ((((ox - camPos.x + halfMist) % mistSpan) + mistSpan) % mistSpan) - halfMist + camPos.x;
      oz = ((((oz - camPos.z + halfMist) % mistSpan) + mistSpan) % mistSpan) - halfMist + camPos.z;
      const oy = this.mistOffsets[i * 3 + 1] + Math.sin(time * 0.35 + i) * 0.4;

      const dCam = Math.hypot(ox - camPos.x, oz - camPos.z);
      const nearFade = Math.min(1, Math.max(0, (dCam - 18) / 28));
      const sx = this.mistScales[i * 2] * (0.55 + nearFade * 0.45);
      const sy = this.mistScales[i * 2 + 1] * nearFade;

      _dummy.position.set(ox, oy, oz);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.set(sx, sy, 1);
      _dummy.updateMatrix();
      this.mistInst.setMatrixAt(i, _dummy.matrix);

      // Tint mist softly from lightning, Godzilla cyan glow, or R32 headlights
      const gzD = Math.hypot(ox - gzWorldPos.x, oz - gzWorldPos.z);
      const gzMix = Math.min(1, Math.exp(-gzD / 72) * gzGlow * 0.85);
      _color.setRGB(
        0.48 + lf * 0.42 - gzMix * 0.32,
        0.58 + lf * 0.36 + gzMix * 0.16,
        0.72 + lf * 0.28 + gzMix * 0.28
      );
      this.mistInst.setColorAt(i, _color);
    }
    this.mistInst.instanceMatrix.needsUpdate = true;
    if (this.mistInst.instanceColor) this.mistInst.instanceColor.needsUpdate = true;

    // ── 6. Physical Water Spray & Splash Pool ──────────────────────────────
    let outCount = 0;
    for (let i = 0; i < MAX_SPRAY; i++) {
      const p = this.sprays[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      p.vx += (windX * windStrength * 3.2 - p.vx * 1.45) * dt;
      p.vz += (windZ * windStrength * 3.2 - p.vz * 1.45) * dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.15;
      }

      const lifeT = p.age / p.maxAge;
      const sz = (p.size0 + (p.size1 - p.size0) * lifeT) * (1 - lifeT * 0.28);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.setScalar(sz);
      _dummy.updateMatrix();
      this.sprayInst.setMatrixAt(outCount, _dummy.matrix);

      // Tint reacts to Godzilla dorsal glow, headlights, & lightning
      const fade = (1 - lifeT) * (1 - lifeT);
      if (p.tint === 1) {
        _color.setRGB(0.28 * fade, 0.72 * fade, 1.0 * fade);
      } else if (p.tint === 2) {
        _color.setRGB((0.76 + lf * 0.24) * fade, (0.86 + lf * 0.14) * fade, 1.0 * fade);
      } else {
        _color.setRGB((0.55 + lf * 0.35) * fade, (0.66 + lf * 0.28) * fade, (0.8 + lf * 0.2) * fade);
      }
      this.sprayInst.setColorAt(outCount, _color);
      outCount++;
    }
    this.sprayInst.count = outCount;
    if (outCount > 0) {
      this.sprayInst.instanceMatrix.needsUpdate = true;
      if (this.sprayInst.instanceColor) this.sprayInst.instanceColor.needsUpdate = true;
    }

    // ── 7. Volumetric Headlight Cones ──────────────────────────────────────
    this.headlightConeMat.uniforms.uOpacity.value =
      cameraMode === 'TOP_DOWN' ? 0.12 : cameraMode === 'FIRST_PERSON' ? 0.55 : 1.0;
    for (let i = 0; i < this.headlightCones.length; i++) {
      this.headlightCones[i].visible = cameraMode !== 'FIRST_PERSON';
    }
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.puddleMesh.geometry.dispose();
    this.puddleMat.dispose();
    this.rainLines.geometry.dispose();
    this.rainMat.dispose();
    this.mistInst.geometry.dispose();
    this.mistMat.dispose();
    this.sprayInst.geometry.dispose();
    this.sprayMat.dispose();
    this.boltMainLine.geometry.dispose();
    this.boltGlowLine.geometry.dispose();
    this.boltMainMat.dispose();
    this.boltGlowMat.dispose();
    this.boltBranches.forEach((b) => b.geometry.dispose());
    this.headlightConeMat.dispose();
    this.headlightCones.forEach((m) => m.geometry.dispose());
    this.puffTex.dispose();
    this.mistTex.dispose();
  }
}
