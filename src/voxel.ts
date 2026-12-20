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
}

export interface VoxelMeshOptions {
  /** Размер одного вокселя в мировых единицах (по умолчанию 1). */
  readonly voxelSize?: number;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * Целевая яркость (luminance) glow-вокселей в линейном HDR: выше порога bloom (BLOOM.threshold),
 * но без пересвета в белый. Каждый цвет масштабируется до этой яркости с сохранением оттенка,
 * поэтому красные, зелёные и синие лампочки светятся одинаково заметно.
 */
const GLOW_LUMA = 1.1;

const solidMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.82,
  metalness: 0.04,
});

const glowMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  toneMapped: false,
});

function createInstanced(voxels: readonly Voxel[], size: number, glow: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(UNIT_BOX, glow ? glowMaterial : solidMaterial, voxels.length);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3(size, size, size);
  const quaternion = new THREE.Quaternion();
  const color = new THREE.Color();

  voxels.forEach((voxel, index) => {
    position.set(voxel.x * size, voxel.y * size, voxel.z * size);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(index, matrix);
    color.setHex(voxel.color);
    if (glow) {
      const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
      color.multiplyScalar(GLOW_LUMA / Math.max(luminance, 0.001));
    }
    mesh.setColorAt(index, color);
  });

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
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

// TODO(этап 2): «призрак» — полупрозрачные воксели с order >= progress.
