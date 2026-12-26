import type {
  AirportAircraft,
  AirportBuilding,
  AirportProp,
  AirportRamp,
  AirportZone,
  RunwayLight,
} from './types';

// TRUE 1:1 HUMAN-SCALE 2.20km x 1.20km Dual-Airport World (relative to 4.60m R32 GT-R!):
//  - West Half:  Real International Airport GLB (1179m x 966m, ATC tower ~55m, terminals ~25m)
//  - East Half:  Real Beaver County Airport GLB (794m x 952m, twin ~700m runways, tower ~23m)
//  - Center Spine: Wide paved connector boulevard + open south & north ramp plazas ready for
//    the upcoming 5-6 custom 3D ramps!
export const WORLD_WIDTH = 22000;
export const WORLD_HEIGHT = 12000;

export const INTL_AIRPORT_CENTER = { x: 6150, y: 6000 }; // (615m, 600m) -> X: 25..1204m, Z: 117..1083m
export const BEAVER_AIRPORT_CENTER = { x: 17370, y: 6000 }; // (1737m, 600m) -> X: 1340..2134m, Z: 124..1076m
export const INTL_SLOT_SIZE = { maxX: 1180, maxZ: 970 }; // meters (scale ≈ 0.28)
export const BEAVER_SLOT_SIZE = { maxX: 794, maxZ: 952 }; // meters (scaleXZ ≈ 18.0, scaleY ≈ 14.0)
export const AIRPORT_SLOT_SIZE = INTL_SLOT_SIZE;

// Single-source-of-truth contoured playable bounds (in engine units = meters * 10)
// hugging the inner foot of the continuous mountain border & highway tunnel barriers:
//   - West International + Central Plazas (x < 13750): X 620..13750, Y 1320..11140
//   - East Beaver County Airport (x >= 13750):        X 13750..20200, Y 1760..10340
// This seals Beaver County's north canyon mouth (Z≈155m) and south cliff drop-off (Z≈1048m)
// while keeping BOTH full airports and BOTH ramp plazas 100% open and drivable.
export const PLAYABLE_BOUNDS = {
  westMinX: 640,
  splitX: 13750,
  eastMaxX: 20220,
  westMinY: 1320,
  westMaxY: 11140,
  eastMinY: 1760,
  eastMaxY: 10340,
} as const;

export function getPlayableYRangeAtX(x: number): { minY: number; maxY: number } {
  const b = PLAYABLE_BOUNDS;
  // Smooth diagonal cliff shoulder between x=13250..13750 so walls meet organically
  const t = Math.max(0, Math.min(1, (x - (b.splitX - 500)) / 500));
  return {
    minY: b.westMinY + (b.eastMinY - b.westMinY) * t,
    maxY: b.westMaxY + (b.eastMaxY - b.westMaxY) * t,
  };
}

/**
 * True when (x, y) in engine units lies on the solid paved connector boulevard,
 * south/north stunt plazas, south perimeter road, or repair bay embankment.
 * Outside these pads, ground height strictly comes from real GLB airport meshes;
 * missing ground hits outside these pads mean open ocean/river water!
 */
export function isInsidePavedConnectorOrPlaza(x: number, y: number): boolean {
  // Shared connector boulevard & embankment apron between Intl (1204m) and Beaver (1340m)
  if (x >= 12040 && x <= 13400 && y >= 1240 && y <= 11200) return true;
  // South & North stunt plazas (solid concrete embankment)
  if (x >= 9620 && x <= 12520 && y >= 9000 && y <= 11140) return true;
  if (x >= 9620 && x <= 12520 && y >= 1240 && y <= 2980) return true;
  // Repair bay pad
  if (x >= 12100 && x <= 12520 && y >= 8340 && y <= 8600) return true;
  // South perimeter road embankment linking International Airport gate to connector
  if (x >= 640 && x <= 13040 && y >= 10920 && y <= 11140) return true;
  return false;
}

export interface AirportWorld {
  zones: AirportZone[];
  buildings: AirportBuilding[];
  ramps: AirportRamp[];
  aircraft: AirportAircraft[];
  props: AirportProp[];
  lights: RunwayLight[];
  repairBay: { x: number; y: number; w: number; h: number };
}

export function createAirportWorld(): AirportWorld {
  // ONLY connector boulevard & open plazas between the two real 3D airports —
  // never paint flat planes over either real airport's runways, grass, water, or roads!
  const zones: AirportZone[] = [
    // Shared Central Connector Highway joining BOTH real 1:1 airports (44m wide!)
    { id: 'conn-blvd', kind: 'TAXIWAY', x: 12500, y: 1200, w: 440, h: 10020, orientation: 'V', label: 'INTL - BEAVER' },
    // South Open Stunt & Ramp Plaza (wide clean concrete for upcoming 5-6 custom ramps!)
    { id: 'plaza-south', kind: 'APRON', x: 9600, y: 9000, w: 2900, h: 2140, label: 'RAMP PLAZA S' },
    // North Open Apron Plaza
    { id: 'plaza-north', kind: 'APRON', x: 9600, y: 1240, w: 2900, h: 1720, label: 'RAMP PLAZA N' },
    // South Perimeter Service Road linking both airport gates
    { id: 'road-south', kind: 'ROAD', x: 640, y: 10940, w: 12400, h: 180, orientation: 'H' },
    // Drive-In Repair Bay tucked cleanly beside the connector boulevard
    { id: 'repair-bay', kind: 'REPAIR_BAY', x: 12120, y: 8360, w: 340, h: 220, label: 'REPAIR' },
  ];

  const repairBay = { x: 12120, y: 8360, w: 340, h: 220 };

  // NO fake procedural buildings! Collisions & drivable heights come directly from
  // the real 3D triangle meshes of BOTH airports via AirportTerrainCollider.
  const buildings: AirportBuilding[] = [];

  // All stunt ramps & loops are real compressed 3D GLB models built in world3d.ts
  // (no legacy wedge ramps overlapping the plazas or stunt loops!).
  const ramps: AirportRamp[] = [];

  // 1:1 Human-Scale Extracted GLB Aircraft Fleet parked neatly on the open plazas
  const aircraft: AirportAircraft[] = [
    // Real Boeing 747s (from beaver_assets.glb, scaled to ~52m wingspan!)
    { id: 'jet-passenger-1', kind: 'PASSENGER_JET', x: 10840, y: 9640, angle: -0.05, w: 520, h: 420, hp: 280, maxHp: 280, destroyed: false, burning: 0 },
    { id: 'jet-passenger-2', kind: 'PASSENGER_JET', x: 10880, y: 1780, angle: 0.08, w: 520, h: 420, hp: 280, maxHp: 280, destroyed: false, burning: 0 },

    // Real Learjets (from beaver_assets.glb, ~16.5m)
    { id: 'jet-private-1', kind: 'PRIVATE_JET_1', x: 12060, y: 9380, angle: -0.35, w: 165, h: 130, hp: 130, maxHp: 130, destroyed: false, burning: 0 },
    { id: 'jet-private-2', kind: 'PRIVATE_JET_2', x: 12060, y: 9920, angle: 0.28, w: 165, h: 130, hp: 130, maxHp: 130, destroyed: false, burning: 0 },

    // Real Helicopters (from beaver_assets.glb, ~14m)
    { id: 'heli-1', kind: 'HELICOPTER', x: 12220, y: 7420, angle: -0.5, w: 140, h: 140, hp: 110, maxHp: 110, destroyed: false, burning: 0 },
    { id: 'heli-2', kind: 'HELICOPTER', x: 13220, y: 7420, angle: 2.6, w: 140, h: 140, hp: 110, maxHp: 110, destroyed: false, burning: 0 },

    // Real Cessna Fleet (from compressed cesna_airplane.glb, 11.8m)
    { id: 'cessna-1', kind: 'CESSNA', x: 9920, y: 9520, angle: 0.16, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-2', kind: 'CESSNA', x: 10260, y: 9520, angle: 0.1, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-3', kind: 'CESSNA', x: 10120, y: 1840, angle: -0.14, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
  ];

  // Ground support props lining the connector boulevard at true human scale
  const props: AirportProp[] = [
    { id: 'st-1', kind: 'STAIRS', x: 10840, y: 9360, angle: Math.PI / 2, radius: 22, hp: 40, maxHp: 40, destroyed: false },
    { id: 'st-2', kind: 'STAIRS', x: 10880, y: 2060, angle: -Math.PI / 2, radius: 22, hp: 40, maxHp: 40, destroyed: false },

    { id: 'rad-1', kind: 'RADAR', x: 12320, y: 2600, angle: 0, radius: 28, hp: 90, maxHp: 90, destroyed: false },
    { id: 'rad-2', kind: 'RADAR', x: 13120, y: 2600, angle: 0.6, radius: 28, hp: 90, maxHp: 90, destroyed: false },
    { id: 'ant-1', kind: 'ANTENNA', x: 12320, y: 10480, angle: 0, radius: 20, hp: 70, maxHp: 70, destroyed: false },
    { id: 'ant-2', kind: 'ANTENNA', x: 13120, y: 10480, angle: 0.4, radius: 20, hp: 70, maxHp: 70, destroyed: false },

    { id: 'hut-1', kind: 'HUT', x: 12340, y: 7860, angle: 0, radius: 36, hp: 120, maxHp: 120, destroyed: false },
    { id: 'hut-2', kind: 'HUT', x: 13100, y: 7860, angle: Math.PI, radius: 36, hp: 120, maxHp: 120, destroyed: false },
    { id: 'gate-1', kind: 'GATE', x: 12360, y: 8080, angle: Math.PI / 2, radius: 26, hp: 40, maxHp: 40, destroyed: false },
    { id: 'gate-2', kind: 'GATE', x: 13080, y: 8080, angle: -Math.PI / 2, radius: 26, hp: 40, maxHp: 40, destroyed: false },

    { id: 'ft-1', kind: 'FUEL_TRUCK', x: 12260, y: 6580, angle: 0.15, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'ft-2', kind: 'FUEL_TRUCK', x: 13180, y: 6220, angle: -0.2, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'ft-3', kind: 'FUEL_TRUCK', x: 12260, y: 5080, angle: 0.1, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'bus-1', kind: 'BUS', x: 12220, y: 8920, angle: Math.PI / 2, radius: 34, hp: 50, maxHp: 50, destroyed: false },
    { id: 'tv-1', kind: 'TOWER_VAN', x: 13180, y: 7020, angle: 0.2, radius: 24, hp: 30, maxHp: 30, destroyed: false },

    { id: 'ad-1', kind: 'ADBOARD', x: 12340, y: 6960, angle: Math.PI / 2, radius: 22, hp: 35, maxHp: 35, destroyed: false },
    { id: 'ad-2', kind: 'ADBOARD', x: 13100, y: 6960, angle: -Math.PI / 2, radius: 22, hp: 35, maxHp: 35, destroyed: false },
    { id: 'def-1', kind: 'DEFLECTOR', x: 12340, y: 9760, angle: 0, radius: 22, hp: 100, maxHp: 100, destroyed: false },
    { id: 'def-2', kind: 'DEFLECTOR', x: 13100, y: 9760, angle: 0, radius: 22, hp: 100, maxHp: 100, destroyed: false },
    { id: 'od-1', kind: 'OIL_DRUM', x: 12260, y: 6780, angle: 0, radius: 14, hp: 20, maxHp: 20, destroyed: false },
    { id: 'od-2', kind: 'OIL_DRUM', x: 12260, y: 6840, angle: 0.8, radius: 14, hp: 20, maxHp: 20, destroyed: false },
    { id: 'od-3', kind: 'OIL_DRUM', x: 13180, y: 6780, angle: 0.3, radius: 14, hp: 20, maxHp: 20, destroyed: false },
    { id: 'cr-1', kind: 'CRATE', x: 12260, y: 9180, angle: 0.1, radius: 16, hp: 25, maxHp: 25, destroyed: false },
    { id: 'lg-1', kind: 'LUGGAGE', x: 10740, y: 9260, angle: 0.2, radius: 14, hp: 15, maxHp: 15, destroyed: false },
    { id: 'tr-1', kind: 'TROLLEY', x: 10660, y: 9260, angle: 0.1, radius: 14, hp: 18, maxHp: 18, destroyed: false },
    { id: 'bar-1', kind: 'BARRIER', x: 12320, y: 5820, angle: Math.PI / 2, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'bar-2', kind: 'BARRIER', x: 13120, y: 5820, angle: Math.PI / 2, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'lp-1', kind: 'LIGHT_POLE', x: 12340, y: 4480, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-2', kind: 'LIGHT_POLE', x: 13100, y: 4480, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-3', kind: 'LIGHT_POLE', x: 12340, y: 7620, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-4', kind: 'LIGHT_POLE', x: 13100, y: 7620, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
  ];

  // Extracted Palm Trees lining the connector boulevard & south perimeter road
  const palmSpots: Array<[number, number]> = [
    [12300, 1880], [12300, 2420], [12300, 3220],
    [13140, 1880], [13140, 2420], [13140, 3220],
    [10200, 10840], [11400, 10840], [13380, 9920], [13380, 8820],
  ];
  palmSpots.forEach(([px, py], i) => {
    props.push({
      id: `palm-${i + 1}`,
      kind: 'PALM_TREE',
      x: px,
      y: py,
      angle: i * 1.15,
      radius: 14,
      hp: 60,
      maxHp: 60,
      destroyed: false,
    });
  });

  // Remaining real Beaver County GLB props (kiosks, shrubs & potted plants) framing plazas
  props.push(
    { id: 'kiosk-1', kind: 'KIOSK', x: 12330, y: 8680, angle: Math.PI / 2, radius: 22, hp: 50, maxHp: 50, destroyed: false },
    { id: 'kiosk-2', kind: 'KIOSK', x: 13110, y: 8680, angle: -Math.PI / 2, radius: 22, hp: 50, maxHp: 50, destroyed: false },
    { id: 'plant-1', kind: 'PLANT', x: 12380, y: 7820, angle: 0.4, radius: 10, hp: 20, maxHp: 20, destroyed: false },
    { id: 'plant-2', kind: 'PLANT', x: 13060, y: 7820, angle: 1.9, radius: 10, hp: 20, maxHp: 20, destroyed: false },
    { id: 'shrub-1', kind: 'SHRUB', x: 12310, y: 3620, angle: 0.6, radius: 14, hp: 25, maxHp: 25, destroyed: false },
    { id: 'shrub-2', kind: 'SHRUB', x: 13130, y: 3620, angle: 2.1, radius: 14, hp: 25, maxHp: 25, destroyed: false }
  );

  // Clean blue/red/white lights framing the 44m connector highway
  const lights: RunwayLight[] = [];
  for (let y = 1360; y <= 11060; y += 340) {
    lights.push({ x: 12520, y, color: y < 1700 || y > 10600 ? 'RED' : 'BLUE' });
    lights.push({ x: 12920, y, color: y < 1700 || y > 10600 ? 'RED' : 'BLUE' });
    if (y % 680 === 0) {
      lights.push({ x: 12720, y, color: 'WHITE' });
    }
  }

  return { zones, buildings, ramps, aircraft, props, lights, repairBay };
}

export function getRampHeightAt(r: AirportRamp, x: number, y: number): number {
  let t = 0;
  if (r.direction === 'N') t = 1 - (y - r.y) / r.h;
  else if (r.direction === 'S') t = (y - r.y) / r.h;
  else if (r.direction === 'E') t = (x - r.x) / r.w;
  else if (r.direction === 'W') t = 1 - (x - r.x) / r.w;
  t = Math.max(0, Math.min(1, t));
  return r.startZ + (r.endZ - r.startZ) * t;
}

export interface LocalBox {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
}

export function getAircraftLocalBoxes(ac: AirportAircraft): LocalBox[] {
  if (ac.kind === 'CESSNA') {
    return [
      { cx: -2, cy: 0, hw: 44, hh: 9 },
      { cx: 4, cy: 0, hw: 11, hh: 58 },
    ];
  }
  if (ac.kind === 'HELICOPTER') {
    return [{ cx: 0, cy: 0, hw: 54, hh: 42 }];
  }
  if (ac.kind === 'PRIVATE_JET_1' || ac.kind === 'PRIVATE_JET_2') {
    return [
      { cx: -2, cy: 0, hw: 80, hh: 18 },
      { cx: 2, cy: 0, hw: 16, hh: 65 },
    ];
  }
  if (ac.kind === 'CARGO_PLANE') {
    return [
      { cx: -2, cy: 0, hw: 132, hh: 25 },
      { cx: 15, cy: 0, hw: 24, hh: 120 },
    ];
  }
  // Real 1:1 scale Boeing 747 (~52m span)
  return [
    { cx: -2, cy: 0, hw: 240, hh: 36 },
    { cx: 6, cy: 0, hw: 42, hh: 210 },
  ];
}

export function getGroundElevation(
  world: AirportWorld,
  x: number,
  y: number,
  currentZ: number
): { groundZ: number; onRamp: AirportRamp | null; onDeck: boolean } {
  for (const r of world.ramps) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      const rz = getRampHeightAt(r, x, y);
      if (currentZ >= rz - 20) {
        return { groundZ: rz, onRamp: r, onDeck: rz > 12 };
      }
    }
  }

  for (const b of world.buildings) {
    if (b.drivableTop && !b.destroyed) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (currentZ >= b.height - 22) {
          return { groundZ: b.height, onRamp: null, onDeck: true };
        }
      }
    }
  }

  return { groundZ: 0, onRamp: null, onDeck: false };
}
