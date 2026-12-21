/**
 * Рассыпание воксельного сооружения на кубики (marketplace, PP20, tariff):
 * при нажатии кубики разлетаются от центра, скачут по снегу и оседают,
 * а через reassembleMin..reassembleMax секунд слетаются обратно снизу вверх.
 */
import * as THREE from 'three';
import { COLLAPSE } from '../data';

export type CollapsePhase = 'intact' | 'collapsed' | 'assembling';

export interface CollapseHandle {
  /** Текущая фаза: целое, рассыпано на кубики или собирается обратно. */
  phase(): CollapsePhase;
  /** Нажатие: целое сооружение рассыпать, рассыпанное — собрать сразу. */
  press(): void;
  update(dt: number): void;
}

export interface CollapseOptions {
  /** Центр сооружения в мире (XZ): от него кубики разлетаются в стороны. */
  readonly centerX: number;
  readonly centerZ: number;
  /** Сколько секунд кубики лежат рассыпанными, прежде чем начнётся сборка. */
  readonly reassembleMin: number;
  readonly reassembleMax: number;
  /** Ярлык-табличка, который прячется, пока сооружение рассыпано. */
  readonly label?: THREE.Object3D | null;
}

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

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export function createCollapse(root: THREE.Object3D, options: CollapseOptions): CollapseHandle {
  const { centerX, centerZ, reassembleMin, reassembleMax, label = null } = options;

  const meshes: THREE.InstancedMesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) meshes.push(object);
  });
  const originals: Float32Array[] = meshes.map((mesh) =>
    Float32Array.from(mesh.instanceMatrix.array as Float32Array),
  );

  const groupMatrix = new THREE.Matrix4().compose(
    root.position,
    root.quaternion,
    new THREE.Vector3(1, 1, 1),
  );
  const invGroup = groupMatrix.clone().invert();
  const groupQuat = root.quaternion.clone();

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

  let phase: CollapsePhase = 'intact';
  let reassembleIn = 0;
  let assembleElapsed = 0;

  const startAssemble = (): void => {
    if (phase !== 'collapsed') return;
    phase = 'assembling';
    assembleElapsed = 0;
    for (const cube of cubes) {
      cube.fromPos.copy(cube.pos);
      cube.fromQuat.copy(cube.quat);
      cube.delay = cube.heightK * COLLAPSE.cubeStagger + rand(0, 0.08);
    }
  };

  const collapse = (): void => {
    if (phase !== 'intact') return;
    phase = 'collapsed';
    reassembleIn = rand(reassembleMin, reassembleMax);
    if (label) label.visible = false;
    for (const cube of cubes) {
      const dx = cube.homeWorld.x - centerX;
      const dz = cube.homeWorld.z - centerZ;
      const len = Math.hypot(dx, dz) || 1;
      const outward = rand(COLLAPSE.burstOut[0], COLLAPSE.burstOut[1]) + cube.heightK * 1.2;
      cube.pos.copy(cube.homeWorld);
      cube.quat.copy(groupQuat);
      cube.vel.set(
        (dx / len) * outward * rand(0.65, 1.15) + rand(-0.7, 0.7),
        rand(COLLAPSE.burstUp[0], COLLAPSE.burstUp[1]) + cube.heightK * 1.4,
        (dz / len) * outward * rand(0.65, 1.15) + rand(-0.5, 0.5),
      );
      cube.spin.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    }
  };

  const updateCollapsed = (dt: number): void => {
    const bound = COLLAPSE.bound;
    for (const cube of cubes) {
      cube.vel.y -= COLLAPSE.gravity * dt;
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
          cube.vel.y = -cube.vel.y * COLLAPSE.bounce;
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
      const t = (assembleElapsed - cube.delay) / COLLAPSE.assembleSeconds;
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
      if (label) label.visible = true;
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
    phase(): CollapsePhase {
      return phase;
    },
    press,
    update,
  };
}
