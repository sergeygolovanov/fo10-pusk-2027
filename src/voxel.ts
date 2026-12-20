/**
 * Воксельные хелперы: сетка вокселей → InstancedMesh, «призрак» несобранных вокселей.
 * Этапы 0–2 (init.md §3, §9.2, §12).
 */

export interface Voxel {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
}

// TODO(этап 0): buildVoxelMesh(voxels, voxelSize) → InstancedMesh (один draw call на палитру).
// TODO(этап 2): «призрак» — полупрозрачные воксели с order >= progress.
