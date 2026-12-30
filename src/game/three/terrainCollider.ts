import * as THREE from 'three';
import type { StuntLoopVolume, TerrainCollider, TerrainGroundHit, TerrainWallHit } from '../terrainTypes';

const GROUND_CELL = 14.0; // meters per spatial grid cell for drivable triangles
const WALL_CELL = 8.0; // meters per spatial grid cell for vertical wall segments
const MAX_STEP_UP_DEFAULT = 1.35; // meters — smoothly climbs ramps/curbs without snapping onto roofs
const CAR_WALL_MIN_CLEAR = 1.15; // ignore low ramp lips, road seams & terrain steps below 1.15m
const CAR_WALL_MAX_HEIGHT = 2.15; // bumper-to-roof height overlap check

/**
 * Bakes real 3D triangle geometry from both loaded airport GLBs into ultra-fast
 * 2D spatial hash grids for:
 *  1. Real drivable elevation, ramps, highway uplifts, bridges & slopes (with normals!)
 *  2. Real solid wall collision segments (terminals, hangars, towers, parapets, cliffs!)
 */
export class AirportTerrainCollider implements TerrainCollider {
  // Flat packed triangle arrays: [ax,ay,az, bx,by,bz, cx,cy,cz, nx,ny,nz] (12 floats per tri)
  private readonly gTris: Float32Array;
  private readonly gIsRamp: Uint8Array;
  private readonly gIsBridge: Uint8Array;
  private readonly gGrid = new Map<number, number[]>();

  // Flat packed wall segment arrays: [x0,z0, x1,z1, minY,maxY] (6 floats per segment)
  private readonly wSegs: Float32Array;
  private readonly wGrid = new Map<number, number[]>();

  private readonly originKey = 10000;
  public readonly groundTriCount: number;
  public readonly wallSegCount: number;
  public readonly stuntLoops: StuntLoopVolume[];

  constructor(roots: THREE.Object3D[], stuntLoops: StuntLoopVolume[] = []) {
    this.stuntLoops = stuntLoops;
    const gList: number[] = [];
    const gRampList: number[] = [];
    const gBridgeList: number[] = [];
    const wList: number[] = [];

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const nrm = new THREE.Vector3();

    for (const root of roots) {
      root.updateMatrixWorld(true);
      root.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        if (mesh.userData?.ignoreCollider) return;
        // Skip transparent decorative overlays & foundation fill pads
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (mat && (mat as THREE.MeshStandardMaterial).transparent && ((mat as THREE.MeshStandardMaterial).opacity ?? 1) < 0.5) {
          return;
        }
        const geo = mesh.geometry;
        const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
        if (!pos) return;
        const idx = geo.index;
        const isRamp = Boolean(mesh.userData?.isRamp);
        const isBridge = Boolean(mesh.userData?.isBridge);
        const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
        const mw = mesh.matrixWorld;

        for (let t = 0; t < triCount; t++) {
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

          v0.fromBufferAttribute(pos, i0).applyMatrix4(mw);
          v1.fromBufferAttribute(pos, i1).applyMatrix4(mw);
          v2.fromBufferAttribute(pos, i2).applyMatrix4(mw);

          // Skip huge outer sky/backdrop planes (> 600m single edge)
          const d01 = v0.distanceToSquared(v1);
          const d12 = v1.distanceToSquared(v2);
          if (d01 < 0.002 && d12 < 0.002) continue;

          const maxY = Math.max(v0.y, v1.y, v2.y);
          const minY = Math.min(v0.y, v1.y, v2.y);
          if (maxY < -18 || minY > (isRamp ? 110 : 90)) continue;

          e1.subVectors(v1, v0);
          e2.subVectors(v2, v0);
          nrm.crossVectors(e1, e2);
          const len = nrm.length();
          if (len < 0.01) continue;
          nrm.divideScalar(len);

          // Skip non-ramp steep undersides high above ground (bridge bottoms / overhangs)
          // so ceilings never act as drivable floors or confuse ground queries.
          if (!isRamp && nrm.y < -0.65 && minY > 2.4) continue;

          // Ensure upward normal for DoubleSide drivable surfaces
          let ny = nrm.y;
          let nx = nrm.x;
          let nz = nrm.z;
          if (ny < 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }

          // Ramps & curved/circular loops accept steep slopes cleanly and NEVER bake
          // phantom vertical wall segments across their drivable tracks or arches!
          const minDriveNy = isRamp ? 0.14 : 0.44;
          const maxDriveY = isRamp ? 96 : 42;
          const wallMaxNy = 0.34;
          const wallMinHeight = 1.75;
          const wallMaxMinY = 32;

          if (ny >= minDriveNy) {
            // Drivable surface (runway, road, grass, hill, ramp, overpass, roof!)
            if (maxY > maxDriveY) continue; // Ignore tops of skyscrapers/towers to save memory
            const triIdx = gList.length / 12;
            gList.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, nx, ny, nz);
            gRampList.push(isRamp ? 1 : 0);
            gBridgeList.push(isBridge ? 1 : 0);

            const cx0 = Math.floor(Math.min(v0.x, v1.x, v2.x) / GROUND_CELL);
            const cx1 = Math.floor(Math.max(v0.x, v1.x, v2.x) / GROUND_CELL);
            const cz0 = Math.floor(Math.min(v0.z, v1.z, v2.z) / GROUND_CELL);
            const cz1 = Math.floor(Math.max(v0.z, v1.z, v2.z) / GROUND_CELL);

            // Guard against massive single triangles flooding thousands of grid cells
            if ((cx1 - cx0 + 1) * (cz1 - cz0 + 1) > 400) continue;
            for (let cx = cx0; cx <= cx1; cx++) {
              for (let cz = cz0; cz <= cz1; cz++) {
                const key = (cx + this.originKey) * 65536 + (cz + this.originKey);
                let bucket = this.gGrid.get(key);
                if (!bucket) {
                  bucket = [];
                  this.gGrid.set(key, bucket);
                }
                bucket.push(triIdx);
              }
            }
          } else if (!isRamp && !isBridge && ny < wallMaxNy && maxY - minY >= wallMinHeight && maxY > 0.7 && minY < wallMaxMinY) {
            // Solid near-vertical wall (terminal, hangar, tower, parapet, divider curb, guardrail, steep cliff!)
            // Pick the widest horizontal edge of the triangle as its 2D wall footprint
            const l01 = (v1.x - v0.x) ** 2 + (v1.z - v0.z) ** 2;
            const l12 = (v2.x - v1.x) ** 2 + (v2.z - v1.z) ** 2;
            const l20 = (v0.x - v2.x) ** 2 + (v0.z - v2.z) ** 2;
            let sx0 = v0.x, sz0 = v0.z, sx1 = v1.x, sz1 = v1.z;
            if (l12 >= l01 && l12 >= l20) {
              sx0 = v1.x; sz0 = v1.z; sx1 = v2.x; sz1 = v2.z;
            } else if (l20 >= l01 && l20 >= l12) {
              sx0 = v2.x; sz0 = v2.z; sx1 = v0.x; sz1 = v0.z;
            }
            const horizLenSq = (sx1 - sx0) ** 2 + (sz1 - sz0) ** 2;
            if (horizLenSq < 0.08 || horizLenSq > 260 * 260) continue;

            const segIdx = wList.length / 6;
            wList.push(sx0, sz0, sx1, sz1, minY, maxY);

            const cx0 = Math.floor(Math.min(sx0, sx1) / WALL_CELL);
            const cx1 = Math.floor(Math.max(sx0, sx1) / WALL_CELL);
            const cz0 = Math.floor(Math.min(sz0, sz1) / WALL_CELL);
            const cz1 = Math.floor(Math.max(sz0, sz1) / WALL_CELL);
            if ((cx1 - cx0 + 1) * (cz1 - cz0 + 1) > 120) continue;
            for (let cx = cx0; cx <= cx1; cx++) {
              for (let cz = cz0; cz <= cz1; cz++) {
                const key = (cx + this.originKey) * 65536 + (cz + this.originKey);
                let bucket = this.wGrid.get(key);
                if (!bucket) {
                  bucket = [];
                  this.wGrid.set(key, bucket);
                }
                bucket.push(segIdx);
              }
            }
          }
        }
      });
    }

    this.gTris = Float32Array.from(gList);
    this.gIsRamp = Uint8Array.from(gRampList);
    this.gIsBridge = Uint8Array.from(gBridgeList);
    this.wSegs = Float32Array.from(wList);
    this.groundTriCount = gList.length / 12;
    this.wallSegCount = wList.length / 6;
  }

  public sampleGround(
    worldX: number,
    worldZ: number,
    currentY: number,
    maxStepUp = MAX_STEP_UP_DEFAULT
  ): TerrainGroundHit {
    const cx = Math.floor(worldX / GROUND_CELL);
    const cz = Math.floor(worldZ / GROUND_CELL);
    const key = (cx + this.originKey) * 65536 + (cz + this.originKey);
    const bucket = this.gGrid.get(key);
    if (!bucket) {
      return { y: 0, nx: 0, ny: 1, nz: 0, hit: false, isRamp: false };
    }

    const tris = this.gTris;
    const ramps = this.gIsRamp;
    const bridges = this.gIsBridge;
    const maxAllowed = currentY + maxStepUp;
    let bestY = -Infinity;
    let bestNx = 0, bestNy = 1, bestNz = 0;
    let bestIsRamp = false;
    let bestIsBridge = false;

    for (let i = 0; i < bucket.length; i++) {
      const idx = bucket[i];
      const o = idx * 12;
      const ax = tris[o], ay = tris[o + 1], az = tris[o + 2];
      const bx = tris[o + 3], by = tris[o + 4], bz = tris[o + 5];
      const cxp = tris[o + 6], cy = tris[o + 7], czp = tris[o + 8];

      // 2D barycentric test in XZ plane with generous seam margin on ramp triangles
      const v0x = cxp - ax, v0z = czp - az;
      const v1x = bx - ax, v1z = bz - az;
      const v2x = worldX - ax, v2z = worldZ - az;
      const denom = v0x * v1z - v1x * v0z;
      if (denom > -1e-6 && denom < 1e-6) continue;
      const inv = 1 / denom;
      const eps = ramps[idx] ? 0.015 : 0.004;
      const u = (v2x * v1z - v1x * v2z) * inv;
      if (u < -eps || u > 1 + eps) continue;
      const v = (v0x * v2z - v2x * v0z) * inv;
      if (v < -eps || u + v > 1 + eps) continue;

      const py = ay + u * (cy - ay) + v * (by - ay);
      if (py <= maxAllowed && py > bestY) {
        bestY = py;
        bestNx = tris[o + 9];
        bestNy = tris[o + 10];
        bestNz = tris[o + 11];
        bestIsRamp = ramps[idx] === 1;
        bestIsBridge = bridges[idx] === 1;
      }
    }

    if (bestY === -Infinity) {
      return { y: 0, nx: 0, ny: 1, nz: 0, hit: false, isRamp: false, isBridge: false };
    }
    return { y: bestY, nx: bestNx, ny: bestNy, nz: bestNz, hit: true, isRamp: bestIsRamp, isBridge: bestIsBridge };
  }

  public resolveWallCircle(
    worldX: number,
    worldZ: number,
    currentY: number,
    radius: number
  ): TerrainWallHit {
    const cx0 = Math.floor((worldX - radius) / WALL_CELL);
    const cx1 = Math.floor((worldX + radius) / WALL_CELL);
    const cz0 = Math.floor((worldZ - radius) / WALL_CELL);
    const cz1 = Math.floor((worldZ + radius) / WALL_CELL);

    const segs = this.wSegs;
    const minCheckY = currentY + CAR_WALL_MIN_CLEAR;
    const maxCheckY = currentY + CAR_WALL_MAX_HEIGHT;
    const rSq = radius * radius;

    let bestDepth = 0;
    let bestNx = 0;
    let bestNz = 0;

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = (cx + this.originKey) * 65536 + (cz + this.originKey);
        const bucket = this.wGrid.get(key);
        if (!bucket) continue;

        for (let i = 0; i < bucket.length; i++) {
          const o = bucket[i] * 6;
          const minY = segs[o + 4];
          const maxY = segs[o + 5];
          if (maxY < minCheckY || minY > maxCheckY) continue;

          const x0 = segs[o], z0 = segs[o + 1];
          const x1 = segs[o + 2], z1 = segs[o + 3];
          const dx = x1 - x0, dz = z1 - z0;
          const lenSq = dx * dx + dz * dz;
          if (lenSq < 1e-6) continue;
          let t = ((worldX - x0) * dx + (worldZ - z0) * dz) / lenSq;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;

          const px = x0 + t * dx;
          const pz = z0 + t * dz;
          const ex = worldX - px;
          const ez = worldZ - pz;
          const distSq = ex * ex + ez * ez;
          if (distSq >= rSq || distSq < 1e-8) continue;

          const dist = Math.sqrt(distSq);
          const depth = radius - dist;
          if (depth > bestDepth) {
            bestDepth = depth;
            bestNx = ex / dist;
            bestNz = ez / dist;
          }
        }
      }
    }

    if (bestDepth > 0) {
      return { hit: true, depth: bestDepth, nx: bestNx, nz: bestNz };
    }
    return { hit: false, depth: 0, nx: 0, nz: 0 };
  }

  /**
   * Scans the baked ground heightfield for flat elevated building rooftops
   * with sufficient horizontal clearance so rooftop stunt ramps sit 100% flush.
   */
  public findFlatRooftopSpots(opts: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    minY: number;
    maxY: number;
    gridStep?: number;
    clearRadius?: number;
    minSpacing?: number;
    maxCount?: number;
  }): Array<{ x: number; y: number; z: number }> {
    const step = opts.gridStep ?? 22;
    const clearR = opts.clearRadius ?? 9.5;
    const minSpacing = opts.minSpacing ?? 48;
    const maxCount = opts.maxCount ?? 18;
    const found: Array<{ x: number; y: number; z: number }> = [];
    const probeOffsets: Array<[number, number]> = [
      [clearR, 0], [-clearR, 0], [0, clearR], [0, -clearR],
      [clearR * 0.7, clearR * 0.7], [-clearR * 0.7, clearR * 0.7],
      [clearR * 0.7, -clearR * 0.7], [-clearR * 0.7, -clearR * 0.7],
    ];

    for (let x = opts.minX; x <= opts.maxX; x += step) {
      for (let z = opts.minZ; z <= opts.maxZ; z += step) {
        if (found.length >= maxCount) return found;
        const center = this.sampleGround(x, z, opts.maxY + 4, 20);
        if (!center.hit || center.y < opts.minY || center.y > opts.maxY || center.ny < 0.96) continue;
        // Skip already selected rooftop nearby
        let tooClose = false;
        for (const f of found) {
          if (Math.hypot(f.x - x, f.z - z) < minSpacing) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        // Verify a flat level deck surrounds this point in all 8 directions
        let flat = true;
        for (const [ox, oz] of probeOffsets) {
          const p = this.sampleGround(x + ox, z + oz, center.y + 1.5, 4);
          if (!p.hit || p.ny < 0.93 || Math.abs(p.y - center.y) > 0.65) {
            flat = false;
            break;
          }
        }
        if (flat) {
          found.push({ x, y: center.y, z });
        }
      }
    }
    return found;
  }
}

