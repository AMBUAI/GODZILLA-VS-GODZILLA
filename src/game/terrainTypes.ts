export const WATER_SURFACE_Y_M = -12.6;

export interface TerrainGroundHit {
  /** Ground elevation in 3D world meters */
  y: number;
  /** Outward unit surface normal (always pointing up, ny > 0) */
  nx: number;
  ny: number;
  nz: number;
  /** True if hit came from a real 3D airport mesh triangle */
  hit: boolean;
  /** True if hit triangle belongs to a placed stunt ramp mesh */
  isRamp?: boolean;
  /** True if hit triangle belongs to a solid bridge deck (prevents accidental bridge crest launch) */
  isBridge?: boolean;
}

export interface TerrainWallHit {
  hit: boolean;
  /** Push-out vector magnitude in meters */
  depth: number;
  /** Horizontal unit push-out normal in XZ plane */
  nx: number;
  nz: number;
}

export interface StuntLoopVolume {
  id: string;
  /** World X/Z center of loop circle in 3D meters */
  x: number;
  z: number;
  /** Base ground Y of loop entry deck in 3D meters */
  baseY: number;
  /** Unit forward travel direction along the loop (XZ plane) */
  dirX: number;
  dirZ: number;
  /** Effective vertical loop radius in 3D meters */
  radius: number;
  /** Half-width of the drivable track inside the loop in 3D meters */
  halfWidth: number;
  /** Half-length of entry/exit activation distance from loop center */
  entryDist: number;
  /** Half lateral corkscrew shift in 3D meters between entry and exit tracks (0 for flat vertical loops) */
  helixOffset?: number;
}

/**
 * Pure TypeScript interface implemented by Three.js spatial-grid collider
 * so the headless physics engine stays free of Three.js imports.
 */
export interface TerrainCollider {
  sampleGround(worldX: number, worldZ: number, currentY: number, maxStepUp?: number): TerrainGroundHit;
  resolveWallCircle(worldX: number, worldZ: number, currentY: number, radius: number): TerrainWallHit;
  stuntLoops?: StuntLoopVolume[];
}

