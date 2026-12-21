/**
 * Снежок зрителя (этап 12, init.md §19): клик по пустому снегу — из точки обзора
 * летит снежок по дуге к месту клика. В полёте он задевает героев, на «плюхе»
 * разлетается снежная крошка, ближний герой уворачивается и возмущается,
 * кот удирает, а мандарин откатывается.
 *
 * Снежки — один InstancedMesh (до SNOWBALL.maxActive в полёте), крошка — пул частиц.
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { SNOWBALL } from './data';
import { createVoxelParticlePool } from './effects';
import type { TeamMember } from './team';

export interface SnowballDeps {
  readonly camera: THREE.PerspectiveCamera;
  readonly domElement: HTMLElement;
  readonly members: readonly TeamMember[];
  readonly audio?: AudioEngine;
  /** Удивить героя, в которого попали (team.react). */
  readonly react: (memberIndex: number) => void;
  /** Реплика героя в облачке (sayings.sayLine). */
  readonly say: (memberIndex: number, text: string) => void;
  readonly cat?: { readonly position: THREE.Vector3; scare(x: number, z: number): void };
  readonly mandarin?: { readonly position: THREE.Vector3; release(vx: number, vz: number): void };
  /** Всплывающая фраза над точкой сцены (кот: «Мяу!»). */
  readonly onEvent?: (text: string, x: number, z: number) => void;
  /** Бросили снежок (счётчик на табло). */
  readonly onThrow?: () => void;
  /** Снежок задел героя (счётчик попаданий). */
  readonly onHit?: () => void;
  /** Команда начала кидать снежки в ответ. */
  readonly onRetaliate?: (text: string) => void;
}

export interface SnowballsView {
  readonly group: THREE.Group;
  /** Клик по снегу: бросок к точке под курсором. false — мимо (небо) или ещё не остыло. */
  throwAt(clientX: number, clientY: number): boolean;
  /** Большой плюх в точке (снежный ком): брызги и реакция окружения. */
  splatAt(x: number, y: number, z: number, count?: number): void;
  update(dt: number): void;
  dispose(): void;
}

interface Ball {
  active: boolean;
  /** Ответный снежок летит в зрителя — героев не задевает, в конце «плюхает» в экран. */
  returning: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickLine(list: readonly string[]): string {
  return list[Math.floor(Math.random() * list.length)] ?? '';
}

export function createSnowballs(deps: SnowballDeps): SnowballsView {
  const group = new THREE.Group();
  group.name = 'snowballs';

  const ballGeometry = new THREE.SphereGeometry(SNOWBALL.radius, 10, 8);
  const ballMaterial = new THREE.MeshStandardMaterial({ color: 0xeef5ff, roughness: 0.9, metalness: 0 });
  const mesh = new THREE.InstancedMesh(ballGeometry, ballMaterial, SNOWBALL.maxActive);
  mesh.name = 'snowball-balls';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);

  const splat = createVoxelParticlePool(
    SNOWBALL.splatCapacity,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'snow-splat',
  );
  group.add(splat.mesh);

  const balls: Ball[] = Array.from({ length: SNOWBALL.maxActive }, () => ({
    active: false,
    returning: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
  }));

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < SNOWBALL.maxActive; i += 1) mesh.setMatrixAt(i, zero);

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const target = new THREE.Vector3();
  let cooldown = 0;

  /** Ответка: времена попаданий в окне, таймеры перестрелки. */
  const hitTimes: number[] = [];
  let retaliateLeft = 0;
  let retaliateTimer = 0;

  /** Крошка снега в точке плюха. */
  const splatAt = (x: number, y: number, z: number, count: number = SNOWBALL.splatParticles): void => {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const kick = rand(1.1, 3.4);
      splat.spawn({
        x,
        y: Math.max(0.12, y),
        z,
        vx: Math.cos(angle) * kick,
        vy: rand(1.4, 3.6),
        vz: Math.sin(angle) * kick,
        size: rand(0.09, 0.19),
        color: Math.random() > 0.35 ? 0xffffff : 0xdbe9ff,
        life: rand(0.45, 0.95),
        gravity: 9,
        drag: 0.6,
        bounce: 0.35,
        fade: 0.5,
        spin: 6,
      });
    }
  };

  /** «Снежок в экран»: белое пятно на оверлее, когда ответный снежок долетел до зрителя. */
  const screenSplat = (): void => {
    const el = document.createElement('div');
    el.className = 'snow-hit';
    const size = Math.round(rand(90, 170));
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.left = `${rand(6, 94).toFixed(1)}%`;
    el.style.top = `${rand(6, 94).toFixed(1)}%`;
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), SNOWBALL.screenSplatSeconds * 1000);
  };

  /** Засчитать попадание; набралось достаточно — команда отвечает снежками. */
  const recordHit = (): void => {
    deps.onHit?.();
    const now = performance.now();
    hitTimes.push(now);
    const cutoff = now - SNOWBALL.retaliateWindowSeconds * 1000;
    while (hitTimes.length > 0 && (hitTimes[0] ?? 0) < cutoff) hitTimes.shift();
    if (retaliateLeft <= 0 && hitTimes.length >= SNOWBALL.retaliateAfter) {
      hitTimes.length = 0;
      retaliateLeft = SNOWBALL.retaliateSeconds;
      retaliateTimer = 0.35;
      deps.onRetaliate?.(pickLine(SNOWBALL.retaliatePhrases));
    }
  };

  /** Реакция окружения на плюх: герой рядом, кот, мандарин. */
  const reactAround = (x: number, z: number): void => {
    let nearest = -1;
    let best = Number.POSITIVE_INFINITY;
    deps.members.forEach((member, index) => {
      const dist = Math.hypot(member.position.x - x, member.position.z - z);
      if (dist < best) {
        best = dist;
        nearest = index;
      }
    });
    if (nearest >= 0 && best <= SNOWBALL.reactRadius) {
      deps.react(nearest);
      deps.say(nearest, pickLine(SNOWBALL.says));
      recordHit();
    }

    const cat = deps.cat;
    if (cat && Math.hypot(cat.position.x - x, cat.position.z - z) <= SNOWBALL.catScareRadius) {
      cat.scare(x, z);
      deps.audio?.pop();
      deps.onEvent?.(SNOWBALL.catSays, cat.position.x, cat.position.z);
    }

    const mandarin = deps.mandarin;
    if (mandarin) {
      const dx = mandarin.position.x - x;
      const dz = mandarin.position.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist <= SNOWBALL.mandarinKickRadius) {
        const len = dist || 1;
        mandarin.release((dx / len) * SNOWBALL.mandarinKickSpeed, (dz / len) * SNOWBALL.mandarinKickSpeed);
      }
    }
  };

  const landBall = (ball: Ball): void => {
    ball.active = false;
    deps.audio?.snowSplat();
    splatAt(ball.x, ball.y, ball.z);
    reactAround(ball.x, ball.z);
  };

  /** Ответный снежок: летит от случайного героя в сторону зрителя. */
  const launchReturn = (): void => {
    const ball = balls.find((item) => !item.active);
    if (!ball) return;
    const grounded = deps.members.filter((member) => member.position.y < 0.3);
    const shooter = grounded[Math.floor(Math.random() * grounded.length)] ?? deps.members[0];
    if (!shooter) return;
    const cam = deps.camera.position;
    const flight = Math.max(0.3, SNOWBALL.maxFlightSeconds * 0.7);
    ball.active = true;
    ball.returning = true;
    ball.x = shooter.position.x;
    ball.y = shooter.position.y + 1.4;
    ball.z = shooter.position.z;
    ball.vx = (cam.x - ball.x) / flight;
    ball.vz = (cam.z - ball.z) / flight;
    ball.vy = (cam.y - ball.y) / flight + 0.5 * SNOWBALL.gravity * flight;
    deps.audio?.snowballThrow();
  };

  const update = (dt: number): void => {
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);
    if (retaliateLeft > 0) {
      retaliateLeft = Math.max(0, retaliateLeft - dt);
      retaliateTimer -= dt;
      if (retaliateTimer <= 0) {
        retaliateTimer = SNOWBALL.retaliateInterval;
        launchReturn();
      }
    }
    let anyActive = false;
    for (let i = 0; i < balls.length; i += 1) {
      const ball = balls[i];
      if (!ball || !ball.active) {
        mesh.setMatrixAt(i, zero);
        continue;
      }
      ball.vy -= SNOWBALL.gravity * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;

      if (ball.returning) {
        // Ответный снежок долетел до зрителя — «плюх» в экран.
        const cam = deps.camera.position;
        if (Math.hypot(cam.x - ball.x, cam.y - ball.y, cam.z - ball.z) < 3) {
          screenSplat();
          deps.audio?.snowSplat();
          ball.active = false;
          mesh.setMatrixAt(i, zero);
          continue;
        }
        position.set(ball.x, ball.y, ball.z);
        matrix.compose(position, quaternion.identity(), scale);
        mesh.setMatrixAt(i, matrix);
        anyActive = true;
        continue;
      }

      // Попали в героя: снежок «плюхается» о него, и он подпрыгивает от неожиданности.
      let hitMember = -1;
      deps.members.forEach((member, index) => {
        if (hitMember >= 0) return;
        const dx = member.position.x - ball.x;
        const dz = member.position.z - ball.z;
        const dy = ball.y - member.position.y;
        if (dx * dx + dz * dz < SNOWBALL.hitRadius * SNOWBALL.hitRadius && dy > 0.2 && dy < SNOWBALL.hitHeight * 2) {
          hitMember = index;
        }
      });
      if (hitMember >= 0) {
        deps.audio?.snowSplat();
        splatAt(ball.x, ball.y, ball.z);
        deps.react(hitMember);
        deps.say(hitMember, pickLine(SNOWBALL.says));
        recordHit();
        ball.active = false;
        mesh.setMatrixAt(i, zero);
        continue;
      }

      if (ball.y <= 0.1) {
        ball.y = 0.1;
        landBall(ball);
        mesh.setMatrixAt(i, zero);
        continue;
      }

      position.set(ball.x, ball.y, ball.z);
      matrix.compose(position, quaternion.identity(), scale);
      mesh.setMatrixAt(i, matrix);
      anyActive = true;
    }
    if (anyActive || cooldown > 0) mesh.instanceMatrix.needsUpdate = true;
    splat.update(dt);
  };

  return {
    group,
    throwAt(clientX: number, clientY: number): boolean {
      if (cooldown > 0) return false;
      const rect = deps.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -(((clientY - rect.top) / rect.height) * 2 - 1),
      );
      raycaster.setFromCamera(pointerNdc, deps.camera);
      if (!raycaster.ray.intersectPlane(groundPlane, target)) return false;
      // Бросаем только «во двор»: цель за бортиком притягиваем к краю.
      target.x = Math.min(17.5, Math.max(-17.5, target.x));
      target.z = Math.min(16.5, Math.max(-16.5, target.z));

      const ball = balls.find((item) => !item.active);
      if (!ball) return false;

      const start = deps.camera.position;
      const dist = Math.hypot(target.x - start.x, target.y - start.y, target.z - start.z);
      const flight = Math.min(
        SNOWBALL.maxFlightSeconds,
        Math.max(SNOWBALL.minFlightSeconds, dist / SNOWBALL.speed),
      );
      ball.active = true;
      ball.returning = false;
      ball.x = start.x;
      ball.y = start.y;
      ball.z = start.z;
      ball.vx = (target.x - start.x) / flight;
      ball.vz = (target.z - start.z) / flight;
      // Вертикальная скорость подобрана так, чтобы ровно через flight секунд снежок был на снегу.
      ball.vy = (target.y - start.y) / flight + 0.5 * SNOWBALL.gravity * flight;
      cooldown = SNOWBALL.cooldown;
      deps.audio?.snowballThrow();
      deps.onThrow?.();
      return true;
    },
    splatAt(x: number, y: number, z: number, count = SNOWBALL.splatParticles): void {
      deps.audio?.snowSplat();
      splatAt(x, y, z, count);
      reactAround(x, z);
    },
    update,
    dispose(): void {
      group.removeFromParent();
      mesh.dispose();
      ballGeometry.dispose();
      ballMaterial.dispose();
      splat.dispose();
    },
  };
}
