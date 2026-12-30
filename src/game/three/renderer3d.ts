import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GodzillaGameEngine } from '../engine';
import type { CameraMode } from '../types';
import {
  instantiateDriver,
  instantiateGodzilla,
  instantiateLandmine,
  instantiateMinigun,
  instantiateR32,
  instantiateFlakAdatsTurret,
  loadGameAssets,
  type LoadedDriverAsset,
  type LoadedGodzillaAsset,
  type LoadedLandmineAsset,
  type LoadedR32Asset,
  type LoadedRoofGunAsset,
} from './assetLoader';
import { buildCockpitRig, type CockpitRig } from './cockpit';
import { createMaterialLibrary, type GameMaterialLibrary } from './materials';
import { WORLD_SCALE } from './models';
import { StormSystem } from './stormSystem';
import { buildWorld3D, type World3DRig, type WorldExtraAssets } from './world3d';

// Pre-allocated math helpers (zero GC inside render loop!)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _gzWorldPos = new THREE.Vector3();
const _gzBreathImpactPos = new THREE.Vector3();
const _leftFootPos = new THREE.Vector3();
const _rightFootPos = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();
const _camSafePos = new THREE.Vector3();
const _jawPos = new THREE.Vector3();
const _mouthForward = new THREE.Vector3();
const _samplePos = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const CAM_TRANSITION_DURATION = 0.3;

function wrapAngleDiff(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  return cur + wrapAngleDiff(cur, target) * (1 - Math.exp(-lambda * dt));
}

const MAX_PARTICLES = 260;
const MAX_PROJECTILES = 140;
const MAX_MINES = 30;
const MAX_OIL = 120;
const MAX_SKIDS = 220;
const MAX_SHOCKWAVES = 16;

interface MountedWeaponsRig {
  heavyGunGroup: THREE.Group;
  heavyGunModel: THREE.Group;
  heavyGunFlashLeft: THREE.Mesh;
  heavyGunFlashRight: THREE.Mesh;
  launcherLeft: THREE.Group;
  launcherRight: THREE.Group;
  mineHatchGroup: THREE.Group;
  oilNozzleGroup: THREE.Group;
  minigunLeftGroup: THREE.Group;
  minigunRightGroup: THREE.Group;
  minigunFlashLeft: THREE.Mesh;
  minigunFlashRight: THREE.Mesh;
  roofY: number;
}

export interface RenderInputTelemetry {
  throttle: number;
  brake: number;
  handbrake: boolean;
}

export class GameRenderer3D {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  public assetsReady = false;
  public loadError: string | null = null;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly mats: GameMaterialLibrary;
  private world3d: World3DRig;
  private worldExtraAssets: WorldExtraAssets | null = null;
  private readonly cockpit: CockpitRig;
  private readonly storm: StormSystem;

  // Real GLB Actor Roots
  private readonly carRoot = new THREE.Group();
  private readonly carBodyGroup = new THREE.Group();
  private readonly carContactShadow: THREE.Mesh;
  private r32Asset: LoadedR32Asset | null = null;
  private driverAsset: LoadedDriverAsset | null = null;
  private weaponsRig: MountedWeaponsRig | null = null;
  private minePool: LoadedLandmineAsset[] = [];

  private readonly gzRoot = new THREE.Group();
  private readonly gzPivot = new THREE.Group();
  private readonly gzContactShadow: THREE.Mesh;
  private readonly gzMouthOrb: THREE.Mesh;
  private readonly gzMouthLight: THREE.PointLight;
  private gzAsset: LoadedGodzillaAsset | null = null;
  private gzMixer: THREE.AnimationMixer | null = null;
  private gzAction: THREE.AnimationAction | null = null;
  private gzAnimTime = 4.5;
  private gzCollapseT = 0;

  // Lighting rig
  private readonly moonKey: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly lightningLight: THREE.DirectionalLight;
  private readonly impactLight: THREE.PointLight;
  private readonly gzDorsalLight: THREE.PointLight;

  // Atomic breath 3D beam meshes
  private readonly breathGroup: THREE.Group;
  private readonly breathCore: THREE.Mesh;
  private readonly breathGlow: THREE.Mesh;
  private readonly breathTelegraph: THREE.Mesh;
  private readonly breathImpactOrb: THREE.Mesh;

  // Instanced VFX pools
  private readonly particleInst: THREE.InstancedMesh;
  private readonly projectileInst: THREE.InstancedMesh;
  private readonly oilInst: THREE.InstancedMesh;
  private readonly skidInst: THREE.InstancedMesh;
  private readonly shockwavePool: Array<THREE.Mesh>;

  // Camera damping, heading & transition state
  private camPos = new THREE.Vector3(95, 10, 202);
  private camLook = new THREE.Vector3(120, 4, 202);
  private camYaw = 0;
  private camFov = 60;
  private camInitialized = false;
  private lastCamMode: CameraMode = 'REAR_VIEW';
  private transitionFromMode: CameraMode = 'REAR_VIEW';
  private transitionT = 1;
  private transFromPos = new THREE.Vector3();
  private transFromLook = new THREE.Vector3();
  private transFromFov = 60;
  private prevWorldRef: unknown = null;
  private lastCarX = 0;
  private lastCarY = 0;
  private wheelSpinAngle = 0;
  private disposed = false;

  // Lightweight shared rear-view mirror render target for FIRST_PERSON cockpit reflections
  private readonly mirrorRT: THREE.WebGLRenderTarget;
  private readonly mirrorCam: THREE.PerspectiveCamera;
  private mirrorFrameCounter = 0;

  constructor(
    container: HTMLElement,
    onLoadProgress?: (pct: number, label: string, done: boolean, error?: string | null) => void
  ) {
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1320);
    this.scene.fog = new THREE.FogExp2(0x0d1726, 0.00105);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 6500);
    this.cockpit = buildCockpitRig();
    this.camera.add(this.cockpit.root);
    this.scene.add(this.camera);

    this.mirrorRT = new THREE.WebGLRenderTarget(256, 128, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
    });
    this.mirrorCam = new THREE.PerspectiveCamera(56, 2, 0.5, 1800);

    // Photorealistic Midnight Thunderstorm Lighting Rig (moody storm contrast with clear road readability)
    this.hemiLight = new THREE.HemisphereLight(0x7aa6d6, 0x162230, 0.92);
    this.scene.add(this.hemiLight);

    this.moonKey = new THREE.DirectionalLight(0xc2dcff, 1.18);
    this.moonKey.position.set(160, 190, -110);
    this.moonKey.castShadow = !this.isSoftwareGl;
    this.moonKey.shadow.mapSize.set(1024, 1024);
    this.moonKey.shadow.camera.near = 10;
    this.moonKey.shadow.camera.far = 480;
    const d = 120;
    this.moonKey.shadow.camera.left = -d;
    this.moonKey.shadow.camera.right = d;
    this.moonKey.shadow.camera.top = d;
    this.moonKey.shadow.camera.bottom = -d;
    this.moonKey.shadow.bias = -0.0005;
    this.moonKey.shadow.normalBias = 0.025;
    this.scene.add(this.moonKey, this.moonKey.target);

    const stormRimLight = new THREE.DirectionalLight(0x60a5fa, 0.56);
    stormRimLight.position.set(-140, 85, 160);
    this.scene.add(stormRimLight);

    this.lightningLight = new THREE.DirectionalLight(0xdbeafe, 0);
    this.lightningLight.position.set(-80, 180, -120);
    this.scene.add(this.lightningLight);

    this.impactLight = new THREE.PointLight(0x38bdf8, 0, 140, 1.35);
    this.scene.add(this.impactLight);

    // Localized Godzilla dorsal glow illuminating nearby mist, rain, wet tarmac & buildings
    this.gzDorsalLight = new THREE.PointLight(0x0ea5e9, 14, 190, 1.35);
    this.scene.add(this.gzDorsalLight);

    // Unified Storm System (sky dome, branching lightning, mist, GPU rain, wet puddles & physical spray)
    this.storm = new StormSystem();
    this.storm.attachToScene(this.scene);

    this.mats = createMaterialLibrary(this.renderer);
    this.world3d = buildWorld3D(
      { zones: [], buildings: [], ramps: [], aircraft: [], props: [], lights: [], repairBay: { x: 0, y: 0, w: 0, h: 0 } },
      this.mats
    );

    // Empty actor containers populated strictly by user's real GLB assets
    this.carContactShadow = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 2.9), this.mats.contactShadow);
    this.carContactShadow.rotation.x = -Math.PI / 2;
    this.carContactShadow.position.y = 0.04;
    this.carRoot.add(this.carContactShadow, this.carBodyGroup);
    this.carRoot.visible = false;
    this.scene.add(this.carRoot);

    this.gzContactShadow = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), this.mats.contactShadow);
    this.gzContactShadow.rotation.x = -Math.PI / 2;
    this.gzContactShadow.position.y = 0.08;
    this.gzRoot.add(this.gzContactShadow, this.gzPivot);
    this.gzMouthOrb = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.92 })
    );
    this.gzMouthOrb.visible = false;
    this.gzMouthLight = new THREE.PointLight(0x38bdf8, 0, 150, 1.3);
    this.scene.add(this.gzMouthOrb, this.gzMouthLight);
    this.gzRoot.visible = false;
    this.scene.add(this.gzRoot);

    // Tighter, fiercer 3D Atomic Breath beam!
    this.breathGroup = new THREE.Group();
    const coreGeo = new THREE.CylinderGeometry(0.6, 0.9, 1, 12, 1, true);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, 0.5);
    this.breathCore = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.96, side: THREE.DoubleSide })
    );
    const glowGeo = new THREE.CylinderGeometry(1.65, 2.3, 1, 12, 1, true);
    glowGeo.rotateX(Math.PI / 2);
    glowGeo.translate(0, 0, 0.5);
    this.breathGlow = new THREE.Mesh(
      glowGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const teleGeo = new THREE.CylinderGeometry(0.22, 0.22, 1, 8, 1, true);
    teleGeo.rotateX(Math.PI / 2);
    teleGeo.translate(0, 0, 0.5);
    this.breathTelegraph = new THREE.Mesh(
      teleGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.breathImpactOrb = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 14, 14),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.breathGroup.add(this.breathCore, this.breathGlow, this.breathTelegraph, this.breathImpactOrb);
    this.breathGroup.visible = false;
    this.scene.add(this.breathGroup);

    // (Branching 3D lightning & GPU 3-depth rain are now managed by this.storm)

    // Instanced VFX Pools (landmines now use REAL landmine.glb pool!)
    this.particleInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.55, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
      MAX_PARTICLES
    );
    this.particleInst.frustumCulled = false;
    this.particleInst.count = 0;
    this.scene.add(this.particleInst);

    this.projectileInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.1, 0.32, 0.32),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX_PROJECTILES
    );
    this.projectileInst.frustumCulled = false;
    this.projectileInst.count = 0;
    this.scene.add(this.projectileInst);

    this.oilInst = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
      this.mats.oilMaterial,
      MAX_OIL
    );
    this.oilInst.frustumCulled = false;
    this.oilInst.count = 0;
    this.scene.add(this.oilInst);

    this.skidInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 0.48).rotateX(-Math.PI / 2),
      this.mats.skidMaterial,
      MAX_SKIDS
    );
    this.skidInst.frustumCulled = false;
    this.skidInst.count = 0;
    this.scene.add(this.skidInst);

    this.shockwavePool = [];
    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 28).rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const m = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      m.visible = false;
      this.scene.add(m);
      this.shockwavePool.push(m);
    }

    // Load all 5 real optimized GLB assets!
    loadGameAssets(this.renderer, (pct, label) => {
      if (!this.disposed) onLoadProgress?.(pct, label, false, null);
    })
      .then((bundle) => {
        if (this.disposed) return;

        // 1. Black Nissan Skyline GT-R R32 with accurately split wheels!
        const r32 = instantiateR32(bundle.r32Template, this.isSoftwareGl);
        this.r32Asset = r32;
        this.carBodyGroup.add(r32.scene);

        // Headlight beams mounted cleanly at the R32 front fascia (+ volumetric rain-cutting cones!)
        const hlL = new THREE.SpotLight(0xfff4d6, 135, 138, Math.PI / 4.6, 0.52, 1.2);
        hlL.position.set(2.26, 0.66, -0.68);
        hlL.target.position.set(38, -0.4, -0.8);
        const hlR = new THREE.SpotLight(0xfff4d6, 135, 138, Math.PI / 4.6, 0.52, 1.2);
        hlR.position.set(2.26, 0.66, 0.68);
        hlR.target.position.set(38, -0.4, 0.8);
        this.carRoot.add(hlL, hlL.target, hlR, hlR.target);
        this.storm.attachHeadlightCones(this.carBodyGroup);

        // 2. Real Race Driver GLB aligned cleanly on the R32 RHD seat!
        const driver = instantiateDriver(bundle.driverTemplate);
        this.driverAsset = driver;
        this.carBodyGroup.add(driver.scene);

        // 3. Flush-mounted weapon system featuring REAL downloaded minigun GLBs & Flak Cannon + ADATS turret GLB!
        const mgLeftModel = instantiateMinigun(bundle.minigunTemplate);
        const mgRightModel = instantiateMinigun(bundle.minigunTemplate);
        const roofGun = instantiateFlakAdatsTurret(bundle.roofGunTemplate);
        this.weaponsRig = this.buildMountedWeapons(mgLeftModel.scene, mgRightModel.scene, roofGun, r32.dims.roofY);
        this.carRoot.visible = true;

        // 4. Primary Godzilla GLB (131 bones + embedded 9.96s animation + exact grounding!)
        const gz = instantiateGodzilla(bundle.godzillaTemplate, bundle.godzillaClips);
        this.gzAsset = gz;
        this.gzPivot.add(gz.scene);
        this.gzRoot.visible = true;

        if (gz.clips.length > 0) {
          this.gzMixer = new THREE.AnimationMixer(gz.scene);
          const action = this.gzMixer.clipAction(gz.clips[0]);
          action.play();
          this.gzAction = action;
        }

        // 5. Real Landmine GLB pool (30 lightweight 380-tri mines!)
        this.minePool = [];
        for (let i = 0; i < MAX_MINES; i++) {
          const lm = instantiateLandmine(bundle.landmineTemplate);
          lm.scene.visible = false;
          this.scene.add(lm.scene);
          this.minePool.push(lm);
        }

        this.worldExtraAssets = {
          intlAirportTemplate: bundle.intlAirportTemplate,
          beaverAirportTemplate: bundle.beaverAirportTemplate,
          beaverAssetsTemplate: bundle.beaverAssetsTemplate,
          cessnaTemplate: bundle.cessnaTemplate,
          heroMountainTemplate: bundle.heroMountainTemplate,
          asphalt8RampsTemplate: bundle.asphalt8RampsTemplate,
          carRacingRampTemplate: bundle.carRacingRampTemplate,
          circleRampTemplate: bundle.circleRampTemplate,
          roundShapeRampTemplate: bundle.roundShapeRampTemplate,
          tonyHawksLoopTemplate: bundle.tonyHawksLoopTemplate,
          fuelTruckTemplate: bundle.fuelTruckTemplate,
          vanServicesTemplate: bundle.vanServicesTemplate,
          airportTowerTemplate: bundle.airportTowerTemplate,
        };
        this.prevWorldRef = null;

        this.assetsReady = true;
        onLoadProgress?.(100, 'READY', true, null);
      })
      .catch((err) => {
        if (this.disposed) return;
        this.loadError = err instanceof Error ? err.message : 'Failed to load 3D models';
        onLoadProgress?.(0, 'LOAD ERROR', false, this.loadError);
      });
  }

  /**
   * Sleek, low-profile weapon mounts that hug the real R32 body contours tightly
   * (zero giant floating blue boxes!).
   */
  private buildMountedWeapons(
    mgLeftScene: THREE.Group,
    mgRightScene: THREE.Group,
    roofGun: LoadedRoofGunAsset,
    roofY: number
  ): MountedWeaponsRig {
    const gunmetal = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.36, metalness: 0.85 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x333c4a, roughness: 0.32, metalness: 0.9 });
    const redTip = new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.4, roughness: 0.4 });

    // 1. REAL Flak Cannon with ADATS Missiles GLB seated flush on center roof!
    const heavyGunGroup = new THREE.Group();
    heavyGunGroup.position.set(-0.34, roofY - 0.03, 0);
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.43, 0.06, 20), gunmetal);
    turretBase.position.y = 0.01;
    turretBase.receiveShadow = true;
    const heavyGunModel = roofGun.scene;
    heavyGunModel.position.y = 0.02;
    const flashGeo = new THREE.ConeGeometry(0.14, 0.56, 8);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 });
    const heavyGunFlashLeft = new THREE.Mesh(flashGeo, flashMat);
    heavyGunFlashLeft.rotation.z = -Math.PI / 2;
    heavyGunFlashLeft.position.set(roofGun.barrelOffsetX + 0.24, roofGun.muzzleY + 0.02, -roofGun.barrelOffsetZ);
    heavyGunFlashLeft.visible = false;
    const heavyGunFlashRight = new THREE.Mesh(flashGeo, flashMat);
    heavyGunFlashRight.rotation.z = -Math.PI / 2;
    heavyGunFlashRight.position.set(roofGun.barrelOffsetX + 0.24, roofGun.muzzleY + 0.02, roofGun.barrelOffsetZ);
    heavyGunFlashRight.visible = false;
    heavyGunGroup.add(turretBase, heavyGunModel, heavyGunFlashLeft, heavyGunFlashRight);
    this.carBodyGroup.add(heavyGunGroup);

    // 2. Dual Side Rocket / Grenade Launchers — sleek compact pods hugged tight to rear quarter panels!
    const makeLauncher = (zSign: number) => {
      const g = new THREE.Group();
      g.position.set(-0.56, 0.84, zSign * 0.96);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.14), gunmetal);
      bracket.position.set(0, -0.02, -zSign * 0.08);
      const tube1 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.58, 10), steel);
      tube1.rotation.z = Math.PI / 2;
      tube1.position.set(0, 0.04, 0);
      const tube2 = tube1.clone();
      tube2.position.y = -0.05;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.11), redTip);
      cap.position.x = 0.28;
      g.add(bracket, tube1, tube2, cap);
      return g;
    };
    const launcherLeft = makeLauncher(-1);
    const launcherRight = makeLauncher(1);
    this.carBodyGroup.add(launcherLeft, launcherRight);

    // 3. Rear Landmine Deploy Hatch — tucked beneath rear bumper
    const mineHatchGroup = new THREE.Group();
    mineHatchGroup.position.set(-2.14, 0.28, 0);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.44), gunmetal);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.36), this.mats.propOrange);
    stripe.position.x = -0.1;
    mineHatchGroup.add(hatch, stripe);
    this.carBodyGroup.add(mineHatchGroup);

    // (ADATS missile pods are integrated directly into the roof Flak/ADATS turret GLB)

    // 5. Rear Oil Spill Nozzle & Tank
    const oilNozzleGroup = new THREE.Group();
    oilNozzleGroup.position.set(-1.98, 0.28, 0.52);
    const oilTank = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.32, 10), this.mats.propYellow);
    oilTank.rotation.z = Math.PI / 2;
    oilNozzleGroup.add(oilTank);
    this.carBodyGroup.add(oilNozzleGroup);

    // 6. REAL Downloaded Gatling Minigun GLBs mounted tight along BOTH front fenders!
    const buildSideMinigun = (zSign: number, model: THREE.Group) => {
      const g = new THREE.Group();
      g.position.set(0.76, 0.72, zSign * 0.96);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.18), gunmetal);
      bracket.position.set(-0.08, -0.04, -zSign * 0.12);
      const flash = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.48, 7),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
      );
      flash.rotation.z = -Math.PI / 2;
      flash.position.set(0.76, 0.02, 0);
      flash.visible = false;
      g.add(bracket, model, flash);
      return { g, flash };
    };
    const mgL = buildSideMinigun(-1, mgLeftScene);
    const mgR = buildSideMinigun(1, mgRightScene);
    this.carBodyGroup.add(mgL.g, mgR.g);

    return {
      heavyGunGroup,
      heavyGunModel,
      heavyGunFlashLeft,
      heavyGunFlashRight,
      launcherLeft,
      launcherRight,
      mineHatchGroup,
      oilNozzleGroup,
      minigunLeftGroup: mgL.g,
      minigunRightGroup: mgR.g,
      minigunFlashLeft: mgL.flash,
      minigunFlashRight: mgR.flash,
      roofY,
    };
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  private ensureWorldBuilt(engine: GodzillaGameEngine): void {
    if (this.prevWorldRef === engine.world) return;
    this.prevWorldRef = engine.world;
    if (this.world3d.root.parent) this.scene.remove(this.world3d.root);
    const rebuilt = buildWorld3D(engine.world, this.mats, this.worldExtraAssets);
    this.world3d = rebuilt;
    engine.terrainCollider = rebuilt.collider;
    this.scene.add(rebuilt.root);
    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);
  }

  private animateDriverBones(engine: GodzillaGameEngine, inp: RenderInputTelemetry): void {
    const drv = this.driverAsset;
    if (!drv) return;
    const car = engine.car;
    const b = drv.bones;

    // Apply subtle quaternion DELTAS relative to the clean seated restPose (never overwrite Euler!)
    const applyDelta = (bone: THREE.Object3D | null, ax: number, ay: number, az: number, angle: number) => {
      if (!bone) return;
      const rest = drv.restPose.get(bone);
      if (!rest) return;
      _axis.set(ax, ay, az).normalize();
      _deltaQ.setFromAxisAngle(_axis, angle);
      bone.quaternion.copy(rest).multiply(_deltaQ);
    };

    const steer = THREE.MathUtils.clamp(car.steerAngle, -1, 1);
    const leanPitch = THREE.MathUtils.clamp((inp.brake - inp.throttle) * 0.08 - car.bodyPitch * 0.16, -0.14, 0.14);
    const leanRoll = THREE.MathUtils.clamp(car.bodyRoll * 0.22 + steer * 0.05, -0.14, 0.14);

    applyDelta(b.spine, 1, 0, 0, leanPitch);
    applyDelta(b.spine2, 0, 0, 1, leanRoll);
    applyDelta(b.neck, 0, 1, 0, -steer * 0.18);
    applyDelta(b.leftArm, 1, 0, 0, steer * 0.14);
    applyDelta(b.rightArm, 1, 0, 0, -steer * 0.14);

    // Preserve driver model; hide only while camera eye is seated inside cockpit cabin
    const insideCockpit =
      engine.cameraMode === 'FIRST_PERSON' && (this.transitionT >= 1 || this.transitionT >= 0.82);
    drv.scene.visible = !insideCockpit;
  }

  /**
   * Drives Godzilla's embedded 9.96s animation AND keeps his planted feet strictly
   * flush at y = 0 while alive, and his entire fallen body ON TOP of the tarmac when defeated!
   */
  private updateGodzillaAnimation(engine: GodzillaGameEngine, dt: number, t: number): void {
    const gz = engine.godzilla;
    const asset = this.gzAsset;
    if (!asset) return;

    const isDefeated = gz.action === 'DEFEATED';
    const isMoving = gz.action === 'ROAM' || gz.action === 'CHASE' || gz.action === 'INVESTIGATE';

    if (this.gzMixer && this.gzAction) {
      if (isDefeated) {
        this.gzMixer.timeScale = 0;
      } else if (gz.action === 'CHARGE_BREATH') {
        this.gzAnimTime = THREE.MathUtils.lerp(this.gzAnimTime, 0.9 + gz.breathChargeProgress * 1.6, Math.min(1, dt * 6));
        this.gzAction.time = this.gzAnimTime;
        this.gzMixer.timeScale = 0;
        this.gzMixer.update(0.0001);
      } else if (gz.action === 'LOCK_BREATH') {
        this.gzAnimTime = THREE.MathUtils.lerp(this.gzAnimTime, 2.55, Math.min(1, dt * 8));
        this.gzAction.time = this.gzAnimTime;
        this.gzMixer.timeScale = 0;
        this.gzMixer.update(0.0001);
      } else if (gz.action === 'FIRE_BREATH') {
        this.gzAnimTime = 2.95 + Math.sin(t * 9.5) * 0.35;
        this.gzAction.time = this.gzAnimTime;
        this.gzMixer.timeScale = 0;
        this.gzMixer.update(0.0001);
      } else if (gz.action === 'ROAR') {
        this.gzAnimTime = 2.0 + ((t * 1.1) % 1.5);
        this.gzAction.time = this.gzAnimTime;
        this.gzMixer.timeScale = 0;
        this.gzMixer.update(0.0001);
      } else if (gz.action === 'TAIL_SWEEP') {
        this.gzAnimTime = 5.6 + ((gz.tailSwing * 0.5 + 0.5) % 1) * 2.0;
        this.gzAction.time = this.gzAnimTime;
        this.gzMixer.timeScale = 0;
        this.gzMixer.update(0.0001);
      } else {
        const speed = isMoving ? 1.1 : 0.45;
        this.gzAnimTime += dt * speed;
        if (this.gzAnimTime < 4.2 || this.gzAnimTime > 9.6) this.gzAnimTime = 4.2;
        this.gzAction.time = this.gzAnimTime;
        this.gzMixer.timeScale = 0;
        this.gzMixer.update(0.0001);
      }
    }

    if (isDefeated) {
      this.gzCollapseT = Math.min(1, this.gzCollapseT + dt * 0.85);
      // Smooth ease-out sideways/forward fall ON TOP of the tarmac!
      const ease = 1 - Math.pow(1 - this.gzCollapseT, 2.6);
      this.gzPivot.rotation.z = 0;
      this.gzPivot.rotation.x = ease * (Math.PI * 0.48); // fall onto his side!
      this.gzPivot.position.y = 0;
      this.gzRoot.updateMatrixWorld(true);

      // Compute LIVE lowest bone Y after tilting and lift pivot so NOTHING goes underground!
      let minY = Infinity;
      for (const bone of asset.collapseSamples) {
        bone.getWorldPosition(_samplePos);
        if (_samplePos.y < minY) minY = _samplePos.y;
      }
      if (Number.isFinite(minY)) {
        const bodyPadding = 3.2; // keeps chest/thigh skin resting cleanly on asphalt!
        this.gzPivot.position.y = Math.max(0, -minY + bodyPadding);
      }
    } else {
      this.gzCollapseT = 0;
      this.gzPivot.rotation.x = THREE.MathUtils.lerp(this.gzPivot.rotation.x, 0, Math.min(1, dt * 6));
      if (gz.action === 'SLIPPING') {
        const fall = Math.sin(gz.slipProgress * Math.PI);
        this.gzPivot.rotation.z = -fall * 0.65;
      } else {
        this.gzPivot.rotation.z = THREE.MathUtils.lerp(
          this.gzPivot.rotation.z,
          -gz.breathLeanForward * 0.12,
          Math.min(1, dt * 6)
        );
      }
      this.gzPivot.position.y = 0;
      this.gzRoot.updateMatrixWorld(true);

      // Live foot-to-tarmac grounding: lowest foot/toe bone always sits firmly on y = 0!
      let minFootY = Infinity;
      for (const foot of asset.groundSamples) {
        foot.getWorldPosition(_samplePos);
        if (_samplePos.y < minFootY) minFootY = _samplePos.y;
      }
      if (Number.isFinite(minFootY)) {
        const soleOffset = 1.6; // flesh thickness beneath ankle/toe joint!
        const lift = Math.max(-2.5, Math.min(2.5, -minFootY + soleOffset));
        const bob = isMoving ? Math.abs(Math.sin(gz.walkCycle)) * 0.55 : 0;
        this.gzPivot.position.y = lift + bob;
      }
    }

    // Dim/Glow Godzilla's real emissiveTexture dorsal plates!
    const glow = gz.dorsalGlow;
    const isCharged = gz.breathActive || gz.action === 'LOCK_BREATH' || gz.action === 'FIRE_BREATH';
    for (const mat of asset.materials) {
      if (gz.hitFlash > 0.1) {
        mat.emissive.setHex(0x99f6e4);
        mat.emissiveIntensity = 1.5;
      } else if (isCharged) {
        mat.emissive.setHex(0x38bdf8);
        mat.emissiveIntensity = 1.4 + glow * 4.2 + Math.sin(t * 28) * 0.45;
      } else {
        mat.emissive.setHex(0x0ea5e9);
        mat.emissiveIntensity = 0.25 + glow * 2.0;
      }
    }
  }

  public render(engine: GodzillaGameEngine, dt: number, inp: RenderInputTelemetry): void {
    this.ensureWorldBuilt(engine);
    const s = WORLD_SCALE;
    const t = engine.weather.time;
    const car = engine.car;
    const gz = engine.godzilla;

    this.world3d.update(engine.world, t);

    // Sync Black Nissan Skyline GT-R R32 + Driver + 6 Flush Weapons
    const cx = car.x * s;
    const cy = car.z * s;
    const cz = car.y * s;
    this.carRoot.position.set(cx, cy, cz);
    this.carRoot.rotation.y = -car.angle;

    const rollX = THREE.MathUtils.clamp(car.bodyRoll * 0.42, -0.22, 0.22);
    const loopPitch = car.loopPitch ?? 0;
    const pitchZ = car.inLoop
      ? loopPitch
      : THREE.MathUtils.clamp(car.bodyPitch * 0.52, -0.48, 0.52);
    this.carBodyGroup.rotation.x = car.inLoop ? 0 : rollX;
    this.carBodyGroup.rotation.z = pitchZ;
    // Lift chassis pivot by the vertical drop of the lowest tilted bumper/wheel corner so nothing sinks into tarmac
    const bumperDrop = car.inLoop
      ? 0.68
      : Math.sin(Math.abs(pitchZ)) * 2.15 + Math.sin(Math.abs(rollX)) * 0.9;
    this.carBodyGroup.position.y = Math.max(0, bumperDrop);
    this.carContactShadow.visible = !car.inLoop;
    this.carContactShadow.position.y = Math.max(-cy + 0.05, 0.04);
    const altScale = 1 + Math.min(1.6, car.z / 160);
    this.carContactShadow.scale.set(altScale, altScale, 1);

    if (this.r32Asset) {
      const moved = Math.hypot(car.x - this.lastCarX, car.y - this.lastCarY);
      this.lastCarX = car.x;
      this.lastCarY = car.y;
      this.wheelSpinAngle += moved * s * (car.signedSpeed >= 0 ? -2.3 : 2.3);
      for (const w of this.r32Asset.wheels) w.rotation.z = this.wheelSpinAngle;
      for (const fp of this.r32Asset.frontSteerPivots) fp.rotation.y = -car.steerAngle * 0.46;

      if (this.r32Asset.bodyPaintMat) {
        const shade =
          car.hitFlash > 0.1 ? 0xffffff
          : car.damageStage === 0 ? 0x0a0c12
          : car.damageStage === 1 ? 0x121418
          : car.damageStage === 2 ? 0x1e1815
          : 0x261712;
        this.r32Asset.bodyPaintMat.color.setHex(shade);
        this.r32Asset.bodyPaintMat.roughness = 0.12 + car.damageStage * 0.16;
      }

      const braking = inp.brake > 0.1 || inp.handbrake || car.isDrifting;
      for (const bm of this.r32Asset.brakeMats) bm.emissiveIntensity = braking ? 3.8 : 1.25;
      const reversing = car.gear < 0;
      for (const rm of this.r32Asset.reverseLightMats) rm.emissiveIntensity = reversing ? 3.2 : 0.24;
    }

    this.animateDriverBones(engine, inp);

    // Flush-mounted weapon animations
    if (this.weaponsRig) {
      const wr = this.weaponsRig;
      const angleToGz = Math.atan2(gz.y - car.y, gz.x - car.x) - car.angle;
      const wg = engine.weapons.HEAVY_GUN;
      const wm = engine.weapons.MISSILE_BARRAGE;
      wr.heavyGunGroup.position.y = wr.roofY - 0.03 + wg.deployAnim * 0.03 + wm.deployAnim * 0.03;
      wr.heavyGunGroup.rotation.y = -angleToGz;
      wr.heavyGunModel.position.x = -wg.recoil * 0.11 - wm.recoil * 0.07;
      wr.heavyGunModel.rotation.z = wm.deployAnim * 0.1 + wm.recoil * 0.05;
      const flakFlash = wg.recoil > 0.45;
      wr.heavyGunFlashLeft.visible = flakFlash;
      wr.heavyGunFlashRight.visible = flakFlash;

      const wl = engine.weapons.LAUNCHER;
      wr.launcherLeft.position.z = -0.96 - wl.deployAnim * 0.06;
      wr.launcherRight.position.z = 0.96 + wl.deployAnim * 0.06;
      wr.launcherLeft.position.x = -0.56 - wl.recoil * 0.1;
      wr.launcherRight.position.x = -0.56 - wl.recoil * 0.1;

      const wmg = engine.weapons.MINIGUN;
      wr.minigunLeftGroup.position.z = -0.96 - wmg.deployAnim * 0.05;
      wr.minigunRightGroup.position.z = 0.96 + wmg.deployAnim * 0.05;
      wr.minigunLeftGroup.position.x = 0.76 - wmg.recoil * 0.06;
      wr.minigunRightGroup.position.x = 0.76 - wmg.recoil * 0.06;
      const mgShake = wmg.barrelSpeed > 8 ? Math.sin(t * 70) * 0.035 : 0;
      wr.minigunLeftGroup.rotation.x = mgShake;
      wr.minigunRightGroup.rotation.x = -mgShake;
      const mgFlash = wmg.barrelSpeed > 8 && wmg.recoil > 0.25;
      wr.minigunFlashLeft.visible = mgFlash;
      wr.minigunFlashRight.visible = mgFlash;
    }

    // Sync Colossal Primary Godzilla GLB grounded on real terrain elevation
    const gx = gz.x * s;
    const gzz = gz.y * s;
    const gzGround = engine.terrainCollider ? engine.terrainCollider.sampleGround(gx, gzz, 45, 25).y : 0;
    this.gzRoot.position.set(gx, gzGround, gzz);
    this.gzRoot.rotation.y = -gz.angle;
    this.updateGodzillaAnimation(engine, dt, t);

    // Atomic Breath anchored directly to Godzilla's real jaw bone!
    this.gzRoot.updateMatrixWorld(true);
    if (this.gzAsset?.bones.jaw) {
      this.gzAsset.bones.jaw.getWorldPosition(_jawPos);
      _mouthForward.set(Math.cos(gz.angle), 0, Math.sin(gz.angle)).multiplyScalar(2.4);
      _jawPos.add(_mouthForward);
      _jawPos.y += 1.0;
    } else if (this.gzAsset?.bones.head) {
      this.gzAsset.bones.head.getWorldPosition(_jawPos);
      _mouthForward.set(Math.cos(gz.angle), 0, Math.sin(gz.angle)).multiplyScalar(3.2);
      _jawPos.add(_mouthForward);
    } else {
      _jawPos.set(gx + Math.cos(gz.angle) * 9, 28, gzz + Math.sin(gz.angle) * 9);
    }

    const showOrb = gz.action === 'CHARGE_BREATH' || gz.action === 'LOCK_BREATH' || gz.action === 'FIRE_BREATH';
    this.gzMouthOrb.visible = showOrb && this.assetsReady;
    this.gzMouthOrb.position.copy(_jawPos);
    this.gzMouthLight.position.copy(_jawPos);
    if (showOrb) {
      const orbScale =
        gz.action === 'FIRE_BREATH' ? 1.2 + Math.sin(t * 45) * 0.16
        : gz.action === 'LOCK_BREATH' ? 0.95 + Math.sin(t * 32) * 0.12
        : 0.25 + gz.breathChargeProgress * 0.72;
      this.gzMouthOrb.scale.setScalar(orbScale);
      this.gzMouthLight.intensity = gz.action === 'FIRE_BREATH' ? 110 : 35 + gz.breathChargeProgress * 60;
    } else {
      this.gzMouthLight.intensity = 0;
    }

    const showTelegraph = gz.action === 'LOCK_BREATH' && this.assetsReady;
    const showBeam = gz.action === 'FIRE_BREATH' && gz.breathLength > 8 && this.assetsReady;
    this.breathGroup.visible = showTelegraph || showBeam;

    if (showTelegraph || showBeam) {
      const endX = showBeam ? gz.breathImpactX * s : (gz.x + Math.cos(gz.breathAngle) * gz.breathMaxLength) * s;
      const endZ = showBeam ? gz.breathImpactY * s : (gz.y + Math.sin(gz.breathAngle) * gz.breathMaxLength) * s;
      const endY = showBeam ? Math.max(0.5, gz.breathImpactZ * s) : 1.5;
      _vA.set(endX, endY, endZ);
      _vB.subVectors(_vA, _jawPos);
      const len = Math.max(1, _vB.length());
      this.breathGroup.position.copy(_jawPos);
      this.breathGroup.lookAt(_vA);

      this.breathTelegraph.visible = showTelegraph;
      this.breathTelegraph.scale.set(1, 1, len);
      this.breathCore.visible = showBeam;
      this.breathGlow.visible = showBeam;
      this.breathImpactOrb.visible = showBeam;

      if (showBeam) {
        const flicker = 0.88 + Math.sin(t * 58) * 0.12;
        this.breathCore.scale.set(flicker, flicker, len);
        this.breathGlow.scale.set(flicker * 1.12, flicker * 1.12, len);
        this.breathImpactOrb.position.set(0, 0, len);
        this.breathImpactOrb.scale.setScalar(0.95 + Math.sin(t * 42) * 0.2);
        this.impactLight.position.set(endX, endY + 3, endZ);
        this.impactLight.intensity = 120;
      } else {
        this.impactLight.intensity = 0;
      }
    } else {
      this.impactLight.intensity = 0;
    }

    // Midnight thunderstorm lighting & atmospheric fog (scales safely with camera altitude)
    const lf = engine.weather.lightningFlash;
    const lAngle = engine.weather.lightningDirAngle ?? -1.1;
    const carBraking = inp.brake > 0.1 || inp.handbrake || car.isDrifting;
    const baseFog = 0.00105;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = Math.max(0.00035, baseFog * (1.0 - lf * 0.24) + (engine.weather.rainIntensity - 0.7) * 0.00022);
    fog.color.setHex(lf > 0.25 ? 0x243b5c : 0x0d1726);
    this.scene.background = _color.setHex(lf > 0.25 ? 0x223856 : 0x0b1320);

    this.lightningLight.position.set(
      cx + Math.cos(lAngle) * 160,
      195,
      cz + Math.sin(lAngle) * 160
    );
    this.lightningLight.intensity = lf * 3.1;
    this.hemiLight.intensity = 0.92 + lf * 0.65;

    // Localized Godzilla blue dorsal light illuminates nearby fog, wet tarmac & buildings
    const gzDorsal = gz.dorsalGlow + (showBeam ? 1.1 : showTelegraph ? 0.6 : 0);
    _gzWorldPos.set(gx, gzGround + 22, gzz);
    this.gzDorsalLight.position.copy(_gzWorldPos);
    this.gzDorsalLight.intensity = gz.action === 'DEFEATED' ? 4 : 18 + gzDorsal * 95;
    _gzBreathImpactPos.set(gz.breathImpactX * s, Math.max(0.5, gz.breathImpactZ * s), gz.breathImpactY * s);

    this.moonKey.position.set(cx + 95, 130, cz - 80);
    this.moonKey.target.position.set(cx, 0, cz);
    this.moonKey.target.updateMatrixWorld();

    this.updateCamera(engine, dt, cx, cy, cz, inp, lf, showOrb ? 1 : 0);

    // Physical R32 & Godzilla water interaction (ripples, splashes, spray & audio)
    this.storm.updateCarWater(car, carBraking, dt, engine.audio);
    let lfPos: THREE.Vector3 | null = null;
    let rfPos: THREE.Vector3 | null = null;
    if (this.gzAsset?.bones.leftFoot) {
      this.gzAsset.bones.leftFoot.getWorldPosition(_leftFootPos);
      lfPos = _leftFootPos;
    }
    if (this.gzAsset?.bones.rightFoot) {
      this.gzAsset.bones.rightFoot.getWorldPosition(_rightFootPos);
      rfPos = _rightFootPos;
    }
    this.storm.updateGodzillaWater(gz, lfPos, rfPos, dt, engine.audio);

    // Update sky dome, branching lightning, mist, GPU 3-depth rain, puddles & spray pool
    this.storm.update({
      dt,
      time: t,
      weather: engine.weather,
      camera: this.camera,
      cameraMode: engine.cameraMode,
      car,
      carBraking,
      gz,
      gzWorldPos: _gzWorldPos,
      gzMouthPos: _jawPos,
      gzBreathImpactPos: _gzBreathImpactPos,
      gzBreathActive: showBeam,
      gzDorsalIntensity: gzDorsal,
    });

    this.updatePools(engine, s, t);

    // Lightweight live mirror reflection pass (every other frame, FIRST_PERSON + hardware WebGL only)
    if (engine.cameraMode === 'FIRST_PERSON' && this.cockpit.root.visible && !this.isSoftwareGl) {
      if ((this.mirrorFrameCounter++ & 1) === 0) {
        const cos = Math.cos(car.angle);
        const sin = Math.sin(car.angle);
        this.mirrorCam.position.set(cx - cos * 0.3, cy + 1.85, cz - sin * 0.3);
        this.mirrorCam.lookAt(cx - cos * 80, cy + 1.55, cz - sin * 80);

        const prevCockpitVis = this.cockpit.root.visible;
        const prevBodyVis = this.carBodyGroup.visible;
        this.cockpit.root.visible = false;
        this.carBodyGroup.visible = false;

        this.renderer.setRenderTarget(this.mirrorRT);
        this.renderer.render(this.scene, this.mirrorCam);
        this.renderer.setRenderTarget(null);

        this.cockpit.root.visible = prevCockpitVis;
        this.carBodyGroup.visible = prevBodyVis;
      }
      this.cockpit.setMirrorTexture(this.mirrorRT.texture);
    } else {
      this.cockpit.setMirrorTexture(null);
    }

    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Fast zero-GC anti-clipping check for third-person cameras against building AABBs
   * and terrain elevation so the camera never clips inside ground, walls, or the R32.
   */
  private resolveCameraObstacles(
    engine: GodzillaGameEngine,
    cx: number,
    cy: number,
    cz: number,
    desired: THREE.Vector3,
    out: THREE.Vector3
  ): void {
    const s = WORLD_SCALE;
    out.copy(desired);

    // Ray origin near center of R32 roof/cabin
    _camOrigin.set(cx, cy + 1.55, cz);
    const dx = desired.x - _camOrigin.x;
    const dy = desired.y - _camOrigin.y;
    const dz = desired.z - _camOrigin.z;
    const rayLen = Math.hypot(dx, dy, dz);

    if (rayLen > 0.01) {
      let bestT = 1.0;
      let hitBuildingHeight = 0;
      const pad = 0.85;
      const buildings = engine.world.buildings;

      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (b.destroyed) continue;
        const minX = b.x * s - pad;
        const maxX = (b.x + b.w) * s + pad;
        const minZ = b.y * s - pad;
        const maxZ = (b.y + b.h) * s + pad;
        const maxY = Math.max(4.5, b.height * s) + pad;

        // Quick reject far buildings (keeps mobile frame cost near zero)
        const bCx = (minX + maxX) * 0.5;
        const bCz = (minZ + maxZ) * 0.5;
        const bRx = (maxX - minX) * 0.5 + rayLen + 2;
        const bRz = (maxZ - minZ) * 0.5 + rayLen + 2;
        if (Math.abs(cx - bCx) > bRx || Math.abs(cz - bCz) > bRz) continue;

        // Slab intersection for ray segment [_camOrigin -> desired] against AABB
        let tMin = 0;
        let tMax = bestT;

        if (Math.abs(dx) < 1e-5) {
          if (_camOrigin.x < minX || _camOrigin.x > maxX) continue;
        } else {
          let t1 = (minX - _camOrigin.x) / dx;
          let t2 = (maxX - _camOrigin.x) / dx;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) continue;
        }

        if (Math.abs(dz) < 1e-5) {
          if (_camOrigin.z < minZ || _camOrigin.z > maxZ) continue;
        } else {
          let t1 = (minZ - _camOrigin.z) / dz;
          let t2 = (maxZ - _camOrigin.z) / dz;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) continue;
        }

        if (Math.abs(dy) < 1e-5) {
          if (_camOrigin.y < -0.5 || _camOrigin.y > maxY) continue;
        } else {
          let t1 = (-0.5 - _camOrigin.y) / dy;
          let t2 = (maxY - _camOrigin.y) / dy;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) continue;
        }

        if (tMin > 0 && tMin < bestT) {
          bestT = tMin;
          hitBuildingHeight = maxY;
        }
      }

      if (bestT < 1.0) {
        const pullT = Math.max(0.18, bestT - 0.08);
        out.set(_camOrigin.x + dx * pullT, _camOrigin.y + dy * pullT, _camOrigin.z + dz * pullT);
        // Prevent pulled-in camera from clipping inside the R32 chassis
        const hDist = Math.hypot(out.x - cx, out.z - cz);
        if (hDist < 4.8) {
          const lift = Math.min(9.5, Math.max(out.y, Math.min(hitBuildingHeight + 1.2, cy + 7.2)));
          out.y = Math.max(out.y, lift);
        }
      }
    }

    // Keep camera safely above tarmac, hills & ramps
    if (engine.terrainCollider) {
      const groundY = engine.terrainCollider.sampleGround(out.x, out.z, out.y + 4, 30).y;
      if (out.y < groundY + 1.55) out.y = groundY + 1.55;
    } else if (out.y < 1.55) {
      out.y = 1.55;
    }
    // Never dip below the car chassis plane
    if (out.y < cy + 1.45) out.y = cy + 1.45;
  }

  private updateCamera(
    engine: GodzillaGameEngine,
    dt: number,
    cx: number,
    cy: number,
    cz: number,
    inp: RenderInputTelemetry,
    lightningFlash: number,
    atomicGlow: number
  ): void {
    const car = engine.car;
    const mode = engine.cameraMode;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const shakeAmt = engine.screenShake * 0.065;
    const sx = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;
    const sy = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;

    // Trigger short, smooth transition on perspective switch (no abrupt snap!)
    if (!this.camInitialized) {
      this.camYaw = car.angle;
      this.lastCamMode = mode;
      this.transitionFromMode = mode;
      this.transitionT = 1;
      this.camInitialized = true;
      const initDist = mode === 'FRONT_VIEW' ? 10.4 : -10.6;
      this.camPos.set(cx + cos * initDist, cy + 3.8, cz + sin * initDist);
      this.camLook.set(cx + cos * (mode === 'FRONT_VIEW' ? 0.5 : 11), cy + 1.6, cz + sin * (mode === 'FRONT_VIEW' ? 0.5 : 11));
      this.camFov = mode === 'FIRST_PERSON' ? 68 : 60;
    } else if (mode !== this.lastCamMode) {
      this.transFromPos.copy(this.camera.position);
      this.transFromLook.copy(this.camLook);
      this.transFromFov = this.camera.fov;
      this.transitionFromMode = this.lastCamMode;
      this.lastCamMode = mode;
      this.transitionT = 0;
    }

    if (this.transitionT < 1) {
      this.transitionT = Math.min(1, this.transitionT + dt / CAM_TRANSITION_DURATION);
    }
    const eased = 1 - Math.pow(1 - this.transitionT, 3);

    // Smooth shortest-angle heading tracking for crisp drift/turn following with zero wrap snap
    this.camYaw = dampAngle(this.camYaw, car.angle, mode === 'FRONT_VIEW' ? 9.5 : 8.0, dt);
    const yawCos = Math.cos(this.camYaw);
    const yawSin = Math.sin(this.camYaw);

    const speedFrac = Math.min(1, car.speedKmh / 240);
    const airFactor = Math.min(1, car.z / 160);

    let targetFov = 60;

    if (mode === 'FIRST_PERSON') {
      // Realistic R32 driver's eye level inside the cockpit
      const eyeYBase = Math.max(cy + 1.22, 1.05);
      _vA.set(cx + cos * 0.34, eyeYBase, cz + sin * 0.34);
      _vB.set(cx + cos * 42, eyeYBase - 0.1 + car.bodyPitch * 14, cz + sin * 42);
      targetFov = 68 + speedFrac * 7 + Math.min(4, car.z / 50);

      // Update cockpit telemetry every frame while active or entering cockpit
      this.cockpit.update({
        steerVisual: car.steerAngle,
        wiperAngle: car.wiperAngle,
        speedKmh: car.speedKmh,
        rpm: car.rpm,
        gear: car.gear,
        throttle: inp.throttle,
        brake: inp.brake,
        handbrake: inp.handbrake,
        isDrifting: car.isDrifting,
        damageStage: car.damageStage,
        atomicGlow: engine.godzilla.action === 'FIRE_BREATH' ? 1 : atomicGlow * engine.godzilla.breathChargeProgress,
        lightningFlash,
        rainIntensity: engine.weather.rainIntensity,
        windStrength: engine.weather.windStrength,
        time: engine.weather.time,
      });

      const showCabin = eased >= 0.82 || this.transitionT >= 1;
      this.cockpit.root.visible = showCabin;
      this.carBodyGroup.visible = !showCabin;
      if (showCabin) {
        this.cockpit.root.rotation.z = THREE.MathUtils.clamp(-car.bodyRoll * 0.14, -0.07, 0.07);
      }

      if (this.transitionT < 1) {
        this.camPos.lerpVectors(this.transFromPos, _vA, eased);
        this.camLook.lerpVectors(this.transFromLook, _vB, eased);
        this.camFov = THREE.MathUtils.lerp(this.transFromFov, targetFov, eased);
      } else {
        this.camPos.copy(_vA);
        this.camLook.copy(_vB);
        this.camFov = THREE.MathUtils.damp(this.camFov, targetFov, 7, dt);
      }
    } else if (mode === 'FRONT_VIEW') {
      // Front third-person view: travels backwards ahead of the R32 facing back at its front fascia
      const leavingCockpit = this.transitionFromMode === 'FIRST_PERSON' && eased < 0.14;
      this.cockpit.root.visible = leavingCockpit;
      this.carBodyGroup.visible = !leavingCockpit;
      this.cockpit.root.rotation.z = 0;

      const leadDist = 10.4 + speedFrac * 2.4 + airFactor * 4.4;
      const leadHeight = 3.55 + airFactor * 2.6;
      // Anchor tightly to real-time car position so camera always stays ahead even at top speed!
      _vA.set(cx + yawCos * leadDist, Math.max(1.65, cy + leadHeight), cz + yawSin * leadDist);
      this.resolveCameraObstacles(engine, cx, cy, cz, _vA, _camSafePos);
      _vB.set(cx + cos * 0.45, cy + 1.32 - airFactor * 0.8, cz + sin * 0.45);
      targetFov = 58 + speedFrac * 7 + airFactor * 6;

      if (this.transitionT < 1) {
        this.camPos.lerpVectors(this.transFromPos, _camSafePos, eased);
        this.camLook.lerpVectors(this.transFromLook, _vB, eased);
        this.camFov = THREE.MathUtils.lerp(this.transFromFov, targetFov, eased);
      } else {
        // High damping rate prevents the car from overtaking the camera while keeping motion silky
        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _camSafePos.x, 14, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _camSafePos.y, 10, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _camSafePos.z, 14, dt);
        // Hard safety floor so the car never approaches past minimum front clearance
        const frontDot = (this.camPos.x - cx) * cos + (this.camPos.z - cz) * sin;
        if (frontDot < 5.6 && Math.hypot(this.camPos.x - cx, this.camPos.z - cz) < 8.5) {
          this.camPos.x = _camSafePos.x;
          this.camPos.z = _camSafePos.z;
        }
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vB.x, 14, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vB.y, 12, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vB.z, 14, dt);
        this.camFov = THREE.MathUtils.damp(this.camFov, targetFov, 6, dt);
      }
    } else {
      // REAR_VIEW: Smooth rear third-person chase camera facing forward along travel direction
      const leavingCockpit = this.transitionFromMode === 'FIRST_PERSON' && eased < 0.14;
      this.cockpit.root.visible = leavingCockpit;
      this.carBodyGroup.visible = !leavingCockpit;
      this.cockpit.root.rotation.z = 0;

      const followDist = 10.6 + speedFrac * 2.6 + airFactor * 4.8;
      const followHeight = 3.9 + airFactor * 3.0;
      _vA.set(cx - yawCos * followDist, Math.max(1.8, cy + followHeight), cz - yawSin * followDist);
      this.resolveCameraObstacles(engine, cx, cy, cz, _vA, _camSafePos);
      _vB.set(cx + cos * 11.5, cy + 1.75 - airFactor * 1.9, cz + sin * 11.5);
      targetFov = 60 + speedFrac * 10 + airFactor * 7;

      if (this.transitionT < 1) {
        this.camPos.lerpVectors(this.transFromPos, _camSafePos, eased);
        this.camLook.lerpVectors(this.transFromLook, _vB, eased);
        this.camFov = THREE.MathUtils.lerp(this.transFromFov, targetFov, eased);
      } else {
        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _camSafePos.x, 10, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _camSafePos.y, 8.0, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _camSafePos.z, 10, dt);
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vB.x, 12, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vB.y, 12, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vB.z, 12, dt);
        this.camFov = THREE.MathUtils.damp(this.camFov, targetFov, 5.5, dt);
      }
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
  }

  private updatePools(engine: GodzillaGameEngine, s: number, t: number): void {
    const pCount = Math.min(MAX_PROJECTILES, engine.projectiles.length);
    this.projectileInst.count = pCount;
    for (let i = 0; i < pCount; i++) {
      const p = engine.projectiles[i];
      _dummy.position.set(p.x * s, Math.max(0.4, p.z * s), p.y * s);
      _dummy.rotation.set(0, -p.angle, 0);
      if (p.type === 'MISSILE' || p.type === 'ROCKET') {
        _dummy.scale.set(2.2, 1.4, 1.4);
        _color.setHex(p.type === 'MISSILE' ? 0x38bdf8 : 0xf97316);
      } else if (p.type === 'GRENADE') {
        _dummy.scale.set(1.1, 1.6, 1.6);
        _color.setHex(0x84cc16);
      } else {
        _dummy.scale.set(1.4, 0.7, 0.7);
        _color.setHex(p.type === 'MINIGUN' ? 0xfef08a : 0xfbbf24);
      }
      _dummy.updateMatrix();
      this.projectileInst.setMatrixAt(i, _dummy.matrix);
      this.projectileInst.setColorAt(i, _color);
    }
    this.projectileInst.instanceMatrix.needsUpdate = true;
    if (this.projectileInst.instanceColor) this.projectileInst.instanceColor.needsUpdate = true;

    // REAL downloaded landmine.glb models seated flush on the tarmac!
    for (let i = 0; i < this.minePool.length; i++) {
      const slot = this.minePool[i];
      const m = engine.mines[i];
      if (!m) {
        slot.scene.visible = false;
        continue;
      }
      slot.scene.visible = true;
      slot.scene.position.set(m.x * s, Math.max(0, m.z * s), m.y * s);
      if (slot.emissiveMat) {
        const blink = m.armed && Math.sin(t * 14 + m.blinkPhase) > 0;
        slot.emissiveMat.emissiveIntensity = blink ? 3.2 : 0.45;
      }
    }

    const oCount = Math.min(MAX_OIL, engine.oilTrail.length);
    this.oilInst.count = oCount;
    for (let i = 0; i < oCount; i++) {
      const o = engine.oilTrail[i];
      _dummy.position.set(o.x * s, 0.14, o.y * s);
      _dummy.rotation.set(0, 0, 0);
      const r = o.radius * s * (0.4 + 0.6 * Math.min(1, o.life / 2));
      _dummy.scale.set(r, 1, r);
      _dummy.updateMatrix();
      this.oilInst.setMatrixAt(i, _dummy.matrix);
    }
    this.oilInst.instanceMatrix.needsUpdate = true;

    const skStart = Math.max(0, engine.skidMarks.length - MAX_SKIDS);
    const skCount = engine.skidMarks.length - skStart;
    this.skidInst.count = skCount;
    for (let i = 0; i < skCount; i++) {
      const sk = engine.skidMarks[skStart + i];
      const mx = ((sk.x1 + sk.x2) / 2) * s;
      const mz = ((sk.y1 + sk.y2) / 2) * s;
      const len = Math.max(0.3, Math.hypot(sk.x2 - sk.x1, sk.y2 - sk.y1) * s);
      const ang = Math.atan2(sk.y2 - sk.y1, sk.x2 - sk.x1);
      _dummy.position.set(mx, 0.12, mz);
      _dummy.rotation.set(0, -ang, 0);
      _dummy.scale.set(len, 1, 1);
      _dummy.updateMatrix();
      this.skidInst.setMatrixAt(i, _dummy.matrix);
    }
    this.skidInst.instanceMatrix.needsUpdate = true;

    const ptStart = Math.max(0, engine.particles.length - MAX_PARTICLES);
    const ptCount = engine.particles.length - ptStart;
    const isCockpit = engine.cameraMode === 'FIRST_PERSON';
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    this.particleInst.count = ptCount;
    for (let i = 0; i < ptCount; i++) {
      const pt = engine.particles[ptStart + i];
      const px = pt.x * s;
      const py = Math.max(0.15, pt.z * s);
      const pz = pt.y * s;
      // Keep low-HP engine smoke / spray particles from clipping directly across the cockpit windshield
      if (isCockpit && Math.hypot(px - camX, py - camY, pz - camZ) < 3.6) {
        _dummy.position.set(px, py, pz);
        _dummy.scale.setScalar(0);
      } else {
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(pt.life * 2, pt.life * 3, 0);
        _dummy.scale.setScalar(Math.max(0.25, pt.size * s * 0.65));
      }
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      _color.set(pt.color);
      this.particleInst.setColorAt(i, _color);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const ring = this.shockwavePool[i];
      const sw = engine.shockwaves[i];
      if (!sw) {
        ring.visible = false;
        continue;
      }
      ring.visible = true;
      ring.position.set(sw.x * s, 0.25, sw.y * s);
      ring.scale.setScalar(Math.max(1, sw.radius * s));
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.color.set(sw.color);
      mat.opacity = Math.max(0, sw.alpha);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.gzMixer) this.gzMixer.stopAllAction();
    this.mirrorRT.dispose();
    this.cockpit.dispose();
    this.storm.dispose();
    this.mats.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
