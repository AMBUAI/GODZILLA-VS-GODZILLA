import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export interface LoadedR32Asset {
  scene: THREE.Group;
  bodyPaintMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  brakeMats: THREE.MeshStandardMaterial[];
  headlightMats: THREE.MeshStandardMaterial[];
  reverseLightMats: THREE.MeshStandardMaterial[];
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  dims: {
    length: number;
    width: number;
    roofY: number;
    hoodY: number;
  };
}

export interface LoadedMinigunAsset {
  scene: THREE.Group;
}

export interface LoadedLandmineAsset {
  scene: THREE.Group;
  emissiveMat: THREE.MeshStandardMaterial | null;
}

export interface LoadedRoofGunAsset {
  scene: THREE.Group;
  barrelOffsetX: number;
  barrelOffsetZ: number;
  muzzleY: number;
}

export interface LoadedGodzillaAsset {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  materials: THREE.MeshStandardMaterial[];
  bones: {
    head: THREE.Object3D | null;
    jaw: THREE.Object3D | null;
    neck: THREE.Object3D | null;
    spine: THREE.Object3D | null;
    tail: THREE.Object3D | null;
    tailMid: THREE.Object3D | null;
    leftFoot: THREE.Object3D | null;
    leftToes: THREE.Object3D | null;
    rightFoot: THREE.Object3D | null;
    rightToes: THREE.Object3D | null;
  };
  groundSamples: THREE.Object3D[];
  collapseSamples: THREE.Object3D[];
}

export interface LoadedDriverAsset {
  scene: THREE.Group;
  bones: {
    hips: THREE.Object3D | null;
    spine: THREE.Object3D | null;
    spine1: THREE.Object3D | null;
    spine2: THREE.Object3D | null;
    neck: THREE.Object3D | null;
    head: THREE.Object3D | null;
    leftArm: THREE.Object3D | null;
    leftForeArm: THREE.Object3D | null;
    rightArm: THREE.Object3D | null;
    rightForeArm: THREE.Object3D | null;
    leftUpLeg: THREE.Object3D | null;
    leftLeg: THREE.Object3D | null;
    rightUpLeg: THREE.Object3D | null;
    rightLeg: THREE.Object3D | null;
  };
  restPose: Map<THREE.Object3D, THREE.Quaternion>;
}

export interface GameAssetBundle {
  r32Template: THREE.Group;
  minigunTemplate: THREE.Group;
  godzillaTemplate: THREE.Group;
  godzillaClips: THREE.AnimationClip[];
  driverTemplate: THREE.Group;
  landmineTemplate: THREE.Group;
  roofGunTemplate: THREE.Group;
  intlAirportTemplate: THREE.Group;
  beaverAirportTemplate: THREE.Group;
  beaverAssetsTemplate: THREE.Group;
  cessnaTemplate: THREE.Group;
  heroMountainTemplate: THREE.Group;
  asphalt8RampsTemplate: THREE.Group;
  carRacingRampTemplate: THREE.Group;
  circleRampTemplate: THREE.Group;
  roundShapeRampTemplate: THREE.Group;
  tonyHawksLoopTemplate: THREE.Group;
  fuelTruckTemplate: THREE.Group;
  vanServicesTemplate: THREE.Group;
  airportTowerTemplate: THREE.Group;
}

const MODEL_PATHS = {
  r32: '/models/nissan_skyline_r32_gt-r.glb',
  minigun: '/models/minigun_gatling.glb',
  godzilla: '/models/godzilla.glb',
  driver: '/models/race_driver.glb',
  landmine: '/models/landmine.glb',
  roofGun: '/models/flak_cannon_with_adats_missiles.glb',
  intlAirport: '/models/airport_international.glb',
  beaverAirport: '/models/beaver_county_airport.glb',
  beaverAssets: '/models/beaver_assets.glb',
  cessna: '/models/cesna_airplane.glb',
  heroMountain: '/models/hero_mountain.glb',
  asphalt8Ramps: '/models/asphalt_8_ramps.glb',
  carRacingRamp: '/models/car_racing_ramp.glb',
  circleRamp: '/models/circle_ramp.glb',
  roundShapeRamp: '/models/round_shape_ramp_racing_ramp.glb',
  tonyHawksLoop: '/models/tony_hawks_loop_ramp_low_poly_game_asset.glb',
  fuelTruck: '/models/airport_fuel_truck.glb',
  vanServices: '/models/van_services_pack.glb',
  airportTower: '/models/airport_tower.glb',
} as const;

let cachedBundlePromise: Promise<GameAssetBundle> | null = null;

function setMaxAnisotropy(obj: THREE.Object3D, maxAniso: number): void {
  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      const m = mat as THREE.MeshStandardMaterial;
      for (const tex of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap, m.aoMap]) {
        if (tex) tex.anisotropy = maxAniso;
      }
    }
  });
}

/**
 * Loads all 5 optimized local GLB assets once and caches the result.
 */
export function loadGameAssets(
  renderer: THREE.WebGLRenderer,
  onProgress?: (pct: number, label: string) => void
): Promise<GameAssetBundle> {
  if (cachedBundlePromise) {
    onProgress?.(100, 'READY');
    return cachedBundlePromise;
  }

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const progressMap: Record<string, number> = {
    r32: 0,
    minigun: 0,
    godzilla: 0,
    driver: 0,
    landmine: 0,
    roofGun: 0,
    intlAirport: 0,
    beaverAirport: 0,
    beaverAssets: 0,
    cessna: 0,
    heroMountain: 0,
    asphalt8Ramps: 0,
    carRacingRamp: 0,
    circleRamp: 0,
    roundShapeRamp: 0,
    tonyHawksLoop: 0,
    fuelTruck: 0,
    vanServices: 0,
    airportTower: 0,
  };
  const weights: Record<string, number> = {
    r32: 0.08,
    minigun: 0.06,
    godzilla: 0.14,
    driver: 0.06,
    landmine: 0.02,
    roofGun: 0.02,
    intlAirport: 0.22,
    beaverAirport: 0.07,
    beaverAssets: 0.04,
    cessna: 0.03,
    heroMountain: 0.04,
    asphalt8Ramps: 0.03,
    carRacingRamp: 0.04,
    circleRamp: 0.02,
    roundShapeRamp: 0.03,
    tonyHawksLoop: 0.04,
    fuelTruck: 0.03,
    vanServices: 0.03,
    airportTower: 0.03,
  };

  const emit = (label: string) => {
    let total = 0;
    for (const k of Object.keys(weights)) total += progressMap[k] * weights[k];
    onProgress?.(Math.min(99, Math.round(total * 100)), label);
  };

  const loadOne = (key: keyof typeof MODEL_PATHS, label: string) =>
    loader
      .loadAsync(MODEL_PATHS[key], (ev) => {
        if (ev.total > 0) progressMap[key] = Math.min(1, ev.loaded / ev.total);
        else progressMap[key] = Math.min(0.95, progressMap[key] + 0.08);
        emit(label);
      })
      .then((gltf) => {
        progressMap[key] = 1;
        setMaxAnisotropy(gltf.scene, maxAniso);
        emit(label);
        return gltf;
      });

  cachedBundlePromise = Promise.all([
    loadOne('r32', 'LOADING R32 GT-R'),
    loadOne('minigun', 'LOADING MINIGUNS'),
    loadOne('godzilla', 'LOADING GODZILLA'),
    loadOne('driver', 'LOADING DRIVER'),
    loadOne('landmine', 'LOADING LANDMINES'),
    loadOne('roofGun', 'LOADING FLAK ADATS TURRET'),
    loadOne('intlAirport', 'LOADING INTL AIRPORT'),
    loadOne('beaverAirport', 'LOADING BEAVER AIRFIELD'),
    loadOne('beaverAssets', 'LOADING AIRPORT FLEET & PROPS'),
    loadOne('cessna', 'LOADING CESSNA FLEET'),
    loadOne('heroMountain', 'LOADING MOUNTAINS'),
    loadOne('asphalt8Ramps', 'LOADING ASPHALT 8 RAMPS'),
    loadOne('carRacingRamp', 'LOADING RACING ARCH RAMPS'),
    loadOne('circleRamp', 'LOADING CIRCLE LOOP RAMPS'),
    loadOne('roundShapeRamp', 'LOADING ROUND LOOP RAMPS'),
    loadOne('tonyHawksLoop', 'LOADING MEGA LOOP RAMPS'),
    loadOne('fuelTruck', 'LOADING FUEL TRUCKS'),
    loadOne('vanServices', 'LOADING SERVICE VANS'),
    loadOne('airportTower', 'LOADING AIRPORT TOWER'),
  ])
    .then(([
      r32, minigun, godzilla, driver, landmine, roofGun,
      intlAirport, beaverAirport, beaverAssets, cessna, heroMountain,
      asphalt8Ramps, carRacingRamp, circleRamp, roundShapeRamp, tonyHawksLoop,
      fuelTruck, vanServices, airportTower,
    ]) => {
      onProgress?.(100, 'READY');
      return {
        r32Template: r32.scene,
        minigunTemplate: minigun.scene,
        godzillaTemplate: godzilla.scene,
        godzillaClips: godzilla.animations || [],
        driverTemplate: driver.scene,
        landmineTemplate: landmine.scene,
        roofGunTemplate: roofGun.scene,
        intlAirportTemplate: intlAirport.scene,
        beaverAirportTemplate: beaverAirport.scene,
        beaverAssetsTemplate: beaverAssets.scene,
        cessnaTemplate: cessna.scene,
        heroMountainTemplate: heroMountain.scene,
        asphalt8RampsTemplate: asphalt8Ramps.scene,
        carRacingRampTemplate: carRacingRamp.scene,
        circleRampTemplate: circleRamp.scene,
        roundShapeRampTemplate: roundShapeRamp.scene,
        tonyHawksLoopTemplate: tonyHawksLoop.scene,
        fuelTruckTemplate: fuelTruck.scene,
        vanServicesTemplate: vanServices.scene,
        airportTowerTemplate: airportTower.scene,
      };
    })
    .catch((err) => {
      cachedBundlePromise = null;
      throw err;
    });

  return cachedBundlePromise;
}

/**
 * Splits merged wheel/tire/brake_disc geometry into 4 exact corners (FL, FR, RL, RR)
 * AFTER baking each mesh into pivot (Y-up, nose +X, right +Z) space, AND compacts
 * each corner's vertices so its bounding box & spin pivot sit 100% on the wheel axle!
 */
function splitBakedWheelMesh(
  bakedGeo: THREE.BufferGeometry
): Map<'FL' | 'FR' | 'RL' | 'RR', { geo: THREE.BufferGeometry; box: THREE.Box3 }> {
  const out = new Map<'FL' | 'FR' | 'RL' | 'RR', { geo: THREE.BufferGeometry; box: THREE.Box3 }>();
  const posAttr = bakedGeo.attributes.position as THREE.BufferAttribute | undefined;
  const normAttr = bakedGeo.attributes.normal as THREE.BufferAttribute | undefined;
  const uvAttr = bakedGeo.attributes.uv as THREE.BufferAttribute | undefined;
  const index = bakedGeo.index;
  if (!posAttr || !index) return out;

  const buckets: Record<'FL' | 'FR' | 'RL' | 'RR', number[]> = {
    FL: [], FR: [], RL: [], RR: [],
  };

  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    // In pivot space: +X = front, -X = rear, +Z = right, -Z = left!
    const cx = (posAttr.getX(a) + posAttr.getX(b) + posAttr.getX(c)) / 3;
    const cz = (posAttr.getZ(a) + posAttr.getZ(b) + posAttr.getZ(c)) / 3;
    const isFront = cx >= 0;
    const isRight = cz >= 0;
    const key = isFront ? (isRight ? 'FR' : 'FL') : (isRight ? 'RR' : 'RL');
    buckets[key].push(a, b, c);
  }

  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    const tris = buckets[key];
    if (tris.length < 12) continue;
    // Compact ONLY the vertices actually belonging to this single wheel corner!
    const remap = new Int32Array(posAttr.count).fill(-1);
    const newIdx: number[] = [];
    const newPos: number[] = [];
    const newNorm: number[] = [];
    const newUv: number[] = [];
    const box = new THREE.Box3();
    const tmp = new THREE.Vector3();
    let vCount = 0;

    for (let i = 0; i < tris.length; i++) {
      const oldV = tris[i];
      let nv = remap[oldV];
      if (nv === -1) {
        nv = vCount++;
        remap[oldV] = nv;
        const px = posAttr.getX(oldV);
        const py = posAttr.getY(oldV);
        const pz = posAttr.getZ(oldV);
        newPos.push(px, py, pz);
        tmp.set(px, py, pz);
        box.expandByPoint(tmp);
        if (normAttr) newNorm.push(normAttr.getX(oldV), normAttr.getY(oldV), normAttr.getZ(oldV));
        if (uvAttr) newUv.push(uvAttr.getX(oldV), uvAttr.getY(oldV));
      }
      newIdx.push(nv);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
    if (normAttr) g.setAttribute('normal', new THREE.Float32BufferAttribute(newNorm, 3));
    if (uvAttr) g.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
    g.setIndex(newIdx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    out.set(key, { geo: g, box });
  }
  return out;
}

/**
 * Instantiates the user's actual Nissan Skyline GT-R R32 GLB:
 * - Scaled to exact 4.60m length, nose facing +X, bottom wheels flush at y = 0
 * - Exterior car_paint set to sleek metallic/clearcoat BLACK
 * - Glass clear enough to see the real driver inside through windows
 * - Wheel/tire/brake meshes split cleanly in BAKED pivot space (zero floating wheels!)
 */
export function instantiateR32(template: THREE.Group, isSoftwareGl: boolean): LoadedR32Asset {
  const clone = template.clone(true);
  clone.updateMatrixWorld(true);

  let bodyPaintMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null = null;
  const brakeMats: THREE.MeshStandardMaterial[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];

  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const origMat = mesh.material as THREE.MeshStandardMaterial;
    if (!origMat || !origMat.name) return;
    const mat = origMat.clone();
    mesh.material = mat;
    const mName = mat.name.toLowerCase();

    if (mName === 'car_paint') {
      const blackPaint = new THREE.MeshPhysicalMaterial({
        name: 'car_paint_black',
        color: new THREE.Color(0x0a0c12),
        metalness: 0.72,
        roughness: 0.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.6,
      });
      mesh.material = blackPaint;
      bodyPaintMat = blackPaint;
    } else if (mName === 'clear_glass') {
      const glass = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x0c192c),
        metalness: 0.1,
        roughness: 0.06,
        transparent: true,
        opacity: isSoftwareGl ? 0.26 : 0.24,
        depthWrite: false,
        transmission: 0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        side: THREE.DoubleSide,
      });
      mesh.material = glass;
      mesh.castShadow = false;
      mesh.renderOrder = 4;
    } else if (mName === 'red_glass' || mName === 'dark_red_glass') {
      mat.color.setHex(0x991111);
      mat.emissive.setHex(0xcc1111);
      mat.emissiveIntensity = 1.6;
      mat.transparent = false;
      mat.opacity = 1;
      mat.roughness = 0.15;
      brakeMats.push(mat);
    } else if (mName === 'orange_glass') {
      mat.color.setHex(0xaa5500);
      mat.emissive.setHex(0xf97316);
      mat.emissiveIntensity = 0.5;
      mat.transparent = false;
    } else if (mName === 'backlight') {
      mat.emissive.setHex(0xfff5e0);
      mat.emissiveIntensity = 0.25;
      reverseLightMats.push(mat);
    } else if (mName === 'backlight_chrome' || mName === 'mirror' || mName === 'chrome') {
      mat.metalness = 0.92;
      mat.roughness = 0.12;
      if (mName === 'backlight_chrome') {
        mat.emissive.setHex(0xdceeff);
        mat.emissiveIntensity = 0.25;
        headlightMats.push(mat);
      }
    } else if (mName === 'wheel_metal') {
      mat.color.setHex(0x3a404c);
      mat.metalness = 0.82;
      mat.roughness = 0.28;
    } else if (mName === 'rubber.001') {
      mat.color.setHex(0x111317);
      mat.metalness = 0.05;
      mat.roughness = 0.85;
    } else if (mName === 'interior') {
      mat.color.setHex(0x141820);
      mat.roughness = 0.8;
      mat.metalness = 0.08;
      mat.side = THREE.DoubleSide;
    } else if (mName === 'plastic' || mName === 'plastic.003') {
      mat.color.setHex(0x171b22);
      mat.roughness = 0.6;
    }
  });

  // Normalize car: nose faces +X, bottom sits at y = 0, exact 4.60m length
  const pivot = new THREE.Group();
  clone.rotation.y = Math.PI / 2;
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(pivot);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = 4.6 / Math.max(0.01, rawSize.x);
  clone.scale.multiplyScalar(scale);
  clone.position.set(-rawCenter.x * scale, -rawBox.min.y * scale, -rawCenter.z * scale);
  pivot.updateMatrixWorld(true);

  // Measure actual car dimensions in normalized pivot space
  const normBox = new THREE.Box3().setFromObject(pivot);
  const normSize = new THREE.Vector3();
  normBox.getSize(normSize);

  // Split wheels in BAKED pivot space (guarantees zero offset / zero flipped axes!)
  const wheelSources: Array<{ mesh: THREE.Mesh; mat: THREE.Material }> = [];
  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const mat = mesh.material as THREE.Material;
    const mn = (mat?.name || '').toLowerCase();
    if (mn === 'wheel_metal' || mn === 'rubber.001' || mn.startsWith('brake_disc')) {
      wheelSources.push({ mesh, mat });
    }
  });

  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];

  if (wheelSources.length > 0) {
    const invPivot = new THREE.Matrix4().copy(pivot.matrixWorld).invert();
    const cornerGeos: Record<'FL' | 'FR' | 'RL' | 'RR', Array<{ geo: THREE.BufferGeometry; mat: THREE.Material; cast: boolean; recv: boolean }>> = {
      FL: [], FR: [], RL: [], RR: [],
    };
    const cornerBoxes: Record<'FL' | 'FR' | 'RL' | 'RR', THREE.Box3> = {
      FL: new THREE.Box3(), FR: new THREE.Box3(), RL: new THREE.Box3(), RR: new THREE.Box3(),
    };

    for (const { mesh, mat } of wheelSources) {
      mesh.updateMatrixWorld(true);
      const toPivot = new THREE.Matrix4().multiplyMatrices(invPivot, mesh.matrixWorld);
      const baked = mesh.geometry.clone();
      baked.applyMatrix4(toPivot);
      baked.computeVertexNormals();
      const split = splitBakedWheelMesh(baked);
      baked.dispose();
      if (split.size === 4) {
        mesh.visible = false;
        for (const [k, { geo, box }] of split.entries()) {
          cornerGeos[k].push({ geo, mat, cast: mesh.castShadow, recv: mesh.receiveShadow });
          cornerBoxes[k].union(box);
        }
      }
    }

    for (const k of ['FL', 'FR', 'RL', 'RR'] as const) {
      const items = cornerGeos[k];
      if (items.length === 0) continue;
      const wCenter = new THREE.Vector3();
      cornerBoxes[k].getCenter(wCenter);

      const steerPivot = new THREE.Group();
      steerPivot.position.copy(wCenter);
      const spinPivot = new THREE.Group();
      steerPivot.add(spinPivot);

      for (const it of items) {
        it.geo.translate(-wCenter.x, -wCenter.y, -wCenter.z);
        const m = new THREE.Mesh(it.geo, it.mat);
        m.castShadow = it.cast;
        m.receiveShadow = it.recv;
        spinPivot.add(m);
      }

      pivot.add(steerPivot);
      wheels.push(spinPivot);
      if (k === 'FL' || k === 'FR') frontSteerPivots.push(steerPivot);
    }
  }

  return {
    scene: pivot,
    bodyPaintMat,
    brakeMats,
    headlightMats,
    reverseLightMats,
    wheels,
    frontSteerPivots,
    dims: {
      length: normSize.x,
      width: normSize.z,
      roofY: normBox.max.y,
      hoodY: normBox.max.y * 0.6,
    },
  };
}

/**
 * Instantiates the user's actual Gatling Minigun GLB scaled to ~1.12m, muzzle pointing +X.
 */
export function instantiateMinigun(template: THREE.Group): LoadedMinigunAsset {
  const clone = template.clone(true);
  clone.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = false;
    }
  });

  const pivot = new THREE.Group();
  clone.rotation.y = Math.PI; // barrels at -X -> point +X
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = 1.12 / Math.max(0.01, size.x);
  clone.scale.multiplyScalar(scale);
  clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  return { scene: pivot };
}

/**
 * Instantiates the user's actual downloaded Landmine GLB scaled to 1.1m diameter,
 * sitting flush on the tarmac at y = 0.0!
 */
export function instantiateLandmine(template: THREE.Group): LoadedLandmineAsset {
  const clone = template.clone(true);
  let emissiveMat: THREE.MeshStandardMaterial | null = null;
  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const m = child as THREE.Mesh;
    m.castShadow = true;
    m.receiveShadow = true;
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    mat.emissive.setHex(0xff2424);
    mat.emissiveIntensity = 1.4;
    m.material = mat;
    emissiveMat = mat;
  });

  const pivot = new THREE.Group();
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = 1.15 / Math.max(0.01, Math.max(size.x, size.z));
  clone.scale.multiplyScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  return { scene: pivot, emissiveMat };
}

/**
 * Instantiates the compressed Flak Cannon with ADATS Missiles GLB upright,
 * pedestal ring centered at (0, 0, 0) for true yaw tracking, bottom flush at y = 0,
 * twin cannon barrels pointing +X, full 1024x1024 PBR maps intact.
 */
export function instantiateFlakAdatsTurret(template: THREE.Group): LoadedRoofGunAsset {
  const clone = template.clone(true);
  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const m = child as THREE.Mesh;
    m.castShadow = true;
    m.receiveShadow = true;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const cloned = mats.map((orig) => {
      if (!orig) return orig;
      const mat = (orig as THREE.MeshStandardMaterial).clone();
      mat.side = THREE.DoubleSide;
      mat.envMapIntensity = 1.05;
      if (mat.normalMap) {
        mat.normalScale.set(1.0, 1.0);
      }
      if (mat.aoMap && m.geometry.attributes.uv) {
        mat.aoMapIntensity = 0.85;
      }
      return mat;
    });
    m.material = Array.isArray(m.material) ? cloned : cloned[0];
  });

  // Raw model is Z-up with twin flak barrels pointing -Y:
  //   orientGroup: +Z up -> +Y up (barrels become +Z)
  //   turnGroup:   +Z -> +X forward (width stays along Z, handedness preserved)
  const orientGroup = new THREE.Group();
  orientGroup.rotation.x = -Math.PI / 2;
  orientGroup.add(clone);

  const turnGroup = new THREE.Group();
  turnGroup.rotation.y = Math.PI / 2;
  turnGroup.add(orientGroup);

  const pivot = new THREE.Group();
  pivot.name = 'flak_adats_turret';
  pivot.add(turnGroup);
  pivot.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(pivot);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  // Measure the pedestal ring center so yaw rotation spins cleanly on the roof mount
  const pedestalNode = clone.getObjectByName('turret_pedestal');
  let pedCenterX = 0;
  let pedCenterZ = 0;
  let pedMinY = rawBox.min.y;
  if (pedestalNode) {
    const pBox = new THREE.Box3().setFromObject(pedestalNode);
    const pCenter = new THREE.Vector3();
    pBox.getCenter(pCenter);
    pedCenterX = pCenter.x;
    pedCenterZ = pCenter.z;
    pedMinY = pBox.min.y;
  }

  // Scale cleanly to 1.48m overall turret width (hugs the ~1.85m R32 GT-R roof!)
  const targetWidth = 1.48;
  const scale = targetWidth / Math.max(0.01, rawSize.z);
  turnGroup.scale.multiplyScalar(scale);
  turnGroup.position.set(
    -pedCenterX * scale,
    -pedMinY * scale,
    -pedCenterZ * scale
  );
  pivot.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(pivot);

  // Exact twin cannon muzzle positions in scaled turret space
  // (raw barrels sit at x = ±3.8, y = -11.94, z ≈ 4.1 above pedestal bottom z = 1.30)
  return {
    scene: pivot,
    barrelOffsetX: finalBox.max.x,
    barrelOffsetZ: 3.8 * scale,
    muzzleY: Math.max(0.2, (4.1 - 1.3) * scale),
  };
}

/**
 * Instantiates the user's actual primary Godzilla GLB (131 bones + embedded 9.96s animation!)
 * with live foot/toe & collapse bone references for exact ground clamping.
 */
export function instantiateGodzilla(
  template: THREE.Group,
  clips: THREE.AnimationClip[]
): LoadedGodzillaAsset {
  const clone = SkeletonUtils.clone(template) as THREE.Group;
  clone.updateMatrixWorld(true);

  const materials: THREE.MeshStandardMaterial[] = [];

  const findBone = (pattern: RegExp): THREE.Object3D | null => {
    let found: THREE.Object3D | null = null;
    clone.traverse((obj) => {
      if (!found && pattern.test(obj.name)) found = obj;
    });
    return found;
  };

  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((orig) => {
      const m = (orig as THREE.MeshStandardMaterial).clone();
      m.emissive.setHex(m.emissiveMap ? 0x28b8ff : 0x0ea5e9);
      m.emissiveIntensity = 0.65;
      m.roughness = Math.min(0.88, m.roughness || 0.72);
      materials.push(m);
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  // Normalize Godzilla: face +X, height = 36m, feet grounded at y = 0
  const pivot = new THREE.Group();
  clone.rotation.y = Math.PI / 2;
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const targetHeight = 48.0;
  const scale = targetHeight / Math.max(0.01, size.y);
  clone.scale.multiplyScalar(scale);
  clone.position.set(
    -center.x * scale * 0.25,
    -box.min.y * scale,
    -center.z * scale
  );
  pivot.updateMatrixWorld(true);

  const bones = {
    head: findBone(/headJA_JNT/i),
    jaw: findBone(/jawJA_JNT/i),
    neck: findBone(/neckJB_JNT|neckJA_JNT/i),
    spine: findBone(/spineJD_JNT|spineJC_JNT/i),
    tail: findBone(/tailJA_JNT/i),
    tailMid: findBone(/tailJAG_JNT|tailJAF_JNT|tailJAE_JNT/i),
    leftFoot: findBone(/l_footJA_JNT/i),
    leftToes: findBone(/l_toesJA_JNT/i),
    rightFoot: findBone(/r_footJA_JNT/i),
    rightToes: findBone(/r_toesJA_JNT/i),
  };

  const groundSamples = [bones.leftToes, bones.rightToes, bones.leftFoot, bones.rightFoot].filter(
    (b): b is THREE.Object3D => b !== null
  );
  const collapseSamples = [
    bones.head,
    bones.neck,
    bones.spine,
    bones.leftFoot,
    bones.rightFoot,
    bones.tail,
    bones.tailMid,
  ].filter((b): b is THREE.Object3D => b !== null);

  return { scene: pivot, clips, materials, bones, groundSamples, collapseSamples };
}

/**
 * Applies a world-space rotation delta onto a bone regardless of FBX/Sketchfab
 * parent rotations or scale factors!
 */
const _tmpWorldQ = new THREE.Quaternion();
const _tmpDeltaQ = new THREE.Quaternion();
const _tmpParentQ = new THREE.Quaternion();
const _tmpAxisLocal = new THREE.Vector3();

function rotateBoneAroundPivotAxis(
  bone: THREE.Object3D | null,
  pivot: THREE.Object3D,
  pivotAxis: THREE.Vector3,
  angleRad: number
): void {
  if (!bone || !bone.parent) return;
  pivot.updateMatrixWorld(true);
  // Convert axis from pivot space -> bone parent space
  pivot.getWorldQuaternion(_tmpWorldQ);
  _tmpAxisLocal.copy(pivotAxis).normalize().applyQuaternion(_tmpWorldQ);
  bone.parent.getWorldQuaternion(_tmpParentQ);
  _tmpAxisLocal.applyQuaternion(_tmpParentQ.invert()).normalize();
  // Convert delta into bone's local orientation
  _tmpDeltaQ.setFromAxisAngle(_tmpAxisLocal, angleRad);
  bone.quaternion.premultiply(_tmpDeltaQ);
  bone.updateMatrixWorld(true);
}

/**
 * Instantiates the user's actual rigged human race driver GLB (83 bones!)
 * using WORLD-SPACE quaternion deltas & EXACT Hips_01 seat alignment so he
 * sits cleanly INSIDE the black R32 right-hand-drive cabin (never sideways,
 * never poking through the hood or roof!).
 */
export function instantiateDriver(template: THREE.Group): LoadedDriverAsset {
  const clone = SkeletonUtils.clone(template) as THREE.Group;
  clone.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = false;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
  });

  const findBone = (pattern: RegExp): THREE.Object3D | null => {
    let found: THREE.Object3D | null = null;
    clone.traverse((obj) => {
      if (!found && pattern.test(obj.name)) found = obj;
    });
    return found;
  };

  const bones = {
    hips: findBone(/^Hips_01$/i),
    spine: findBone(/^Spine_02$/i),
    spine1: findBone(/^Spine1_03$/i),
    spine2: findBone(/^Spine2_04$/i),
    neck: findBone(/^Neck_05$/i),
    head: findBone(/^Head_06$/i),
    leftArm: findBone(/^LeftArm/i),
    leftForeArm: findBone(/^LeftForeArm/i),
    rightArm: findBone(/^RightArm/i),
    rightForeArm: findBone(/^RightForeArm/i),
    leftUpLeg: findBone(/^LeftUpLeg/i),
    leftLeg: findBone(/^LeftLeg/i),
    rightUpLeg: findBone(/^RightUpLeg/i),
    rightLeg: findBone(/^RightLeg/i),
  };

  const pivot = new THREE.Group();
  clone.rotation.y = Math.PI / 2; // facing +Z -> +X
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const size = new THREE.Vector3();
  box.getSize(size);
  // Compact racing-seated scale so helmet sits cleanly under the 1.29m R32 roof!
  const scale = 1.46 / Math.max(0.01, size.y);
  clone.scale.multiplyScalar(scale);
  pivot.updateMatrixWorld(true);

  // Use WORLD axes in pivot space: +X forward, +Y up, +Z right!
  // Right-hand rule around +Z: positive rotates +Y -> -X (back), negative rotates +Y -> +X (forward)!
  // So for thighs hanging straight down (-Y), rotating around +Z by +1.42 swings them FORWARD (+X)!
  const AXIS_RIGHT = new THREE.Vector3(0, 0, 1);
  const AXIS_UP = new THREE.Vector3(0, 1, 0);

  // Seated legs: thighs horizontal forward (+X), shins straight down into footwell!
  rotateBoneAroundPivotAxis(bones.leftUpLeg, pivot, AXIS_RIGHT, 1.42);
  rotateBoneAroundPivotAxis(bones.rightUpLeg, pivot, AXIS_RIGHT, 1.42);
  rotateBoneAroundPivotAxis(bones.leftLeg, pivot, AXIS_RIGHT, -1.32);
  rotateBoneAroundPivotAxis(bones.rightLeg, pivot, AXIS_RIGHT, -1.32);

  // Slight sporty torso recline
  rotateBoneAroundPivotAxis(bones.spine, pivot, AXIS_RIGHT, 0.14);
  rotateBoneAroundPivotAxis(bones.head, pivot, AXIS_RIGHT, -0.1);

  // Arms forward toward the R32 steering wheel (from down-ish A-pose -> forward +X!)
  rotateBoneAroundPivotAxis(bones.leftArm, pivot, AXIS_RIGHT, 0.85);
  rotateBoneAroundPivotAxis(bones.rightArm, pivot, AXIS_RIGHT, 0.85);
  rotateBoneAroundPivotAxis(bones.leftArm, pivot, AXIS_UP, -0.18);
  rotateBoneAroundPivotAxis(bones.rightArm, pivot, AXIS_UP, 0.18);
  rotateBoneAroundPivotAxis(bones.leftForeArm, pivot, AXIS_RIGHT, 0.35);
  rotateBoneAroundPivotAxis(bones.rightForeArm, pivot, AXIS_RIGHT, 0.35);

  pivot.updateMatrixWorld(true);

  // Align driver's ACTUAL Hips_01 world position precisely onto the R32 RHD seat!
  if (bones.hips) {
    const hipW = new THREE.Vector3();
    bones.hips.getWorldPosition(hipW);
    const targetSeatX = -0.26;
    const targetSeatY = 0.44;
    const targetSeatZ = 0.34; // Right-hand-drive side of the R32!
    clone.position.set(
      clone.position.x + (targetSeatX - hipW.x),
      clone.position.y + (targetSeatY - hipW.y),
      clone.position.z + (targetSeatZ - hipW.z)
    );
    pivot.updateMatrixWorld(true);
  }

  const restPose = new Map<THREE.Object3D, THREE.Quaternion>();
  for (const b of Object.values(bones)) {
    if (b) restPose.set(b, b.quaternion.clone());
  }

  return { scene: pivot, bones, restPose };
}

/**
 * Samples decoded world-space vertex Y coordinates to find the dominant flat
 * apron/tarmac elevation so large multi-mesh airport GLBs sit flush on the ground.
 */
function findDominantGroundY(obj: THREE.Object3D): number {
  const tmp = new THREE.Vector3();
  const hist = new Map<number, number>();
  const rawBox = new THREE.Box3().setFromObject(obj);
  const spanY = Math.max(0.01, rawBox.max.y - rawBox.min.y);
  const bucketSize = Math.max(0.02, spanY / 160);

  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 900));
    for (let i = 0; i < pos.count; i += step) {
      tmp.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const bucket = Math.round(tmp.y / bucketSize) * bucketSize;
      hist.set(bucket, (hist.get(bucket) ?? 0) + 1);
    }
  });

  // Pick the most frequent Y bucket in the lower half of the model (the tarmac plane!)
  const maxAllowed = rawBox.min.y + spanY * 0.45;
  let bestY = rawBox.min.y;
  let bestCount = -1;
  for (const [y, cnt] of hist.entries()) {
    if (y <= maxAllowed && cnt > bestCount) {
      bestCount = cnt;
      bestY = y;
    }
  }
  return bestY;
}

export function instantiateInternationalAirport(
  template: THREE.Group,
  maxSpanX = 1180,
  maxSpanZ = 970
): { group: THREE.Group; size: THREE.Vector3 } {
  const clone = template.clone(true);
  clone.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(clone);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  // Exact 1:1 human scale derived from the GLB's ATC tower (~55m), terminals (~25m),
  // and parked commercial airliners (~40m) relative to the 4.60m R32 GT-R!
  const scale = Math.min(
    maxSpanX / Math.max(1, rawSize.x),
    maxSpanZ / Math.max(1, rawSize.z)
  );
  const groundY = findDominantGroundY(clone);

  const pivot = new THREE.Group();
  clone.scale.multiplyScalar(scale);
  clone.position.set(
    -rawCenter.x * scale,
    -groundY * scale + 0.04,
    -rawCenter.z * scale
  );
  pivot.add(clone);

  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned = mats.map((orig) => {
      if (!orig) return orig;
      const m = (orig as THREE.MeshStandardMaterial).clone();
      m.side = THREE.DoubleSide;
      if (!m.map && /merged/i.test(m.name || '')) {
        m.color.setHex(0x4b5563);
        m.roughness = 0.62;
        m.metalness = 0.12;
        m.envMapIntensity = 1.2;
      } else {
        const mn = `${m.name || ''} ${mesh.name || ''}`.toLowerCase();
        const isGlassOrMetal = /glass|window|metal|steel|roof|alu/.test(mn);
        if (m.roughness !== undefined) {
          m.roughness = isGlassOrMetal
            ? Math.max(0.18, Math.min(0.45, (m.roughness || 0.45) * 0.72))
            : Math.max(0.32, Math.min(0.76, (m.roughness || 0.68) * 0.82));
        }
        if (m.metalness !== undefined) {
          m.metalness = isGlassOrMetal ? Math.max(0.28, Math.min(0.65, m.metalness || 0.35)) : Math.min(0.32, m.metalness || 0.1);
        }
        m.envMapIntensity = isGlassOrMetal ? 1.45 : 1.18;
      }
      if (m.transparent && m.opacity < 0.95) {
        m.depthWrite = false;
      }
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    const mb = new THREE.Box3().setFromObject(mesh);
    const ms = new THREE.Vector3();
    mb.getSize(ms);
    mesh.castShadow = ms.y > 4 && ms.x < 450;
    mesh.receiveShadow = true;
  });

  // Solid dark-asphalt foundation pad directly beneath the GLB to fill outer cutout voids cleanly
  const finalSize = rawSize.multiplyScalar(scale);
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(finalSize.x * 1.01, finalSize.z * 1.01),
    new THREE.MeshStandardMaterial({ color: 0x18212b, roughness: 0.92, metalness: 0.05 })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = -0.06;
  pad.receiveShadow = true;
  pad.name = '__foundation_pad';
  pivot.add(pad);

  return { group: pivot, size: finalSize };
}

export function instantiateBeaverAirport(
  template: THREE.Group,
  maxSpanX = 794,
  maxSpanZ = 952,
  rockOverrides?: { map?: THREE.Texture; bumpMap?: THREE.Texture }
): { group: THREE.Group; size: THREE.Vector3 } {
  const clone = template.clone(true);
  clone.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(clone);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  // Exact 1:1 human scale for Beaver County GA Airport (~700m twin runways,
  // ~11m hangars, ~23m control tower, natural drivable hills & river valley!).
  const scaleXZ = Math.min(
    maxSpanX / Math.max(1, rawSize.x),
    maxSpanZ / Math.max(1, rawSize.z)
  );
  const scaleY = scaleXZ * (14.0 / 18.0);
  const pivot = new THREE.Group();
  clone.scale.set(scaleXZ, scaleY, scaleXZ);
  clone.position.set(-rawCenter.x * scaleXZ, 0.06, -rawCenter.z * scaleXZ);
  pivot.add(clone);

  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const isFakePerimeterWall = mats.some((orig) => {
      const n = (orig as THREE.MeshStandardMaterial | undefined)?.name || '';
      return /^xray2b_85$/i.test(n);
    });
    if (isFakePerimeterWall) {
      // xray2b_85 is a 30–42m tall bright tan cobblestone backdrop wall floating above grass
      // (0 flat ground tris, cuts straight across North Bridge at X=1483..1523 and clips perimeter fences).
      mesh.visible = false;
      mesh.userData.ignoreCollider = true;
      return;
    }
    const cloned = mats.map((orig) => {
      if (!orig) return orig;
      const m = (orig as THREE.MeshStandardMaterial).clone();
      const mn = `${m.name || ''} ${mesh.name || ''}`.toLowerCase();
      m.side = THREE.DoubleSide;
      m.roughness = 0.62;
      m.metalness = 0.1;
      m.envMapIntensity = 1.15;
      if (!m.map) {
        // Untextured terrain mesh (Merged_materials) rendered pure white in source GLB —
        // skin it with dark wet coastal granite rock so canyon cliffs blend seamlessly!
        m.color.setHex(0x6e7b8a);
        if (rockOverrides?.map) m.map = rockOverrides.map;
        if (rockOverrides?.bumpMap) {
          m.bumpMap = rockOverrides.bumpMap;
          m.bumpScale = 1.25;
        }
        m.roughness = 0.74;
        m.metalness = 0.08;
        m.envMapIntensity = 1.05;
        m.needsUpdate = true;
      } else if (m.transparent || /palm|shrub|plant|fence|wire|mesh/.test(mn)) {
        m.alphaTest = 0.35;
        m.transparent = false;
      }
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    mesh.castShadow = false;
    mesh.receiveShadow = true;
  });

  const finalSize = new THREE.Vector3(rawSize.x * scaleXZ, rawSize.y * scaleY, rawSize.z * scaleXZ);
  return { group: pivot, size: finalSize };
}

/**
 * Indexes all 27 extracted Beaver County 3D models by name for zero-cost cloning.
 */
export function buildBeaverAssetCatalog(template: THREE.Group): Map<string, THREE.Object3D> {
  const catalog = new Map<string, THREE.Object3D>();
  template.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj.children.length > 0 && obj !== template)) {
      if (obj.name && !catalog.has(obj.name)) {
        // Store top-level asset nodes only (direct children of scene root)
        if (obj.parent === template) {
          catalog.set(obj.name, obj);
        }
      }
    }
  });
  return catalog;
}

/**
 * Clones a single extracted Beaver County 3D model, normalizes it with bottom at y=0,
 * oriented along +X if requested, and scales by either targetHeight or targetLength.
 */
export function instantiateBeaverAsset(
  catalog: Map<string, THREE.Object3D>,
  name: string,
  targetSize: number,
  fitMode: 'height' | 'maxSpan' | 'lengthX' = 'height',
  opts?: { rotY?: number; castShadow?: boolean; alphaTest?: boolean }
): THREE.Group | null {
  const src = catalog.get(name);
  if (!src) return null;
  const clone = src.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, opts?.rotY ?? 0, 0);
  clone.scale.set(1, 1, 1);

  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    mesh.castShadow = opts?.castShadow ?? true;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const fixed = mats.map((orig) => {
      if (!orig) return orig;
      const m = orig as THREE.MeshStandardMaterial;
      m.side = THREE.DoubleSide;
      if (opts?.alphaTest || m.alphaTest > 0) {
        m.alphaTest = 0.35;
        m.transparent = false;
      }
      if (m.roughness !== undefined && m.roughness < 0.35) m.roughness = 0.55;
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? fixed : fixed[0];
  });

  const pivot = new THREE.Group();
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const denom =
    fitMode === 'height'
      ? size.y
      : fitMode === 'lengthX'
      ? Math.max(size.x, size.z)
      : Math.max(size.x, size.y, size.z);
  const scale = targetSize / Math.max(0.001, denom);
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  return pivot;
}

export function instantiateCessna(template: THREE.Group): THREE.Group {
  const clone = template.clone(true);
  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned = mats.map((orig) => {
      if (!orig) return orig;
      const m = (orig as THREE.MeshStandardMaterial).clone();
      m.side = THREE.DoubleSide;
      if (m.transparent && m.opacity < 0.9) {
        m.roughness = 0.12;
        m.metalness = 0.25;
      } else {
        m.roughness = Math.min(0.65, m.roughness || 0.42);
        m.metalness = Math.min(0.4, m.metalness || 0.18);
      }
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
  });

  const pivot = new THREE.Group();
  clone.rotation.y = Math.PI / 2;
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const wingSpan = Math.max(size.z, size.x);
  const scale = 11.8 / Math.max(0.01, wingSpan);
  clone.scale.multiplyScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  return pivot;
}

/**
 * Instantiates the compressed Scaniverse airport_fuel_truck.glb normalized to 7.4m length,
 * front cab facing +X, bottom tires sitting flush at y = 0, lit with PBR storm shading.
 */
export function instantiateFuelTruck(template: THREE.Group): THREE.Group {
  const clone = template.clone(true);
  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.geometry.attributes.normal) {
      mesh.geometry.computeVertexNormals();
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned = mats.map((orig) => {
      if (!orig) return orig;
      const src = orig as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshStandardMaterial({
        name: src.name || 'fuel_truck_mat',
        color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
        map: src.map || null,
        roughness: 0.34,
        metalness: 0.32,
        envMapIntensity: 1.35,
        side: THREE.DoubleSide,
      });
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
  });

  const pivot = new THREE.Group();
  clone.rotation.y = Math.PI; // raw cab faces -X -> align front cab to +X
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Real airport Jet-A fuel tanker scale relative to 4.6m R32 & 48m Godzilla (~12.8m L × 3.6m W × 3.25m H)
  const targetLen = 12.8;
  const scale = targetLen / Math.max(0.01, size.x);
  clone.scale.multiplyScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  return pivot;
}

/**
 * Instantiates the compressed airport_tower.glb (full-res 2K facade textures, PBR materials,
 * ultra-high-poly hidden chairs/monitors stripped) normalized to targetHeight meters,
 * base flush at y = 0, with reflective tinted control-cab glass and a top red aviation beacon.
 */
export function instantiateAirportTower(
  template: THREE.Group,
  targetHeight = 58
): { group: THREE.Group; beacon: THREE.Mesh; size: THREE.Vector3 } {
  const clone = template.clone(true);
  clone.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.geometry.attributes.normal) {
      mesh.geometry.computeVertexNormals();
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const tuned = mats.map((orig) => {
      if (!orig) return orig;
      const src = orig as THREE.MeshStandardMaterial;
      const name = (src.name || '').toLowerCase();
      const isGlass =
        src.transparent ||
        name.includes('01_-_default') ||
        name.includes('14_-_default') ||
        mesh.name.toLowerCase().includes('glass');
      const isScreen = name.includes('material_35');
      const isAntenna = name.includes('anten');

      if (isGlass) {
        mesh.castShadow = false;
        return new THREE.MeshStandardMaterial({
          name: src.name || 'tower_cab_glass',
          color: new THREE.Color(0x1f4f80),
          emissive: new THREE.Color(0x38bdf8),
          emissiveIntensity: 0.28,
          roughness: 0.14,
          metalness: 0.35,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          envMapIntensity: 1.25,
        });
      }
      if (isScreen) {
        return new THREE.MeshStandardMaterial({
          name: src.name || 'tower_screen',
          color: new THREE.Color(0x38bdf8),
          emissive: new THREE.Color(0x0ea5e9),
          emissiveIntensity: 0.85,
          roughness: 0.25,
          metalness: 0.15,
          side: THREE.DoubleSide,
        });
      }

      const m = new THREE.MeshStandardMaterial({
        name: src.name || 'tower_mat',
        color: src.color ? src.color.clone() : new THREE.Color(0xdbe3ec),
        map: src.map || null,
        roughness: isAntenna ? 0.38 : src.roughness ?? 0.68,
        metalness: isAntenna ? 0.72 : src.metalness ?? 0.15,
        envMapIntensity: 0.8,
        side: THREE.DoubleSide,
      });
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? tuned : tuned[0];
  });

  const pivot = new THREE.Group();
  pivot.name = 'hero_airport_tower';
  pivot.add(clone);
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  box.getSize(rawSize);
  box.getCenter(rawCenter);

  const scale = targetHeight / Math.max(0.01, rawSize.y);
  clone.scale.multiplyScalar(scale);
  clone.position.set(-rawCenter.x * scale, -box.min.y * scale, -rawCenter.z * scale);
  pivot.updateMatrixWorld(true);

  // Measure final scaled size so callers can check exact footprint in meters
  const finalBox = new THREE.Box3().setFromObject(pivot);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  // Add blinking red aviation obstruction beacon atop the tallest spire
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), beaconMat);
  beacon.position.set(0, finalBox.max.y + 0.35, 0);
  pivot.add(beacon);

  return { group: pivot, beacon, size: finalSize };
}

export type ServiceVanKind = 'police' | 'mail' | 'fire' | 'transport';

interface VanBakedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export type ServiceVanCatalog = Map<ServiceVanKind, { parts: VanBakedPart[]; size: THREE.Vector3 }>;

/**
 * Extracts all 4 distinct vehicles from van_services_pack.glb (Police, Mail, Fire, Transport),
 * baking transforms to Float32 buffers, dropping flat Shadow decals, auto-aligning headlights
 * toward +X, tuning stormy-night PBR lights/glass, and seating wheels flush at y = 0.
 */
export function extractVanServiceCatalog(template: THREE.Group): ServiceVanCatalog {
  template.updateMatrixWorld(true);
  const catalog: ServiceVanCatalog = new Map();

  const specs: Array<{ kind: ServiceVanKind; match: RegExp }> = [
    { kind: 'police', match: /^(CarBodyPolice|SteeringWheel|WheelRL|WheelRL\.001|WheelRL\.002|WheelRL\.003)(_|$)/i },
    { kind: 'mail', match: /^(CarBodyMailVan|SteeringWheel\.001|WheelRL\.004|WheelRL\.005|WheelRL\.006|WheelRL\.007)(_|$)/i },
    { kind: 'fire', match: /^(CarBodyFireVan|SteeringWheel\.002|WheelRL\.008|WheelRL\.009|WheelRL\.010|WheelRL\.011)(_|$)/i },
    { kind: 'transport', match: /^(CarBodyMailVan\.001|SteeringWheel\.003|WheelRL\.012|WheelRL\.013|WheelRL\.014|WheelRL\.015)(_|$)/i },
  ];

  // Match exact parent group names (avoid CarBodyMailVan matching CarBodyMailVan.001!)
  const findVanKind = (mesh: THREE.Mesh): ServiceVanKind | null => {
    const pName = mesh.parent?.name || '';
    if (pName === 'CarBodyPolice' || pName === 'SteeringWheel' || /^WheelRL(\.00[1-3])?$/.test(pName)) return 'police';
    if (pName === 'CarBodyMailVan' || pName === 'SteeringWheel.001' || /^WheelRL\.00[4-7]$/.test(pName)) return 'mail';
    if (pName === 'CarBodyFireVan' || pName === 'SteeringWheel.002' || /^WheelRL\.0(0[89]|1[01])$/.test(pName)) return 'fire';
    if (pName === 'CarBodyMailVan.001' || pName === 'SteeringWheel.003' || /^WheelRL\.01[2-5]$/.test(pName)) return 'transport';
    void specs;
    return null;
  };

  const buckets = new Map<ServiceVanKind, Array<{ mesh: THREE.Mesh; matName: string }>>();
  template.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const kind = findVanKind(mesh);
    if (!kind) return;
    const origMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    let list = buckets.get(kind);
    if (!list) {
      list = [];
      buckets.set(kind, list);
    }
    list.push({ mesh, matName: `${origMat?.name || ''} ${mesh.name}`.toLowerCase() });
  });

  const tmpV = new THREE.Vector3();
  const makeStyledMat = (orig: THREE.MeshStandardMaterial): THREE.Material => {
    const mn = (orig?.name || '').toLowerCase();
    const m = orig.clone();
    m.side = THREE.DoubleSide;
    if (mn === 'glass') {
      return new THREE.MeshPhysicalMaterial({
        name: 'van_glass',
        color: new THREE.Color(0x0c1a2e),
        metalness: 0.25,
        roughness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      });
    }
    if (mn === 'lightw') {
      m.emissive.setHex(0xeaf4ff);
      m.emissiveIntensity = 1.6;
      m.roughness = 0.2;
    } else if (mn === 'lightr') {
      m.emissive.setHex(0xff2424);
      m.emissiveIntensity = 1.5;
      m.roughness = 0.2;
    } else if (mn === 'lightb') {
      m.emissive.setHex(0x2563eb);
      m.emissiveIntensity = 2.0;
      m.roughness = 0.15;
    } else if (mn === 'lighto') {
      m.emissive.setHex(0xf59e0b);
      m.emissiveIntensity = 1.3;
      m.roughness = 0.2;
    } else if (mn.includes('paint')) {
      m.roughness = 0.34;
      m.metalness = 0.25;
      m.envMapIntensity = 1.15;
    } else if (mn === 'rubber') {
      m.roughness = 0.88;
      m.metalness = 0.05;
    } else if (mn === 'rim') {
      m.roughness = 0.25;
      m.metalness = 0.8;
    }
    return m;
  };

  for (const [kind, entries] of buckets.entries()) {
    const rawParts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material; isTail: boolean; isHead: boolean }> = [];
    const box = new THREE.Box3();
    let headSum = new THREE.Vector3();
    let headN = 0;
    let tailSum = new THREE.Vector3();
    let tailN = 0;

    for (const { mesh, matName } of entries) {
      const srcPos = mesh.geometry.attributes.position;
      if (!srcPos) continue;
      const srcUv = mesh.geometry.attributes.uv;
      const vCount = srcPos.count;
      const fPos = new Float32Array(vCount * 3);
      for (let i = 0; i < vCount; i++) {
        tmpV.set(srcPos.getX(i), srcPos.getY(i), srcPos.getZ(i)).applyMatrix4(mesh.matrixWorld);
        fPos[i * 3] = tmpV.x;
        fPos[i * 3 + 1] = tmpV.y;
        fPos[i * 3 + 2] = tmpV.z;
        box.expandByPoint(tmpV);
        if (matName.includes('lightr')) {
          tailSum.add(tmpV);
          tailN++;
        } else if (matName.includes('lightw')) {
          headSum.add(tmpV);
          headN++;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
      if (srcUv) {
        const fUv = new Float32Array(vCount * 2);
        for (let i = 0; i < vCount; i++) {
          fUv[i * 2] = srcUv.getX(i);
          fUv[i * 2 + 1] = srcUv.getY(i);
        }
        g.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
      }
      if (mesh.geometry.index) {
        const idx = new Uint32Array(mesh.geometry.index.count);
        for (let i = 0; i < mesh.geometry.index.count; i++) idx[i] = mesh.geometry.index.getX(i);
        g.setIndex(new THREE.BufferAttribute(idx, 1));
      }
      g.computeVertexNormals();
      const origMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      rawParts.push({
        geo: g,
        mat: makeStyledMat(origMat),
        isTail: matName.includes('lightr'),
        isHead: matName.includes('lightw'),
      });
    }

    if (rawParts.length === 0 || box.isEmpty()) continue;

    // Auto-orient van so its front (away from taillights / toward headlights) faces +X!
    const center = new THREE.Vector3();
    box.getCenter(center);
    let rotY = 0;
    if (tailN > 0 && headN > 0) {
      tailSum.divideScalar(tailN);
      headSum.divideScalar(headN);
      const fwdX = headSum.x - tailSum.x;
      const fwdZ = headSum.z - tailSum.z;
      rotY = Math.atan2(fwdZ, fwdX); // rotating by +rotY in Three.js Y-up maps +Z -> +X correctly via negative yaw
    }
    const rawSize = new THREE.Vector3();
    box.getSize(rawSize);
    if (rotY === 0 && rawSize.z > rawSize.x) {
      rotY = Math.PI / 2;
    }

    const fixM = new THREE.Matrix4()
      .makeRotationY(rotY)
      .multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));

    const finalBox = new THREE.Box3();
    const parts: VanBakedPart[] = rawParts.map((rp) => {
      rp.geo.applyMatrix4(fixM);
      rp.geo.computeBoundingBox();
      rp.geo.computeBoundingSphere();
      if (rp.geo.boundingBox) finalBox.union(rp.geo.boundingBox);
      return { geometry: rp.geo, material: rp.mat };
    });
    const finalSize = new THREE.Vector3();
    finalBox.getSize(finalSize);
    catalog.set(kind, { parts, size: finalSize });
  }

  return catalog;
}

/**
 * Instantiates one extracted service van scaled cleanly to targetLen (front +X, tires flush y = 0).
 */
export function instantiateServiceVan(
  catalog: ServiceVanCatalog,
  kind: ServiceVanKind,
  targetLen = 6.4
): THREE.Group | null {
  const entry = catalog.get(kind);
  if (!entry) return null;
  const g = new THREE.Group();
  const s = targetLen / Math.max(0.01, Math.max(entry.size.x, entry.size.z));
  for (const part of entry.parts) {
    const m = new THREE.Mesh(part.geometry, part.material);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  g.scale.setScalar(s);
  return g;
}

export interface HeroMountainPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

/**
 * Extracts the single joined mesh from hero_mountain.glb, bakes its Y-up world transform,
 * centers XZ at 0, shifts its base flush to y = 0, and normalizes to radius 1 (XZ in [-1, 1])
 * and height 1 (Y in [0, 1]) so varied InstancedMesh scales map directly to real meters.
 */
export function extractHeroMountainPart(template: THREE.Group): HeroMountainPart | null {
  template.updateMatrixWorld(true);
  let targetMesh: THREE.Mesh | null = null;
  template.traverse((child) => {
    if (!targetMesh && (child as THREE.Mesh).isMesh) {
      targetMesh = child as THREE.Mesh;
    }
  });
  if (!targetMesh) return null;

  const mesh = targetMesh as THREE.Mesh;
  const srcGeo = mesh.geometry;
  const srcPos = srcGeo.attributes.position;
  const srcUv = srcGeo.attributes.uv;
  if (!srcPos) return null;

  // Dequantize normalized Int16/Uint16/Int8 Meshopt attributes into clean Float32 buffers
  // before applying non-uniform matrix scaling (prevents Int16 clamping & black Int8 normals!).
  const vCount = srcPos.count;
  const fPos = new Float32Array(vCount * 3);
  const tmp = new THREE.Vector3();
  const box = new THREE.Box3();
  for (let i = 0; i < vCount; i++) {
    tmp.set(srcPos.getX(i), srcPos.getY(i), srcPos.getZ(i)).applyMatrix4(mesh.matrixWorld);
    fPos[i * 3] = tmp.x;
    fPos[i * 3 + 1] = tmp.y;
    fPos[i * 3 + 2] = tmp.z;
    box.expandByPoint(tmp);
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const sx = 2 / Math.max(0.001, size.x);
  const sy = 1 / Math.max(0.001, size.y);
  const sz = 2 / Math.max(0.001, size.z);
  for (let i = 0; i < vCount; i++) {
    fPos[i * 3] = (fPos[i * 3] - center.x) * sx;
    fPos[i * 3 + 1] = (fPos[i * 3 + 1] - box.min.y) * sy;
    fPos[i * 3 + 2] = (fPos[i * 3 + 2] - center.z) * sz;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  if (srcUv) {
    const fUv = new Float32Array(vCount * 2);
    for (let i = 0; i < vCount; i++) {
      fUv[i * 2] = srcUv.getX(i);
      fUv[i * 2 + 1] = srcUv.getY(i);
    }
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  }
  if (srcGeo.index) {
    const idxArr = new Uint32Array(srcGeo.index.count);
    for (let i = 0; i < srcGeo.index.count; i++) idxArr[i] = srcGeo.index.getX(i);
    geometry.setIndex(new THREE.BufferAttribute(idxArr, 1));
  }

  geometry.computeVertexNormals();
  // Ensure mountain winding normals point skyward (+Y) so DoubleSide never shades dark
  const norm = geometry.attributes.normal;
  let sumNy = 0;
  for (let i = 0; i < norm.count; i++) sumNy += norm.getY(i);
  if (sumNy < 0 && geometry.index) {
    const arr = geometry.index.array as Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const t = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = t;
    }
    geometry.index.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const rawMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const material = new THREE.MeshStandardMaterial({
    name: 'hero_mountain_mat',
    map: rawMat.map || null,
    normalMap: rawMat.normalMap || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: null,
    metalnessMap: null,
    aoMap: null,
    color: 0xffffff,
    metalness: 0.0,
    roughness: 0.88,
    envMapIntensity: 0.95,
    side: THREE.DoubleSide,
    fog: true,
  });

  return { geometry, material };
}

export interface RampTemplatePart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

/**
 * Safely dequantizes a Meshopt-compressed GLB mesh into a clean Float32 BufferGeometry
 * baked into world space, preserving full-resolution PBR maps and fixing DoubleSide shading.
 */
function bakeRampMeshToPart(mesh: THREE.Mesh, bakeMatrix: THREE.Matrix4): RampTemplatePart | null {
  const srcGeo = mesh.geometry;
  const srcPos = srcGeo.attributes.position;
  if (!srcPos) return null;
  const srcUv = srcGeo.attributes.uv;
  const vCount = srcPos.count;

  const fPos = new Float32Array(vCount * 3);
  const tmp = new THREE.Vector3();
  for (let i = 0; i < vCount; i++) {
    tmp.set(srcPos.getX(i), srcPos.getY(i), srcPos.getZ(i)).applyMatrix4(bakeMatrix);
    fPos[i * 3] = tmp.x;
    fPos[i * 3 + 1] = tmp.y;
    fPos[i * 3 + 2] = tmp.z;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  if (srcUv) {
    const fUv = new Float32Array(vCount * 2);
    for (let i = 0; i < vCount; i++) {
      fUv[i * 2] = srcUv.getX(i);
      fUv[i * 2 + 1] = srcUv.getY(i);
    }
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  }
  if (srcGeo.index) {
    const idxArr = new Uint32Array(srcGeo.index.count);
    for (let i = 0; i < srcGeo.index.count; i++) idxArr[i] = srcGeo.index.getX(i);
    geometry.setIndex(new THREE.BufferAttribute(idxArr, 1));
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const rawMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const isEmissiveLamp = /lamp/i.test(rawMat?.name || mesh.name);
  const material = new THREE.MeshStandardMaterial({
    name: rawMat?.name || mesh.name,
    color: rawMat?.color ? rawMat.color.clone() : new THREE.Color(0xffffff),
    map: rawMat?.map || null,
    normalMap: rawMat?.normalMap || null,
    emissive: isEmissiveLamp ? new THREE.Color(0xfff3c4) : (rawMat?.emissive ? rawMat.emissive.clone() : new THREE.Color(0x000000)),
    emissiveMap: rawMat?.emissiveMap || null,
    emissiveIntensity: isEmissiveLamp ? 1.8 : (rawMat?.emissiveIntensity || 0),
    roughness: isEmissiveLamp ? 0.25 : 0.72,
    metalness: /metal|wire/i.test(rawMat?.name || mesh.name) ? 0.35 : 0.08,
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  });

  return { geometry, material };
}

export interface NormalizedRampPrototype {
  parts: RampTemplatePart[];
  size: THREE.Vector3;
}

/**
 * Extracts and centers a standalone ramp GLB (optionally filtering out unwanted meshes
 * such as ground planes or building walls from Tony Hawk's loop scene), normalized to
 * bottom-center pivot (min.y = 0, XZ centered at 0) with baked Float32 vertices.
 */
export function extractRampPrototype(
  template: THREE.Group,
  opts?: { includePattern?: RegExp; excludePattern?: RegExp; targetSize?: [number, number, number]; rotY?: number }
): NormalizedRampPrototype | null {
  template.updateMatrixWorld(true);
  const parts: RampTemplatePart[] = [];
  const rawBox = new THREE.Box3();
  const rotM = new THREE.Matrix4().makeRotationY(opts?.rotY ?? 0);
  const combined = new THREE.Matrix4();

  template.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const label = `${mesh.name} ${mesh.parent?.name || ''}`;
    if (opts?.excludePattern && opts.excludePattern.test(label)) return;
    if (opts?.includePattern && !opts.includePattern.test(label)) return;
    combined.multiplyMatrices(rotM, mesh.matrixWorld);
    const part = bakeRampMeshToPart(mesh, combined);
    if (!part) return;
    part.geometry.computeBoundingBox();
    if (part.geometry.boundingBox) rawBox.union(part.geometry.boundingBox);
    parts.push(part);
  });

  if (parts.length === 0 || rawBox.isEmpty()) return null;

  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const sx = opts?.targetSize ? opts.targetSize[0] / Math.max(0.001, rawSize.x) : 1;
  const sy = opts?.targetSize ? opts.targetSize[1] / Math.max(0.001, rawSize.y) : 1;
  const sz = opts?.targetSize ? opts.targetSize[2] / Math.max(0.001, rawSize.z) : 1;

  const fixM = new THREE.Matrix4()
    .makeScale(sx, sy, sz)
    .multiply(new THREE.Matrix4().makeTranslation(-rawCenter.x, -rawBox.min.y, -rawCenter.z));

  const finalBox = new THREE.Box3();
  for (const p of parts) {
    p.geometry.applyMatrix4(fixM);
    p.geometry.computeVertexNormals();
    p.geometry.computeBoundingBox();
    p.geometry.computeBoundingSphere();
    if (p.geometry.boundingBox) finalBox.union(p.geometry.boundingBox);
  }
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);
  return { parts, size: finalSize };
}

/**
 * Extracts ALL 12 distinct Asphalt 8 ramp meshes as individual centered Float32 prototypes
 * (each oriented uphill along +X, width along Z, base flush at y = 0).
 */
export function extractAsphalt8RampPrototypes(template: THREE.Group): Map<string, NormalizedRampPrototype> {
  template.updateMatrixWorld(true);
  const map = new Map<string, NormalizedRampPrototype>();
  const keyRules: Array<[string, RegExp]> = [
    ['metal', /^prop_ramp_metal_ramp_ramp_0$/i],
    ['wood', /^prop_ramp_wood_ramp_ramp\.?001_0$/i],
    ['roll_china', /^prop_ramp_roll_china__1_-_Default/i],
    ['roll_china_rev', /^prop_ramp_roll_reverse_china/i],
    ['roll_metal', /^prop_roll_ramp_metal_ramp_ramp/i],
    ['roll_metal_inv', /^prop_roll_ramp_metal_inverse_ramp/i],
    ['roll_wood', /^prop_roll_ramp_wood_ramp_ramp/i],
    ['roll_wood_inv', /^prop_roll_ramp_wood_inverse_ramp/i],
    ['short_metal', /^prop_short_ramp_roll_metal_ramp_ramp/i],
    ['short_metal_inv', /^prop_short_ramp_roll_metal_inverse_ramp/i],
    ['short_wood', /^prop_short_ramp_roll_wood_ramp_ramp/i],
    ['short_wood_inv', /^prop_short_ramp_roll_wood_inverse_ramp/i],
  ];

  template.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const matched = keyRules.find(([, re]) => re.test(mesh.name));
    if (!matched) return;
    const part = bakeRampMeshToPart(mesh, mesh.matrixWorld);
    if (!part || !part.geometry.boundingBox) return;

    const box = part.geometry.boundingBox;
    const c = new THREE.Vector3();
    const s = new THREE.Vector3();
    box.getCenter(c);
    box.getSize(s);
    part.geometry.translate(-c.x, -box.min.y, -c.z);
    part.geometry.computeBoundingBox();
    part.geometry.computeBoundingSphere();
    map.set(matched[0], { parts: [part], size: s });
  });

  return map;
}

/**
 * Instantiates a shared ramp prototype as a lightweight THREE.Group (reusing geometries & materials).
 */
export function instantiateRampPrototype(
  proto: NormalizedRampPrototype,
  opts?: { scaleX?: number; scaleY?: number; scaleZ?: number; castShadow?: boolean }
): THREE.Group {
  const g = new THREE.Group();
  for (const part of proto.parts) {
    const m = new THREE.Mesh(part.geometry, part.material);
    m.castShadow = opts?.castShadow ?? true;
    m.receiveShadow = true;
    m.userData.isRamp = true;
    g.add(m);
  }
  g.scale.set(opts?.scaleX ?? 1, opts?.scaleY ?? 1, opts?.scaleZ ?? 1);
  return g;
}

