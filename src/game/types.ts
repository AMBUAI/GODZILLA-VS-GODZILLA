export type AppScreen = 'DASHBOARD' | 'CINEMATIC' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';

export type CameraMode = 'THIRD_PERSON' | 'FIRST_PERSON' | 'TOP_DOWN';

export type TransmissionMode = 'AUTO' | 'MANUAL';

export type GodzillaPhase = 'NORMAL' | 'ANGRY' | 'RAMPAGE' | 'DEFEATED';

export type WeaponId = 'HEAVY_GUN' | 'LAUNCHER' | 'MINE' | 'MISSILE_BARRAGE' | 'OIL' | 'MINIGUN';

export type LauncherAmmoType = 'ROCKET' | 'GRENADE';

export interface GameSettings {
  transmission: TransmissionMode;
  steeringSensitivity: number; // 0.4 - 2.0
  hudSize: number; // 0.75 - 1.25
  hudOpacity: number; // 0.35 - 1.0
  sfxVolume: number; // 0 - 1.0
  musicVolume: number; // 0 - 1.0
}

export const DEFAULT_SETTINGS: GameSettings = {
  transmission: 'AUTO',
  steeringSensitivity: 1.0,
  hudSize: 1.0,
  hudOpacity: 0.85,
  sfxVolume: 0.8,
  musicVolume: 0.45,
};

export interface InputState {
  steering: number; // -1 (left) to +1 (right)
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  shiftUpQueued: boolean;
  shiftDownQueued: boolean;
  fireHeavyGun: boolean;
  fireLauncher: boolean;
  fireMine: boolean;
  fireMissileBarrage: boolean;
  fireOil: boolean;
  fireMinigun: boolean;
}

export interface WeaponState {
  id: WeaponId;
  ammo: number;
  maxAmmo: number;
  secondaryAmmo?: number; // grenades for LAUNCHER
  secondaryMaxAmmo?: number;
  cooldown: number; // seconds remaining
  maxCooldown: number;
  status: 'READY' | 'RELOADING' | 'REFILLING' | 'ACTIVE';
  deployAnim: number; // 0..1
  recoil: number; // 0..1
  activeTimer: number; // for oil continuous spilling
  barrelAngle: number; // for minigun rotary spin
  barrelSpeed: number;
  fireTimer: number;
  outOfRangeFlash: number;
}

export const WEAPON_CONFIG = {
  HEAVY_GUN: {
    name: 'Heavy Gun',
    maxAmmo: 50,
    cooldown: 6.0, // 5-7s
    range: 760,
    fireRate: 0.095,
    damage: 2.5,
    statusLabel: 'RELOADING' as const,
  },
  LAUNCHER: {
    name: 'Launcher',
    maxRockets: 6,
    maxGrenades: 6,
    cooldown: 13.0,
    range: 860,
    rocketDamage: 6,
    grenadeDamage: 5,
    statusLabel: 'RELOADING' as const,
  },
  MINE: {
    name: 'Landmine',
    maxAmmo: 5,
    cooldown: 9.5, // 9-10s
    range: Infinity,
    damage: 4,
    statusLabel: 'RELOADING' as const,
  },
  MISSILE_BARRAGE: {
    name: '10-Missile Salvo',
    maxAmmo: 10,
    cooldown: 13.0,
    range: 1080,
    damagePerMissile: 5,
    statusLabel: 'RELOADING' as const,
  },
  OIL: {
    name: 'Oil Spill',
    spillDuration: 3.0,
    cooldown: 6.0, // 5-7s
    range: Infinity,
    statusLabel: 'REFILLING' as const,
  },
  MINIGUN: {
    name: 'Twin Miniguns',
    maxAmmo: 250,
    cooldown: 6.0, // 5-7s
    range: 700,
    fireRate: 0.036,
    damage: 0.6,
    statusLabel: 'RELOADING' as const,
  },
};

export interface PlayerCar {
  x: number;
  y: number;
  z: number; // height above ground (ramps / roof / jump)
  vz: number;
  vx: number;
  vy: number;
  angle: number; // heading radians (0 = +x, -PI/2 = north)
  angularVel: number;
  speedKmh: number;
  signedSpeed: number; // world units/sec forward component
  steerAngle: number; // visual wheel angle -1..1
  gear: number; // -1 = R, 1..5
  rpm: number; // 900..8400
  shiftTimer: number;
  hp: number;
  maxHp: number;
  damageStage: 0 | 1 | 2 | 3 | 4; // 0=normal, 1=scratched, 2=smoking, 3=severe, 4=destroyed
  isDrifting: boolean;
  driftAngle: number;
  driftDuration: number;
  driftDistance: number;
  currentDriftScore: number;
  totalDriftScore: number;
  driftCombo: number;
  driftComboTimer: number;
  onElevatedDeck: boolean;
  inRepairBay: boolean;
  hitFlash: number;
  breathContactTimer: number;
  bodyRoll: number;
  bodyPitch: number;
  loopPitch?: number;
  inLoop?: boolean;
  backfireTimer: number;
  exhaustHeat: number;
  wiperAngle: number;
  wiperPhase: number;
}

export type GodzillaAction =
  | 'ROAM'
  | 'CHASE'
  | 'INVESTIGATE'
  | 'ATTACK_BUILDING'
  | 'ROAR'
  | 'CHARGE_BREATH'
  | 'LOCK_BREATH'
  | 'FIRE_BREATH'
  | 'RECOVER_BREATH'
  | 'TAIL_SWEEP'
  | 'STOMP'
  | 'SLIPPING'
  | 'DEFEATED';

export interface GodzillaState {
  x: number;
  y: number;
  angle: number;
  targetAngle: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: GodzillaPhase;
  action: GodzillaAction;
  actionTimer: number;
  attackCooldown: number;
  walkCycle: number;
  tailSwing: number; // -1..1
  mouthOpen: number; // 0..1
  dorsalGlow: number; // 0..1 (progressive charge)
  breathActive: boolean;
  breathAngle: number;
  breathLength: number;
  breathMaxLength: number;
  breathTargetX: number;
  breathTargetY: number;
  breathImpactX: number;
  breathImpactY: number;
  breathImpactZ: number;
  breathLocked: boolean;
  breathChargeProgress: number; // 0..1 during CHARGE_BREATH / LOCK_BREATH
  breathFireProgress: number; // 0..1 during FIRE_BREATH (grows outward from mouth)
  breathRecoverProgress: number; // 0..1 during RECOVER_BREATH
  breathHittingCar: boolean;
  breathHalfWidth: number;
  breathLeanForward: number; // 0..1 crouched firing stance matching reference sheet
  lastKnownPlayerX: number;
  lastKnownPlayerY: number;
  playerDetected: boolean;
  roamTargetX: number;
  roamTargetY: number;
  stompRadius: number;
  stompActive: boolean;
  slipProgress: number; // 0..1 falling/recovering on oil
  oilImmuneTimer: number;
  hitFlash: number;
  stepSoundIndex: number;
  targetPropId: string | null;
  roarFlash: number;
  radius: number;
  height: number;
}

export interface Projectile {
  id: number;
  type: 'BULLET' | 'MINIGUN' | 'ROCKET' | 'GRENADE' | 'MISSILE';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  life: number;
  maxLife: number;
  damage: number;
  arcStyle?: number; // for 10-missile varied trajectories
  targetOffsetX?: number;
  targetOffsetY?: number;
  targetOffsetZ?: number;
  trail: Array<{ x: number; y: number; z: number }>;
}

export interface Landmine {
  id: number;
  x: number;
  y: number;
  z: number;
  vz: number;
  armed: boolean;
  armTimer: number;
  blinkPhase: number;
}

export interface OilNode {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  angle: number;
}

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
  wet: boolean;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'SMOKE' | 'SPARK' | 'FIRE' | 'SPRAY' | 'SHELL' | 'DEBRIS' | 'RING' | 'STEAM';
  gravity?: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  lineWidth: number;
}

export interface WeatherState {
  rainIntensity: number; // 0.55..1.0
  targetRain: number;
  lightningFlash: number; // 0..1
  lightningBolt: { x: number; segments: Array<{ x: number; y: number }> } | null;
  lightningTimer: number;
  thunderDelay: number;
  fogDensity: number;
  time: number;
  // Enhanced midnight thunderstorm telemetry
  lightningDistance?: number; // 0 = overhead, 1 = distant horizon
  lightningIntensity?: number; // 0.35..1.0 strike strength
  lightningDirAngle?: number; // radians around player
  windStrength?: number; // 0.25..1.0 gust strength
  windTarget?: number;
  windAngle?: number; // prevailing wind direction (radians)
  pendingThunderDist?: number;
  pendingThunderStrength?: number;
  strikeSubFlashes?: number;
  strikeSubTimer?: number;
}

export interface AirportZone {
  id: string;
  kind: 'RUNWAY' | 'TAXIWAY' | 'APRON' | 'DRIFT_PAD' | 'ROAD' | 'PARKING' | 'REPAIR_BAY';
  x: number;
  y: number;
  w: number;
  h: number;
  orientation?: 'H' | 'V';
  label?: string;
}

export interface AirportBuilding {
  id: string;
  kind: 'TERMINAL' | 'HANGAR' | 'TOWER' | 'PARKING_DECK' | 'HIGH_ROOF' | 'SHED' | 'OVERPASS';
  x: number;
  y: number;
  w: number;
  h: number;
  height: number; // visual & collision height
  hp: number;
  maxHp: number;
  destructible: boolean;
  destroyed: boolean;
  drivableTop?: boolean;
  label?: string;
}

export interface AirportRamp {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  direction: 'N' | 'S' | 'E' | 'W'; // direction going UP
  startZ: number;
  endZ: number;
  isJump?: boolean;
}

export interface AirportAircraft {
  id: string;
  kind: 'PASSENGER_JET' | 'PRIVATE_JET_1' | 'PRIVATE_JET_2' | 'CARGO_PLANE' | 'CESSNA' | 'HELICOPTER';
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  burning: number;
}

export interface AirportProp {
  id: string;
  kind:
    | 'FUEL_TRUCK'
    | 'BAGGAGE_CART'
    | 'CRATE'
    | 'LIGHT_POLE'
    | 'CONE'
    | 'TOWER_VAN'
    | 'POLICE_VAN'
    | 'FIRE_VAN'
    | 'MAIL_VAN'
    | 'TRANSPORT_VAN'
    | 'BUS'
    | 'CONTAINER'
    | 'BARRIER'
    | 'SIGN'
    | 'STAIRS'
    | 'RADAR'
    | 'ANTENNA'
    | 'HUT'
    | 'JETWASH'
    | 'DEFLECTOR'
    | 'GATE'
    | 'OIL_DRUM'
    | 'LUGGAGE'
    | 'TROLLEY'
    | 'ADBOARD'
    | 'PALM_TREE'
    | 'SHRUB'
    | 'KIOSK'
    | 'PLANT';
  x: number;
  y: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export interface RunwayLight {
  x: number;
  y: number;
  color: 'BLUE' | 'AMBER' | 'WHITE' | 'RED';
}

export interface HudSnapshot {
  carHp: number;
  carMaxHp: number;
  damageStage: 0 | 1 | 2 | 3 | 4;
  speedKmh: number;
  rpm: number;
  gear: number;
  isDrifting: boolean;
  currentDriftScore: number;
  totalDriftScore: number;
  driftCombo: number;
  inRepairBay: boolean;
  onElevatedDeck: boolean;
  godzillaHp: number;
  godzillaMaxHp: number;
  godzillaPhase: GodzillaPhase;
  godzillaAction: GodzillaAction;
  godzillaDistance: number;
  godzillaInRange: Record<WeaponId, boolean>;
  cameraMode: CameraMode;
  launcherAmmoType: LauncherAmmoType;
  weapons: Record<WeaponId, {
    ammo: number;
    maxAmmo: number;
    secondaryAmmo?: number;
    secondaryMaxAmmo?: number;
    cooldown: number;
    maxCooldown: number;
    status: 'READY' | 'RELOADING' | 'REFILLING' | 'ACTIVE';
    activeTimer: number;
    outOfRangeFlash: number;
  }>;
  rangeWarningText: string;
  missionBannerTimer: number;
  runTimeSec: number;
  damageDealt: number;
  propsDestroyed: number;
  aircraftDestroyed: number;
  playerX: number;
  playerY: number;
  playerAngle: number;
  godzillaX: number;
  godzillaY: number;
  godzillaDetected: boolean;
  oilActive: boolean;
  steeringVisual: number;
}
