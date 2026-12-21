/**
 * Кот-тимлид (пасхалка этапа 11, init.md §10): воксельный рыжий кот гуляет по снегу,
 * иногда идёт спать к площадке ракеты и иногда утаскивает мандарин от ёлки.
 * Клик по коту — «мур» (текст показывает interactions.ts).
 * Модель — два InstancedMesh (корпус и хвост), корпус покачивается, хвост виляет.
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { CAT, SNOWBALL } from './data';
import { buildVoxelMesh, disposeVoxelMesh, type Voxel } from './voxel';
import type { GameState } from './state';

export interface CatDeps {
  readonly audio?: AudioEngine;
  /** Следы на снегу (общий пул footprints.ts). */
  readonly footprints?: { print(x: number, z: number, yaw: number, scale?: number): void };
  /** Событие для всплывающей фразы над сценой (текст показывается в interactions.ts). */
  readonly onEvent?: (text: string) => void;
  /** Кот утащил мандарин (гостевой счётчик на табло). */
  readonly onSteal?: () => void;
}

export interface CatView {
  readonly group: THREE.Group;
  /** Позиция кота в мире — для hover-подсказки и proxy-объекта raycast. */
  readonly position: THREE.Vector3;
  /** Клик по коту: урчание и случайная «реплика». */
  purr(): string;
  /** Снежок плюхнулся рядом: кот отбегает в сторону от точки (x, z). */
  scare(x: number, z: number): void;
  update(dt: number, state: Readonly<GameState>): void;
  dispose(): void;
}

type Purpose = 'roam' | 'sleep' | 'steal' | 'carry';

interface Point {
  x: number;
  z: number;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Собирает сетку кота: корпус с головой, уши, глаза, нос и лапы. */
function buildBody(): THREE.Group {
  const { fur, furDark, belly, nose, eye } = CAT.colors;
  const map = new Map<string, Voxel>();
  const put = (x: number, y: number, z: number, color: number): void => {
    map.set(`${x},${y},${z}`, { x, y, z, color });
  };
  const fill = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number): void => {
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) put(x, y, z, color);
      }
    }
  };

  // Лапы: четыре столбика под корпусом.
  fill(-2, -1, 0, 1, -3, -2, furDark);
  fill(1, 2, 0, 1, -3, -2, furDark);
  fill(-2, -1, 0, 1, 2, 3, furDark);
  fill(1, 2, 0, 1, 2, 3, furDark);
  // Корпус и кремовое брюшко.
  fill(-2, 2, 2, 4, -3, 3, fur);
  fill(-2, 2, 2, 2, -1, 2, belly);
  // Голова.
  fill(-2, 2, 4, 6, 4, 6, fur);
  // Уши.
  put(-2, 7, 4, furDark);
  put(-2, 7, 5, furDark);
  put(2, 7, 4, furDark);
  put(2, 7, 5, furDark);
  // Глаза и нос на передней грани головы.
  put(-1, 5, 6, eye);
  put(1, 5, 6, eye);
  put(0, 4, 6, nose);

  return buildVoxelMesh([...map.values()], { voxelSize: CAT.voxelSize });
}

/** Хвост: отдельная сетка с собственным пивотом — им машем в такт шагам. */
function buildTail(): THREE.Group {
  const { fur, furDark } = CAT.colors;
  const voxels: Voxel[] = [
    { x: 0, y: 0, z: -1, color: fur },
    { x: 0, y: 0, z: -2, color: fur },
    { x: 0, y: 0, z: -3, color: fur },
    { x: 0, y: 1, z: -3, color: fur },
    { x: 0, y: 2, z: -3, color: fur },
    { x: 0, y: 3, z: -3, color: furDark },
  ];
  return buildVoxelMesh(voxels, { voxelSize: CAT.voxelSize });
}

/** Мандарин в зубах, пока кот его несёт. */
function buildCarriedMandarin(): THREE.Group {
  const { mandarin, leaf } = CAT.colors;
  const voxels: Voxel[] = [];
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 2) continue;
        voxels.push({ x, y, z, color: mandarin });
      }
    }
  }
  voxels.push({ x: 0, y: 2, z: 0, color: leaf });
  return buildVoxelMesh(voxels, { voxelSize: CAT.voxelSize * 1.4 });
}

export function createCat(deps: CatDeps = {}): CatView {
  const group = new THREE.Group();
  group.name = 'cat';

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = CAT.voxelSize * 0.5;
  group.add(bodyPivot);

  const body = buildBody();
  bodyPivot.add(body);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, CAT.voxelSize * 5, -CAT.voxelSize * 3);
  const tail = buildTail();
  tailPivot.add(tail);
  bodyPivot.add(tailPivot);

  const carried = buildCarriedMandarin();
  carried.position.set(0, CAT.voxelSize * 4.4, CAT.voxelSize * 7.6);
  carried.visible = false;
  bodyPivot.add(carried);

  const start = CAT.path[0] ?? { x: 0, z: 0 };
  const position = new THREE.Vector3(start.x, 0, start.z);
  group.position.copy(position);

  let x: number = start.x;
  let z: number = start.z;
  let yaw = 0.4;
  let phase: 'walk' | 'rest' = 'rest';
  let purpose: Purpose = 'roam';
  let target: Point = { x: start.x, z: start.z };
  let wait = rand(CAT.restSecondsMin, CAT.restSecondsMax);
  let sleeping = false;
  let carrying = false;
  let sleepIn = rand(CAT.sleepEveryMin, CAT.sleepEveryMax);
  let stealIn = rand(CAT.stealEveryMin, CAT.stealEveryMax);
  let time = 0;
  let printAccum = 0;
  /** Сколько секунд кот ещё удирает после снежка. */
  let fleeTime = 0;

  const chooseIntent = (): void => {
    if (stealIn <= 0) {
      purpose = 'steal';
      target = CAT.stealSpot;
      stealIn = rand(CAT.stealEveryMin, CAT.stealEveryMax);
    } else if (sleepIn <= 0) {
      purpose = 'sleep';
      target = CAT.sleepSpot;
      sleepIn = rand(CAT.sleepEveryMin, CAT.sleepEveryMax);
    } else {
      purpose = 'roam';
      const spots = CAT.path;
      let next = spots[Math.floor(Math.random() * spots.length)] ?? CAT.path[0];
      if (next && Math.hypot(next.x - x, next.z - z) < 2.5) {
        next = spots[(spots.indexOf(next) + 3) % spots.length] ?? next;
      }
      target = next ?? { x, z };
    }
    phase = 'walk';
  };

  const arrive = (): void => {
    switch (purpose) {
      case 'steal':
        carrying = true;
        carried.visible = true;
        purpose = 'carry';
        target = CAT.hideSpot;
        phase = 'walk';
        break;
      case 'carry':
        carrying = false;
        carried.visible = false;
        phase = 'rest';
        wait = rand(1.2, 2.4);
        deps.onEvent?.(CAT.stealToast);
        deps.onSteal?.();
        break;
      case 'sleep':
        phase = 'rest';
        sleeping = true;
        wait = CAT.sleepSeconds;
        deps.onEvent?.(CAT.sleepToast);
        break;
      default:
        phase = 'rest';
        wait = rand(CAT.restSecondsMin, CAT.restSecondsMax);
        break;
    }
  };

  const update = (dt: number, _state: Readonly<GameState>): void => {
    time += dt;
    sleepIn -= dt;
    stealIn -= dt;
    if (fleeTime > 0) fleeTime = Math.max(0, fleeTime - dt);

    if (phase === 'walk') {
      const dx = target.x - x;
      const dz = target.z - z;
      const dist = Math.hypot(dx, dz);
      const speed = fleeTime > 0 ? CAT.runSpeed : CAT.walkSpeed * (carrying ? 0.8 : 1);
      if (dist <= 0.14) {
        x = target.x;
        z = target.z;
        arrive();
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const maxTurn = (fleeTime > 0 ? 8 : 3.6) * dt;
        yaw += Math.abs(diff) <= maxTurn ? diff : Math.sign(diff) * maxTurn;
        const step = Math.min(dist, speed * dt);
        x += (dx / dist) * step;
        z += (dz / dist) * step;
        // Следы кота: маленькие, реже и попеременно.
        printAccum += step;
        if (deps.footprints && printAccum > 0.42) {
          printAccum = 0;
          const side = Math.random() > 0.5 ? 0.09 : -0.09;
          deps.footprints.print(
            x - Math.cos(yaw) * side,
            z + Math.sin(yaw) * side,
            yaw,
            CAT.voxelSize * 2.1,
          );
        }
      }
    } else {
      wait -= dt;
      if (wait <= 0) {
        sleeping = false;
        chooseIntent();
      }
    }

    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    position.set(x, 0, z);

    // Анимация: шаг покачивает корпус, хвост виляет; лёжа — кот прижимается к снегу.
    const walking = phase === 'walk';
    const bob = sleeping ? 0 : walking ? Math.abs(Math.sin(time * 9)) * CAT.voxelSize * 0.7 : Math.sin(time * 2) * CAT.voxelSize * 0.25;
    bodyPivot.position.y = CAT.voxelSize * (sleeping ? 0.2 : 0.5) + bob;
    bodyPivot.rotation.x = sleeping ? -0.12 : walking ? 0.04 : 0;
    tailPivot.rotation.y = Math.sin(time * (walking ? 5 : sleeping ? 1.1 : 2)) * (walking ? 0.55 : 0.3);
    tailPivot.rotation.z = sleeping ? 0.5 : 0;
  };

  return {
    group,
    position,
    purr(): string {
      deps.audio?.purr();
      const list = CAT.sayings;
      return list[Math.floor(Math.random() * list.length)] ?? 'Мур!';
    },
    scare(fromX: number, fromZ: number): void {
      // Удираем в сторону от снежка, в пределах свободного снега.
      const dx = x - fromX;
      const dz = z - fromZ;
      const len = Math.hypot(dx, dz) || 1;
      const nextX = Math.min(13, Math.max(-13, x + (dx / len) * SNOWBALL.catFleeDistance));
      const nextZ = Math.min(14, Math.max(-11, z + (dz / len) * SNOWBALL.catFleeDistance));
      purpose = 'roam';
      target = { x: nextX, z: nextZ };
      phase = 'walk';
      fleeTime = 1.6;
      sleeping = false;
    },
    update,
    dispose(): void {
      group.removeFromParent();
      for (const part of [body, tail, carried]) disposeVoxelMesh(part);
      body.removeFromParent();
      tail.removeFromParent();
      carried.removeFromParent();
    },
  };
}
