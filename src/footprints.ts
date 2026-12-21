/**
 * Следы на снегу за персонажами (пасхалка этапа 11): пул плоских «отпечатков»
 * одним InstancedMesh — левая и правая нога по очереди, след тает за FOOTPRINTS.life секунд.
 * Следы оставляют только те, кто идёт по снегу (не на лестнице и не в офисе).
 */
import * as THREE from 'three';
import { FOOTPRINTS } from './data';
import { makeRadialTexture } from './effects';
import type { GameState } from './state';
import type { TeamMember } from './team';

export interface FootprintsView {
  readonly mesh: THREE.InstancedMesh;
  /** Читает позиции героев и оставляет следы, если они сдвинулись на шаг. */
  update(dt: number, members: readonly TeamMember[], state: Readonly<GameState>): void;
  /** Разовый след (кот). */
  print(x: number, z: number, yaw: number, scale?: number): void;
  clear(): void;
  dispose(): void;
}

interface Print {
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  age: number;
  life: number;
  scale: number;
}

interface Walker {
  lastX: number;
  lastZ: number;
  /** 1 — следующий след левой ногой, -1 — правой. */
  side: 1 | -1;
  tracking: boolean;
}

export function createFootprints(): FootprintsView {
  const texture = makeRadialTexture(
    [
      [0, 'rgba(255,255,255,0.95)'],
      [0.5, 'rgba(255,255,255,0.55)'],
      [1, 'rgba(255,255,255,0)'],
    ],
    48,
  );
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: FOOTPRINTS.color,
    transparent: true,
    opacity: FOOTPRINTS.opacity,
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, FOOTPRINTS.capacity);
  mesh.name = 'footprints';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < FOOTPRINTS.capacity; i += 1) mesh.setMatrixAt(i, zero);

  const prints: Print[] = Array.from({ length: FOOTPRINTS.capacity }, () => ({
    active: false,
    x: 0,
    z: 0,
    yaw: 0,
    age: 0,
    life: FOOTPRINTS.life,
    scale: 1,
  }));
  const walkers = new Map<number, Walker>();
  let cursor = 0;
  let lastMode: GameState['mode'] | null = null;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();

  /** Плоский «отпечаток» размером size с поворотом yaw вокруг вертикали. */
  const write = (index: number, x: number, z: number, yaw: number, size: number): void => {
    euler.set(-Math.PI / 2, yaw, 0, 'YXZ');
    quaternion.setFromEuler(euler);
    position.set(x, 0.02, z);
    scale.set(size, size * 1.35, size);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(index, matrix);
  };

  const spawn = (x: number, z: number, yaw: number, size: number): void => {
    let index = -1;
    for (let step = 0; step < FOOTPRINTS.capacity; step += 1) {
      const candidate = (cursor + step) % FOOTPRINTS.capacity;
      const slot = prints[candidate];
      if (slot && !slot.active) {
        index = candidate;
        break;
      }
    }
    if (index < 0) index = cursor;
    const slot = prints[index];
    if (!slot) return;
    cursor = (index + 1) % FOOTPRINTS.capacity;
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.yaw = yaw;
    slot.age = 0;
    slot.life = FOOTPRINTS.life;
    slot.scale = size;
    write(index, x, z, yaw, size);
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    mesh,
    update(dt, members, state): void {
      if (state.mode !== lastMode) {
        lastMode = state.mode;
        if (state.mode === 'RESET') {
          for (const walker of walkers.values()) walker.tracking = false;
        }
      }

      // Следы в снегу: шаг за шагом, попеременно левой и правой ногой.
      members.forEach((member, index) => {
        const x = member.position.x;
        const z = member.position.z;
        let walker = walkers.get(index);
        if (!walker) {
          walker = { lastX: x, lastZ: z, side: 1, tracking: false };
          walkers.set(index, walker);
        }
        if (member.position.y > 0.25) {
          walker.tracking = false;
          return;
        }
        if (!walker.tracking) {
          walker.tracking = true;
          walker.lastX = x;
          walker.lastZ = z;
          return;
        }
        const dx = x - walker.lastX;
        const dz = z - walker.lastZ;
        const dist = Math.hypot(dx, dz);
        if (dist < FOOTPRINTS.step) return;
        const yaw = Math.atan2(dx, dz);
        // Смещаем отпечаток вбок от линии движения — так видно, что ног две.
        spawn(
          walker.lastX + dx * 0.5 - Math.cos(yaw) * FOOTPRINTS.side * walker.side,
          walker.lastZ + dz * 0.5 + Math.sin(yaw) * FOOTPRINTS.side * walker.side,
          yaw,
          FOOTPRINTS.size,
        );
        walker.side = walker.side === 1 ? -1 : 1;
        walker.lastX = x;
        walker.lastZ = z;
      });

      // Таяние: след живёт FOOTPRINTS.life секунд и плавно уменьшается.
      let changed = false;
      for (let i = 0; i < FOOTPRINTS.capacity; i += 1) {
        const slot = prints[i];
        if (!slot || !slot.active) continue;
        slot.age += dt;
        if (slot.age >= slot.life) {
          slot.active = false;
          mesh.setMatrixAt(i, zero);
          changed = true;
          continue;
        }
        const k = 1 - slot.age / slot.life;
        write(i, slot.x, slot.z, slot.yaw, slot.scale * (0.45 + 0.55 * k));
        changed = true;
      }
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    },
    print(x, z, yaw, scaleValue = FOOTPRINTS.size * 0.55): void {
      spawn(x, z, yaw, scaleValue);
    },
    clear(): void {
      for (let i = 0; i < FOOTPRINTS.capacity; i += 1) {
        const slot = prints[i];
        if (slot) slot.active = false;
        mesh.setMatrixAt(i, zero);
      }
      for (const walker of walkers.values()) walker.tracking = false;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
