/**
 * Инструментарий сборки диорамы: общий кэш материалов, боксы, воксельные
 * группы и таблички с автоматическим учётом ресурсов для dispose().
 */
import * as THREE from 'three';
import { createLabelMesh, createLabelSprite, type LabelHandle } from '../labels';
import { buildVoxelMesh, disposeVoxelMesh, type Voxel } from '../voxel';

export interface Kit {
  readonly group: THREE.Group;
  /** Регистрирует функцию освобождения ресурса. */
  track(dispose: () => void): void;
  /** Кэшированный матовый материал (PBR). */
  matte(color: number, roughness?: number, metalness?: number): THREE.MeshStandardMaterial;
  /** Бокс из общей единичной геометрии (масштаб), создаёт свою геометрию — она освободится в dispose. */
  box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh;
  /** Воксельная группа (обычные + glow) в позиции (x, y, z). */
  voxels(list: readonly Voxel[], voxelSize: number, x?: number, y?: number, z?: number): THREE.Group;
  /** Плоская табличка из готовой CanvasTexture. */
  labelMesh(texture: THREE.CanvasTexture, width: number, height: number, x: number, y: number, z: number): THREE.Mesh;
  /** Табличка-спрайт (всегда лицом к камере). */
  labelSprite(texture: THREE.CanvasTexture, width: number, height: number, x: number, y: number, z: number): THREE.Sprite;
  /** Добавляет готовый LabelHandle в сцену и ставит в позицию. */
  place(handle: LabelHandle, x: number, y: number, z: number): THREE.Object3D;
  /** Освобождает кэшированные материалы. */
  disposeMaterials(): void;
}

export function createKit(group: THREE.Group, disposers: (() => void)[]): Kit {
  const materialCache = new Map<string, THREE.MeshStandardMaterial>();

  const track = (dispose: () => void): void => {
    disposers.push(dispose);
  };

  const matte = (color: number, roughness = 0.85, metalness = 0.03): THREE.MeshStandardMaterial => {
    const key = `${color}:${roughness}:${metalness}`;
    const cached = materialCache.get(key);
    if (cached) return cached;
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    materialCache.set(key, material);
    return material;
  };

  const box = (
    material: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    track(() => {
      mesh.removeFromParent();
      geometry.dispose();
    });
    return mesh;
  };

  const voxels = (
    list: readonly Voxel[],
    voxelSize: number,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Group => {
    const mesh = buildVoxelMesh(list, { voxelSize });
    mesh.position.set(x, y, z);
    group.add(mesh);
    track(() => {
      mesh.removeFromParent();
      disposeVoxelMesh(mesh);
    });
    return mesh;
  };

  const labelMesh = (
    texture: THREE.CanvasTexture,
    width: number,
    height: number,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh => {
    const handle = createLabelMesh(texture, width, height);
    handle.mesh.position.set(x, y, z);
    group.add(handle.mesh);
    track(handle.dispose);
    return handle.mesh as THREE.Mesh;
  };

  const labelSprite = (
    texture: THREE.CanvasTexture,
    width: number,
    height: number,
    x: number,
    y: number,
    z: number,
  ): THREE.Sprite => {
    const handle = createLabelSprite(texture, width, height);
    handle.mesh.position.set(x, y, z);
    group.add(handle.mesh);
    track(handle.dispose);
    return handle.mesh as THREE.Sprite;
  };

  const place = (handle: LabelHandle, x: number, y: number, z: number): THREE.Object3D => {
    handle.mesh.position.set(x, y, z);
    group.add(handle.mesh);
    track(handle.dispose);
    return handle.mesh;
  };

  const disposeMaterials = (): void => {
    for (const material of materialCache.values()) material.dispose();
    materialCache.clear();
  };

  return { group, track, matte, box, voxels, labelMesh, labelSprite, place, disposeMaterials };
}
