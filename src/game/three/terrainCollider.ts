import * as THREE from 'three';
import type { TerrainCollider, TerrainGroundHit, TerrainWallHit } from '../terrainTypes';

const GROUND_CELL = 14.0; // meters per spatial grid cell for drivable triangles
const WALL_CELL = 8.0; // meters per spatial grid cell for vertical wall segments
const MAX_STEP_UP_DEFAULT = 1.35; // meters — smoothly climbs ramps/curbs without snapping onto roofs
const CAR_WALL_MIN_CLEAR = 0.42; // ignore tiny floor seams/curbs below 42cm
const CAR_WALL_MAX_HEIGHT = 1.75; // bumper-to-roof height overlap check

/**
 * Bakes real 3D triangle geometry from both loaded airport GLBs into ultra-fast
 * 2D spatial hash grids for:
 *  1. Real drivable elevation, ramps, highway uplifts, bridges & slopes (with normals!)
 *  2. Real solid wall collision segments (terminals, hangars, towers, parapets, cliffs!)
 */
export class AirportTerrainCollider implements TerrainCollider {
  // Flat packed triangle arrays: [ax,ay,az, bx,by,bz, cx,cy,cz, nx,ny,nz] (12 floats per tri)
  private readonly gTris: Float32Array;
  private readonly gGrid = new Map<number, number[]>();

  // Flat packed wall segment arrays: [x0,z0, x1,z1, minY,maxY] (6 floats per segment)
  private readonly wSegs: Float32Array;
  private readonly wGrid = new Map<number, number[]>();

  private readonly originKey = 10000;
  public readonly groundTriCount: number;
  public readonly wallSegCount: number;

  constructor(roots: THREE.Object3D[]) {
    const gList: number[] = [];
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
        // Skip transparent decorative overlays & foundation fill pads
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (mat && (mat as THREE.MeshStandardMaterial).transparent && ((mat as THREE.MeshStandardMaterial).opacity ?? 1) < 0.5) {
          return;
        }
        const geo = mesh.geometry;
        const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
        if (!pos) return;
        const idx = geo.index;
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
          if (maxY < -18 || minY > 90) continue;

          e1.subVectors(v1, v0);
          e2.subVectors(v2, v0);
          nrm.crossVectors(e1, e2);
          const len = nrm.length();
          if (len < 0.01) continue;
          nrm.divideScalar(len);

          // Ensure upward normal for DoubleSide drivable surfaces
          let ny = nrm.y;
          let nx = nrm.x;
          let nz = nrm.z;
          if (ny < 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }

          if (ny >= 0.6) {
            // Drivable surface (runway, road, grass, hill, ramp, overpass, roof!)
            if (maxY > 42) continue; // Ignore tops of skyscrapers/towers to save memory
            const triIdx = gList.length / 12;
            gList.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, nx, ny, nz);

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
          } else if (ny < 0.45 && maxY - minY >= 1.1 && maxY > 0.7 && minY < 32) {
            // Solid near-vertical wall (terminal, hangar, tower, parapet, steep cliff!)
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
      return { y: 0, nx: 0, ny: 1, nz: 0, hit: false };
    }

    const tris = this.gTris;
    const maxAllowed = currentY + maxStepUp;
    let bestY = -Infinity;
    let bestNx = 0, bestNy = 1, bestNz = 0;

    for (let i = 0; i < bucket.length; i++) {
      const o = bucket[i] * 12;
      const ax = tris[o], ay = tris[o + 1], az = tris[o + 2];
      const bx = tris[o + 3], by = tris[o + 4], bz = tris[o + 5];
      const cxp = tris[o + 6], cy = tris[o + 7], czp = tris[o + 8];

      // 2D barycentric test in XZ plane
      const v0x = cxp - ax, v0z = czp - az;
      const v1x = bx - ax, v1z = bz - az;
      const v2x = worldX - ax, v2z = worldZ - az;
      const denom = v0x * v1z - v1x * v0z;
      if (denom > -1e-6 && denom < 1e-6) continue;
      const inv = 1 / denom;
      const u = (v2x * v1z - v1x * v2z) * inv;
      if (u < -0.002 || u > 1.002) continue;
      const v = (v0x * v2z - v2x * v0z) * inv;
      if (v < -0.002 || u + v > 1.002) continue;

      const py = ay + u * (cy - ay) + v * (by - ay);
      if (py <= maxAllowed && py > bestY) {
        bestY = py;
        bestNx = tris[o + 9];
        bestNy = tris[o + 10];
        bestNz = tris[o + 11];
      }
    }

    if (bestY === -Infinity) {
      return { y: 0, nx: 0, ny: 1, nz: 0, hit: false };
    }
    return { y: bestY, nx: bestNx, ny: bestNy, nz: bestNz, hit: true };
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
}
