/**
 * Воксельные хелперы: сетка вокселей → InstancedMesh, «призрак» несобранных вокселей.
 * Этапы 0–2 (init.md §3, §9.2, §12).
 */
import * as THREE from 'three';

export interface Voxel {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
  /** Светится: не зависит от света и попадает в bloom (гирлянда, искры, звёзды). */
  readonly glow?: boolean;
  /** Множитель размера кубика (накладные детали поверх обшивки); по умолчанию 1. */
  readonly scale?: number;
}

/** Воксель ракеты: появляется, когда `order < progress` (init.md §9.2). */
export interface OrderedVoxel extends Voxel {
  /** Порядковый номер сборки в диапазоне [0, 100). */
  readonly order: number;
}

export interface VoxelMeshOptions {
  /** Размер одного вокселя в мировых единицах (по умолчанию 1). */
  readonly voxelSize?: number;
}

export interface ProgressVoxelOptions extends VoxelMeshOptions {
  /** Цвет полупрозрачного «призрака» несобранных вокселей. */
  readonly ghostColor?: number;
  /** Прозрачность «призрака» (0..1). */
  readonly ghostOpacity?: number;
}

export interface ProgressVoxelMesh {
  readonly group: THREE.Group;
  /** Показывает воксели с `order < progress`, остальные — «призраком». */
  setProgress(progress: number): void;
  dispose(): void;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * Целевая яркость (luminance) glow-вокселей в линейном HDR: выше порога bloom (BLOOM.threshold),
 * но без пересвета в белый. Каждый цвет масштабируется до этой яркости с сохранением оттенка,
 * поэтому красные, зелёные и синие лампочки светятся одинаково заметно.
 */
const GLOW_LUMA = 1.0;

/** Цвет «призрака» по умолчанию — холодный голубой, как чертёж будущей ракеты. */
const GHOST_COLOR = 0x8fb4e8;
const GHOST_OPACITY = 0.13;

const solidMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.82,
  metalness: 0.04,
});

const glowMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  toneMapped: false,
});

type InstanceTint = 'solid' | 'glow' | 'none';

/** Заполняет инстансы матрицами (позиция, масштаб); для видимых мешей — ещё и цветами. */
function fillInstances(
  mesh: THREE.InstancedMesh,
  voxels: readonly Voxel[],
  size: number,
  tint: InstanceTint,
): void {
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const color = new THREE.Color();

  voxels.forEach((voxel, index) => {
    const factor = size * (voxel.scale ?? 1);
    position.set(voxel.x * size, voxel.y * size, voxel.z * size);
    scale.set(factor, factor, factor);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(index, matrix);
    if (tint === 'none') return;

    color.setHex(voxel.color);
    if (tint === 'glow') {
      const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
      color.multiplyScalar(GLOW_LUMA / Math.max(luminance, 0.001));
    }
    mesh.setColorAt(index, color);
  });

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

function createInstanced(voxels: readonly Voxel[], size: number, glow: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(UNIT_BOX, glow ? glowMaterial : solidMaterial, voxels.length);
  fillInstances(mesh, voxels, size, glow ? 'glow' : 'solid');
  return mesh;
}

/**
 * Собирает воксели в один-два InstancedMesh: обычные (PBR-свет) и светящиеся (glow).
 * Центр вокселя (x, y, z) в сетке умножается на voxelSize.
 */
export function buildVoxelMesh(voxels: readonly Voxel[], options: VoxelMeshOptions = {}): THREE.Group {
  const size = options.voxelSize ?? 1;
  const group = new THREE.Group();
  const solid: Voxel[] = [];
  const glow: Voxel[] = [];

  for (const voxel of voxels) {
    if (voxel.glow) glow.push(voxel);
    else solid.push(voxel);
  }

  if (solid.length > 0) group.add(createInstanced(solid, size, false));
  if (glow.length > 0) group.add(createInstanced(glow, size, true));
  return group;
}

/** Освобождает буферы инстансов (общие геометрия и материалы остаются жить). */
export function disposeVoxelMesh(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}

function compareByOrder(a: OrderedVoxel, b: OrderedVoxel): number {
  return a.order - b.order || a.y - b.y || a.x - b.x || a.z - b.z;
}

/** Число вокселей с `order < progress` в отсортированном по возрастанию списке. */
function countBefore(voxels: readonly OrderedVoxel[], progress: number): number {
  let low = 0;
  let high = voxels.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    const voxel = voxels[mid];
    if (voxel !== undefined && voxel.order < progress) low = mid + 1;
    else high = mid;
  }
  return low;
}

/**
 * Воксельная сетка с прогрессом (ракета «UR», init.md §9.2):
 * - собранные воксели (`order < progress`) — обычные и glow-инстансы, отсортированы по order,
 *   поэтому показ — это просто `mesh.count = k` (без перезаписи матриц);
 * - несобранные — полупрозрачный «призрак»; его список отсортирован по убыванию order,
 *   поэтому нужные инстансы — первые `total - k`.
 */
export function buildProgressVoxelMesh(
  voxels: readonly OrderedVoxel[],
  options: ProgressVoxelOptions = {},
): ProgressVoxelMesh {
  const size = options.voxelSize ?? 1;
  const sorted = [...voxels].sort(compareByOrder);
  const solid = sorted.filter((voxel) => !voxel.glow);
  const glow = sorted.filter((voxel) => voxel.glow);

  const group = new THREE.Group();
  group.name = 'progress-voxels';

  const solidMesh = solid.length > 0 ? createInstanced(solid, size, false) : null;
  const glowMesh = glow.length > 0 ? createInstanced(glow, size, true) : null;

  // «Призрак»: один меш на все несобранные воксели, порядок — обратный order.
  const ghostMaterial = new THREE.MeshBasicMaterial({
    color: options.ghostColor ?? GHOST_COLOR,
    transparent: true,
    opacity: options.ghostOpacity ?? GHOST_OPACITY,
    depthWrite: false,
    toneMapped: false,
  });
  const ghostMesh = new THREE.InstancedMesh(UNIT_BOX, ghostMaterial, sorted.length);
  fillInstances(ghostMesh, [...sorted].reverse(), size, 'none');

  const meshes = [solidMesh, glowMesh, ghostMesh].filter((mesh): mesh is THREE.InstancedMesh => mesh !== null);
  for (const mesh of meshes) {
    mesh.frustumCulled = false; // count меняется каждый кадр — границы считаем по всей сетке
    group.add(mesh);
  }

  const setProgress = (progress: number): void => {
    const clamped = Math.min(100, Math.max(0, progress));
    const visibleAll = countBefore(sorted, clamped);
    const visibleSolid = solidMesh ? countBefore(solid, clamped) : 0;
    const visibleGlow = glowMesh ? countBefore(glow, clamped) : 0;
    if (solidMesh) {
      solidMesh.count = visibleSolid;
      solidMesh.visible = visibleSolid > 0;
    }
    if (glowMesh) {
      glowMesh.count = visibleGlow;
      glowMesh.visible = visibleGlow > 0;
    }
    const ghostCount = sorted.length - visibleAll;
    ghostMesh.count = ghostCount;
    ghostMesh.visible = ghostCount > 0;
  };

  const dispose = (): void => {
    group.removeFromParent();
    for (const mesh of [...meshes, ghostMesh]) mesh.dispose();
    ghostMaterial.dispose();
  };

  setProgress(0);
  return { group, setProgress, dispose };
}
