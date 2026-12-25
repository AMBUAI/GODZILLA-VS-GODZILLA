export interface TerrainGroundHit {
  /** Ground elevation in 3D world meters */
  y: number;
  /** Outward unit surface normal (always pointing up, ny > 0) */
  nx: number;
  ny: number;
  nz: number;
  /** True if hit came from a real 3D airport mesh triangle */
  hit: boolean;
}

export interface TerrainWallHit {
  hit: boolean;
  /** Push-out vector magnitude in meters */
  depth: number;
  /** Horizontal unit push-out normal in XZ plane */
  nx: number;
  nz: number;
}

/**
 * Pure TypeScript interface implemented by Three.js spatial-grid collider
 * so the headless physics engine stays free of Three.js imports.
 */
export interface TerrainCollider {
  sampleGround(worldX: number, worldZ: number, currentY: number, maxStepUp?: number): TerrainGroundHit;
  resolveWallCircle(worldX: number, worldZ: number, currentY: number, radius: number): TerrainWallHit;
}
