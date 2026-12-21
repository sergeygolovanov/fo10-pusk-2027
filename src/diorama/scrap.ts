/**
 * B. Свалка запчастей (init.md §5, §10, §14): три «провалившихся» продукта в новом обличье —
 * «PP20» как странное устройство-монстр с глазами и зубами; «tariff» — отдельный
 * маленький луноход рядом с ракетой «marketplace» (в левом ближнем углу, чуть правее неё);
 * «marketplace» — заметная ракета своей формы, которую красят фронтендеры.
 */
import * as THREE from 'three';
import { DIORAMA_TEXTS, MARKETPLACE, PALETTE } from '../data';
import { createCanvasTexture, drawLabel, type LabelStyle } from '../labels';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { LAYOUT } from './layout';

const SCRAP_SIZE = 0.4;
const TARIFF_SIZE = 0.6;
const ROCKET_SIZE = 0.3;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}
const SCRAP_COLORS: readonly number[] = [
  PALETTE.metal,
  PALETTE.metalDark,
  PALETTE.wood,
  PALETTE.ink,
  PALETTE.metalLight,
  PALETTE.redDark,
];
const LABEL_TEXTURE_W = 256;
const LABEL_TEXTURE_H = 96;

/** Общая табличка-ярлык свалкИ (спрайт всегда лицом к камере). */
function addScrapLabel(
  kit: Kit,
  text: string,
  border: string,
  width: number,
  worldX: number,
  worldY: number,
  worldZ: number,
): THREE.Sprite {
  const style: LabelStyle = {
    width: LABEL_TEXTURE_W,
    height: LABEL_TEXTURE_H,
    background: '#16223a',
    color: '#f6ead2',
    border,
    fontSize: 46,
  };
  const texture = createCanvasTexture(LABEL_TEXTURE_W, LABEL_TEXTURE_H, (ctx, w, h) =>
    drawLabel(ctx, w, h, text, style),
  );
  return kit.labelSprite(texture, width, width * (LABEL_TEXTURE_H / LABEL_TEXTURE_W), worldX, worldY, worldZ);
}

export function buildScrap(kit: Kit): void {
  const { x, z } = LAYOUT.scrap;
  const voxels: Voxel[] = [];
  // Локальные координаты сетки: мировые = origin + grid * SCRAP_SIZE.
  const push = (gx: number, gy: number, gz: number, color: number, glow = false, scale?: number): void => {
    voxels.push({ x: gx, y: gy + 0.5, z: gz, color, glow, scale });
  };

  // --- «PP20»: странное устройство, похожее на монстра ---
  // Пузатый клёпаный корпус с прорехами (эллипсоидная оболочка).
  const cx = -4.2;
  const cy = 1.7;
  const cz = -1.2;
  const rx = 3.2;
  const ry = 2.1;
  const rz = 2.5;
  const inside = (gx: number, gy: number, gz: number): number => {
    const nx = (gx - cx) / rx;
    const ny = (gy + 0.5 - cy) / ry;
    const nz = (gz - cz) / rz;
    return nx * nx + ny * ny + nz * nz;
  };
  for (let gx = -8; gx <= 0; gx += 1) {
    for (let gy = 0; gy <= 4; gy += 1) {
      for (let gz = -4; gz <= 1; gz += 1) {
        const d = inside(gx, gy, gz);
        if (d > 1) continue;
        // Только оболочка: внутренность пустая.
        const shell =
          inside(gx + 1, gy, gz) > 1 ||
          inside(gx - 1, gy, gz) > 1 ||
          inside(gx, gy + 1, gz) > 1 ||
          inside(gx, gy - 1, gz) > 1 ||
          inside(gx, gy, gz + 1) > 1 ||
          inside(gx, gy, gz - 1) > 1;
        if (!shell) continue;
        // Рваные дыры и ржавые заплаты.
        if ((gx * 7 + gy * 13 + gz * 5 + 40) % 19 === 0) continue;
        let color: number = (gx * 3 + gy * 5 + gz * 7 + 60) % 5 === 0 ? PALETTE.metalDark : PALETTE.metal;
        if ((gx + gz + gy * 2 + 30) % 11 === 0) color = PALETTE.redDark;
        if (gz === -4 && gy < 2) color = PALETTE.ink;
        push(gx, gy, gz, color);
      }
    }
  }
  // Лапы-подставки.
  for (const lx of [-6, -5, -3, -2]) {
    push(lx, 0, -2, PALETTE.metalDeep);
    push(lx, 0, -1, PALETTE.ink);
  }
  // Глаза: тёмные глазницы и светящиеся зрачки разного размера (один глазик крупнее).
  for (const [ex, ey] of [
    [-5.8, 2.6],
    [-2.8, 2.8],
  ] as const) {
    push(ex, ey, 1.15, PALETTE.ink, false, 1.7);
  }
  push(-5.7, 2.6, 1.5, PALETTE.cyan, true, 1.05);
  push(-2.7, 2.8, 1.5, PALETTE.cyan, true, 1.45);
  push(-2.55, 2.95, 1.72, PALETTE.warm, true, 0.35);
  // Пасть с зубами: тёмная щель и неровные клыки сверху и снизу.
  for (let gx = -6; gx <= -2; gx += 1) push(gx, 1, 1.2, PALETTE.ink, false, 0.85);
  for (const [tx, ty] of [
    [-5.8, 1.45],
    [-4.3, 1.3],
    [-2.9, 1.5],
  ] as const) {
    push(tx, ty, 1.75, PALETTE.cream, false, 0.72);
    push(tx + 0.7, ty - 0.35, 1.72, PALETTE.snow, false, 0.62);
  }
  // Рога и антенна с красным глазком.
  push(-6.4, 4.2, -1.2, PALETTE.metalDark, false, 0.9);
  push(-7.1, 5.0, -1.2, PALETTE.redDark, false, 0.8);
  push(-7.6, 5.8, -1.2, PALETTE.red, false, 0.6);
  push(-2.2, 4.2, -1.2, PALETTE.metalDark, false, 0.9);
  push(-1.5, 5.0, -1.2, PALETTE.redDark, false, 0.8);
  push(-1.0, 5.8, -1.2, PALETTE.red, false, 0.6);
  push(-4.4, 4.6, -1.3, PALETTE.metal, false, 0.5);
  push(-4.4, 5.3, -1.3, PALETTE.metal, false, 0.45);
  push(-4.4, 5.9, -1.3, PALETTE.gold, true, 0.7);
  // Клешня справа: лапа с двумя «пальцами».
  push(0.2, 1.6, -1.0, PALETTE.metalDark, false, 1.1);
  push(1.0, 1.9, -1.0, PALETTE.metal, false, 0.8);
  push(1.6, 2.4, -1.0, PALETTE.metalLight, false, 0.55);
  push(1.6, 1.4, -1.0, PALETTE.metalLight, false, 0.55);
  // Искрящие провода на снегу.
  push(0.4, 0.2, 0.4, PALETTE.ink, false, 0.6);
  push(1.0, 0.2, 0.9, PALETTE.ink, false, 0.6);
  push(1.6, 0.25, 0.5, PALETTE.gold, true, 0.45);

  // --- Куча металлолома и тлеющие угли ---
  for (let gx = -3; gx <= 0; gx += 1) {
    for (let gz = 5; gz <= 7; gz += 1) {
      const height = (gx * 5 + gz * 3 + 60) % 3;
      for (let gy = 0; gy < height; gy += 1) {
        const index = (gx * 7 + gz * 11 + gy * 13 + 60) % SCRAP_COLORS.length;
        push(gx, gy, gz, SCRAP_COLORS[index] ?? PALETTE.metal);
      }
    }
  }
  push(-4, 0, 6, PALETTE.orange, true, 0.55);
  push(-3.4, 0, 6.6, PALETTE.gold, true, 0.4);

  kit.voxels(voxels, SCRAP_SIZE, x, 0, z);

  addScrapLabel(kit, DIORAMA_TEXTS.pp20, '#f0b13a', 1.8, x - 1.7, 2.9, z - 0.7);
}

/** B3. «tariff»: маленький луноход рядом с marketplace, чуть правее неё. */
export function buildTariff(kit: Kit): void {
  const { x, z } = LAYOUT.tariff;
  const voxels: Voxel[] = [];
  const push = (gx: number, gy: number, gz: number, color: number, glow = false, scale?: number): void => {
    voxels.push({ x: gx, y: gy + 0.5, z: gz, color, glow, scale });
  };

  // Корпус-шасси и верхняя палуба (сетка отцентрована вокруг origin).
  for (let gx = -3; gx <= 3; gx += 1) {
    for (let gz = -1; gz <= 1; gz += 1) {
      push(gx, 2, gz, gx === 3 ? PALETTE.metalLight : PALETTE.blue);
    }
  }
  for (let gx = -2; gx <= 1; gx += 1) {
    for (let gz = -1; gz <= 1; gz += 1) {
      push(gx, 3, gz, (gx + gz) % 2 === 0 ? PALETTE.metalLight : PALETTE.blueDark);
    }
  }
  // Колёса: три оси, по два колеса на ось.
  for (const ax of [-3, -1, 1]) {
    for (const wz of [-2, 2]) {
      for (let dx = 0; dx <= 1; dx += 1) {
        for (let wy = 0; wy <= 1; wy += 1) {
          push(ax + dx, wy, wz, (dx + wy) % 2 === 0 ? PALETTE.ink : PALETTE.metalDark);
        }
      }
      push(ax, 1, wz, PALETTE.metalLight, false, 0.5);
      push(ax + 1, 0, wz, PALETTE.metalDeep, false, 0.5);
    }
  }
  // Солнечная панель на палубе.
  for (let gx = -2; gx <= 1; gx += 1) {
    for (let gz = -1; gz <= 1; gz += 1) {
      if ((gx + gz) % 2 === 0) push(gx + 0.1, 3.55, gz + 0.1, PALETTE.blueDark, false, 0.75);
    }
  }
  // Мачта с камерой и тарелкой-антенной.
  push(1.4, 4, -0.4, PALETTE.metalDark);
  push(1.4, 5, -0.4, PALETTE.metalDark);
  push(0.6, 5.6, -0.3, PALETTE.metalLight, false, 0.9);
  push(1.4, 5.6, -0.5, PALETTE.metalLight, false, 0.9);
  push(0.6, 5.6, 0.2, PALETTE.cyan, true, 0.55);
  push(-1.6, 4, 0, PALETTE.metalLight);
  push(-1.6, 4.8, 0, PALETTE.gold, false, 1.5);
  push(-2.3, 5.2, 0, PALETTE.metalLight, false, 0.6);
  push(-0.9, 5.2, 0, PALETTE.metalLight, false, 0.6);
  // Фары-прожекторы впереди.
  push(3.4, 2.6, -0.6, PALETTE.warm, true, 0.6);
  push(3.4, 2.6, 0.8, PALETTE.warm, true, 0.6);
  // Маленький флажок на корме.
  push(-2.8, 4, 0, PALETTE.metalDark, false, 0.5);
  push(-2.8, 4.7, 0, PALETTE.red, false, 0.6);

  kit.voxels(voxels, TARIFF_SIZE, x, 0, z);
  addScrapLabel(kit, DIORAMA_TEXTS.tariff, '#5cc8ff', 2.7, x, 4.05, z + 0.2);
}

/** Кнопка «БАХ!» у marketplace: маленькая консоль с красной кнопкой лицом к зрителю. */
export function buildMarketButton(kit: Kit): void {
  const { x, y, z, yaw } = LAYOUT.marketButton;
  const group = new THREE.Group();
  group.name = 'market-button';
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  kit.group.add(group);
  kit.track(() => group.removeFromParent());

  const bodyMat = kit.matte(PALETTE.metalDark, 0.82, 0.3);
  const trimMat = kit.matte(PALETTE.metal, 0.6, 0.45);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xd6453f,
    roughness: 0.36,
    metalness: 0.3,
    emissive: 0xd6453f,
    emissiveIntensity: 0.35,
  });
  kit.track(() => capMat.dispose());

  const addPart = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    px: number,
    py: number,
    pz: number,
    rx = 0,
  ): void => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(px, py, pz);
    mesh.rotation.x = rx;
    group.add(mesh);
    kit.track(() => {
      mesh.removeFromParent();
      geometry.dispose();
    });
  };

  addPart(new THREE.BoxGeometry(1.4, 0.16, 0.74), trimMat, 0, 0.08, 0);
  addPart(new THREE.BoxGeometry(1.2, 0.72, 0.44), bodyMat, 0, 0.52, 0);
  addPart(new THREE.BoxGeometry(1.28, 0.12, 0.5), trimMat, 0, 0.94, 0);
  addPart(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 16), trimMat, 0, 0.56, 0.27, Math.PI / 2);
  addPart(new THREE.CylinderGeometry(0.34, 0.36, 0.18, 16), capMat, 0, 0.56, 0.41, Math.PI / 2);

  const texture = createCanvasTexture(192, 96, (ctx, w, h) =>
    drawLabel(ctx, w, h, DIORAMA_TEXTS.marketButton, {
      width: w,
      height: h,
      background: '#471418',
      color: '#ffe4e0',
      border: '#ff6b5e',
      fontSize: 58,
    }),
  );
  const labelGeo = new THREE.PlaneGeometry(1.02, 0.51);
  const labelMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false });
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.set(0, 0.16, 0.24);
  group.add(labelMesh);
  kit.track(() => {
    labelMesh.removeFromParent();
    labelGeo.dispose();
    labelMat.dispose();
    texture.dispose();
  });
}

export type MarketplacePhase = 'intact' | 'collapsed' | 'assembling';

export interface MarketplaceHandle {
  /** Текущая фаза: целая, рассыпана на кубики или собирается обратно. */
  phase(): MarketplacePhase;
  /** Нажатие «БАХ!»: целую ракету рассыпать, рассыпанную — собрать сразу. */
  press(): void;
  update(dt: number): void;
}

/** B2. «marketplace»: заметная пузатая ракета своей формы в левом ближнем углу. */
export function buildMarketplace(kit: Kit): MarketplaceHandle {
  const { x, z } = LAYOUT.marketplace;
  const voxels: Voxel[] = [];
  const push = (gx: number, gy: number, gz: number, color: number, glow = false, scale?: number): void => {
    voxels.push({ x: gx, y: gy + 0.5, z: gz, color, glow, scale });
  };

  // Корпус: пузатая короткая ракета с выступающими боками.
  const hullRadius = (gy: number): number => {
    if (gy <= 3) return 4.3 - (gy - 2) * 0.15;
    if (gy <= 8) return 3.6;
    if (gy <= 10) return 3.9;
    if (gy <= 12) return 3.4;
    if (gy === 13) return 2.8;
    if (gy === 14) return 2.2;
    if (gy === 15) return 1.6;
    if (gy === 16) return 1.0;
    return 0.5;
  };
  for (let gy = 2; gy <= 17; gy += 1) {
    const radius = hullRadius(gy);
    const limit = Math.ceil(radius) + 1;
    const inside = (dx: number, dz: number): boolean => dx * dx + dz * dz <= radius * radius + 0.35;
    for (let dx = -limit; dx <= limit; dx += 1) {
      for (let dz = -limit; dz <= limit; dz += 1) {
        if (!inside(dx, dz)) continue;
        const shell = !inside(dx + 1, dz) || !inside(dx - 1, dz) || !inside(dx, dz + 1) || !inside(dx, dz - 1);
        if (!shell && gy !== 17) continue;
        // Пара выбитых вокселей на боку — ракета видавшая виды.
        if (gy >= 5 && gy <= 7 && dx === 3 && dz === 1) continue;
        let color: number = PALETTE.cream;
        if (gy <= 3) color = (dx + dz + 40) % 2 === 0 ? PALETTE.metalDark : PALETTE.ink;
        else if (gy === 4) color = PALETTE.red;
        else if (gy >= 8 && gy <= 9) color = PALETTE.blue;
        else if (gy === 10) color = PALETTE.cyan;
        else if (gy === 13) color = PALETTE.red;
        else if (gy === 16) color = PALETTE.gold;
        else if (gy === 17) color = PALETTE.redDark;
        else if ((dx * 3 + dz * 5 + gy * 7) % 13 === 0) color = PALETTE.warm;
        push(dx, gy, dz, color);
      }
    }
  }
  // Четыре ступенчатых плавника по диагоналям (не как у «UR»).
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    for (let gy = 0; gy <= 6; gy += 1) {
      const reach = gy <= 1 ? 7 : gy <= 3 ? 6 : gy <= 4 ? 4 : gy <= 5 ? 3 : 2;
      for (let k = 3; k <= reach; k += 1) {
        push(sx * k, gy, sz * k, k === reach ? PALETTE.redDark : PALETTE.red);
      }
    }
  }
  // Два маленьких боковых ускорителя.
  for (const side of [-1, 1] as const) {
    for (let gy = 2; gy <= 9; gy += 1) {
      const radius = gy <= 8 ? 1.35 : 0.7;
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          if (dx * dx + dz * dz > radius * radius + 0.3) continue;
          const shell = dx * dx + dz * dz > (radius - 1) * (radius - 1) - 0.2 || gy === 9;
          if (!shell) continue;
          push(side * 5.2 + dx, gy, 0.4 + dz, gy === 9 ? PALETTE.red : gy <= 3 ? PALETTE.metalDark : PALETTE.metalLight);
        }
      }
    }
    // Крепления к корпусу.
    push(side * 4.1, 4, 0.4, PALETTE.metalDark);
    push(side * 4.1, 6, 0.4, PALETTE.metalDark);
  }
  // Иллюминатор на боку, повёрнутом к зрителю (+Z).
  push(0, 11.2, 3.55, PALETTE.ink, false, 1.9);
  push(0, 11.2, 3.85, PALETTE.cyan, true, 1.25);
  push(-0.35, 11.55, 4.05, PALETTE.warm, true, 0.35);
  // Антенна с красным маячком.
  push(0, 18.2, 0, PALETTE.metal, false, 0.5);
  push(0, 19.2, 0, PALETTE.red, true, 0.95);
  // Кабели и мусор у подножия.
  push(2.5, 0.1, 5.5, PALETTE.ink, false, 0.55);
  push(3.2, 0.1, 6.1, PALETTE.ink, false, 0.55);
  push(3.8, 0.15, 5.6, PALETTE.gold, true, 0.4);

  const rocket = kit.voxels(voxels, ROCKET_SIZE, x, 0.05, z);
  // Чуть наклонена и развёрнута к зрителю.
  rocket.rotation.set(0.04, 0.55, -0.09);

  const label = addScrapLabel(kit, DIORAMA_TEXTS.marketplace, '#f08a3c', 2.7, x, 6.95, z + 0.5);

  // --- Анимация «рассыпается на кубики → собирается обратно» ---
  interface Cube {
    readonly mesh: THREE.InstancedMesh;
    readonly index: number;
    readonly homeWorld: THREE.Vector3;
    readonly size: number;
    /** 0..1 по высоте — для волны сборки снизу вверх. */
    heightK: number;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    quat: THREE.Quaternion;
    spin: THREE.Vector3;
    fromPos: THREE.Vector3;
    fromQuat: THREE.Quaternion;
    delay: number;
  }

  const meshes: THREE.InstancedMesh[] = [];
  rocket.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) meshes.push(object);
  });
  const originals: Float32Array[] = meshes.map((mesh) =>
    Float32Array.from(mesh.instanceMatrix.array as Float32Array),
  );

  const groupMatrix = new THREE.Matrix4().compose(
    rocket.position,
    rocket.quaternion,
    new THREE.Vector3(1, 1, 1),
  );
  const invGroup = groupMatrix.clone().invert();
  const groupQuat = rocket.quaternion.clone();

  const matrix = new THREE.Matrix4();
  const localPos = new THREE.Vector3();
  const localQuat = new THREE.Quaternion();
  const localScale = new THREE.Vector3();
  const cubes: Cube[] = [];
  let minHomeY = Number.POSITIVE_INFINITY;
  let maxHomeY = Number.NEGATIVE_INFINITY;
  for (const mesh of meshes) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      matrix.decompose(localPos, localQuat, localScale);
      const homeWorld = localPos.clone().applyMatrix4(groupMatrix);
      minHomeY = Math.min(minHomeY, homeWorld.y);
      maxHomeY = Math.max(maxHomeY, homeWorld.y);
      cubes.push({
        mesh,
        index: i,
        homeWorld,
        size: localScale.x,
        heightK: 0,
        pos: homeWorld.clone(),
        vel: new THREE.Vector3(),
        quat: groupQuat.clone(),
        spin: new THREE.Vector3(),
        fromPos: new THREE.Vector3(),
        fromQuat: new THREE.Quaternion(),
        delay: 0,
      });
    }
  }
  const heightSpan = Math.max(0.001, maxHomeY - minHomeY);
  for (const cube of cubes) {
    cube.heightK = Math.min(1, Math.max(0, (cube.homeWorld.y - minHomeY) / heightSpan));
  }

  const worldMatrix = new THREE.Matrix4();
  const localMatrix = new THREE.Matrix4();
  const worldScale = new THREE.Vector3();
  const deltaEuler = new THREE.Euler();
  const deltaQuat = new THREE.Quaternion();

  const writeCube = (cube: Cube): void => {
    worldScale.setScalar(cube.size);
    worldMatrix.compose(cube.pos, cube.quat, worldScale);
    localMatrix.multiplyMatrices(invGroup, worldMatrix);
    cube.mesh.setMatrixAt(cube.index, localMatrix);
  };
  const markDirty = (): void => {
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  };
  const restoreHome = (): void => {
    meshes.forEach((mesh, index) => {
      const array = mesh.instanceMatrix.array as Float32Array;
      const original = originals[index];
      if (original) array.set(original);
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  let phase: MarketplacePhase = 'intact';
  let reassembleIn = 0;
  let assembleElapsed = 0;

  const startAssemble = (): void => {
    if (phase !== 'collapsed') return;
    phase = 'assembling';
    assembleElapsed = 0;
    for (const cube of cubes) {
      cube.fromPos.copy(cube.pos);
      cube.fromQuat.copy(cube.quat);
      cube.delay = cube.heightK * MARKETPLACE.cubeStagger + rand(0, 0.08);
    }
  };

  const collapse = (): void => {
    if (phase !== 'intact') return;
    phase = 'collapsed';
    reassembleIn = rand(MARKETPLACE.reassembleMin, MARKETPLACE.reassembleMax);
    label.visible = false;
    for (const cube of cubes) {
      const dx = cube.homeWorld.x - x;
      const dz = cube.homeWorld.z - z;
      const len = Math.hypot(dx, dz) || 1;
      const outward =
        rand(MARKETPLACE.burstOut[0], MARKETPLACE.burstOut[1]) + cube.heightK * 1.2;
      cube.pos.copy(cube.homeWorld);
      cube.quat.copy(groupQuat);
      cube.vel.set(
        (dx / len) * outward * rand(0.65, 1.15) + rand(-0.7, 0.7),
        rand(MARKETPLACE.burstUp[0], MARKETPLACE.burstUp[1]) + cube.heightK * 1.4,
        (dz / len) * outward * rand(0.65, 1.15) + rand(-0.5, 0.5),
      );
      cube.spin.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    }
  };

  const updateCollapsed = (dt: number): void => {
    const bound = MARKETPLACE.bound;
    for (const cube of cubes) {
      cube.vel.y -= MARKETPLACE.gravity * dt;
      const damp = Math.max(0, 1 - 0.35 * dt);
      cube.vel.x *= damp;
      cube.vel.z *= damp;
      cube.pos.addScaledVector(cube.vel, dt);
      deltaEuler.set(cube.spin.x * dt, cube.spin.y * dt, cube.spin.z * dt);
      deltaQuat.setFromEuler(deltaEuler);
      cube.quat.multiply(deltaQuat);

      const floor = cube.size * 0.5 + 0.03;
      if (cube.pos.y <= floor) {
        cube.pos.y = floor;
        if (cube.vel.y < -0.55) {
          cube.vel.y = -cube.vel.y * MARKETPLACE.bounce;
          cube.vel.x *= 0.72;
          cube.vel.z *= 0.72;
          cube.spin.multiplyScalar(0.55);
        } else {
          cube.vel.y = 0;
          cube.vel.x *= 0.82;
          cube.vel.z *= 0.82;
          cube.spin.multiplyScalar(0.82);
        }
      }
      if (cube.pos.x > bound) {
        cube.pos.x = bound;
        cube.vel.x = -Math.abs(cube.vel.x) * 0.4;
      } else if (cube.pos.x < -bound) {
        cube.pos.x = -bound;
        cube.vel.x = Math.abs(cube.vel.x) * 0.4;
      }
      if (cube.pos.z > bound) {
        cube.pos.z = bound;
        cube.vel.z = -Math.abs(cube.vel.z) * 0.4;
      } else if (cube.pos.z < -bound) {
        cube.pos.z = -bound;
        cube.vel.z = Math.abs(cube.vel.z) * 0.4;
      }
      writeCube(cube);
    }
    markDirty();
  };

  const updateAssembling = (dt: number): void => {
    assembleElapsed += dt;
    let allDone = true;
    for (const cube of cubes) {
      const t = (assembleElapsed - cube.delay) / MARKETPLACE.assembleSeconds;
      if (t <= 0) {
        allDone = false;
        writeCube(cube);
        continue;
      }
      if (t < 1) allDone = false;
      const k = t >= 1 ? 1 : easeInOut(t);
      cube.pos.lerpVectors(cube.fromPos, cube.homeWorld, k);
      // Небольшая дуга вверх при сборе.
      cube.pos.y += Math.sin(Math.PI * k) * 0.25;
      cube.quat.slerpQuaternions(cube.fromQuat, groupQuat, k);
      writeCube(cube);
    }
    markDirty();
    if (allDone) {
      phase = 'intact';
      restoreHome();
      label.visible = true;
    }
  };

  const update = (dt: number): void => {
    if (phase === 'intact' || !(dt > 0)) return;
    if (phase === 'collapsed') {
      reassembleIn -= dt;
      if (reassembleIn <= 0) startAssemble();
      else {
        updateCollapsed(dt);
        return;
      }
    }
    if (phase === 'assembling') updateAssembling(dt);
  };

  const press = (): void => {
    if (phase === 'intact') collapse();
    else if (phase === 'collapsed') startAssemble();
  };

  return {
    phase(): MarketplacePhase {
      return phase;
    },
    press,
    update,
  };
}
