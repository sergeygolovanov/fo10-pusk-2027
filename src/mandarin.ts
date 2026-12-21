/**
 * Перетаскиваемый мандарин (пасхалка этапа 11, init.md §10): лежит у ёлки,
 * его можно схватить мышкой и катнуть — дальше он катится по снегу с трением,
 * подпрыгивает от бортика и катается внутри основания диорамы.
 */
import * as THREE from 'three';
import { MANDARIN, PALETTE } from './data';
import type { GameState } from './state';
import { buildVoxelMesh, disposeVoxelMesh, type Voxel } from './voxel';

export interface MandarinView {
  readonly group: THREE.Group;
  /** Невидимая сфера для raycast (взаимодействие — в interactions.ts). */
  readonly proxy: THREE.Mesh;
  readonly position: THREE.Vector3;
  /** Тянут мышкой: ставим мандарин под курсор (XZ), вращение — по смещению. */
  dragTo(x: number, z: number): void;
  /** Отпустили: катится дальше с начальной скоростью (мир. ед./с). */
  release(vx: number, vz: number): void;
  update(dt: number, state: Readonly<GameState>): void;
  dispose(): void;
}

function buildMandarin(): THREE.Group {
  const voxels: Voxel[] = [];
  for (let x = -2; x <= 2; x += 1) {
    for (let y = -2; y <= 2; y += 1) {
      for (let z = -2; z <= 2; z += 1) {
        if (x * x + y * y + z * z > 5.4) continue;
        voxels.push({ x, y, z, color: PALETTE.orange });
      }
    }
  }
  // Блик и листик сверху — чтобы читалось «мандарин», а не «апельсиновый кубик».
  voxels.push({ x: -1, y: 1, z: -2, color: 0xffc98a });
  voxels.push({ x: 0, y: 3, z: 0, color: PALETTE.green });
  voxels.push({ x: 1, y: 3, z: 0, color: PALETTE.greenDark });
  return buildVoxelMesh(voxels, { voxelSize: MANDARIN.voxelSize });
}

export function createMandarin(): MandarinView {
  const group = new THREE.Group();
  group.name = 'mandarin';

  const model = buildMandarin();
  group.add(model);

  const proxy = new THREE.Mesh(
    new THREE.SphereGeometry(MANDARIN.grabRadius, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.name = 'mandarin-proxy';
  proxy.userData.pickKind = 'mandarin';
  group.add(proxy);

  let x: number = MANDARIN.start.x;
  let z: number = MANDARIN.start.z;
  let vx = 0;
  let vz = 0;
  let dragging = false;
  group.position.set(x, MANDARIN.height, z);

  const position = new THREE.Vector3(x, MANDARIN.height, z);
  const axis = new THREE.Vector3();
  const spin = new THREE.Quaternion();
  const radius = MANDARIN.voxelSize * 2.5;

  const roll = (dx: number, dz: number): void => {
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-5) return;
    // Катим вокруг оси, перпендикулярной направлению движения.
    axis.set(dz / dist, 0, -dx / dist);
    spin.setFromAxisAngle(axis, dist / radius);
    model.quaternion.premultiply(spin);
  };

  const update = (dt: number, state: Readonly<GameState>): void => {
    if (state.mode === 'RESET') {
      // СБРОС возвращает мандарин на место.
      x = MANDARIN.start.x;
      z = MANDARIN.start.z;
      vx = 0;
      vz = 0;
    }
    if (!dragging && (Math.abs(vx) > MANDARIN.stopSpeed || Math.abs(vz) > MANDARIN.stopSpeed)) {
      const prevX = x;
      const prevZ = z;
      x += vx * dt;
      z += vz * dt;
      const damp = Math.max(0, 1 - MANDARIN.friction * dt);
      vx *= damp;
      vz *= damp;
      const { minX, maxX, minZ, maxZ } = MANDARIN.bounds;
      if (x < minX) {
        x = minX;
        vx = Math.abs(vx) * 0.45;
      } else if (x > maxX) {
        x = maxX;
        vx = -Math.abs(vx) * 0.45;
      }
      if (z < minZ) {
        z = minZ;
        vz = Math.abs(vz) * 0.45;
      } else if (z > maxZ) {
        z = maxZ;
        vz = -Math.abs(vz) * 0.45;
      }
      roll(x - prevX, z - prevZ);
    } else if (dragging) {
      vx = 0;
      vz = 0;
    }
    group.position.set(x, MANDARIN.height, z);
    position.set(x, MANDARIN.height, z);
  };

  return {
    group,
    proxy,
    position,
    dragTo(nextX: number, nextZ: number): void {
      const { minX, maxX, minZ, maxZ } = MANDARIN.bounds;
      const clampedX = Math.min(maxX, Math.max(minX, nextX));
      const clampedZ = Math.min(maxZ, Math.max(minZ, nextZ));
      dragging = true;
      roll(clampedX - x, clampedZ - z);
      x = clampedX;
      z = clampedZ;
      group.position.set(x, MANDARIN.height, z);
      position.set(x, MANDARIN.height, z);
    },
    release(nextVx: number, nextVz: number): void {
      dragging = false;
      const speed = Math.hypot(nextVx, nextVz);
      const scale = speed > MANDARIN.maxSpeed ? MANDARIN.maxSpeed / speed : 1;
      vx = nextVx * scale;
      vz = nextVz * scale;
    },
    update,
    dispose(): void {
      group.removeFromParent();
      disposeVoxelMesh(model);
      proxy.geometry.dispose();
      if (proxy.material instanceof THREE.Material) proxy.material.dispose();
      model.removeFromParent();
    },
  };
}
