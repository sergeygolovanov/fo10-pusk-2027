/**
 * Снежный ком (этап 12, init.md §19): лежит на снегу у пульта, катается мышкой
 * и растёт от прокатки. Когда ком большой — клик запуливает его в ракету:
 * «БАХ!», брызги, новый ком появляется через пару секунд.
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { SNOW_ROLL } from './data';
import { LAYOUT } from './diorama/layout';

export interface SnowRollDeps {
  readonly audio?: AudioEngine;
  /** Ком врезался в ракету: (x, y, z) — точка попадания для брызг и фразы. */
  readonly onHit: (x: number, y: number, z: number) => void;
  /** Подсказка игроку («Ком готов!»). */
  readonly onToast: (text: string) => void;
}

export interface SnowRollView {
  readonly group: THREE.Group;
  /** Центр кома в мире — для proxy-объекта raycast. */
  readonly position: THREE.Vector3;
  radius(): number;
  ready(): boolean;
  /** Ком на снегу и с ним можно взаимодействовать (не летит и не ждёт пересоздания). */
  alive(): boolean;
  /** Тянут мышкой: двигаем ком и растим его от пройденного пути. */
  dragTo(x: number, z: number): void;
  /** Отпустили мышку. */
  release(): void;
  /** Клик по готовому кому: запулить в ракету. false — ещё маленький. */
  launch(): boolean;
  update(dt: number): void;
  dispose(): void;
}

export function createSnowRoll(deps: SnowRollDeps): SnowRollView {
  const group = new THREE.Group();
  group.name = 'snow-roll';

  const ball = new THREE.Group();
  const geometry = new THREE.SphereGeometry(1, 18, 14);
  const material = new THREE.MeshStandardMaterial({ color: 0xf2f8ff, roughness: 0.95, metalness: 0 });
  ball.add(new THREE.Mesh(geometry, material));

  // Снежная «корка»: пара серых комочков, чтобы было видно, как ком катится.
  const speckGeometry = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  const speckMaterial = new THREE.MeshStandardMaterial({ color: 0xc9d8f0, roughness: 0.9 });
  const speckDirs = [
    new THREE.Vector3(0.62, 0.62, 0.48).normalize(),
    new THREE.Vector3(-0.7, 0.35, 0.62).normalize(),
    new THREE.Vector3(0.2, -0.8, 0.56).normalize(),
  ];
  for (const dir of speckDirs) {
    const speck = new THREE.Mesh(speckGeometry, speckMaterial);
    speck.position.copy(dir);
    ball.add(speck);
  }
  group.add(ball);

  let x: number = SNOW_ROLL.start.x;
  let z: number = SNOW_ROLL.start.z;
  let radius: number = SNOW_ROLL.minRadius;
  let dragging = false;
  let hidden = false;
  /** Подсказку «ком готов» показываем один раз за прокатку. */
  let readyAnnounced = false;

  interface Flight {
    t: number;
    readonly fromX: number;
    readonly fromY: number;
    readonly fromZ: number;
    readonly toX: number;
    readonly toY: number;
    readonly toZ: number;
  }
  let flight: Flight | null = null;
  let resetTimer = 0;

  const position = new THREE.Vector3(x, SNOW_ROLL.height, z);
  const target = new THREE.Vector3(LAYOUT.repairPad.x, 2.2, LAYOUT.repairPad.z);
  const spin = new THREE.Quaternion();
  const axis = new THREE.Vector3();

  const isReady = (): boolean => radius >= SNOW_ROLL.readyRadius;

  const applyTransform = (): void => {
    ball.scale.setScalar(radius);
    group.position.set(x, SNOW_ROLL.height + radius * 0.55, z);
    position.set(x, SNOW_ROLL.height + radius * 0.55, z);
  };
  applyTransform();

  const roll = (dx: number, dz: number): void => {
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-5) return;
    axis.set(dz / dist, 0, -dx / dist);
    spin.setFromAxisAngle(axis, dist / Math.max(0.2, radius));
    ball.quaternion.premultiply(spin);
  };

  const reset = (): void => {
    x = SNOW_ROLL.start.x;
    z = SNOW_ROLL.start.z;
    radius = SNOW_ROLL.minRadius;
    hidden = false;
    readyAnnounced = false;
    ball.quaternion.identity();
    resetTimer = 0;
    applyTransform();
  };

  const update = (dt: number): void => {
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / SNOW_ROLL.flightSeconds);
      const k = flight.t;
      x = flight.fromX + (flight.toX - flight.fromX) * k;
      z = flight.fromZ + (flight.toZ - flight.fromZ) * k;
      const y = flight.fromY + (flight.toY - flight.fromY) * k + Math.sin(Math.PI * k) * 0.9;
      group.position.set(x, y, z);
      position.set(x, y, z);
      ball.rotation.x += dt * 9;
      if (flight.t >= 1) {
        const hitX = x;
        const hitZ = z;
        flight = null;
        hidden = true;
        ball.visible = false;
        resetTimer = SNOW_ROLL.resetSeconds;
        deps.audio?.crash();
        deps.onHit(hitX, 2.2, hitZ);
      }
      return;
    }
    if (resetTimer > 0) {
      resetTimer = Math.max(0, resetTimer - dt);
      if (resetTimer === 0) reset();
      return;
    }
    if (!hidden && !dragging) {
      // Лёгкое «дыхание» кома, чтобы он читался как живой объект.
      ball.position.y = Math.sin(performance.now() / 900) * 0.02;
    }
  };

  return {
    group,
    position,
    radius(): number {
      return radius;
    },
    ready: isReady,
    alive(): boolean {
      return !hidden && !flight && resetTimer <= 0;
    },
    dragTo(nextX: number, nextZ: number): void {
      if (flight || resetTimer > 0 || hidden) return;
      dragging = true;
      const dx = nextX - x;
      const dz = nextZ - z;
      x = nextX;
      z = nextZ;
      radius = Math.min(SNOW_ROLL.maxRadius, radius + Math.hypot(dx, dz) * SNOW_ROLL.growPerUnit);
      roll(dx, dz);
      applyTransform();
      if (!readyAnnounced && isReady()) {
        readyAnnounced = true;
        deps.onToast(SNOW_ROLL.toastReady);
      }
    },
    release(): void {
      dragging = false;
      if (!isReady() && radius > SNOW_ROLL.minRadius * 1.15) deps.onToast(SNOW_ROLL.toastHint);
    },
    launch(): boolean {
      if (flight || resetTimer > 0 || hidden || !isReady()) return false;
      deps.audio?.snowballThrow();
      flight = {
        t: 0,
        fromX: x,
        fromY: SNOW_ROLL.height + radius * 0.55,
        fromZ: z,
        toX: target.x,
        toY: target.y,
        toZ: target.z,
      };
      return true;
    },
    update,
    dispose(): void {
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
      speckGeometry.dispose();
      speckMaterial.dispose();
    },
  };
}
