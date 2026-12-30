import {
  createAirportWorld,
  getAircraftLocalBoxes,
  getGroundElevation,
  getPlayableYRangeAtX,
  getRampHeightAt,
  isInsidePavedConnectorOrPlaza,
  PLAYABLE_BOUNDS,
  type AirportWorld,
} from './airport';
import { GameAudio } from './audio';
import { WATER_SURFACE_Y_M, type StuntLoopVolume, type TerrainCollider } from './terrainTypes';
import {
  WEAPON_CONFIG,
  type CameraMode,
  type GameSettings,
  type GodzillaPhase,
  type HudSnapshot,
  type InputState,
  type Landmine,
  type LauncherAmmoType,
  type OilNode,
  type Particle,
  type PlayerCar,
  type Projectile,
  type Shockwave,
  type SkidMark,
  type WeaponId,
  type WeaponState,
  type WeatherState,
  type GodzillaState,
} from './types';

// Scale: 1 world unit/sec ~= 0.48 km/h so 240 km/h == 500 world units/sec (exciting open-world speed!)
const WORLD_SPEED_PER_KMH = 500 / 240;
const MAX_SPEED_KMH = 240;
const MAX_REVERSE_KMH = 58;
const GEAR_MAX_KMH = [0, 56, 102, 152, 200, 240];
const GODZILLA_DETECT_RANGE = 1650;
const GODZILLA_LOSE_RANGE = 2300;
const ATOMIC_BREATH_DPS = 32; // brutal continuous atomic beam DPS against the 100 HP R32

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function distSq(x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const c1 = wx * vx + wy * vy;
  if (c1 <= 0) return Math.hypot(px - x1, py - y1);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - x2, py - y2);
  const t = c1 / c2;
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

interface PushOutResult {
  hit: boolean;
  dx: number;
  dy: number;
  nx: number;
  ny: number;
}

/** Push circle out of axis-aligned box — handles BOTH outside overlap and deep inside tunneling. */
function pushCircleOutAABB(
  cx: number,
  cy: number,
  radius: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): PushOutResult {
  const closestX = clamp(cx, minX, maxX);
  const closestY = clamp(cy, minY, maxY);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const d2 = dx * dx + dy * dy;

  if (d2 >= radius * radius) {
    return { hit: false, dx: 0, dy: 0, nx: 0, ny: 0 };
  }

  // Deep inside rectangle — push straight out through the nearest face
  if (d2 < 1e-6) {
    const dLeft = cx - minX;
    const dRight = maxX - cx;
    const dTop = cy - minY;
    const dBottom = maxY - cy;
    const m = Math.min(dLeft, dRight, dTop, dBottom);
    if (m === dLeft) return { hit: true, dx: -(dLeft + radius), dy: 0, nx: -1, ny: 0 };
    if (m === dRight) return { hit: true, dx: dRight + radius, dy: 0, nx: 1, ny: 0 };
    if (m === dTop) return { hit: true, dx: 0, dy: -(dTop + radius), nx: 0, ny: -1 };
    return { hit: true, dx: 0, dy: dBottom + radius, nx: 0, ny: 1 };
  }

  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  const pen = radius - d;
  return { hit: true, dx: nx * pen, dy: ny * pen, nx, ny };
}

/** Push circle out of oriented bounding box centered at (ox, oy) rotated by angle. */
function pushCircleOutOBB(
  cx: number,
  cy: number,
  radius: number,
  ox: number,
  oy: number,
  angle: number,
  localCx: number,
  localCy: number,
  hw: number,
  hh: number
): PushOutResult {
  const relX = cx - ox;
  const relY = cy - oy;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // World -> Local (rotate by -angle)
  const lx = relX * cos + relY * sin;
  const ly = -relX * sin + relY * cos;
  const res = pushCircleOutAABB(
    lx,
    ly,
    radius,
    localCx - hw,
    localCy - hh,
    localCx + hw,
    localCy + hh
  );
  if (!res.hit) return res;
  // Local -> World (rotate by +angle)
  return {
    hit: true,
    dx: res.dx * cos - res.dy * sin,
    dy: res.dx * sin + res.dy * cos,
    nx: res.nx * cos - res.ny * sin,
    ny: res.nx * sin + res.ny * cos,
  };
}

function pushCircleOutCircle(
  cx: number,
  cy: number,
  r1: number,
  ox: number,
  oy: number,
  r2: number
): PushOutResult {
  const dx = cx - ox;
  const dy = cy - oy;
  const minDist = r1 + r2;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minDist * minDist) {
    return { hit: false, dx: 0, dy: 0, nx: 0, ny: 0 };
  }
  const d = Math.sqrt(d2);
  const nx = d > 1e-4 ? dx / d : 1;
  const ny = d > 1e-4 ? dy / d : 0;
  const pen = minDist - d;
  return { hit: true, dx: nx * pen, dy: ny * pen, nx, ny };
}

function computeDamageStage(hp: number): 0 | 1 | 2 | 3 | 4 {
  if (hp <= 0) return 4;
  if (hp <= 25) return 3;
  if (hp <= 50) return 2;
  if (hp <= 75) return 1;
  return 0;
}

function createInitialWeapons(): Record<WeaponId, WeaponState> {
  return {
    HEAVY_GUN: {
      id: 'HEAVY_GUN',
      ammo: WEAPON_CONFIG.HEAVY_GUN.maxAmmo,
      maxAmmo: WEAPON_CONFIG.HEAVY_GUN.maxAmmo,
      cooldown: 0,
      maxCooldown: WEAPON_CONFIG.HEAVY_GUN.cooldown,
      status: 'READY',
      deployAnim: 0,
      recoil: 0,
      activeTimer: 0,
      barrelAngle: 0,
      barrelSpeed: 0,
      fireTimer: 0,
      outOfRangeFlash: 0,
    },
    LAUNCHER: {
      id: 'LAUNCHER',
      ammo: WEAPON_CONFIG.LAUNCHER.maxRockets,
      maxAmmo: WEAPON_CONFIG.LAUNCHER.maxRockets,
      secondaryAmmo: WEAPON_CONFIG.LAUNCHER.maxGrenades,
      secondaryMaxAmmo: WEAPON_CONFIG.LAUNCHER.maxGrenades,
      cooldown: 0,
      maxCooldown: WEAPON_CONFIG.LAUNCHER.cooldown,
      status: 'READY',
      deployAnim: 0,
      recoil: 0,
      activeTimer: 0,
      barrelAngle: 0,
      barrelSpeed: 0,
      fireTimer: 0,
      outOfRangeFlash: 0,
    },
    MINE: {
      id: 'MINE',
      ammo: WEAPON_CONFIG.MINE.maxAmmo,
      maxAmmo: WEAPON_CONFIG.MINE.maxAmmo,
      cooldown: 0,
      maxCooldown: WEAPON_CONFIG.MINE.cooldown,
      status: 'READY',
      deployAnim: 0,
      recoil: 0,
      activeTimer: 0,
      barrelAngle: 0,
      barrelSpeed: 0,
      fireTimer: 0,
      outOfRangeFlash: 0,
    },
    MISSILE_BARRAGE: {
      id: 'MISSILE_BARRAGE',
      ammo: WEAPON_CONFIG.MISSILE_BARRAGE.maxAmmo,
      maxAmmo: WEAPON_CONFIG.MISSILE_BARRAGE.maxAmmo,
      cooldown: 0,
      maxCooldown: WEAPON_CONFIG.MISSILE_BARRAGE.cooldown,
      status: 'READY',
      deployAnim: 0,
      recoil: 0,
      activeTimer: 0,
      barrelAngle: 0,
      barrelSpeed: 0,
      fireTimer: 0,
      outOfRangeFlash: 0,
    },
    OIL: {
      id: 'OIL',
      ammo: 1,
      maxAmmo: 1,
      cooldown: 0,
      maxCooldown: WEAPON_CONFIG.OIL.cooldown,
      status: 'READY',
      deployAnim: 0,
      recoil: 0,
      activeTimer: 0,
      barrelAngle: 0,
      barrelSpeed: 0,
      fireTimer: 0,
      outOfRangeFlash: 0,
    },
    MINIGUN: {
      id: 'MINIGUN',
      ammo: WEAPON_CONFIG.MINIGUN.maxAmmo,
      maxAmmo: WEAPON_CONFIG.MINIGUN.maxAmmo,
      cooldown: 0,
      maxCooldown: WEAPON_CONFIG.MINIGUN.cooldown,
      status: 'READY',
      deployAnim: 0,
      recoil: 0,
      activeTimer: 0,
      barrelAngle: 0,
      barrelSpeed: 0,
      fireTimer: 0,
      outOfRangeFlash: 0,
    },
  };
}

export class GodzillaGameEngine {
  public world: AirportWorld;
  public car: PlayerCar;
  public godzilla: GodzillaState;
  public weapons: Record<WeaponId, WeaponState>;
  public launcherAmmoType: LauncherAmmoType = 'ROCKET';
  public cameraMode: CameraMode = 'THIRD_PERSON';
  public projectiles: Projectile[] = [];
  public mines: Landmine[] = [];
  public oilTrail: OilNode[] = [];
  public skidMarks: SkidMark[] = [];
  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public weather: WeatherState;
  public audio: GameAudio;
  public settings: GameSettings;

  public screenShake = 0;
  public missionBannerTimer = 4.2;
  public rangeWarningText = '';
  public rangeWarningTimer = 0;
  public runTimeSec = 0;
  public damageDealt = 0;
  public propsDestroyed = 0;
  public aircraftDestroyed = 0;
  public outcome: 'NONE' | 'GAME_OVER' | 'VICTORY' = 'NONE';
  public destroyedTimer = 0;

  private nextId = 1;
  private oilDropTimer = 0;
  private prevRearLeft = { x: 0, y: 0, valid: false };
  private prevRearRight = { x: 0, y: 0, valid: false };
  private damageSmokeTimer = 0;
  private roarThrottle = 0;
  private autoFireHeldGun = false;
  private collisionCooldown = 0;
  private loopCooldown = 0;
  private lastSafeX = 12720;
  private lastSafeY = 8200;
  private lastSafeZ = 0;
  // Persistent cross-frame ramp launch memory so flat lips, crest transitions, and
  // 1-substep exits NEVER reset slope momentum to 0 before jumping!
  private lastRampSlopeVz = 0;
  private lastRampSlopeRatio = 0;
  private rampAirMemory = 0;
  private rampMaxZ = 0;
  private lastRampWasBridge = false;
  private activeLoop: {
    loop: StuntLoopVolume;
    theta: number;
    sign: 1 | -1;
    latOffset: number;
    speedMps: number;
  } | null = null;
  public terrainCollider: TerrainCollider | null = null;

  private isWaterAt(x: number, y: number, z: number): boolean {
    if (!this.terrainCollider) return false;
    // Solid visible paved connector embankment & plazas are ALWAYS dry land!
    if (isInsidePavedConnectorOrPlaza(x, y) && z >= -8) return false;
    const hit = this.terrainCollider.sampleGround(x * 0.1, y * 0.1, Math.max(z * 0.1, 4), 12);
    if (hit.hit) {
      return hit.y < WATER_SURFACE_Y_M + 1.25;
    }
    // Missing ground hit outside paved connector/plaza embankments = open ocean/river water!
    return true;
  }

  private sampleSurface(x: number, y: number, currentZ: number): {
    groundZ: number;
    onRamp: AirportWorld['ramps'][number] | null;
    onDeck: boolean;
    nx: number;
    ny: number;
    nz: number;
    fromMesh: boolean;
    isRamp: boolean;
    isBridge: boolean;
  } {
    const base = getGroundElevation(this.world, x, y, currentZ);
    if (!this.terrainCollider) {
      return { ...base, nx: 0, ny: 1, nz: 0, fromMesh: false, isRamp: false, isBridge: false };
    }
    const meshHit = this.terrainCollider.sampleGround(x * 0.1, y * 0.1, currentZ * 0.1, 2.8);
    if (meshHit.hit) {
      const meshZ = meshHit.y * 10;
      if (meshZ >= base.groundZ - 0.5) {
        return {
          groundZ: meshZ,
          onRamp: base.onRamp,
          onDeck: base.onDeck || meshZ > 15,
          nx: meshHit.nx,
          ny: meshHit.ny,
          nz: meshHit.nz,
          fromMesh: true,
          isRamp: Boolean(meshHit.isRamp),
          isBridge: Boolean(meshHit.isBridge),
        };
      }
    }
    return { ...base, nx: 0, ny: 1, nz: 0, fromMesh: false, isRamp: false, isBridge: false };
  }

  constructor(audio: GameAudio, settings: GameSettings) {
    this.audio = audio;
    this.settings = settings;
    this.world = createAirportWorld();
    this.car = this.createInitialCar();
    this.godzilla = this.createInitialGodzilla();
    this.weapons = createInitialWeapons();
    this.weather = {
      rainIntensity: 0.78,
      targetRain: 0.85,
      lightningFlash: 0,
      lightningBolt: null,
      lightningTimer: 5.5,
      thunderDelay: -1,
      fogDensity: 0.25,
      time: 0,
    };
  }

  private createInitialCar(): PlayerCar {
    return {
      x: 12720,
      y: 8200,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2, // facing straight north between BOTH 1:1 human-scale airports!
      angularVel: 0,
      speedKmh: 0,
      signedSpeed: 0,
      steerAngle: 0,
      gear: 1,
      rpm: 950,
      shiftTimer: 0,
      hp: 100,
      maxHp: 100,
      damageStage: 0,
      isDrifting: false,
      driftAngle: 0,
      driftDuration: 0,
      driftDistance: 0,
      currentDriftScore: 0,
      totalDriftScore: 0,
      driftCombo: 1,
      driftComboTimer: 0,
      onElevatedDeck: false,
      inRepairBay: false,
      hitFlash: 0,
      breathContactTimer: 0,
      bodyRoll: 0,
      bodyPitch: 0,
      backfireTimer: 0,
      exhaustHeat: 0,
      wiperAngle: 0,
      wiperPhase: 0,
    };
  }

  private createInitialGodzilla(): GodzillaState {
    return {
      x: 12720,
      y: 6100,
      angle: Math.PI / 2,
      targetAngle: Math.PI / 2,
      vx: 0,
      vy: 0,
      hp: 1000,
      maxHp: 1000,
      phase: 'NORMAL',
      action: 'ROAM',
      actionTimer: 2.0,
      attackCooldown: 1.8,
      walkCycle: 0,
      tailSwing: 0,
      mouthOpen: 0,
      dorsalGlow: 0.35,
      breathActive: false,
      breathAngle: Math.PI / 2,
      breathLength: 0,
      breathMaxLength: 1350,
      breathTargetX: 12720,
      breathTargetY: 8200,
      breathImpactX: 12720,
      breathImpactY: 8200,
      breathImpactZ: 10,
      breathLocked: false,
      breathChargeProgress: 0,
      breathFireProgress: 0,
      breathRecoverProgress: 0,
      breathHittingCar: false,
      breathHalfWidth: 26,
      breathLeanForward: 0,
      lastKnownPlayerX: 12720,
      lastKnownPlayerY: 8200,
      playerDetected: false,
      roamTargetX: 12720,
      roamTargetY: 4200,
      stompRadius: 0,
      stompActive: false,
      slipProgress: 0,
      oilImmuneTimer: 0,
      hitFlash: 0,
      stepSoundIndex: 0,
      targetPropId: null,
      roarFlash: 0,
      radius: 76,
      height: 195,
    };
  }

  public reset(): void {
    this.world = createAirportWorld();
    this.car = this.createInitialCar();
    this.godzilla = this.createInitialGodzilla();
    this.weapons = createInitialWeapons();
    this.projectiles = [];
    this.mines = [];
    this.oilTrail = [];
    this.skidMarks = [];
    this.particles = [];
    this.shockwaves = [];
    this.screenShake = 0;
    this.missionBannerTimer = 4.2;
    this.rangeWarningText = '';
    this.rangeWarningTimer = 0;
    this.runTimeSec = 0;
    this.damageDealt = 0;
    this.propsDestroyed = 0;
    this.aircraftDestroyed = 0;
    this.outcome = 'NONE';
    this.destroyedTimer = 0;
    this.prevRearLeft.valid = false;
    this.prevRearRight.valid = false;
    this.activeLoop = null;
    this.loopCooldown = 0;
    this.lastRampSlopeVz = 0;
    this.lastRampSlopeRatio = 0;
    this.rampAirMemory = 0;
    this.rampMaxZ = 0;
    this.lastRampWasBridge = false;
    this.lastSafeX = this.car.x;
    this.lastSafeY = this.car.y;
    this.lastSafeZ = this.car.z;
    this.audio.playGodzillaRoar();
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['THIRD_PERSON', 'FIRST_PERSON', 'TOP_DOWN'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
  }

  public toggleLauncherAmmo(): void {
    this.launcherAmmoType = this.launcherAmmoType === 'ROCKET' ? 'GRENADE' : 'ROCKET';
  }

  public update(dtRaw: number, input: InputState, paused: boolean): void {
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    if (paused) {
      this.audio.updateContinuous({
        active: false,
        rpm: 900,
        throttle: 0,
        driftAmount: 0,
        rainIntensity: this.weather.rainIntensity * 0.5,
        breathActive: false,
        breathCharge: 0,
      });
      return;
    }

    this.updateWeather(dt);

    if (this.outcome === 'GAME_OVER' || this.outcome === 'VICTORY') {
      this.destroyedTimer += dt;
      this.updateParticles(dt);
      this.updateShockwaves(dt);
      this.screenShake = Math.max(0, this.screenShake - dt * 18);
      this.audio.updateContinuous({
        active: false,
        rpm: 900,
        throttle: 0,
        driftAmount: 0,
        rainIntensity: this.weather.rainIntensity,
        breathActive: false,
        breathCharge: 0,
      });
      return;
    }

    this.runTimeSec += dt;
    if (this.missionBannerTimer > 0) this.missionBannerTimer = Math.max(0, this.missionBannerTimer - dt);
    if (this.rangeWarningTimer > 0) {
      this.rangeWarningTimer = Math.max(0, this.rangeWarningTimer - dt);
      if (this.rangeWarningTimer <= 0) this.rangeWarningText = '';
    }
    if (this.roarThrottle > 0) this.roarThrottle = Math.max(0, this.roarThrottle - dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 24);

    this.updateCar(dt, input);
    this.updateWeapons(dt, input);
    this.updateGodzilla(dt);
    this.updateProjectiles(dt);
    this.updateMines(dt);
    this.updateOil(dt);
    this.updateSkidMarks(dt);
    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateAircraftBurning(dt);

    // Update continuous Web Audio parameters
    const driftVol = this.car.isDrifting ? clamp((Math.abs(this.car.driftAngle) - 0.14) / 0.65, 0, 1) * clamp(this.car.speedKmh / 90, 0, 1) : 0;
    this.audio.updateContinuous({
      active: true,
      rpm: this.car.rpm,
      throttle: input.throttle,
      driftAmount: driftVol,
      rainIntensity: this.weather.rainIntensity,
      breathActive: this.godzilla.breathActive,
      breathCharge: this.godzilla.action === 'CHARGE_BREATH' ? this.godzilla.dorsalGlow : 0,
    });
  }

  private updateWeather(dt: number): void {
    const w = this.weather;
    w.time += dt;

    // Varying midnight rainfall bursts & wind gusts
    if (w.windStrength === undefined) {
      w.windStrength = 0.42;
      w.windTarget = 0.45;
      w.windAngle = 0.38;
      w.lightningDistance = 0.55;
      w.lightningIntensity = 0.8;
      w.lightningDirAngle = 0.7;
      w.pendingThunderDist = 0.55;
      w.pendingThunderStrength = 0.8;
      w.strikeSubFlashes = 0;
      w.strikeSubTimer = 0;
    }

    w.rainIntensity += (w.targetRain - w.rainIntensity) * dt * 0.22;
    w.windStrength += ((w.windTarget ?? 0.45) - w.windStrength) * dt * 0.3;
    w.windAngle = (w.windAngle ?? 0.38) + Math.sin(w.time * 0.14) * dt * 0.04;

    if (Math.random() < dt * 0.11) {
      // Occasional heavy downpour squalls mixed with steady midnight rain
      const burst = Math.random() < 0.35;
      w.targetRain = burst ? 0.88 + Math.random() * 0.12 : 0.6 + Math.random() * 0.28;
      w.windTarget = burst ? 0.72 + Math.random() * 0.28 : 0.28 + Math.random() * 0.35;
    }

    // Irregular decay + double/triple lightning re-strikes
    w.lightningFlash = Math.max(0, w.lightningFlash - dt * (2.6 + (w.lightningDistance ?? 0.5) * 1.4));
    if ((w.strikeSubFlashes ?? 0) > 0) {
      w.strikeSubTimer = (w.strikeSubTimer ?? 0) - dt;
      if ((w.strikeSubTimer ?? 0) <= 0) {
        w.strikeSubFlashes = (w.strikeSubFlashes ?? 1) - 1;
        w.strikeSubTimer = 0.07 + Math.random() * 0.13;
        w.lightningFlash = Math.max(w.lightningFlash, (w.lightningIntensity ?? 0.8) * (0.55 + Math.random() * 0.42));
      }
    }
    if (w.lightningFlash <= 0.08 && (w.strikeSubFlashes ?? 0) <= 0) {
      w.lightningBolt = null;
    }

    w.lightningTimer -= dt;
    if (w.lightningTimer <= 0) {
      // Unpredictable realistic storm rhythm: occasional distant flickers, rarer close cracks
      const isClose = Math.random() < 0.28;
      const dist = isClose ? 0.1 + Math.random() * 0.26 : 0.42 + Math.random() * 0.52;
      const strength = isClose ? 0.8 + Math.random() * 0.2 : 0.42 + Math.random() * 0.45;
      w.lightningDistance = dist;
      w.lightningIntensity = strength;
      w.lightningDirAngle = (Math.random() - 0.5) * Math.PI * 1.85;
      w.lightningTimer = isClose ? 10 + Math.random() * 14 : 6.5 + Math.random() * 13;
      w.lightningFlash = strength * (1.0 - dist * 0.35);
      w.strikeSubFlashes = Math.random() < 0.65 ? (Math.random() < 0.4 ? 2 : 1) : 0;
      w.strikeSubTimer = 0.08 + Math.random() * 0.12;

      // Speed-of-sound style realistic thunder delay
      w.thunderDelay = 0.18 + dist * 2.15 + Math.random() * 0.35;
      w.pendingThunderDist = dist;
      w.pendingThunderStrength = strength;

      const bx = 0.12 + Math.random() * 0.76;
      const segs: Array<{ x: number; y: number }> = [{ x: bx, y: 0 }];
      let cx = bx;
      for (let i = 1; i <= 7; i++) {
        cx += (Math.random() - 0.5) * 0.065;
        segs.push({ x: cx, y: (i / 7) * 0.48 });
      }
      w.lightningBolt = { x: bx, segments: segs };
    }

    if (w.thunderDelay >= 0) {
      w.thunderDelay -= dt;
      if (w.thunderDelay <= 0) {
        w.thunderDelay = -1;
        this.audio.playThunder(w.pendingThunderStrength ?? 0.8, w.pendingThunderDist ?? 0.45);
      }
    }
  }

  private updateCar(dt: number, input: InputState): void {
    const c = this.car;
    if (c.hp <= 0) return;

    c.hitFlash = Math.max(0, c.hitFlash - dt * 4);
    c.backfireTimer = Math.max(0, c.backfireTimer - dt);
    c.shiftTimer = Math.max(0, c.shiftTimer - dt);
    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    this.loopCooldown = Math.max(0, this.loopCooldown - dt);

    // 360-degree vertical stunt loop riding (for circle_ramp, round_shape_ramp, and tony_hawks_loop_ramp!)
    if (this.activeLoop) {
      const al = this.activeLoop;
      const loop = al.loop;
      const accel = input.throttle > 0.1 ? 14 : -4;
      al.speedMps = clamp(al.speedMps + accel * dt, 26, 68);
      al.latOffset = clamp(al.latOffset + input.steering * 6.5 * dt, -loop.halfWidth * 0.72, loop.halfWidth * 0.72);
      const dTheta = (al.speedMps / Math.max(4, loop.radius)) * dt;
      al.theta += dTheta;

      const tDirX = loop.dirX * al.sign;
      const tDirZ = loop.dirZ * al.sign;
      const rightX = -tDirZ;
      const rightZ = tDirX;
      // Gentle corkscrew lateral shift so entry and exit tracks never collide!
      const spiral = Math.sin(al.theta * 0.5) * Math.min(2.2, loop.halfWidth * 0.25) * al.sign;
      const along = Math.sin(al.theta) * loop.radius;
      const height = loop.baseY + (1 - Math.cos(al.theta)) * loop.radius;

      c.x = (loop.x + tDirX * along + rightX * (al.latOffset + spiral)) * 10;
      c.y = (loop.z + tDirZ * along + rightZ * (al.latOffset + spiral)) * 10;
      c.z = Math.max(0, height * 10);
      c.vz = 0;
      c.angle = Math.atan2(tDirZ, tDirX);
      c.loopPitch = al.theta;
      c.inLoop = true;
      c.bodyPitch = 0;
      c.bodyRoll = 0;
      c.onElevatedDeck = true;
      c.vx = tDirX * al.speedMps * 10;
      c.vy = tDirZ * al.speedMps * 10;
      c.signedSpeed = al.speedMps * 10;
      c.speedKmh = Math.min(MAX_SPEED_KMH, al.speedMps * 3.6);
      c.rpm = clamp(5200 + input.throttle * 2600, 4800, 8200);

      if (al.theta >= Math.PI * 2) {
        // Exit loop with a clean boost & stunt bonus!
        const exitSpeed = Math.max(al.speedMps, 40) * 10;
        c.vx = tDirX * exitSpeed;
        c.vy = tDirZ * exitSpeed;
        c.z = Math.max(0, loop.baseY * 10);
        c.inLoop = false;
        c.loopPitch = 0;
        c.totalDriftScore += 150;
        this.screenShake = Math.max(this.screenShake, 5.2);
        this.audio.playGearShift();
        for (let k = 0; k < 10; k++) {
          this.particles.push({
            x: c.x + (Math.random() - 0.5) * 20,
            y: c.y + (Math.random() - 0.5) * 20,
            z: c.z + 8,
            vx: -tDirX * (60 + Math.random() * 80) + (Math.random() - 0.5) * 40,
            vy: -tDirZ * (60 + Math.random() * 80) + (Math.random() - 0.5) * 40,
            vz: 40 + Math.random() * 50,
            size: 6,
            color: '#38bdf8',
            alpha: 0.9,
            life: 0,
            maxLife: 0.48,
            kind: 'SPARK',
          });
        }
        this.activeLoop = null;
        this.loopCooldown = 1.4;
      }
      return;
    }
    c.inLoop = false;
    c.loopPitch = 0;

    // Check entry into any 360-degree vertical stunt loop!
    // Trigger reliably across all 3 loop models (circle_ramp, round_shape_ramp, tony_hawks_loop)
    if (this.loopCooldown <= 0 && this.terrainCollider?.stuntLoops && c.speedKmh >= 38) {
      const carWmX = c.x * 0.1;
      const carWmZ = c.y * 0.1;
      const carWmY = c.z * 0.1;
      const fwdX = Math.cos(c.angle);
      const fwdZ = Math.sin(c.angle);
      for (const lp of this.terrainCollider.stuntLoops) {
        if (Math.abs(carWmY - lp.baseY) > 4.5) continue;
        const dx = carWmX - lp.x;
        const dz = carWmZ - lp.z;
        const along = dx * lp.dirX + dz * lp.dirZ;
        const lat = dx * -lp.dirZ + dz * lp.dirX;
        if (Math.abs(along) < Math.min(12.0, lp.entryDist + 2.0) && Math.abs(lat) < lp.halfWidth * 0.85) {
          const align = fwdX * lp.dirX + fwdZ * lp.dirZ;
          if (Math.abs(align) >= 0.62) {
            this.activeLoop = {
              loop: lp,
              theta: 0.04,
              sign: align >= 0 ? 1 : -1,
              latOffset: clamp(lat * (align >= 0 ? 1 : -1), -lp.halfWidth * 0.62, lp.halfWidth * 0.62),
              speedMps: Math.max(32, c.speedKmh / 3.6),
            };
            this.audio.playGearShift();
            this.screenShake = Math.max(this.screenShake, 3.0);
            return;
          }
        }
      }
    }

    // Windshield wipers oscillate continuously in storm rain
    const wiperSpeed = 2.6 + this.weather.rainIntensity * 2.8;
    c.wiperPhase += dt * wiperSpeed;
    c.wiperAngle = Math.sin(c.wiperPhase) * 0.95;

    // Damage stage handling modifiers
    const damageAccelMult = c.damageStage === 3 ? 0.74 : c.damageStage === 2 ? 0.88 : 1.0;
    const damageGripMult = c.damageStage === 3 ? 0.78 : c.damageStage === 2 ? 0.9 : 1.0;
    const wetGripMult = 1.0 - this.weather.rainIntensity * 0.28; // wet storm tarmac is slick!

    // Smooth steering wheel angle with sensitivity
    const targetSteer = clamp(input.steering * this.settings.steeringSensitivity, -1, 1);
    c.steerAngle += (targetSteer - c.steerAngle) * Math.min(1, dt * 11);

    // Local velocity decomposition
    const fx = Math.cos(c.angle);
    const fy = Math.sin(c.angle);
    const rx = -fy;
    const ry = fx;

    let forwardVel = c.vx * fx + c.vy * fy;
    let lateralVel = c.vx * rx + c.vy * ry;

    const currentKmh = Math.abs(forwardVel) / WORLD_SPEED_PER_KMH;
    const maxForwardWorld = MAX_SPEED_KMH * WORLD_SPEED_PER_KMH;
    const maxReverseWorld = MAX_REVERSE_KMH * WORLD_SPEED_PER_KMH;

    // Gear shifting (Auto vs Manual)
    if (this.settings.transmission === 'MANUAL') {
      if (input.shiftUpQueued && c.gear < 5) {
        c.gear = c.gear === -1 ? 1 : c.gear + 1;
        c.shiftTimer = 0.16;
        c.backfireTimer = 0.12;
        this.audio.playGearShift();
      }
      if (input.shiftDownQueued && c.gear > -1) {
        if (c.gear === 1 && forwardVel < 40) {
          c.gear = -1;
        } else if (c.gear > 1) {
          c.gear -= 1;
        }
        c.shiftTimer = 0.14;
        this.audio.playGearShift();
      }
    } else {
      // Automatic transmission responds to speed/RPM & brake for reverse
      if (input.brake > 0.2 && forwardVel < 18 && input.throttle < 0.1) {
        if (c.gear !== -1) {
          c.gear = -1;
          this.audio.playGearShift();
        }
      } else if (input.throttle > 0.1 && c.gear === -1) {
        c.gear = 1;
        this.audio.playGearShift();
      } else if (c.gear >= 1) {
        const upThreshold = GEAR_MAX_KMH[c.gear] * 0.91;
        const downThreshold = c.gear > 1 ? GEAR_MAX_KMH[c.gear - 1] * 0.68 : 0;
        if (c.gear < 5 && currentKmh > upThreshold && input.throttle > 0.2) {
          c.gear++;
          c.shiftTimer = 0.15;
          c.backfireTimer = 0.14;
          this.audio.playGearShift();
        } else if (c.gear > 1 && currentKmh < downThreshold) {
          c.gear--;
          c.shiftTimer = 0.12;
        }
      }
    }

    // Ground elevation & real 3D mesh slope/ramp physics
    const elev = this.sampleSurface(c.x, c.y, c.z);
    let airborne = c.z > elev.groundZ + 4;
    c.onElevatedDeck = elev.onDeck && !airborne;

    if (!airborne) {
      // Acceleration per gear (torque feels punchy like an RB26DETT!)
      const gearIndex = c.gear === -1 ? 1 : c.gear;
      const gearMaxWorld = (c.gear === -1 ? MAX_REVERSE_KMH : GEAR_MAX_KMH[gearIndex]) * WORLD_SPEED_PER_KMH;
      const gearTorque = [0, 390, 305, 240, 195, 160][gearIndex] * damageAccelMult;

      let driveForce = 0;
      if (input.throttle > 0.01 && c.shiftTimer <= 0.02) {
        if (c.gear === -1) {
          if (forwardVel > 20) {
            driveForce = -380 * input.throttle;
          } else {
            driveForce = -220 * input.throttle * damageAccelMult;
          }
        } else {
          // Slight drop in torque if manual user lugs at way below gear range or past redline
          const redlineCap = forwardVel >= gearMaxWorld ? 0.04 : 1.0;
          driveForce = gearTorque * input.throttle * redlineCap;
          c.exhaustHeat = Math.min(1, c.exhaustHeat + dt * input.throttle * 0.5);
        }
      }

      // Braking with ABS modulation feel
      if (input.brake > 0.01) {
        const absPulse = currentKmh > 60 ? 0.88 + 0.12 * Math.sin(this.runTimeSec * 38) : 1.0;
        if (forwardVel > 12) {
          driveForce -= 490 * input.brake * absPulse;
        } else if (c.gear === -1) {
          driveForce -= 195 * input.brake * damageAccelMult;
        } else {
          forwardVel *= Math.pow(0.2, dt);
        }
      }

      // Handbrake strongly slows rear wheels and kicks rear out for drifting
      if (input.handbrake) {
        if (Math.abs(forwardVel) > 25) {
          forwardVel *= Math.pow(0.45, dt);
          if (Math.abs(c.steerAngle) > 0.08) {
            lateralVel += -c.steerAngle * Math.sign(forwardVel) * 190 * dt;
          }
        } else {
          forwardVel *= Math.pow(0.08, dt);
        }
      }

      forwardVel += driveForce * dt;
      // Aerodynamic drag & rolling resistance
      const drag = 0.00055 * forwardVel * Math.abs(forwardVel) + 26 * Math.sign(forwardVel);
      if (input.throttle < 0.05 && input.brake < 0.05) {
        forwardVel -= clamp(drag * dt, -Math.abs(forwardVel), Math.abs(forwardVel));
      } else {
        forwardVel -= 0.00038 * forwardVel * Math.abs(forwardVel) * dt;
      }

      // Hard cap at 240 km/h forward / 58 km/h reverse
      forwardVel = clamp(forwardVel, -maxReverseWorld, maxForwardWorld);

      // Steering turn rate & rear-wheel drift physics
      const speedFactor = clamp(Math.abs(forwardVel) / 140, 0, 1);
      const highSpeedDamp = 1.0 - clamp(currentKmh / 360, 0, 0.34);
      const dirSign = forwardVel >= -10 ? 1 : -1;
      const handbrakeTurnBoost = input.handbrake ? 1.55 : 1.0;

      // Natural counter-steer stability + oversteer kick when drifting on wet tarmac
      const targetAngVel = c.steerAngle * 2.55 * speedFactor * highSpeedDamp * handbrakeTurnBoost * dirSign;
      c.angularVel += (targetAngVel - c.angularVel) * Math.min(1, dt * (input.handbrake ? 6.5 : 8.5));
      c.angle = wrapAngle(c.angle + c.angularVel * dt);

      // Lateral traction (drops dramatically when handbraking, wet surface, or hard cornering!)
      const slipInput = Math.abs(c.steerAngle) * (input.throttle > 0.45 && currentKmh > 75 ? 1.35 : 0.9);
      const driftingNow = input.handbrake || (Math.abs(lateralVel) > 58 && currentKmh > 38) || (slipInput > 0.72 && currentKmh > 90);
      const grip = (input.handbrake ? 1.55 : driftingNow ? 2.45 : 6.4) * wetGripMult * damageGripMult;

      // Power-slide push: applying throttle while turning initiates rear slip
      if (!input.handbrake && Math.abs(c.steerAngle) > 0.38 && input.throttle > 0.6 && currentKmh > 68) {
        lateralVel += -c.steerAngle * Math.sign(forwardVel) * 95 * dt;
      }

      lateralVel *= Math.exp(-grip * dt);

      // Update world velocity from local components
      const nfx = Math.cos(c.angle);
      const nfy = Math.sin(c.angle);
      const nrx = -nfy;
      const nry = nfx;
      c.vx = nfx * forwardVel + nrx * lateralVel;
      c.vy = nfy * forwardVel + nry * lateralVel;

      // Reset ground vertical velocity (actual ramp/roof launch fires inside substep edge transition!)
      c.z = elev.groundZ;
      c.vz = 0;

      // Compute drift angle & scoring
      const speedMag = Math.hypot(c.vx, c.vy);
      if (speedMag > 65) {
        const velAngle = Math.atan2(c.vy, c.vx);
        c.driftAngle = wrapAngle(c.angle - velAngle);
      } else {
        c.driftAngle = 0;
      }

      const absSlip = Math.abs(c.driftAngle);
      c.isDrifting = speedMag > 85 && absSlip > 0.17 && absSlip < 2.2;

      if (c.isDrifting) {
        c.driftDuration += dt;
        const stepDist = speedMag * dt;
        c.driftDistance += stepDist;
        const angleFactor = clamp(absSlip / 0.85, 0.25, 1.8);
        const speedBonus = clamp(currentKmh / 110, 0.4, 2.0);
        c.currentDriftScore += Math.round(stepDist * 0.42 * angleFactor * speedBonus * c.driftCombo);
        c.driftComboTimer = 2.6;
        if (c.driftDuration > 2.2 && c.driftCombo < 5) {
          c.driftCombo = Math.min(5, Math.floor(c.driftDuration / 1.8) + 1);
        }
        // Emit drift smoke & wet spray
        if (Math.random() < 0.72) {
          const backX = c.x - nfx * 28;
          const backY = c.y - nfy * 28;
          const side = Math.random() < 0.5 ? -13 : 13;
          this.particles.push({
            x: backX + nrx * side,
            y: backY + nry * side,
            z: c.z + 3,
            vx: (Math.random() - 0.5) * 32,
            vy: (Math.random() - 0.5) * 32,
            vz: 24 + Math.random() * 28,
            size: 10 + Math.random() * 14,
            color: this.weather.rainIntensity > 0.65 ? '#cbd5e1' : '#e2e8f0',
            alpha: 0.46,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.35,
            kind: 'SMOKE',
          });
        }
      } else {
        if (c.currentDriftScore > 0) {
          c.totalDriftScore += c.currentDriftScore;
          c.currentDriftScore = 0;
          c.driftDuration = 0;
          c.driftDistance = 0;
        }
        if (c.driftComboTimer > 0) {
          c.driftComboTimer -= dt;
          if (c.driftComboTimer <= 0) c.driftCombo = 1;
        }
      }

      // Wet road tyre spray even when driving fast straight
      if (speedMag > 140 && Math.random() < this.weather.rainIntensity * 0.6) {
        const backX = c.x - nfx * 26;
        const backY = c.y - nfy * 26;
        const side = Math.random() < 0.5 ? -14 : 14;
        this.particles.push({
          x: backX + nrx * side,
          y: backY + nry * side,
          z: c.z + 2,
          vx: -c.vx * 0.12 + (Math.random() - 0.5) * 24,
          vy: -c.vy * 0.12 + (Math.random() - 0.5) * 24,
          vz: 20 + Math.random() * 26,
          size: 5 + Math.random() * 6,
          color: '#93c5fd',
          alpha: 0.34,
          life: 0,
          maxLife: 0.28 + Math.random() * 0.18,
          kind: 'SPRAY',
        });
      }

      // Skid marks when drifting or hard braking
      const rlX = c.x - nfx * 20 - nrx * 13;
      const rlY = c.y - nfy * 20 - nry * 13;
      const rrX = c.x - nfx * 20 + nrx * 13;
      const rrY = c.y - nfy * 20 + nry * 13;
      if ((c.isDrifting || (input.handbrake && speedMag > 55) || (input.brake > 0.7 && speedMag > 130)) && c.z < 5) {
        if (this.prevRearLeft.valid) {
          this.skidMarks.push({
            x1: this.prevRearLeft.x,
            y1: this.prevRearLeft.y,
            x2: rlX,
            y2: rlY,
            alpha: 0.52,
            wet: true,
          });
          this.skidMarks.push({
            x1: this.prevRearRight.x,
            y1: this.prevRearRight.y,
            x2: rrX,
            y2: rrY,
            alpha: 0.52,
            wet: true,
          });
          if (this.skidMarks.length > 420) this.skidMarks.splice(0, 2);
        }
      }
      this.prevRearLeft = { x: rlX, y: rlY, valid: true };
      this.prevRearRight = { x: rrX, y: rrY, valid: true };

      // Suspension body roll & pitch feedback + REAL 3D terrain slope alignment!
      let targetRoll = clamp(lateralVel / 340, -0.18, 0.18);
      let targetPitch = clamp((driveForce / 420) * 0.085, -0.06, 0.075);
      if (elev.fromMesh && elev.ny < 0.998) {
        // Project terrain surface normal onto car forward & right axes (engine Y === 3D Z)
        const fwdX = Math.cos(c.angle);
        const fwdZ = Math.sin(c.angle);
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const slopeFwd = -(elev.nx * fwdX + elev.nz * fwdZ) / Math.max(0.2, elev.ny);
        const slopeRight = (elev.nx * rightX + elev.nz * rightZ) / Math.max(0.2, elev.ny);
        targetPitch += clamp(Math.atan(slopeFwd), -0.52, 0.52);
        targetRoll += clamp(Math.atan(slopeRight), -0.36, 0.36);
        // Gentle, realistic gravity on slopes — capped so steep Asphalt 8 / roll ramps
        // NEVER stall the R32 GT-R in mid-climb!
        const gravScale = elev.isRamp ? 52 : 95;
        const gravForce = -clamp(slopeFwd, -0.62, 0.62) * gravScale;
        c.vx += fwdX * gravForce * dt;
        c.vy += fwdZ * gravForce * dt;
        // Extra low-speed traction assist when accelerating uphill from a stop on a ramp
        if (elev.isRamp && slopeFwd > 0.08 && input.throttle > 0.25 && forwardVel >= -10 && forwardVel < 170) {
          c.vx += fwdX * 135 * input.throttle * dt;
          c.vy += fwdZ * 135 * input.throttle * dt;
        }
      } else if (elev.onRamp) {
        const r = elev.onRamp;
        const slopeLen = r.direction === 'N' || r.direction === 'S' ? r.h : r.w;
        const dirVecX = r.direction === 'E' ? 1 : r.direction === 'W' ? -1 : 0;
        const dirVecY = r.direction === 'S' ? 1 : r.direction === 'N' ? -1 : 0;
        const align = Math.cos(c.angle) * dirVecX + Math.sin(c.angle) * dirVecY;
        const slopeAngle = Math.atan2(r.endZ - r.startZ, Math.max(1, slopeLen));
        targetPitch = clamp(slopeAngle * align * 1.15, -0.5, 0.55);
      }
      c.bodyRoll += (targetRoll - c.bodyRoll) * Math.min(1, dt * 9);
      c.bodyPitch += (targetPitch - c.bodyPitch) * Math.min(1, dt * 10);
    } else {
      // Mid-air attitude control — dramatic nose-up launch soaring & dive on descent!
      const airPitch = clamp(c.vz / 320, -0.78, 1.12);
      c.bodyPitch += (airPitch - c.bodyPitch) * Math.min(1, dt * 5.2);
      const airRoll = clamp(input.steering * 0.42, -0.5, 0.5);
      c.bodyRoll += (airRoll - c.bodyRoll) * Math.min(1, dt * 4.0);
    }

    // Substepped movement, ramp/rooftop launch detection, gravity & solid collision resolution
    const moveX = c.vx * dt;
    const moveY = c.vy * dt;
    const moveDist = Math.hypot(moveX, moveY);
    const substeps = Math.max(1, Math.min(10, Math.ceil(moveDist / 8)));
    const stepX = moveX / substeps;
    const stepY = moveY / substeps;
    const subDt = dt / substeps;
    const GRAVITY = 250; // thrilling cinematic hang-time gravity

    let refZ = c.z;
    let lastOnRamp = elev.onRamp;
    let lastOnMeshRamp = elev.isRamp;
    let lastOnBridge = elev.isBridge;
    let lastWasDeck = elev.onDeck;
    let prevStepX = c.x;
    let prevStepY = c.y;

    // Gently decay cross-frame ramp momentum only when NOT currently climbing a ramp
    if (!airborne && (!elev.isRamp || elev.isBridge)) {
      this.rampAirMemory = Math.max(0, this.rampAirMemory - dt);
      if (this.rampAirMemory <= 0) {
        this.lastRampSlopeVz = 0;
        this.lastRampSlopeRatio = 0;
        this.rampMaxZ = 0;
      }
    } else if (!airborne && elev.isRamp && !elev.isBridge && elev.ny < 0.992) {
      // Seed initial ramp pitch immediately so even a 1-substep launch frame has valid slope!
      const fdx = Math.cos(c.angle);
      const fdy = Math.sin(c.angle);
      const seedSlope = -(elev.nx * fdx + elev.nz * fdy) / Math.max(0.25, elev.ny);
      if (seedSlope > 0.08) {
        const clampedTan = clamp(seedSlope, 0.22, 0.95);
        this.lastRampSlopeRatio = Math.max(this.lastRampSlopeRatio, clampedTan);
        this.lastRampSlopeVz = Math.max(this.lastRampSlopeVz, clampedTan * Math.hypot(c.vx, c.vy));
        this.rampAirMemory = 0.48;
        this.lastRampWasBridge = false;
        this.rampMaxZ = Math.max(this.rampMaxZ, elev.groundZ);
      }
    }

    for (let s = 0; s < substeps; s++) {
      prevStepX = c.x;
      prevStepY = c.y;
      c.x += stepX;
      c.y += stepY;
      this.enforcePlayableCarBorder();
      this.resolveCarCollisions(refZ);
      this.enforcePlayableCarBorder();

      // Prevent driving onto/over water when grounded!
      if (!airborne && this.isWaterAt(c.x, c.y, refZ)) {
        const pushX = prevStepX - c.x;
        const pushY = prevStepY - c.y;
        const pushLen = Math.hypot(pushX, pushY);
        c.x = this.isWaterAt(prevStepX, prevStepY, refZ) ? this.lastSafeX : prevStepX;
        c.y = this.isWaterAt(prevStepX, prevStepY, refZ) ? this.lastSafeY : prevStepY;
        if (pushLen > 0.01) {
          this.applyCarImpact(pushX / pushLen, pushY / pushLen, 0.35, 0.72, 0, c.x, c.y);
        } else {
          c.vx *= -0.25;
          c.vy *= -0.25;
        }
        this.particles.push({
          x: c.x,
          y: c.y,
          z: Math.max(c.z, WATER_SURFACE_Y_M * 10 + 4),
          vx: (Math.random() - 0.5) * 45,
          vy: (Math.random() - 0.5) * 45,
          vz: 55 + Math.random() * 40,
          size: 16,
          color: '#7dd3fc',
          alpha: 0.72,
          life: 0,
          maxLife: 0.42,
          kind: 'SMOKE',
        });
        continue;
      }

      const stepElev = this.sampleSurface(c.x, c.y, refZ);

      if (!airborne) {
        const vLen = Math.hypot(c.vx, c.vy);
        const launchKmh = vLen / WORLD_SPEED_PER_KMH;
        const hasRampMomentum =
          !this.lastRampWasBridge &&
          !lastOnBridge &&
          (lastOnMeshRamp || this.rampAirMemory > 0);
        // Tighter drop threshold off jump ramps (0.55m vs 1.4m) so short/low-lip ramps
        // launch crisply instead of snapping the car straight down!
        const dropThresh = hasRampMomentum && this.rampAirMemory > 0 ? 5.5 : 14;
        const exitedRampLip =
          hasRampMomentum &&
          !stepElev.isRamp &&
          !stepElev.isBridge &&
          this.rampAirMemory > 0 &&
          refZ >= 8 &&
          stepElev.groundZ < refZ - 3.5;

        if (stepElev.groundZ < refZ - dropThresh || exitedRampLip) {
          // Look ahead a short distance on real GLB ramps to bridge tiny intra-ramp triangle seams
          // WITHOUT swallowing real launch lips!
          let bridgedRamp = false;
          if (lastOnMeshRamp && vLen > 5) {
            const dirX = c.vx / vLen;
            const dirY = c.vy / vLen;
            for (const lookDist of [5, 10]) {
              const probe = this.sampleSurface(c.x + dirX * lookDist, c.y + dirY * lookDist, refZ + 6);
              if (probe.isRamp && probe.ny > 0.35 && probe.groundZ >= refZ - 8) {
                const blendedZ = refZ + (probe.groundZ - refZ) * 0.25;
                refZ = blendedZ;
                c.z = blendedZ;
                c.onElevatedDeck = true;
                bridgedRamp = true;
                break;
              }
            }
          }
          if (bridgedRamp) continue;

          // Genuine lip exit (ramp end, crest launch, or rooftop edge!)
          if (lastOnRamp && lastOnRamp.isJump) {
            if (launchKmh >= 30) {
              const boost = 115 + launchKmh * 0.94;
              c.vz = Math.max(this.lastRampSlopeVz * 1.45, boost);
              this.screenShake = Math.max(this.screenShake, 4.5);
              this.audio.playGearShift();
              this.particles.push({
                x: c.x,
                y: c.y,
                z: refZ + 2,
                vx: 0,
                vy: 0,
                vz: 20,
                size: 28,
                color: '#e2e8f0',
                alpha: 0.45,
                life: 0,
                maxLife: 0.4,
                kind: 'SMOKE',
              });
            } else {
              c.vz = Math.max(24, this.lastRampSlopeVz * 0.55);
            }
          } else if (hasRampMomentum && !stepElev.isBridge) {
            // Smooth, exhilarating launch off EVERY jump ramp (Asphalt 8, racing arch, loop exits, Beaver ramps)!
            if (launchKmh >= 24) {
              const slopeBoost = Math.max(
                this.lastRampSlopeVz * 1.18,
                this.lastRampSlopeRatio * vLen * 1.05
              );
              const speedMinBoost = 86 + launchKmh * 0.92;
              c.vz = clamp(Math.max(slopeBoost, speedMinBoost), 105, 360);
              this.screenShake = Math.max(this.screenShake, 4.2);
              this.audio.playGearShift();
              this.particles.push({
                x: c.x,
                y: c.y,
                z: refZ + 2,
                vx: 0,
                vy: 0,
                vz: 22,
                size: 26,
                color: '#e2e8f0',
                alpha: 0.48,
                life: 0,
                maxLife: 0.42,
                kind: 'SMOKE',
              });
            } else {
              c.vz = Math.max(24, launchKmh * 1.4);
            }
          } else if (lastWasDeck && refZ >= 45 && !lastOnBridge) {
            // Epic rooftop / overpass launch!
            c.vz = launchKmh >= 36 ? Math.max(96, launchKmh * 0.85) : 0;
            if (c.vz > 90) {
              this.screenShake = Math.max(this.screenShake, 3.8);
              this.particles.push({
                x: c.x,
                y: c.y,
                z: refZ + 2,
                vx: 0,
                vy: 0,
                vz: 18,
                size: 24,
                color: '#93c5fd',
                alpha: 0.42,
                life: 0,
                maxLife: 0.38,
                kind: 'SMOKE',
              });
            }
          } else {
            c.vz = 0;
          }
          // Consume ramp launch momentum cleanly once airborne
          this.rampAirMemory = 0;
          this.lastRampSlopeVz = 0;
          this.lastRampSlopeRatio = 0;
          this.rampMaxZ = 0;
          airborne = true;
          c.onElevatedDeck = false;
          c.vz -= GRAVITY * subDt;
          c.z = Math.max(stepElev.groundZ, refZ + c.vz * subDt);
          refZ = c.z;
        } else {
          // Staying solidly glued to ground, ramp curve, bridge, or rooftop!
          const deltaZ = stepElev.groundZ - refZ;
          const climbVz = deltaZ / Math.max(0.0005, subDt);
          const fdx = Math.cos(c.angle);
          const fdy = Math.sin(c.angle);
          const slopeFwd =
            stepElev.fromMesh && stepElev.ny < 0.996
              ? -(stepElev.nx * fdx + stepElev.nz * fdy) / Math.max(0.25, stepElev.ny)
              : 0;

          if ((stepElev.onRamp || stepElev.isRamp) && !stepElev.isBridge) {
            this.lastRampWasBridge = false;
            if (climbVz > 5 || slopeFwd > 0.06) {
              const horizTan = clamp(
                Math.max(slopeFwd, vLen > 12 ? climbVz / vLen : 0.22),
                0.22,
                0.95
              );
              const targetVz = clamp(Math.max(climbVz, horizTan * vLen), 0, 290);
              this.lastRampSlopeRatio = Math.max(this.lastRampSlopeRatio * 0.92, horizTan);
              this.lastRampSlopeVz =
                this.lastRampSlopeVz === 0 ? targetVz : this.lastRampSlopeVz * 0.45 + targetVz * 0.55;
              this.rampAirMemory = 0.48;
              this.rampMaxZ = Math.max(this.rampMaxZ, stepElev.groundZ);
            } else if (slopeFwd < -0.15 && climbVz < -12) {
              // Downhill side of curved/arch ramp: decay faster so slow descents stay glued
              this.lastRampSlopeVz *= 0.85;
              this.rampAirMemory = Math.max(0, this.rampAirMemory - subDt * 2.8);
            } else {
              // Flat crest/lip of a ramp: gently decay memory without killing launch intent!
              this.rampAirMemory = Math.max(0, this.rampAirMemory - subDt * 0.65);
            }
          } else if (stepElev.isBridge) {
            this.lastRampWasBridge = true;
            this.rampAirMemory = 0;
            this.lastRampSlopeVz = 0;
            this.lastRampSlopeRatio = 0;
          } else if (stepElev.fromMesh && slopeFwd > 0.14 && climbVz > 10 && !stepElev.isBridge) {
            // Also support untagged natural jump slopes / Beaver County terrain ramps!
            const horizTan = clamp(slopeFwd, 0.2, 0.85);
            this.lastRampWasBridge = false;
            this.lastRampSlopeRatio = Math.max(this.lastRampSlopeRatio * 0.9, horizTan);
            this.lastRampSlopeVz = Math.max(this.lastRampSlopeVz * 0.7, Math.min(240, Math.max(climbVz, horizTan * vLen)));
            this.rampAirMemory = 0.35;
          }

          lastOnRamp = stepElev.onRamp;
          lastOnMeshRamp = stepElev.isRamp;
          lastOnBridge = stepElev.isBridge;
          lastWasDeck = stepElev.onDeck;
          refZ = stepElev.groundZ;
          c.z = stepElev.groundZ;
          c.onElevatedDeck = stepElev.onDeck;
          // Record latest verified dry-land non-ramp position for water recovery!
          if (!stepElev.isRamp && stepElev.groundZ > (WATER_SURFACE_Y_M + 1.5) * 10 && !this.isWaterAt(c.x, c.y, c.z)) {
            this.lastSafeX = c.x;
            this.lastSafeY = c.y;
            this.lastSafeZ = c.z;
          }
        }
      } else {
        // Airborne gravity arc inside substeps for crisp mid-air collisions & landings
        c.vz -= GRAVITY * subDt;
        c.z += c.vz * subDt;
        refZ = c.z;
        const waterZ = (WATER_SURFACE_Y_M + 0.6) * 10;
        const hitWater = (c.z <= waterZ) || (c.z <= stepElev.groundZ && c.vz <= 0 && this.isWaterAt(c.x, c.y, c.z));
        if (hitWater) {
          // Splash bounce straight back onto nearest dry shoreline — NEVER float/drive on water!
          c.x = this.lastSafeX;
          c.y = this.lastSafeY;
          c.z = Math.max(0, this.lastSafeZ);
          refZ = c.z;
          c.vx *= 0.25;
          c.vy *= 0.25;
          c.vz = 0;
          airborne = false;
          this.screenShake = Math.max(this.screenShake, 4.2);
          for (let k = 0; k < 8; k++) {
            this.particles.push({
              x: c.x + (Math.random() - 0.5) * 28,
              y: c.y + (Math.random() - 0.5) * 28,
              z: c.z + 10,
              vx: (Math.random() - 0.5) * 70,
              vy: (Math.random() - 0.5) * 70,
              vz: 65 + Math.random() * 55,
              size: 18,
              color: '#7dd3fc',
              alpha: 0.78,
              life: 0,
              maxLife: 0.5,
              kind: 'SMOKE',
            });
          }
        } else if (c.z <= stepElev.groundZ && c.vz <= 0) {
          const dropVz = Math.abs(c.vz);
          c.z = stepElev.groundZ;
          refZ = stepElev.groundZ;
          c.vz = 0;
          airborne = false;
          lastOnRamp = stepElev.onRamp;
          lastOnMeshRamp = stepElev.isRamp;
          lastOnBridge = stepElev.isBridge;
          lastWasDeck = stepElev.onDeck;
          c.onElevatedDeck = stepElev.onDeck;
          if (dropVz > 110) {
            this.screenShake = Math.max(this.screenShake, Math.min(12, 4 + dropVz * 0.025));
            this.audio.playExplosion(Math.min(0.75, 0.25 + dropVz / 520));
            this.particles.push({
              x: c.x,
              y: c.y,
              z: c.z + 2,
              vx: 0,
              vy: 0,
              vz: 24,
              size: 32 + Math.min(28, dropVz * 0.08),
              color: '#94a3b8',
              alpha: 0.52,
              life: 0,
              maxLife: 0.45,
              kind: 'SMOKE',
            });
            if (dropVz > 190) {
              this.shockwaves.push({
                x: c.x,
                y: c.y,
                radius: 14,
                maxRadius: 95 + Math.min(85, dropVz * 0.22),
                alpha: 0.65,
                color: '#cbd5e1',
                lineWidth: 3.5,
              });
            }
          }
        }
      }
    }

    // Re-sync forward velocity after any wall/obstacle deflection so RPM & speed match immediately
    forwardVel = c.vx * Math.cos(c.angle) + c.vy * Math.sin(c.angle);
    c.signedSpeed = forwardVel;
    c.speedKmh = Math.min(MAX_SPEED_KMH, Math.hypot(c.vx, c.vy) / WORLD_SPEED_PER_KMH);
    const activeGearMax = c.gear === -1 ? MAX_REVERSE_KMH : GEAR_MAX_KMH[c.gear];
    const ratio = clamp(Math.abs(forwardVel) / (activeGearMax * WORLD_SPEED_PER_KMH), 0, 1.05);
    const targetRpm = c.shiftTimer > 0
      ? Math.max(2600, c.rpm * 0.85)
      : clamp(950 + ratio * 7100 + input.throttle * 420 * (1 - ratio * 0.5), 900, 8350);
    c.rpm += (targetRpm - c.rpm) * Math.min(1, dt * 10);

    // Repair bay check (cannot revive destroyed car, only restore while hp > 0)
    const rb = this.world.repairBay;
    c.inRepairBay = c.hp > 0 && c.z < 10 && c.x >= rb.x && c.x <= rb.x + rb.w && c.y >= rb.y && c.y <= rb.y + rb.h;
    if (c.inRepairBay && c.hp < c.maxHp) {
      c.hp = Math.min(c.maxHp, c.hp + dt * 14);
      c.damageStage = computeDamageStage(c.hp);
      if (Math.random() < 0.25) {
        this.particles.push({
          x: c.x + (Math.random() - 0.5) * 32,
          y: c.y + (Math.random() - 0.5) * 20,
          z: c.z + 10,
          vx: 0,
          vy: 0,
          vz: 45,
          size: 5,
          color: '#34d399',
          alpha: 0.85,
          life: 0,
          maxLife: 0.45,
          kind: 'SPARK',
        });
      }
    }

    // Engine smoke based on damage stage
    if (c.damageStage >= 2) {
      this.damageSmokeTimer -= dt;
      if (this.damageSmokeTimer <= 0) {
        this.damageSmokeTimer = c.damageStage === 3 ? 0.06 : 0.14;
        const hoodX = c.x + Math.cos(c.angle) * 20;
        const hoodY = c.y + Math.sin(c.angle) * 20;
        this.particles.push({
          x: hoodX + (Math.random() - 0.5) * 10,
          y: hoodY + (Math.random() - 0.5) * 10,
          z: c.z + 12,
          vx: c.vx * 0.2 + (Math.random() - 0.5) * 18,
          vy: c.vy * 0.2 + (Math.random() - 0.5) * 18,
          vz: 42 + Math.random() * 25,
          size: c.damageStage === 3 ? 13 + Math.random() * 10 : 8 + Math.random() * 6,
          color: c.damageStage === 3 ? '#1e293b' : '#64748b',
          alpha: c.damageStage === 3 ? 0.72 : 0.45,
          life: 0,
          maxLife: 0.65,
          kind: 'SMOKE',
        });
      }
    }
  }

  private applyCarImpact(
    nx: number,
    ny: number,
    restitution: number,
    slideDamp: number,
    damageFactor: number,
    sparkX: number,
    sparkY: number
  ): number {
    const c = this.car;
    const vn = c.vx * nx + c.vy * ny;
    if (vn >= 0) return 0;

    const impactSpeed = -vn;
    // Remove inward component & bounce slightly while preserving tangent slide along walls
    c.vx = (c.vx - (1 + restitution) * vn * nx) * slideDamp;
    c.vy = (c.vy - (1 + restitution) * vn * ny) * slideDamp;

    if (impactSpeed > 135 && this.collisionCooldown <= 0) {
      this.collisionCooldown = 0.22;
      if (damageFactor > 0) {
        this.damageCar(Math.min(18, (impactSpeed - 120) * damageFactor));
      }
      this.audio.playExplosion(Math.min(0.65, 0.22 + impactSpeed / 650));
      this.screenShake = Math.max(this.screenShake, Math.min(9, 2 + impactSpeed / 65));
      for (let i = 0; i < 6; i++) {
        this.particles.push({
          x: sparkX,
          y: sparkY,
          z: c.z + 8,
          vx: (nx + (Math.random() - 0.5) * 1.1) * (80 + Math.random() * 90),
          vy: (ny + (Math.random() - 0.5) * 1.1) * (80 + Math.random() * 90),
          vz: 40 + Math.random() * 65,
          size: 3 + Math.random() * 2.5,
          color: i % 2 === 0 ? '#fde047' : '#fb923c',
          alpha: 0.95,
          life: 0,
          maxLife: 0.25 + Math.random() * 0.2,
          kind: 'SPARK',
          gravity: 260,
        });
      }
    }
    return impactSpeed;
  }

  private enforcePlayableCarBorder(): void {
    const c = this.car;
    const margin = 24;
    const minX = PLAYABLE_BOUNDS.westMinX + margin;
    const maxX = PLAYABLE_BOUNDS.eastMaxX - margin;

    if (c.x < minX) {
      c.x = minX;
      this.applyCarImpact(1, 0, 0.25, 0.9, 0.025, c.x - 10, c.y);
    } else if (c.x > maxX) {
      c.x = maxX;
      this.applyCarImpact(-1, 0, 0.25, 0.9, 0.025, c.x + 10, c.y);
    }

    const { minY, maxY } = getPlayableYRangeAtX(c.x);
    const lo = minY + margin;
    const hi = maxY - margin;
    if (c.y < lo) {
      c.y = lo;
      this.applyCarImpact(0, 1, 0.25, 0.9, 0.025, c.x, c.y - 10);
    } else if (c.y > hi) {
      c.y = hi;
      this.applyCarImpact(0, -1, 0.25, 0.9, 0.025, c.x, c.y + 10);
    }
  }

  private resolveCarCollisions(refZ: number): void {
    const c = this.car;
    const fx = Math.cos(c.angle);
    const fy = Math.sin(c.angle);
    // 2-circle bumper capsule matching real R32 proportions (46 long x 22 wide)
    const bumperOffsets = [12, -12];
    const bumperR = 11;

    const resolveAgainst = (
      check: (px: number, py: number) => PushOutResult,
      restitution: number,
      slideDamp: number,
      damageFactor: number
    ): { hit: boolean; impact: number; nx: number; ny: number } => {
      let maxImpact = 0;
      let anyHit = false;
      let lastNx = 0;
      let lastNy = 0;
      for (const off of bumperOffsets) {
        const px = c.x + fx * off;
        const py = c.y + fy * off;
        const res = check(px, py);
        if (res.hit) {
          c.x += res.dx;
          c.y += res.dy;
          const imp = this.applyCarImpact(
            res.nx,
            res.ny,
            restitution,
            slideDamp,
            damageFactor,
            px - res.nx * bumperR,
            py - res.ny * bumperR
          );
          if (imp > maxImpact) maxImpact = imp;
          lastNx = res.nx;
          lastNy = res.ny;
          anyHit = true;
        }
      }
      return { hit: anyHit, impact: maxImpact, nx: lastNx, ny: lastNy };
    };

    // 0. Real 3D mesh walls from BOTH airports (terminals, hangars, towers, parapets, cliffs!)
    if (this.terrainCollider) {
      resolveAgainst(
        (px, py) => {
          const hit = this.terrainCollider!.resolveWallCircle(px * 0.1, py * 0.1, refZ * 0.1, bumperR * 0.1);
          if (!hit.hit) return { hit: false, dx: 0, dy: 0, nx: 0, ny: 0 };
          // If the bumper is actively climbing UP onto a ramp lip, let the wheels mount it smoothly
          // (level bridge decks still enforce their solid side guardrails!)
          const rampAhead = this.terrainCollider!.sampleGround(px * 0.1, py * 0.1, refZ * 0.1 + 1.2, 3.0);
          if (rampAhead.hit && rampAhead.isRamp && rampAhead.y > refZ * 0.1 + 0.25 && rampAhead.y <= refZ * 0.1 + 3.6) {
            return { hit: false, dx: 0, dy: 0, nx: 0, ny: 0 };
          }
          const d = hit.depth * 10;
          return { hit: true, dx: hit.nx * d, dy: hit.nz * d, nx: hit.nx, ny: hit.nz };
        },
        0.24,
        0.92,
        0.04
      );
    }

    // 1. Buildings, Terminals, Hangars, Control Towers, Sky Deck, Parking Decks & Overpass Piers
    for (const b of this.world.buildings) {
      if (b.destroyed) continue;
      if (b.kind === 'OVERPASS') {
        // Under the overpass: collide solidly with all 6 concrete support piers!
        if (refZ < b.height - 22) {
          const bcx = b.x + b.w / 2;
          const bcy = b.y + b.h / 2;
          for (const pxOff of [-b.w * 0.44, 0, b.w * 0.44]) {
            for (const pyOff of [-b.h * 0.42, b.h * 0.42]) {
              resolveAgainst(
                (px, py) => pushCircleOutCircle(px, py, bumperR, bcx + pxOff, bcy + pyOff, 12.5),
                0.28,
                0.92,
                0.035
              );
            }
          }
        }
        continue;
      }
      if (b.drivableTop && refZ >= b.height - 22) continue;
      resolveAgainst(
        (px, py) => pushCircleOutAABB(px, py, bumperR, b.x, b.y, b.x + b.w, b.y + b.h),
        0.22,
        0.92,
        0.04
      );
    }

    // 2. Ramp vertical sides & high back walls (only allow driving onto low slope or staying on top!)
    for (const r of this.world.ramps) {
      resolveAgainst(
        (px, py) => {
          const res = pushCircleOutAABB(px, py, bumperR, r.x, r.y, r.x + r.w, r.y + r.h);
          if (!res.hit) return res;
          const qx = clamp(px, r.x, r.x + r.w);
          const qy = clamp(py, r.y, r.y + r.h);
          const rz = getRampHeightAt(r, qx, qy);
          // Car is entering from the low entry lip or already riding near/above the slope surface
          if (Math.max(refZ, c.z) >= rz - 22) {
            return { hit: false, dx: 0, dy: 0, nx: 0, ny: 0 };
          }
          return res;
        },
        0.22,
        0.94,
        0.03
      );
    }

    // 3. Aircraft (exact oriented fuselage + wing boxes matching 3D models!)
    for (const ac of this.world.aircraft) {
      const maxHitZ = ac.destroyed ? 26 : 68;
      if (refZ > maxHitZ) continue;
      const boxes = getAircraftLocalBoxes(ac);
      for (const bx of boxes) {
        resolveAgainst(
          (px, py) =>
            pushCircleOutOBB(px, py, bumperR, ac.x, ac.y, ac.angle, bx.cx, bx.cy, bx.hw, bx.hh),
          0.25,
          0.91,
          0.032
        );
      }
    }

    // 4. Airport Ground Support Vehicles, Containers, Barriers, Poles, Crates & Cones
    for (const p of this.world.props) {
      if (p.destroyed) continue;
      const maxPropZ = p.kind === 'LIGHT_POLE' ? 115 : p.kind === 'CONE' ? 14 : 30;
      if (refZ > maxPropZ) continue;

      if (p.kind === 'CONE') {
        const hit = resolveAgainst(
          (px, py) => pushCircleOutCircle(px, py, bumperR, p.x, p.y, 6),
          0,
          1.0,
          0
        );
        if (hit.hit) {
          this.destroyProp(p);
          c.vx *= 0.96;
          c.vy *= 0.96;
        }
        continue;
      }

      const checker = (px: number, py: number): PushOutResult => {
        switch (p.kind) {
          case 'BUS':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 61, 14);
          case 'FUEL_TRUCK':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 64, 18);
          case 'CONTAINER':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 31, 13);
          case 'TOWER_VAN':
          case 'POLICE_VAN':
          case 'FIRE_VAN':
          case 'MAIL_VAN':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 32, 13);
          case 'TRANSPORT_VAN':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 35, 13);
          case 'BAGGAGE_CART':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 16, 9);
          case 'BARRIER':
          case 'GATE':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 20, 4.5);
          case 'JETWASH':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 62, 16);
          case 'HUT':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 34, 24);
          case 'STAIRS':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 24, 14);
          case 'DEFLECTOR':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 20, 14);
          case 'ADBOARD':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 20, 6);
          case 'RADAR':
            return pushCircleOutCircle(px, py, bumperR, p.x, p.y, 24);
          case 'ANTENNA':
            return pushCircleOutCircle(px, py, bumperR, p.x, p.y, 12);
          case 'PALM_TREE':
            return pushCircleOutCircle(px, py, bumperR, p.x, p.y, 9);
          case 'SHRUB':
            return pushCircleOutCircle(px, py, bumperR, p.x, p.y, 10);
          case 'OIL_DRUM':
          case 'LUGGAGE':
          case 'TROLLEY':
            return pushCircleOutCircle(px, py, bumperR, p.x, p.y, 11);
          case 'SIGN':
            return pushCircleOutOBB(px, py, bumperR, p.x, p.y, p.angle, 0, 0, 13, 4.5);
          case 'LIGHT_POLE':
            return pushCircleOutCircle(px, py, bumperR, p.x, p.y, 5);
          case 'CRATE':
          default:
            return pushCircleOutCircle(px, py, bumperR, p.x, p.y, 13);
        }
      };

      const res = resolveAgainst(checker, 0.2, 0.9, 0.025);
      if (!res.hit) continue;

      // Fragile props shatter only on genuinely hard hits (with real impact slowdown)
      if (
        (p.kind === 'CRATE' ||
          p.kind === 'SIGN' ||
          p.kind === 'LIGHT_POLE' ||
          p.kind === 'OIL_DRUM' ||
          p.kind === 'LUGGAGE' ||
          p.kind === 'TROLLEY' ||
          p.kind === 'ADBOARD' ||
          p.kind === 'SHRUB') &&
        res.impact > 160
      ) {
        this.destroyProp(p);
        c.vx *= 0.82;
        c.vy *= 0.82;
      } else if (p.kind === 'FUEL_TRUCK' && res.impact > 245) {
        this.destroyProp(p);
        this.damageCar(16);
        c.vx += res.nx * 140;
        c.vy += res.ny * 140;
      }
    }

    // 5. Godzilla's massive legs
    if (this.godzilla.action !== 'DEFEATED' && refZ < 95) {
      const hit = resolveAgainst(
        (px, py) =>
          pushCircleOutCircle(px, py, bumperR, this.godzilla.x, this.godzilla.y, this.godzilla.radius * 0.78),
        0.35,
        0.95,
        0
      );
      if (hit.hit) {
        c.vx = hit.nx * 260;
        c.vy = hit.ny * 260;
        if (this.collisionCooldown <= 0) {
          this.collisionCooldown = 0.25;
          this.damageCar(15);
          this.screenShake = Math.max(this.screenShake, 11);
        }
      }
    }
  }

  public damageCar(amount: number): void {
    if (this.car.hp <= 0 || amount <= 0) return;
    this.car.hp = Math.max(0, this.car.hp - amount);
    this.car.hitFlash = 1.0;
    this.car.damageStage = computeDamageStage(this.car.hp);
    if (this.car.hp <= 0) {
      this.outcome = 'GAME_OVER';
      this.destroyedTimer = 0;
      this.audio.playExplosion(1.6);
      this.spawnExplosion(this.car.x, this.car.y, this.car.z + 10, 95, '#f97316');
      this.screenShake = 22;
    }
  }

  public damageGodzilla(amount: number): void {
    const g = this.godzilla;
    if (g.action === 'DEFEATED' || amount <= 0) return;
    g.hp = Math.max(0, g.hp - amount);
    this.damageDealt += amount;
    g.hitFlash = 1.0;

    // Alert Godzilla to last known position when shot!
    g.lastKnownPlayerX = this.car.x;
    g.lastKnownPlayerY = this.car.y;
    if (!g.playerDetected && Math.hypot(g.x - this.car.x, g.y - this.car.y) < GODZILLA_LOSE_RANGE) {
      g.playerDetected = true;
    }

    const prevPhase = g.phase;
    const newPhase: GodzillaPhase =
      g.hp <= 0 ? 'DEFEATED' : g.hp <= 100 ? 'RAMPAGE' : g.hp <= 500 ? 'ANGRY' : 'NORMAL';
    g.phase = newPhase;

    if (newPhase !== prevPhase && newPhase !== 'DEFEATED') {
      this.triggerRoar();
      this.shockwaves.push({
        x: g.x,
        y: g.y,
        radius: 30,
        maxRadius: 340,
        alpha: 0.9,
        color: newPhase === 'RAMPAGE' ? '#ef4444' : '#38bdf8',
        lineWidth: 6,
      });
    }

    if (g.hp <= 0) {
      g.action = 'DEFEATED';
      g.breathActive = false;
      g.dorsalGlow = 0;
      this.outcome = 'VICTORY';
      this.destroyedTimer = 0;
      this.audio.playGodzillaRoar();
      this.audio.playExplosion(1.8);
      this.spawnExplosion(g.x, g.y, 80, 180, '#38bdf8');
      this.screenShake = 28;
    }
  }

  private triggerRoar(): void {
    if (this.roarThrottle > 0) return;
    this.roarThrottle = 2.5;
    this.godzilla.roarFlash = 1.0;
    this.audio.playGodzillaRoar();
    this.screenShake = Math.max(this.screenShake, 12);
  }

  private flashOutOfRange(weapon: WeaponState): void {
    weapon.outOfRangeFlash = 1.2;
    this.rangeWarningText = 'GODZILLA NOT IN RANGE';
    this.rangeWarningTimer = 1.4;
  }

  private getGodzillaDist(): number {
    return Math.hypot(this.godzilla.x - this.car.x, this.godzilla.y - this.car.y);
  }

  private startWeaponCooldown(w: WeaponState, status: 'RELOADING' | 'REFILLING'): void {
    w.cooldown = w.maxCooldown;
    w.status = status;
  }

  private updateWeapons(dt: number, input: InputState): void {
    const gzDist = this.getGodzillaDist();
    const angleToGz = Math.atan2(this.godzilla.y - this.car.y, this.godzilla.x - this.car.x);

    // Tick cooldowns & animations independently
    for (const id of Object.keys(this.weapons) as WeaponId[]) {
      const w = this.weapons[id];
      w.recoil = Math.max(0, w.recoil - dt * 8);
      w.fireTimer = Math.max(0, w.fireTimer - dt);
      w.outOfRangeFlash = Math.max(0, w.outOfRangeFlash - dt);

      if (w.cooldown > 0 && w.status !== 'ACTIVE') {
        w.cooldown = Math.max(0, w.cooldown - dt);
        if (w.cooldown <= 0) {
          w.status = 'READY';
          w.ammo = w.maxAmmo;
          if (w.secondaryMaxAmmo !== undefined) {
            w.secondaryAmmo = w.secondaryMaxAmmo;
          }
          this.audio.playReloadComplete();
        }
      }
      w.deployAnim += ((w.status === 'READY' || w.status === 'ACTIVE' ? 0.35 : 0) - w.deployAnim) * Math.min(1, dt * 6);
    }

    // 1. CENTRAL HEAVY GUN (50 bullets, 6s cooldown, range check)
    const hg = this.weapons.HEAVY_GUN;
    if (input.fireHeavyGun) {
      if (hg.status === 'READY') {
        if (gzDist > WEAPON_CONFIG.HEAVY_GUN.range) {
          if (!this.autoFireHeldGun) this.flashOutOfRange(hg);
          this.autoFireHeldGun = true;
        } else if (hg.fireTimer <= 0 && hg.ammo > 0) {
          this.autoFireHeldGun = false;
          hg.fireTimer = WEAPON_CONFIG.HEAVY_GUN.fireRate;
          hg.ammo--;
          hg.recoil = 1.0;
          hg.deployAnim = 1.0;
          this.audio.playHeavyGun();
          const spread = (Math.random() - 0.5) * 0.055;
          const ang = angleToGz + spread;
          this.projectiles.push({
            id: this.nextId++,
            type: 'BULLET',
            x: this.car.x,
            y: this.car.y,
            z: this.car.z + 24,
            vx: Math.cos(ang) * 1120,
            vy: Math.sin(ang) * 1120,
            vz: clamp((80 - this.car.z) * 0.9, -60, 120),
            angle: ang,
            life: 0,
            maxLife: 0.9,
            damage: WEAPON_CONFIG.HEAVY_GUN.damage,
            trail: [],
          });
          // Shell casing ejection
          this.spawnShell(this.car.x, this.car.y, this.car.z + 24, this.car.angle + Math.PI * 0.5);
          if (hg.ammo <= 0) {
            this.startWeaponCooldown(hg, 'RELOADING');
          }
        }
      }
    } else {
      this.autoFireHeldGun = false;
    }

    // 2. DUAL ROCKET / GRENADE LAUNCHERS (6 rockets + 6 grenades, 13s cooldown, range check)
    const ln = this.weapons.LAUNCHER;
    if (input.fireLauncher && ln.status === 'READY' && ln.fireTimer <= 0) {
      if (gzDist > WEAPON_CONFIG.LAUNCHER.range) {
        this.flashOutOfRange(ln);
        ln.fireTimer = 0.25;
      } else {
        const isRocket = this.launcherAmmoType === 'ROCKET';
        const avail = isRocket ? ln.ammo : (ln.secondaryAmmo ?? 0);
        if (avail > 0) {
          ln.deployAnim = 1.0;
          ln.recoil = 1.0;
          ln.fireTimer = 0.32;
          this.audio.playRocketLaunch(2);
          const sideSign = avail % 2 === 0 ? -1 : 1;
          const rx = -Math.sin(this.car.angle) * 18 * sideSign;
          const ry = Math.cos(this.car.angle) * 18 * sideSign;
          if (isRocket) {
            ln.ammo--;
            this.projectiles.push({
              id: this.nextId++,
              type: 'ROCKET',
              x: this.car.x + rx,
              y: this.car.y + ry,
              z: this.car.z + 24,
              vx: Math.cos(angleToGz) * 690,
              vy: Math.sin(angleToGz) * 690,
              vz: 65,
              angle: angleToGz,
              life: 0,
              maxLife: 1.8,
              damage: WEAPON_CONFIG.LAUNCHER.rocketDamage,
              trail: [],
            });
          } else {
            ln.secondaryAmmo = (ln.secondaryAmmo ?? 1) - 1;
            const flightT = clamp(gzDist / 440, 0.5, 1.35);
            this.projectiles.push({
              id: this.nextId++,
              type: 'GRENADE',
              x: this.car.x + rx,
              y: this.car.y + ry,
              z: this.car.z + 26,
              vx: (this.godzilla.x - this.car.x) / flightT,
              vy: (this.godzilla.y - this.car.y) / flightT,
              vz: 185 * flightT,
              angle: angleToGz,
              life: 0,
              maxLife: flightT + 0.5,
              damage: WEAPON_CONFIG.LAUNCHER.grenadeDamage,
              trail: [],
            });
          }

          // Start 13s cooldown when both depleted OR immediately when selected salvo empty
          if (ln.ammo <= 0 && (ln.secondaryAmmo ?? 0) <= 0) {
            this.startWeaponCooldown(ln, 'RELOADING');
          } else if (isRocket && ln.ammo <= 0) {
            this.startWeaponCooldown(ln, 'RELOADING');
          } else if (!isRocket && (ln.secondaryAmmo ?? 0) <= 0) {
            this.startWeaponCooldown(ln, 'RELOADING');
          }
        }
      }
    }

    // 3. LANDMINES (5 mines, 9.5s cooldown, NO range restriction!)
    const mn = this.weapons.MINE;
    if (input.fireMine && mn.status === 'READY' && mn.fireTimer <= 0 && mn.ammo > 0) {
      mn.ammo--;
      mn.fireTimer = 0.28;
      mn.deployAnim = 1.0;
      const rearX = this.car.x - Math.cos(this.car.angle) * 32;
      const rearY = this.car.y - Math.sin(this.car.angle) * 32;
      this.mines.push({
        id: this.nextId++,
        x: rearX,
        y: rearY,
        z: this.car.z + 10,
        vz: 48,
        armed: false,
        armTimer: 0.75,
        blinkPhase: 0,
      });
      this.audio.playMineDeploy();
      if (mn.ammo <= 0) {
        this.startWeaponCooldown(mn, 'RELOADING');
      }
    }

    // 4. TEN-MISSILE BARRAGE (10 simultaneous missiles with distinct trajectories, 13s cooldown, range check)
    const mb = this.weapons.MISSILE_BARRAGE;
    if (input.fireMissileBarrage && mb.status === 'READY' && mb.fireTimer <= 0) {
      if (gzDist > WEAPON_CONFIG.MISSILE_BARRAGE.range) {
        this.flashOutOfRange(mb);
        mb.fireTimer = 0.25;
      } else {
        mb.deployAnim = 1.0;
        mb.recoil = 1.0;
        mb.ammo = 0;
        mb.fireTimer = 0.5;
        this.audio.playRocketLaunch(10);
        this.screenShake = Math.max(this.screenShake, 7);

        // Launch ALL 10 missiles SIMULTANEOUSLY from left & right concealed compartments!
        for (let i = 0; i < 10; i++) {
          const side = i < 5 ? -1 : 1;
          const idx = i % 5;
          const spreadAngle = this.car.angle + side * (0.45 + idx * 0.22);
          const ox = -Math.sin(this.car.angle) * 24 * side;
          const oy = Math.cos(this.car.angle) * 24 * side;
          this.projectiles.push({
            id: this.nextId++,
            type: 'MISSILE',
            x: this.car.x + ox,
            y: this.car.y + oy,
            z: this.car.z + 20,
            vx: Math.cos(spreadAngle) * (240 + idx * 35),
            vy: Math.sin(spreadAngle) * (240 + idx * 35),
            vz: 140 + (idx % 3) * 110, // high arcs, mid, low skims!
            angle: spreadAngle,
            life: 0,
            maxLife: 2.8,
            damage: WEAPON_CONFIG.MISSILE_BARRAGE.damagePerMissile,
            arcStyle: i,
            targetOffsetX: (Math.random() - 0.5) * 65,
            targetOffsetY: (Math.random() - 0.5) * 65,
            targetOffsetZ: 30 + Math.random() * 140,
            trail: [],
          });
        }
        // Cooldown begins immediately after activation
        this.startWeaponCooldown(mb, 'RELOADING');
      }
    }

    // 5. OIL SPILL (3s continuous trail, 6s cooldown, NO range restriction!)
    const oil = this.weapons.OIL;
    if (input.fireOil && oil.status === 'READY') {
      oil.status = 'ACTIVE';
      oil.activeTimer = WEAPON_CONFIG.OIL.spillDuration;
      oil.ammo = 0;
      oil.deployAnim = 1.0;
      this.audio.playOilSpray();
    }
    if (oil.status === 'ACTIVE') {
      oil.activeTimer -= dt;
      this.oilDropTimer -= dt;
      if (this.oilDropTimer <= 0) {
        this.oilDropTimer = 0.055;
        const backX = this.car.x - Math.cos(this.car.angle) * 30;
        const backY = this.car.y - Math.sin(this.car.angle) * 30;
        this.oilTrail.push({
          x: backX,
          y: backY,
          radius: 26 + Math.random() * 10,
          life: 0,
          maxLife: 28,
          angle: this.car.angle,
        });
        if (this.oilTrail.length > 120) this.oilTrail.shift();
      }
      if (oil.activeTimer <= 0) {
        oil.activeTimer = 0;
        this.startWeaponCooldown(oil, 'REFILLING');
      }
    }

    // 6. TWIN SIX-BARREL ROTARY MINIGUNS (250 shared bullets, hold to fire, 6s cooldown, range check)
    const mg = this.weapons.MINIGUN;
    if (input.fireMinigun && mg.status === 'READY') {
      if (gzDist > WEAPON_CONFIG.MINIGUN.range) {
        mg.barrelSpeed = Math.max(0, mg.barrelSpeed - dt * 18);
        if (mg.fireTimer <= 0) {
          this.flashOutOfRange(mg);
          mg.fireTimer = 0.35;
        }
      } else {
        mg.deployAnim = 1.0;
        mg.barrelSpeed = Math.min(34, mg.barrelSpeed + dt * 56);
        mg.barrelAngle += mg.barrelSpeed * dt;
        if (mg.fireTimer <= 0 && mg.ammo > 0) {
          mg.fireTimer = WEAPON_CONFIG.MINIGUN.fireRate;
          mg.recoil = 0.85;
          // Both twin guns fire simultaneously!
          const shots = Math.min(2, mg.ammo);
          mg.ammo -= shots;
          this.audio.playMinigunShot();
          for (let s = 0; s < shots; s++) {
            const side = s === 0 ? -1 : 1;
            const ox = -Math.sin(this.car.angle) * 26 * side;
            const oy = Math.cos(this.car.angle) * 26 * side;
            const ang = angleToGz + (Math.random() - 0.5) * 0.1;
            this.projectiles.push({
              id: this.nextId++,
              type: 'MINIGUN',
              x: this.car.x + ox,
              y: this.car.y + oy,
              z: this.car.z + 18,
              vx: Math.cos(ang) * 1050,
              vy: Math.sin(ang) * 1050,
              vz: clamp((80 - this.car.z) * 0.8, -60, 120),
              angle: ang,
              life: 0,
              maxLife: 0.78,
              damage: WEAPON_CONFIG.MINIGUN.damage,
              trail: [],
            });
            this.spawnShell(this.car.x + ox, this.car.y + oy, this.car.z + 18, this.car.angle + side * Math.PI * 0.5);
          }
          if (mg.ammo <= 0) {
            this.startWeaponCooldown(mg, 'RELOADING');
          }
        }
      }
    } else {
      mg.barrelSpeed = Math.max(0, mg.barrelSpeed - dt * 16);
      mg.barrelAngle += mg.barrelSpeed * dt;
    }
  }

  private spawnShell(x: number, y: number, z: number, ejectAngle: number): void {
    if (this.particles.length > 260) return;
    this.particles.push({
      x,
      y,
      z,
      vx: Math.cos(ejectAngle) * (70 + Math.random() * 45),
      vy: Math.sin(ejectAngle) * (70 + Math.random() * 45),
      vz: 65 + Math.random() * 35,
      size: 3,
      color: '#facc15',
      alpha: 0.95,
      life: 0,
      maxLife: 0.45,
      kind: 'SHELL',
      gravity: 340,
    });
  }

  private updateGodzilla(dt: number): void {
    const g = this.godzilla;
    g.hitFlash = Math.max(0, g.hitFlash - dt * 5);
    g.roarFlash = Math.max(0, g.roarFlash - dt * 1.4);
    if (g.oilImmuneTimer > 0) g.oilImmuneTimer -= dt;

    if (g.action === 'DEFEATED') {
      g.mouthOpen = Math.max(0, g.mouthOpen - dt);
      return;
    }

    // Check oil spill slip contact (Godzilla is too focused to avoid oil)
    if (g.action !== 'SLIPPING' && g.oilImmuneTimer <= 0) {
      for (const node of this.oilTrail) {
        if (distSq(g.x, g.y, node.x, node.y) < (g.radius * 0.72 + node.radius) ** 2) {
          g.action = 'SLIPPING';
          g.slipProgress = 0;
          g.actionTimer = 1.7;
          g.breathActive = false;
          g.breathLocked = false;
          g.breathHittingCar = false;
          g.breathChargeProgress = 0;
          g.breathFireProgress = 0;
          g.breathLeanForward = 0;
          g.stompActive = false;
          this.screenShake = Math.max(this.screenShake, 12);
          this.audio.playExplosion(0.65);
          this.shockwaves.push({
            x: g.x,
            y: g.y,
            radius: 20,
            maxRadius: 210,
            alpha: 0.8,
            color: '#94a3b8',
            lineWidth: 5,
          });
          break;
        }
      }
    }

    if (g.action === 'SLIPPING') {
      g.actionTimer -= dt;
      g.slipProgress = clamp(1 - g.actionTimer / 1.7, 0, 1);
      g.dorsalGlow = Math.max(0.2, g.dorsalGlow - dt);
      g.mouthOpen = 0.9;
      if (g.actionTimer <= 0) {
        g.oilImmuneTimer = 7.5;
        g.action = g.playerDetected ? 'CHASE' : 'ROAM';
        g.slipProgress = 0;
        this.triggerRoar();
      }
      return;
    }

    const phaseMult = g.phase === 'RAMPAGE' ? 1.78 : g.phase === 'ANGRY' ? 1.38 : 1.0;
    const baseSpeed = 108 * phaseMult; // terrifying pursuit speed while staying slower than R32 top speed (500 u/s)
    const distToPlayer = Math.hypot(this.car.x - g.x, this.car.y - g.y);

    // Detection & non-omniscient losing sight
    if (distToPlayer < GODZILLA_DETECT_RANGE) {
      g.playerDetected = true;
      g.lastKnownPlayerX = this.car.x + (Math.random() - 0.5) * 14;
      g.lastKnownPlayerY = this.car.y + (Math.random() - 0.5) * 14;
    } else if (g.playerDetected && distToPlayer > GODZILLA_LOSE_RANGE) {
      g.playerDetected = false;
      g.action = 'INVESTIGATE';
      g.actionTimer = 6.5;
    }

    if (g.attackCooldown > 0) g.attackCooldown -= dt;
    if (g.stompActive) {
      g.stompRadius += 460 * dt;
      if (g.stompRadius > 350) {
        g.stompActive = false;
      } else {
        // Check player hit by expanding ground shockwave ring
        const d = Math.hypot(this.car.x - g.x, this.car.y - g.y);
        if (this.car.z < 24 && Math.abs(d - g.stompRadius) < 32 && this.car.hitFlash <= 0.1) {
          this.damageCar(24 * (g.phase === 'RAMPAGE' ? 1.35 : 1));
          const nx = (this.car.x - g.x) / Math.max(1, d);
          const ny = (this.car.y - g.y) / Math.max(1, d);
          this.car.vx += nx * 310;
          this.car.vy += ny * 310;
          this.screenShake = Math.max(this.screenShake, 15);
        }
      }
    }

    // Idle dorsal pulse based on phase
    const idleGlow = g.phase === 'RAMPAGE' ? 0.8 : g.phase === 'ANGRY' ? 0.52 : 0.28;

    switch (g.action) {
      case 'ROAM': {
        g.dorsalGlow += (idleGlow - g.dorsalGlow) * dt * 2;
        g.mouthOpen = Math.max(0, g.mouthOpen - dt * 2);
        const dx = g.roamTargetX - g.x;
        const dy = g.roamTargetY - g.y;
        const d = Math.hypot(dx, dy);
        if (g.playerDetected) {
          g.action = 'CHASE';
          break;
        }
        if (d < 90 || Math.random() < dt * 0.12) {
          // Pick another airport landmark or open spot to roam toward & wreak havoc
          if (Math.random() < 0.4 && this.world.aircraft.some((a) => !a.destroyed)) {
            const target = this.world.aircraft.find((a) => !a.destroyed)!;
            g.roamTargetX = target.x;
            g.roamTargetY = target.y;
          } else {
            const rx = PLAYABLE_BOUNDS.westMinX + 420 + Math.random() * (PLAYABLE_BOUNDS.eastMaxX - PLAYABLE_BOUNDS.westMinX - 840);
            const yr = getPlayableYRangeAtX(rx);
            g.roamTargetX = rx;
            g.roamTargetY = yr.minY + 340 + Math.random() * (yr.maxY - yr.minY - 680);
          }
        }
        g.targetAngle = Math.atan2(dy, dx);
        g.angle = lerpAngle(g.angle, g.targetAngle, dt * 1.3);
        g.x += Math.cos(g.angle) * baseSpeed * 0.72 * dt;
        g.y += Math.sin(g.angle) * baseSpeed * 0.72 * dt;
        this.advanceGodzillaWalk(dt, 0.75);
        this.damageNearbyAirportObjects(dt);
        break;
      }

      case 'INVESTIGATE': {
        g.dorsalGlow += (idleGlow - g.dorsalGlow) * dt * 2;
        const dx = g.lastKnownPlayerX - g.x;
        const dy = g.lastKnownPlayerY - g.y;
        const d = Math.hypot(dx, dy);
        g.actionTimer -= dt;
        if (g.playerDetected) {
          g.action = 'CHASE';
          break;
        }
        if (d < 70 || g.actionTimer <= 0) {
          g.action = 'ROAM';
          break;
        }
        g.targetAngle = Math.atan2(dy, dx);
        g.angle = lerpAngle(g.angle, g.targetAngle, dt * 1.8);
        g.x += Math.cos(g.angle) * baseSpeed * 0.85 * dt;
        g.y += Math.sin(g.angle) * baseSpeed * 0.85 * dt;
        this.advanceGodzillaWalk(dt, 0.85);
        break;
      }

      case 'CHASE': {
        g.dorsalGlow += (idleGlow + 0.1 - g.dorsalGlow) * dt * 3;
        g.mouthOpen = Math.max(0, g.mouthOpen - dt * 2);
        const dx = g.lastKnownPlayerX - g.x;
        const dy = g.lastKnownPlayerY - g.y;
        const d = Math.hypot(dx, dy);
        g.targetAngle = Math.atan2(dy, dx);
        g.angle = lerpAngle(g.angle, g.targetAngle, dt * 3.0 * phaseMult);
        g.x += Math.cos(g.angle) * baseSpeed * dt;
        g.y += Math.sin(g.angle) * baseSpeed * dt;
        this.advanceGodzillaWalk(dt, phaseMult * 1.25);
        this.damageNearbyAirportObjects(dt);

        // Relentless chained attacks when cooldown ready
        if (g.attackCooldown <= 0 && g.playerDetected) {
          const r = Math.random();
          if (d < 280 && r < 0.48) {
            g.action = 'TAIL_SWEEP';
            g.actionTimer = 0.92;
            g.attackCooldown = 2.3 / phaseMult;
          } else if (d < 340 && r < 0.76) {
            g.action = 'STOMP';
            g.actionTimer = 0.85;
            g.attackCooldown = 2.6 / phaseMult;
          } else if (d < 1260) {
            // Snappier, deadlier Atomic Breath charge sequence (still clearly telegraphed!)
            g.action = 'CHARGE_BREATH';
            g.actionTimer = g.phase === 'RAMPAGE' ? 1.1 : g.phase === 'ANGRY' ? 1.35 : 1.6;
            g.breathLocked = false;
            g.breathActive = false;
            g.breathHittingCar = false;
            g.breathChargeProgress = 0;
            g.breathFireProgress = 0;
            g.breathRecoverProgress = 0;
            g.breathTargetX = this.car.x;
            g.breathTargetY = this.car.y;
            g.breathAngle = Math.atan2(g.breathTargetY - g.y, g.breathTargetX - g.x);
            g.attackCooldown = 3.4 / phaseMult;
            this.triggerRoar();
          }
        }
        break;
      }

      case 'CHARGE_BREATH': {
        g.actionTimer -= dt;
        const total = g.phase === 'RAMPAGE' ? 1.1 : g.phase === 'ANGRY' ? 1.35 : 1.6;
        const p = clamp(1 - g.actionTimer / total, 0, 1);
        g.breathChargeProgress = p;
        g.dorsalGlow = p;
        g.mouthOpen = clamp(p * 1.15, 0, 1);
        g.breathLeanForward = clamp(p * 1.25, 0, 1);

        // During early charge, track approximate player velocity & position smoothly
        const predictTime = 0.65;
        const predX = this.car.x + this.car.vx * predictTime;
        const predY = this.car.y + this.car.vy * predictTime;
        g.breathTargetX += (predX - g.breathTargetX) * Math.min(1, dt * 4.5);
        g.breathTargetY += (predY - g.breathTargetY) * Math.min(1, dt * 4.5);
        const aimAng = Math.atan2(g.breathTargetY - g.y, g.breathTargetX - g.x);
        g.angle = lerpAngle(g.angle, aimAng, dt * 2.4);
        g.breathAngle = g.angle;

        // Blue suction energy sparks pulled toward Godzilla's jaws during charge
        if (Math.random() < 0.72) {
          const mouthX = g.x + Math.cos(g.angle) * 58;
          const mouthY = g.y + Math.sin(g.angle) * 58;
          const sa = Math.random() * Math.PI * 2;
          const dist = 46 + Math.random() * 68;
          this.particles.push({
            x: mouthX + Math.cos(sa) * dist,
            y: mouthY + Math.sin(sa) * dist,
            z: 118 + (Math.random() - 0.5) * 65,
            vx: -Math.cos(sa) * dist * 2.2,
            vy: -Math.sin(sa) * dist * 2.2,
            vz: (132 - 118) * 1.5,
            size: 3 + Math.random() * 4,
            color: Math.random() < 0.5 ? '#38bdf8' : '#e0f2fe',
            alpha: 0.9,
            life: 0,
            maxLife: 0.34,
            kind: 'SPARK',
          });
        }

        if (g.actionTimer <= 0) {
          // COMMIT AIM with deliberate realistic error (~26% tight aim on predictable drivers; ~74% near-miss)
          // Never redirected after this moment!
          const distToPred = Math.max(160, Math.hypot(g.breathTargetX - g.x, g.breathTargetY - g.y));
          const baseAng = Math.atan2(g.breathTargetY - g.y, g.breathTargetX - g.x);
          const sideSign = Math.random() < 0.5 ? -1 : 1;
          const accurateRoll = Math.random();
          // Deadlier aim (~52% tight aim on predictable drivers; still ZERO post-lock homing!)
          const lateralError =
            accurateRoll < 0.52
              ? (Math.random() - 0.5) * 28
              : sideSign * (44 + Math.random() * 76);
          const angleError = Math.atan2(lateralError, distToPred);

          g.breathAngle = wrapAngle(baseAng + angleError);
          g.angle = g.breathAngle;
          g.breathLocked = true;
          g.breathTargetX = g.x + Math.cos(g.breathAngle) * g.breathMaxLength;
          g.breathTargetY = g.y + Math.sin(g.breathAngle) * g.breathMaxLength;
          // Freeze impact target ahead of time for the lock telegraph
          g.breathImpactX = g.x + Math.cos(g.breathAngle) * Math.min(g.breathMaxLength, distToPred + 180);
          g.breathImpactY = g.y + Math.sin(g.breathAngle) * Math.min(g.breathMaxLength, distToPred + 180);
          g.action = 'LOCK_BREATH';
          g.actionTimer = g.phase === 'RAMPAGE' ? 0.42 : 0.56; // intense fair drift-reaction window!
        }
        break;
      }

      case 'LOCK_BREATH': {
        // Godzilla visibly holds his locked aim direction — ZERO tracking!
        // Player sees the committed line and drifts out to dodge!
        g.actionTimer -= dt;
        g.dorsalGlow = 1.0;
        g.mouthOpen = 1.0;
        g.breathLeanForward = 1.0;
        g.breathChargeProgress = 1.0;
        g.angle = g.breathAngle;

        if (g.actionTimer <= 0) {
          g.action = 'FIRE_BREATH';
          g.actionTimer = 2.45;
          g.breathActive = true;
          g.breathFireProgress = 0;
          g.breathLength = 150;
          this.screenShake = Math.max(this.screenShake, 16);
          this.audio.playExplosion(1.0);
        }
        break;
      }

      case 'FIRE_BREATH': {
        // STRICTLY FIXED TRAJECTORY — NEVER redirects or homes onto the player!
        g.actionTimer -= dt;
        g.dorsalGlow = 1.0;
        g.mouthOpen = 1.0;
        g.breathLeanForward = 1.0;
        g.breathActive = true;
        g.angle = g.breathAngle;

        // Beam erupts outward from mouth rapidly
        g.breathFireProgress = Math.min(1, g.breathFireProgress + dt * 4.4);
        const rawMaxLen = g.breathMaxLength * g.breathFireProgress;

        const mx = g.x + Math.cos(g.breathAngle) * 56;
        const my = g.y + Math.sin(g.breathAngle) * 56;

        // Raycast against buildings & aircraft so beam actually impacts airport structures!
        let impactLen = rawMaxLen;
        let hitKind: 'GROUND' | 'BUILDING' | 'AIRCRAFT' = 'GROUND';
        const stepSize = 24;
        for (let d = 60; d <= rawMaxLen; d += stepSize) {
          const sx = mx + Math.cos(g.breathAngle) * d;
          const sy = my + Math.sin(g.breathAngle) * d;

          // Destructible/solid buildings stop the beam
          let blocked = false;
          for (const b of this.world.buildings) {
            if (b.destroyed) continue;
            if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
              impactLen = d;
              hitKind = 'BUILDING';
              blocked = true;
              if (b.destructible) {
                b.hp -= 180 * dt;
                if (b.hp <= 0) {
                  b.destroyed = true;
                  this.spawnExplosion(sx, sy, 48, 175, '#38bdf8');
                  this.audio.playExplosion(1.45);
                }
              }
              break;
            }
          }
          if (blocked) break;

          // Aircraft take heavy blue-fire beam damage
          for (const ac of this.world.aircraft) {
            if (ac.destroyed) continue;
            const acR = ac.kind === 'PASSENGER_JET' ? 76 : ac.kind === 'PRIVATE_JET_1' || ac.kind === 'PRIVATE_JET_2' ? 46 : 40;
            if (Math.hypot(sx - ac.x, sy - ac.y) < acR) {
              ac.hp -= 160 * dt;
              ac.burning = 1;
              if (ac.hp <= 0) {
                ac.destroyed = true;
                this.aircraftDestroyed++;
                this.spawnExplosion(ac.x, ac.y, 26, 130, '#38bdf8');
                this.audio.playExplosion(1.35);
              }
              hitKind = 'AIRCRAFT';
            }
          }

          // Props caught directly in the beam erupt & break
          for (const pr of this.world.props) {
            if (!pr.destroyed && Math.hypot(sx - pr.x, sy - pr.y) < pr.radius + g.breathHalfWidth) {
              this.destroyProp(pr);
            }
          }
        }

        g.breathLength = impactLen;
        g.breathImpactX = mx + Math.cos(g.breathAngle) * impactLen;
        g.breathImpactY = my + Math.sin(g.breathAngle) * impactLen;
        g.breathImpactZ = hitKind === 'BUILDING' ? 52 : hitKind === 'AIRCRAFT' ? 24 : 8;

        // Blue impact explosion particles, debris, shockwave & smoke at actual impact site
        if (g.breathFireProgress > 0.35 && Math.random() < 0.85) {
          this.particles.push({
            x: g.breathImpactX + (Math.random() - 0.5) * 44,
            y: g.breathImpactY + (Math.random() - 0.5) * 44,
            z: g.breathImpactZ + Math.random() * 18,
            vx: (Math.random() - 0.5) * 165,
            vy: (Math.random() - 0.5) * 165,
            vz: 75 + Math.random() * 120,
            size: 10 + Math.random() * 18,
            color: Math.random() < 0.45 ? '#e0f2fe' : Math.random() < 0.78 ? '#38bdf8' : '#334155',
            alpha: 0.88,
            life: 0,
            maxLife: 0.42 + Math.random() * 0.25,
            kind: Math.random() < 0.28 ? 'SMOKE' : 'FIRE',
          });
        }
        if (Math.random() < dt * 3.8 && g.breathFireProgress > 0.45) {
          this.shockwaves.push({
            x: g.breathImpactX,
            y: g.breathImpactY,
            radius: 16,
            maxRadius: 155,
            alpha: 0.78,
            color: '#38bdf8',
            lineWidth: 4,
          });
        }

        // Exact beam collision with R32 car — ONLY direct contact deals 20 HP/sec!
        // Near misses explode cleanly beside the car with ZERO false damage!
        const beamDist = pointToSegmentDist(
          this.car.x,
          this.car.y,
          mx,
          my,
          g.breathImpactX,
          g.breathImpactY
        );
        const directHitThreshold = g.breathHalfWidth + 14; // real car chassis width + beam core
        if (beamDist <= directHitThreshold && g.breathFireProgress > 0.22) {
          g.breathHittingCar = true;
          this.car.breathContactTimer += dt;
          this.damageCar(ATOMIC_BREATH_DPS * dt);
          this.screenShake = Math.max(this.screenShake, 8);
          if (Math.random() < 0.8) {
            this.particles.push({
              x: this.car.x + (Math.random() - 0.5) * 26,
              y: this.car.y + (Math.random() - 0.5) * 26,
              z: this.car.z + 16,
              vx: (Math.random() - 0.5) * 120,
              vy: (Math.random() - 0.5) * 120,
              vz: 55 + Math.random() * 65,
              size: 5,
              color: '#7dd3fc',
              alpha: 0.95,
              life: 0,
              maxLife: 0.28,
              kind: 'SPARK',
            });
          }
        } else {
          g.breathHittingCar = false;
          this.car.breathContactTimer = 0;
        }

        if (g.actionTimer <= 0) {
          g.breathActive = false;
          g.breathHittingCar = false;
          g.breathLocked = false;
          g.action = 'RECOVER_BREATH';
          g.actionTimer = 0.55; // shorter furious recovery window!
          g.breathRecoverProgress = 0;
          this.car.breathContactTimer = 0;
        }
        break;
      }

      case 'RECOVER_BREATH': {
        g.actionTimer -= dt;
        const rp = clamp(1 - g.actionTimer / 0.55, 0, 1);
        g.breathRecoverProgress = rp;
        g.dorsalGlow = Math.max(idleGlow, 1.0 - rp * 0.85);
        g.mouthOpen = Math.max(0, 0.7 * (1 - rp));
        g.breathLeanForward = Math.max(0, 1 - rp * 1.1);

        // Residual blue steam venting from jaws after firing
        if (Math.random() < 0.45) {
          const mx = g.x + Math.cos(g.angle) * 56;
          const my = g.y + Math.sin(g.angle) * 56;
          this.particles.push({
            x: mx + (Math.random() - 0.5) * 16,
            y: my + (Math.random() - 0.5) * 16,
            z: 132,
            vx: Math.cos(g.angle) * 45 + (Math.random() - 0.5) * 28,
            vy: Math.sin(g.angle) * 45 + (Math.random() - 0.5) * 28,
            vz: 38 + Math.random() * 24,
            size: 12 + Math.random() * 10,
            color: '#93c5fd',
            alpha: 0.42 * (1 - rp),
            life: 0,
            maxLife: 0.45,
            kind: 'STEAM',
          });
        }

        if (g.actionTimer <= 0) {
          g.breathLeanForward = 0;
          g.action = 'CHASE';
        }
        break;
      }

      case 'TAIL_SWEEP': {
        g.actionTimer -= dt;
        g.tailSwing = Math.sin((0.92 - g.actionTimer) * Math.PI * 2.6);
        if (g.actionTimer < 0.62 && g.actionTimer > 0.25) {
          const tailDist = Math.hypot(this.car.x - g.x, this.car.y - g.y);
          if (tailDist < 285 && this.car.z < 65 && this.car.hitFlash <= 0.1) {
            const nx = (this.car.x - g.x) / Math.max(1, tailDist);
            const ny = (this.car.y - g.y) / Math.max(1, tailDist);
            this.car.vx += nx * 480;
            this.car.vy += ny * 480;
            this.damageCar(28);
            this.screenShake = Math.max(this.screenShake, 18);
            this.audio.playExplosion(0.85);
          }
          this.damageNearbyAirportObjects(dt * 2.5);
        }
        if (g.actionTimer <= 0) {
          g.tailSwing = 0;
          g.action = 'CHASE';
        }
        break;
      }

      case 'STOMP': {
        g.actionTimer -= dt;
        if (g.actionTimer <= 0.38 && !g.stompActive) {
          g.stompActive = true;
          g.stompRadius = 40;
          this.audio.playExplosion(1.3);
          this.screenShake = Math.max(this.screenShake, 20);
          this.shockwaves.push({
            x: g.x,
            y: g.y,
            radius: 40,
            maxRadius: 350,
            alpha: 0.95,
            color: '#f59e0b',
            lineWidth: 7,
          });
          this.damageNearbyAirportObjects(0.8);
        }
        if (g.actionTimer <= 0) {
          g.action = 'CHASE';
        }
        break;
      }

      default:
        g.action = 'ROAM';
    }

    g.x = clamp(g.x, PLAYABLE_BOUNDS.westMinX + 260, PLAYABLE_BOUNDS.eastMaxX - 260);
    const gRange = getPlayableYRangeAtX(g.x);
    g.y = clamp(g.y, gRange.minY + 260, gRange.maxY - 260);
  }

  private advanceGodzillaWalk(dt: number, speedMult: number): void {
    const g = this.godzilla;
    const prev = Math.floor(g.walkCycle / Math.PI);
    g.walkCycle += dt * 2.2 * speedMult;
    g.tailSwing = Math.sin(g.walkCycle * 0.5) * 0.45;
    const next = Math.floor(g.walkCycle / Math.PI);
    if (next !== prev) {
      g.stepSoundIndex++;
      const d = Math.hypot(g.x - this.car.x, g.y - this.car.y);
      if (d < 1700) {
        this.audio.playFootstep();
        this.screenShake = Math.max(this.screenShake, clamp(1 - d / 1700, 0.15, 1) * 7.0);
      }
    }
  }

  private damageNearbyAirportObjects(dt: number): void {
    const g = this.godzilla;
    for (const p of this.world.props) {
      if (!p.destroyed && Math.hypot(g.x - p.x, g.y - p.y) < g.radius + p.radius + 14) {
        this.destroyProp(p);
      }
    }
    for (const ac of this.world.aircraft) {
      if (!ac.destroyed && Math.hypot(g.x - ac.x, g.y - ac.y) < g.radius + 88) {
        ac.hp -= 120 * dt;
        ac.burning = 1;
        if (ac.hp <= 0) {
          ac.destroyed = true;
          this.aircraftDestroyed++;
          this.spawnExplosion(ac.x, ac.y, 20, 120, '#f97316');
          this.audio.playExplosion(1.3);
        }
      }
    }
    for (const b of this.world.buildings) {
      if (b.destructible && !b.destroyed) {
        const cx = clamp(g.x, b.x, b.x + b.w);
        const cy = clamp(g.y, b.y, b.y + b.h);
        if (Math.hypot(g.x - cx, g.y - cy) < g.radius + 36) {
          b.hp -= 110 * dt;
          if (b.hp <= 0) {
            b.destroyed = true;
            this.spawnExplosion(b.x + b.w / 2, b.y + b.h / 2, 40, 150, '#fb923c');
            this.audio.playExplosion(1.4);
          }
        }
      }
    }
  }

  private destroyProp(p: AirportWorld['props'][number]): void {
    if (p.destroyed) return;
    p.destroyed = true;
    this.propsDestroyed++;
    if (p.kind === 'FUEL_TRUCK') {
      this.spawnExplosion(p.x, p.y, 12, 85, '#f97316');
      this.audio.playExplosion(0.9);
      // Fuel trucks hurt Godzilla if nearby!
      if (Math.hypot(p.x - this.godzilla.x, p.y - this.godzilla.y) < 160) {
        this.damageGodzilla(10);
      }
    } else {
      for (let i = 0; i < 8; i++) {
        this.particles.push({
          x: p.x,
          y: p.y,
          z: 8,
          vx: (Math.random() - 0.5) * 140,
          vy: (Math.random() - 0.5) * 140,
          vz: 80 + Math.random() * 80,
          size: 4 + Math.random() * 4,
          color: p.kind === 'CONE' ? '#f97316' : '#64748b',
          alpha: 0.9,
          life: 0,
          maxLife: 0.65,
          kind: 'DEBRIS',
          gravity: 300,
        });
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const g = this.godzilla;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life += dt;

      if (p.type === 'MISSILE') {
        // Independent thermal tracking onto unique body regions of Godzilla
        const tx = g.x + (p.targetOffsetX ?? 0);
        const ty = g.y + (p.targetOffsetY ?? 0);
        const tz = p.targetOffsetZ ?? 90;
        // Phase 1 (0..0.38s): fan out into unique high/low/left/right arc; Phase 2: home hard!
        if (p.life > 0.28 + ((p.arcStyle ?? 0) % 4) * 0.06) {
          const dx = tx - p.x;
          const dy = ty - p.y;
          const dz = tz - p.z;
          const d = Math.max(1, Math.hypot(dx, dy, dz));
          const speed = 740;
          const steer = Math.min(1, dt * 8.5);
          p.vx += ((dx / d) * speed - p.vx) * steer;
          p.vy += ((dy / d) * speed - p.vy) * steer;
          p.vz += ((dz / d) * speed - p.vz) * steer;
        }
        p.angle = Math.atan2(p.vy, p.vx);
      } else if (p.type === 'GRENADE') {
        p.vz -= 370 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);

      if (p.type === 'ROCKET' || p.type === 'MISSILE' || p.type === 'GRENADE') {
        p.trail.push({ x: p.x, y: p.y, z: p.z });
        if (p.trail.length > 10) p.trail.shift();
      }

      let hit = false;
      if (g.action !== 'DEFEATED') {
        const hitRadius = p.type === 'MISSILE' || p.type === 'ROCKET' ? g.radius + 26 : g.radius + 14;
        if (Math.hypot(p.x - g.x, p.y - g.y) < hitRadius) {
          hit = true;
          this.damageGodzilla(p.damage);
          if (p.type === 'ROCKET' || p.type === 'GRENADE' || p.type === 'MISSILE') {
            this.spawnExplosion(p.x, p.y, Math.max(16, p.z), p.type === 'MISSILE' ? 68 : 78, '#fb923c');
            this.audio.playExplosion(p.type === 'MISSILE' ? 0.55 : 0.78);
            this.screenShake = Math.max(this.screenShake, 4);
          } else {
            this.particles.push({
              x: p.x,
              y: p.y,
              z: p.z,
              vx: (Math.random() - 0.5) * 90,
              vy: (Math.random() - 0.5) * 90,
              vz: 30 + Math.random() * 40,
              size: 4,
              color: '#fde047',
              alpha: 0.95,
              life: 0,
              maxLife: 0.2,
              kind: 'SPARK',
            });
          }
        }
      }

      if (p.type === 'GRENADE' && p.z <= 1 && !hit) {
        hit = true;
        this.spawnExplosion(p.x, p.y, 10, 82, '#f97316');
        this.audio.playExplosion(0.8);
        if (Math.hypot(p.x - g.x, p.y - g.y) < g.radius + 95) {
          this.damageGodzilla(p.damage);
        }
      }

      if (hit || p.life >= p.maxLife) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateMines(dt: number): void {
    const g = this.godzilla;
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.blinkPhase += dt * 7;
      if (m.z > 0) {
        m.vz -= 340 * dt;
        m.z += m.vz * dt;
        if (m.z <= 0) {
          m.z = 0;
          if (Math.abs(m.vz) > 40) m.vz = -m.vz * 0.35;
          else m.vz = 0;
        }
      }
      if (!m.armed) {
        m.armTimer -= dt;
        if (m.armTimer <= 0) m.armed = true;
      } else if (g.action !== 'DEFEATED') {
        if (Math.hypot(g.x - m.x, g.y - m.y) < g.radius + 18) {
          this.damageGodzilla(WEAPON_CONFIG.MINE.damage);
          this.spawnExplosion(m.x, m.y, 18, 128, '#f59e0b');
          this.audio.playExplosion(1.25);
          this.screenShake = Math.max(this.screenShake, 14);
          this.shockwaves.push({
            x: m.x,
            y: m.y,
            radius: 15,
            maxRadius: 190,
            alpha: 0.9,
            color: '#f97316',
            lineWidth: 5,
          });
          this.mines.splice(i, 1);
        }
      }
    }
  }

  private updateOil(dt: number): void {
    for (let i = this.oilTrail.length - 1; i >= 0; i--) {
      this.oilTrail[i].life += dt;
      if (this.oilTrail[i].life >= this.oilTrail[i].maxLife) {
        this.oilTrail.splice(i, 1);
      }
    }
  }

  private updateSkidMarks(dt: number): void {
    for (let i = this.skidMarks.length - 1; i >= 0; i--) {
      this.skidMarks[i].alpha -= dt * 0.04;
      if (this.skidMarks[i].alpha <= 0) this.skidMarks.splice(i, 1);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.gravity) p.vz -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.alpha = (1 - p.life / p.maxLife) * (p.kind === 'SMOKE' ? 0.65 : 0.95);
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 6);
      s.alpha -= dt * 1.45;
      if (s.alpha <= 0) this.shockwaves.splice(i, 1);
    }
  }

  private updateAircraftBurning(dt: number): void {
    for (const ac of this.world.aircraft) {
      if ((ac.burning > 0 || ac.destroyed) && Math.random() < dt * 8) {
        this.particles.push({
          x: ac.x + (Math.random() - 0.5) * 60,
          y: ac.y + (Math.random() - 0.5) * 35,
          z: 18,
          vx: (Math.random() - 0.5) * 20,
          vy: (Math.random() - 0.5) * 20,
          vz: 55 + Math.random() * 40,
          size: 14 + Math.random() * 14,
          color: Math.random() < 0.4 ? '#f97316' : '#334155',
          alpha: 0.7,
          life: 0,
          maxLife: 0.9,
          kind: 'SMOKE',
        });
      }
    }
  }

  private spawnExplosion(x: number, y: number, z: number, radius: number, color: string): void {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = Math.random() * radius * 2.1;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 40 + Math.random() * 130,
        size: 8 + Math.random() * 18,
        color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? color : '#334155',
        alpha: 0.95,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.45,
        kind: i % 3 === 2 ? 'SMOKE' : 'FIRE',
      });
    }
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: radius * 1.45,
      alpha: 0.85,
      color,
      lineWidth: 4,
    });
  }

  public getHudSnapshot(): HudSnapshot {
    const gzDist = this.getGodzillaDist();
    return {
      carHp: Math.round(this.car.hp),
      carMaxHp: this.car.maxHp,
      damageStage: this.car.damageStage,
      speedKmh: Math.round(this.car.speedKmh),
      rpm: Math.round(this.car.rpm),
      gear: this.car.gear,
      isDrifting: this.car.isDrifting,
      currentDriftScore: this.car.currentDriftScore,
      totalDriftScore: this.car.totalDriftScore,
      driftCombo: this.car.driftCombo,
      inRepairBay: this.car.inRepairBay,
      onElevatedDeck: this.car.onElevatedDeck,
      godzillaHp: Math.round(this.godzilla.hp),
      godzillaMaxHp: this.godzilla.maxHp,
      godzillaPhase: this.godzilla.phase,
      godzillaAction: this.godzilla.action,
      godzillaDistance: Math.round(gzDist * 0.1),
      godzillaInRange: {
        HEAVY_GUN: gzDist <= WEAPON_CONFIG.HEAVY_GUN.range,
        LAUNCHER: gzDist <= WEAPON_CONFIG.LAUNCHER.range,
        MINE: true,
        MISSILE_BARRAGE: gzDist <= WEAPON_CONFIG.MISSILE_BARRAGE.range,
        OIL: true,
        MINIGUN: gzDist <= WEAPON_CONFIG.MINIGUN.range,
      },
      cameraMode: this.cameraMode,
      launcherAmmoType: this.launcherAmmoType,
      weapons: {
        HEAVY_GUN: { ...this.weapons.HEAVY_GUN },
        LAUNCHER: { ...this.weapons.LAUNCHER },
        MINE: { ...this.weapons.MINE },
        MISSILE_BARRAGE: { ...this.weapons.MISSILE_BARRAGE },
        OIL: { ...this.weapons.OIL },
        MINIGUN: { ...this.weapons.MINIGUN },
      },
      rangeWarningText: this.rangeWarningText,
      missionBannerTimer: this.missionBannerTimer,
      runTimeSec: this.runTimeSec,
      damageDealt: Math.round(this.damageDealt),
      propsDestroyed: this.propsDestroyed,
      aircraftDestroyed: this.aircraftDestroyed,
      playerX: this.car.x,
      playerY: this.car.y,
      playerAngle: this.car.angle,
      godzillaX: this.godzilla.x,
      godzillaY: this.godzilla.y,
      godzillaDetected: this.godzilla.playerDetected,
      oilActive: this.weapons.OIL.status === 'ACTIVE',
      steeringVisual: this.car.steerAngle,
    };
  }
}
