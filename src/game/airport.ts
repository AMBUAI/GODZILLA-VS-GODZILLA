import type {
  AirportAircraft,
  AirportBuilding,
  AirportProp,
  AirportRamp,
  AirportZone,
  RunwayLight,
} from './types';

// Massively expanded dual-airport open world (West International Airport + East Beaver County Airfield)
// Connected by an unobstructed 820m Super-Runway 09/27 with wide plazas ready for upcoming custom ramps.
export const WORLD_WIDTH = 8800;
export const WORLD_HEIGHT = 5600;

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
  const zones: AirportZone[] = [
    { id: 'rwy-main', kind: 'RUNWAY', x: 300, y: 2620, w: 8200, h: 380, orientation: 'H', label: '09 / 27' },
    { id: 'rwy-south', kind: 'RUNWAY', x: 1100, y: 4920, w: 6600, h: 260, orientation: 'H', label: '09R / 27L' },
    { id: 'rwy-cross-w', kind: 'RUNWAY', x: 2420, y: 320, w: 260, h: 4960, orientation: 'V', label: '18 / 36' },
    { id: 'rwy-cross-e', kind: 'RUNWAY', x: 6180, y: 320, w: 260, h: 4960, orientation: 'V', label: '16 / 34' },
    { id: 'taxi-north', kind: 'TAXIWAY', x: 420, y: 2360, w: 7960, h: 160, orientation: 'H' },
    { id: 'taxi-south', kind: 'TAXIWAY', x: 420, y: 3120, w: 7960, h: 150, orientation: 'H' },
    { id: 'apron-intl', kind: 'APRON', x: 480, y: 460, w: 3680, h: 1900 },
    { id: 'apron-beaver', kind: 'APRON', x: 4640, y: 460, w: 3680, h: 1900 },
    { id: 'drift-pad', kind: 'DRIFT_PAD', x: 760, y: 3420, w: 1460, h: 1120, label: 'DRIFT ZONE' },
    { id: 'plaza-center', kind: 'PARKING', x: 2960, y: 3420, w: 2680, h: 1200 },
    { id: 'apron-ga-east', kind: 'APRON', x: 6600, y: 3420, w: 1720, h: 1220 },
    { id: 'road-west', kind: 'ROAD', x: 340, y: 460, w: 120, h: 4820, orientation: 'V' },
    { id: 'road-east', kind: 'ROAD', x: 8340, y: 460, w: 120, h: 4820, orientation: 'V' },
    { id: 'road-south', kind: 'ROAD', x: 340, y: 5220, w: 8120, h: 130, orientation: 'H' },
    { id: 'conn-1', kind: 'TAXIWAY', x: 1180, y: 2520, w: 160, h: 100, orientation: 'V' },
    { id: 'conn-2', kind: 'TAXIWAY', x: 1180, y: 3000, w: 160, h: 120, orientation: 'V' },
    { id: 'conn-3', kind: 'TAXIWAY', x: 3560, y: 2520, w: 160, h: 100, orientation: 'V' },
    { id: 'conn-4', kind: 'TAXIWAY', x: 3560, y: 3000, w: 160, h: 120, orientation: 'V' },
    { id: 'conn-5', kind: 'TAXIWAY', x: 5060, y: 2520, w: 160, h: 100, orientation: 'V' },
    { id: 'conn-6', kind: 'TAXIWAY', x: 5060, y: 3000, w: 160, h: 120, orientation: 'V' },
    { id: 'conn-7', kind: 'TAXIWAY', x: 7420, y: 2520, w: 160, h: 100, orientation: 'V' },
    { id: 'conn-8', kind: 'TAXIWAY', x: 7420, y: 3000, w: 160, h: 120, orientation: 'V' },
    { id: 'repair-bay', kind: 'REPAIR_BAY', x: 4060, y: 3760, w: 280, h: 170, label: 'REPAIR' },
  ];

  const repairBay = { x: 4060, y: 3760, w: 280, h: 170 };

  const buildings: AirportBuilding[] = [
    { id: 'terminal-south', kind: 'TERMINAL', x: 3420, y: 4480, w: 1120, h: 260, height: 132, hp: 650, maxHp: 650, destructible: true, destroyed: false, label: 'TERMINAL S' },
    { id: 'terminal-west', kind: 'TERMINAL', x: 680, y: 4620, w: 580, h: 220, height: 112, hp: 460, maxHp: 460, destructible: true, destroyed: false, label: 'TERMINAL W' },
    { id: 'terminal-east', kind: 'TERMINAL', x: 7060, y: 4540, w: 720, h: 230, height: 116, hp: 500, maxHp: 500, destructible: true, destroyed: false, label: 'BEAVER TERM' },
    { id: 'control-tower', kind: 'TOWER', x: 4320, y: 3320, w: 150, h: 150, height: 310, hp: 480, maxHp: 480, destructible: true, destroyed: false, label: 'MAIN TOWER' },
    { id: 'radar-tower-east', kind: 'TOWER', x: 8060, y: 3260, w: 140, h: 140, height: 250, hp: 420, maxHp: 420, destructible: true, destroyed: false, label: 'RADAR E' },
    { id: 'hangar-w1', kind: 'HANGAR', x: 520, y: 3380, w: 200, h: 320, height: 108, hp: 340, maxHp: 340, destructible: true, destroyed: false, label: 'HANGAR W1' },
    { id: 'hangar-w2', kind: 'HANGAR', x: 520, y: 3860, w: 200, h: 320, height: 104, hp: 330, maxHp: 330, destructible: true, destroyed: false, label: 'HANGAR W2' },
    { id: 'hangar-repair', kind: 'HANGAR', x: 3980, y: 3420, w: 320, h: 220, height: 106, hp: 380, maxHp: 380, destructible: true, destroyed: false, label: 'SERVICE BAY' },
    { id: 'hangar-ga1', kind: 'HANGAR', x: 6820, y: 3360, w: 380, h: 220, height: 104, hp: 330, maxHp: 330, destructible: true, destroyed: false, label: 'GA HANGAR 1' },
    { id: 'hangar-ga2', kind: 'HANGAR', x: 7360, y: 3360, w: 380, h: 220, height: 104, hp: 330, maxHp: 330, destructible: true, destroyed: false, label: 'GA HANGAR 2' },
    { id: 'hangar-cargo-s', kind: 'HANGAR', x: 5180, y: 4480, w: 440, h: 240, height: 112, hp: 360, maxHp: 360, destructible: true, destroyed: false, label: 'CARGO HGR' },
    { id: 'high-roof', kind: 'HIGH_ROOF', x: 5280, y: 3560, w: 340, h: 440, height: 185, hp: 9999, maxHp: 9999, destructible: false, destroyed: false, drivableTop: true, label: 'SKY DECK' },
    { id: 'parking-deck', kind: 'PARKING_DECK', x: 3260, y: 3560, w: 420, h: 320, height: 82, hp: 9999, maxHp: 9999, destructible: false, destroyed: false, drivableTop: true, label: 'PARKING P1' },
    { id: 'parking-deck-2', kind: 'PARKING_DECK', x: 1680, y: 4580, w: 420, h: 260, height: 78, hp: 9999, maxHp: 9999, destructible: false, destroyed: false, drivableTop: true, label: 'PARKING P2' },
    { id: 'overpass-east', kind: 'OVERPASS', x: 6820, y: 3940, w: 460, h: 120, height: 62, hp: 9999, maxHp: 9999, destructible: false, destroyed: false, drivableTop: true, label: 'OVERPASS' },
    { id: 'cargo-shed-1', kind: 'SHED', x: 140, y: 2100, w: 180, h: 260, height: 74, hp: 180, maxHp: 180, destructible: true, destroyed: false, label: 'CARGO 1' },
    { id: 'cargo-shed-2', kind: 'SHED', x: 140, y: 3180, w: 180, h: 260, height: 74, hp: 180, maxHp: 180, destructible: true, destroyed: false, label: 'CARGO 2' },
    { id: 'cargo-shed-3', kind: 'SHED', x: 8480, y: 2100, w: 190, h: 280, height: 78, hp: 190, maxHp: 190, destructible: true, destroyed: false, label: 'CARGO 3' },
    { id: 'cargo-shed-4', kind: 'SHED', x: 8480, y: 3480, w: 190, h: 280, height: 78, hp: 190, maxHp: 190, destructible: true, destroyed: false, label: 'CARGO 4' },
    { id: 'ops-annex', kind: 'SHED', x: 2740, y: 3440, w: 220, h: 200, height: 84, hp: 210, maxHp: 210, destructible: true, destroyed: false, label: 'OPS ANNEX' },
    { id: 'ops-fire', kind: 'SHED', x: 2740, y: 3820, w: 220, h: 190, height: 72, hp: 185, maxHp: 185, destructible: true, destroyed: false, label: 'FIRE DEPT' },
    { id: 'depot-sw', kind: 'SHED', x: 2740, y: 4460, w: 260, h: 220, height: 76, hp: 195, maxHp: 195, destructible: true, destroyed: false, label: 'DEPOT SW' },
    { id: 'depot-se', kind: 'SHED', x: 5840, y: 4480, w: 240, h: 220, height: 76, hp: 195, maxHp: 195, destructible: true, destroyed: false, label: 'DEPOT SE' },
  ];

  const ramps: AirportRamp[] = [
    { id: 'ramp-skydeck', x: 5365, y: 4000, w: 170, h: 380, direction: 'N', startZ: 0, endZ: 185, isJump: false },
    { id: 'ramp-parking', x: 3040, y: 3640, w: 220, h: 160, direction: 'E', startZ: 0, endZ: 82, isJump: false },
    { id: 'ramp-parking-2', x: 1460, y: 4630, w: 220, h: 160, direction: 'E', startZ: 0, endZ: 78, isJump: false },
    { id: 'ramp-overpass-w', x: 6600, y: 3940, w: 220, h: 120, direction: 'E', startZ: 0, endZ: 62, isJump: false },
    { id: 'ramp-overpass-e', x: 7280, y: 3940, w: 220, h: 120, direction: 'W', startZ: 0, endZ: 62, isJump: false },
    { id: 'jump-rwy-1', x: 2040, y: 2745, w: 190, h: 130, direction: 'E', startZ: 0, endZ: 72, isJump: true },
    { id: 'jump-rwy-2', x: 4680, y: 2745, w: 190, h: 130, direction: 'W', startZ: 0, endZ: 74, isJump: true },
    { id: 'jump-rwy-3', x: 6960, y: 2745, w: 190, h: 130, direction: 'E', startZ: 0, endZ: 72, isJump: true },
    { id: 'jump-drift-1', x: 1380, y: 3820, w: 150, h: 190, direction: 'N', startZ: 0, endZ: 68, isJump: true },
    { id: 'jump-south-rwy', x: 4320, y: 4990, w: 190, h: 120, direction: 'E', startZ: 0, endZ: 70, isJump: true },
  ];

  const aircraft: AirportAircraft[] = [
    { id: 'cessna-1', kind: 'CESSNA', x: 1620, y: 2440, angle: -0.25, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-2', kind: 'CESSNA', x: 1960, y: 2440, angle: -0.18, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-3', kind: 'CESSNA', x: 4940, y: 2440, angle: 0.22, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-4', kind: 'CESSNA', x: 5340, y: 2440, angle: 0.14, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-5', kind: 'CESSNA', x: 6980, y: 3740, angle: Math.PI / 2, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-6', kind: 'CESSNA', x: 7260, y: 3740, angle: Math.PI / 2, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-7', kind: 'CESSNA', x: 7540, y: 3740, angle: Math.PI / 2 - 0.1, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'cessna-8', kind: 'CESSNA', x: 7860, y: 3740, angle: Math.PI / 2 + 0.12, w: 120, h: 118, hp: 90, maxHp: 90, destroyed: false, burning: 0 },
    { id: 'jet-passenger-1', kind: 'PASSENGER_JET', x: 1460, y: 3250, angle: 0.1, w: 270, h: 230, hp: 260, maxHp: 260, destroyed: false, burning: 0 },
    { id: 'jet-passenger-2', kind: 'PASSENGER_JET', x: 3820, y: 4160, angle: -0.06, w: 270, h: 230, hp: 260, maxHp: 260, destroyed: false, burning: 0 },
    { id: 'jet-passenger-3', kind: 'PASSENGER_JET', x: 7220, y: 4280, angle: 0.08, w: 270, h: 230, hp: 260, maxHp: 260, destroyed: false, burning: 0 },
    { id: 'jet-private-1', kind: 'PRIVATE_JET_1', x: 3120, y: 3250, angle: -0.25, w: 155, h: 120, hp: 130, maxHp: 130, destroyed: false, burning: 0 },
    { id: 'jet-private-2', kind: 'PRIVATE_JET_2', x: 5620, y: 3250, angle: 0.22, w: 155, h: 120, hp: 130, maxHp: 130, destroyed: false, burning: 0 },
    { id: 'plane-cargo-1', kind: 'CARGO_PLANE', x: 4720, y: 4180, angle: -0.1, w: 260, h: 240, hp: 290, maxHp: 290, destroyed: false, burning: 0 },
    { id: 'plane-cargo-2', kind: 'CARGO_PLANE', x: 7780, y: 4220, angle: Math.PI - 0.1, w: 260, h: 240, hp: 290, maxHp: 290, destroyed: false, burning: 0 },
  ];

  const props: AirportProp[] = [
    { id: 'ft-1', kind: 'FUEL_TRUCK', x: 1780, y: 3200, angle: 0.1, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'ft-2', kind: 'FUEL_TRUCK', x: 3500, y: 4120, angle: 0.25, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'ft-3', kind: 'FUEL_TRUCK', x: 4860, y: 3680, angle: -0.2, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'ft-4', kind: 'FUEL_TRUCK', x: 6760, y: 3680, angle: 0.18, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'ft-5', kind: 'FUEL_TRUCK', x: 7580, y: 4020, angle: -0.15, radius: 28, hp: 40, maxHp: 40, destroyed: false },
    { id: 'bus-1', kind: 'BUS', x: 3620, y: 4380, angle: 0, radius: 34, hp: 50, maxHp: 50, destroyed: false },
    { id: 'bus-2', kind: 'BUS', x: 4240, y: 4380, angle: Math.PI, radius: 34, hp: 50, maxHp: 50, destroyed: false },
    { id: 'bus-3', kind: 'BUS', x: 7320, y: 4480, angle: 0, radius: 34, hp: 50, maxHp: 50, destroyed: false },
    { id: 'bus-4', kind: 'BUS', x: 1020, y: 4540, angle: 0, radius: 34, hp: 50, maxHp: 50, destroyed: false },
    { id: 'bc-1', kind: 'BAGGAGE_CART', x: 3120, y: 4240, angle: 0.1, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'bc-2', kind: 'BAGGAGE_CART', x: 4260, y: 4160, angle: -0.1, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'bc-3', kind: 'BAGGAGE_CART', x: 6820, y: 4360, angle: 0.2, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'tv-1', kind: 'TOWER_VAN', x: 4540, y: 3480, angle: 0.2, radius: 24, hp: 30, maxHp: 30, destroyed: false },
    { id: 'tv-2', kind: 'TOWER_VAN', x: 3820, y: 3700, angle: 0.4, radius: 24, hp: 30, maxHp: 30, destroyed: false },
    { id: 'tv-3', kind: 'TOWER_VAN', x: 7940, y: 3460, angle: -0.3, radius: 24, hp: 30, maxHp: 30, destroyed: false },
    { id: 'cnt-1', kind: 'CONTAINER', x: 4920, y: 4460, angle: 0, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'cnt-2', kind: 'CONTAINER', x: 4920, y: 4560, angle: 0, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'cnt-3', kind: 'CONTAINER', x: 8160, y: 4260, angle: Math.PI / 2, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'cnt-4', kind: 'CONTAINER', x: 8160, y: 4380, angle: Math.PI / 2, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'cnt-5', kind: 'CONTAINER', x: 380, y: 3560, angle: Math.PI / 2, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'cnt-6', kind: 'CONTAINER', x: 380, y: 3680, angle: Math.PI / 2, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'cnt-7', kind: 'CONTAINER', x: 5840, y: 3700, angle: Math.PI / 2, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'cnt-8', kind: 'CONTAINER', x: 5840, y: 3820, angle: Math.PI / 2, radius: 32, hp: 45, maxHp: 45, destroyed: false },
    { id: 'sgn-1', kind: 'SIGN', x: 1120, y: 2560, angle: 0, radius: 16, hp: 10, maxHp: 10, destroyed: false },
    { id: 'sgn-2', kind: 'SIGN', x: 2340, y: 2560, angle: 0, radius: 16, hp: 10, maxHp: 10, destroyed: false },
    { id: 'sgn-3', kind: 'SIGN', x: 4980, y: 2560, angle: 0, radius: 16, hp: 10, maxHp: 10, destroyed: false },
    { id: 'sgn-4', kind: 'SIGN', x: 6100, y: 2560, angle: 0, radius: 16, hp: 10, maxHp: 10, destroyed: false },
    { id: 'sgn-5', kind: 'SIGN', x: 3480, y: 3060, angle: 0, radius: 16, hp: 10, maxHp: 10, destroyed: false },
    { id: 'sgn-6', kind: 'SIGN', x: 7320, y: 3060, angle: 0, radius: 16, hp: 10, maxHp: 10, destroyed: false },
    { id: 'bar-1', kind: 'BARRIER', x: 1960, y: 3340, angle: 0.1, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'bar-2', kind: 'BARRIER', x: 2060, y: 3340, angle: 0.1, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'bar-3', kind: 'BARRIER', x: 3720, y: 3340, angle: 0, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'bar-4', kind: 'BARRIER', x: 3820, y: 3340, angle: 0, radius: 22, hp: 20, maxHp: 20, destroyed: false },
    { id: 'cn-1', kind: 'CONE', x: 1060, y: 3640, angle: 0, radius: 10, hp: 5, maxHp: 5, destroyed: false },
    { id: 'cn-2', kind: 'CONE', x: 1760, y: 3640, angle: 0, radius: 10, hp: 5, maxHp: 5, destroyed: false },
    { id: 'cn-3', kind: 'CONE', x: 1060, y: 4220, angle: 0, radius: 10, hp: 5, maxHp: 5, destroyed: false },
    { id: 'cn-4', kind: 'CONE', x: 1760, y: 4220, angle: 0, radius: 10, hp: 5, maxHp: 5, destroyed: false },
    { id: 'cn-5', kind: 'CONE', x: 1410, y: 3560, angle: 0, radius: 10, hp: 5, maxHp: 5, destroyed: false },
    { id: 'cn-6', kind: 'CONE', x: 2060, y: 3920, angle: 0, radius: 10, hp: 5, maxHp: 5, destroyed: false },
    { id: 'lp-1', kind: 'LIGHT_POLE', x: 960, y: 3280, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-2', kind: 'LIGHT_POLE', x: 2040, y: 3280, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-3', kind: 'LIGHT_POLE', x: 3040, y: 3280, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-4', kind: 'LIGHT_POLE', x: 4680, y: 3280, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-5', kind: 'LIGHT_POLE', x: 5840, y: 3280, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-6', kind: 'LIGHT_POLE', x: 6960, y: 3280, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-7', kind: 'LIGHT_POLE', x: 7860, y: 3280, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-8', kind: 'LIGHT_POLE', x: 3240, y: 4840, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-9', kind: 'LIGHT_POLE', x: 4920, y: 4840, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
    { id: 'lp-10', kind: 'LIGHT_POLE', x: 6920, y: 4840, angle: 0, radius: 10, hp: 12, maxHp: 12, destroyed: false },
  ];

  const lights: RunwayLight[] = [];
  for (let x = 360; x <= 8440; x += 220) {
    lights.push({ x, y: 2628, color: x < 720 || x > 8080 ? 'RED' : 'BLUE' });
    lights.push({ x, y: 2992, color: x < 720 || x > 8080 ? 'RED' : 'BLUE' });
    if (x >= 600 && x <= 8200 && x % 440 === 0) {
      lights.push({ x, y: 2810, color: 'WHITE' });
    }
  }
  for (let x = 1140; x <= 7660; x += 260) {
    lights.push({ x, y: 4928, color: 'BLUE' });
    lights.push({ x, y: 5172, color: 'BLUE' });
  }
  for (let y = 380; y <= 5200; y += 260) {
    if (y > 2590 && y < 3030) continue;
    lights.push({ x: 2428, y, color: 'BLUE' });
    lights.push({ x: 2672, y, color: 'BLUE' });
    lights.push({ x: 6188, y, color: 'BLUE' });
    lights.push({ x: 6432, y, color: 'BLUE' });
  }
  for (let x = 480; x <= 8320; x += 320) {
    lights.push({ x, y: 2368, color: 'AMBER' });
    lights.push({ x, y: 3262, color: 'AMBER' });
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
  if (ac.kind === 'PRIVATE_JET_1' || ac.kind === 'PRIVATE_JET_2') {
    return [
      { cx: -2, cy: 0, hw: 76, hh: 16 },
      { cx: 2, cy: 0, hw: 15, hh: 60 },
    ];
  }
  if (ac.kind === 'CARGO_PLANE') {
    return [
      { cx: -2, cy: 0, hw: 132, hh: 25 },
      { cx: 15, cy: 0, hw: 24, hh: 120 },
    ];
  }
  return [
    { cx: -2, cy: 0, hw: 136, hh: 22 },
    { cx: 2, cy: 0, hw: 24, hh: 115 },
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
