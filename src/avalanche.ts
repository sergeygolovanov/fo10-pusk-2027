/**
 * Снеговик-авария (этап 12, init.md §19): если три раза кликнуть по снеговику,
 * он превращается в огромный снежный ком, катится через двор, цепляя всё на пути,
 * и врезается в ракету. Прогресс откатывается к минимуму, начинается поломка
 * и починка «с начала», команда ругается, снеговик потом встаёт на место.
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { AVALANCHE } from './data';
import { LAYOUT } from './diorama/layout';
import { createVoxelParticlePool } from './effects';
import type { TeamMember } from './team';

export interface AvalancheDeps {
  readonly audio?: AudioEngine;
  readonly members: readonly TeamMember[];
  readonly cat?: { readonly position: THREE.Vector3; scare(x: number, z: number): void };
  readonly mandarin?: { readonly position: THREE.Vector3; release(vx: number, vz: number): void };
  /** Удивить героя, которого задел ком. */
  readonly react: (memberIndex: number) => void;
  /** Все паникуют после аварии. */
  readonly panicAll: () => void;
  /** Реплика героя в облачке. */
  readonly say: (memberIndex: number, text: string) => void;
  readonly onToast: (text: string) => void;
  /** Ком врезался в ракету: откатить прогресс и начать поломку. */
  readonly onCrash: () => void;
  /** Брызги снега в точке (делегируем в snowball.splatAt). */
  readonly splat: (x: number, y: number, z: number, count?: number) => void;
  readonly snowman: { setVisible(visible: boolean): void };
}

export interface AvalancheView {
  readonly group: THREE.Group;
  /** Клик по снеговику. true — ком сорвался с места (третий клик). */
  poke(): boolean;
  /** Снеговик на месте и доступен для кликов. */
  alive(): boolean;
  /** Текущая тряска камеры 0..1 (домножается на амплитуду в main.ts). */
  shake(): number;
  update(dt: number): void;
  dispose(): void;
}

type Phase = 'idle' | 'rolling' | 'crashed';

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickLine(list: readonly string[]): string {
  return list[Math.floor(Math.random() * list.length)] ?? '';
}

export function createAvalanche(deps: AvalancheDeps): AvalancheView {
  const group = new THREE.Group();
  group.name = 'avalanche';

  // Шар: один инстанс-меш с коркой из комков, которые «налипают» по пути.
  const ballGroup = new THREE.Group();
  const ballGeometry = new THREE.SphereGeometry(1, 20, 16);
  const ballMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.95, metalness: 0 });
  ballGroup.add(new THREE.Mesh(ballGeometry, ballMaterial));
  ballGroup.visible = false;
  group.add(ballGroup);

  const chunkGeometry = new THREE.BoxGeometry(0.34, 0.34, 0.34);
  const chunkMaterial = new THREE.MeshStandardMaterial({ color: 0xdfe9fb, roughness: 0.95 });
  const chunks: THREE.Mesh[] = [];
  for (let i = 0; i < AVALANCHE.chunks; i += 1) {
    const angle = (i / AVALANCHE.chunks) * Math.PI * 2;
    const latitude = Math.sin(i * 1.7) * 0.7;
    const chunk = new THREE.Mesh(chunkGeometry, chunkMaterial);
    chunk.position.set(Math.cos(angle) * 0.62, latitude, Math.sin(angle) * 0.62);
    chunk.scale.setScalar(rand(0.7, 1.25));
    chunk.visible = false;
    ballGroup.add(chunk);
    chunks.push(chunk);
  }

  const spray = createVoxelParticlePool(
    90,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'avalanche-spray',
  );
  group.add(spray.mesh);

  const startX = LAYOUT.snowman.x;
  const startZ = LAYOUT.snowman.z;
  const targetX = LAYOUT.repairPad.x;
  const targetZ = LAYOUT.repairPad.z;

  const position = new THREE.Vector3(startX, AVALANCHE.startRadius, startZ);
  let phase: Phase = 'idle';
  /** Времена кликов по снеговику (для окна pokeWindowSeconds). */
  const pokeTimes: number[] = [];
  let t = 0;
  let radius = AVALANCHE.startRadius;
  let sprayTimer = 0;
  let shakeLeft = 0;
  let restoreLeft = 0;
  /** Кого уже задели за этот прокат. */
  const hitMembers = new Set<number>();
  let catScared = false;
  let mandarinKicked = false;

  const rollProgress = (): number => Math.min(1, Math.max(0, t));

  const startRoll = (): void => {
    phase = 'rolling';
    t = 0;
    radius = AVALANCHE.startRadius;
    sprayTimer = 0;
    hitMembers.clear();
    catScared = false;
    mandarinKicked = false;
    ballGroup.visible = true;
    for (const chunk of chunks) chunk.visible = false;
    deps.snowman.setVisible(false);
    position.set(startX, radius, startZ);
    deps.audio?.speedSiren();
    deps.onToast(AVALANCHE.toastRoll);
  };

  /** Струя снега за комом. */
  const sprayAt = (cx: number, cy: number, cz: number): void => {
    for (let i = 0; i < 3; i += 1) {
      spray.spawn({
        x: cx + rand(-0.3, 0.3),
        y: Math.max(0.15, cy * 0.5),
        z: cz + rand(-0.3, 0.3),
        vx: rand(-1.2, 1.2),
        vy: rand(0.8, 2.4),
        vz: rand(-1.2, 1.2),
        size: rand(0.1, 0.22),
        color: Math.random() > 0.4 ? 0xffffff : 0xdbe9ff,
        life: rand(0.4, 0.8),
        gravity: 8,
        drag: 0.8,
        bounce: 0.3,
        fade: 0.6,
        spin: 6,
      });
    }
  };

  /** Что ком цепляет по пути: герои, кот, мандарин. */
  const sweep = (): void => {
    deps.members.forEach((member, index) => {
      if (hitMembers.has(index) || member.position.y > 0.3) return;
      if (Math.hypot(member.position.x - position.x, member.position.z - position.z) <= AVALANCHE.sweepRadius) {
        hitMembers.add(index);
        deps.react(index);
      }
    });

    const cat = deps.cat;
    if (cat && !catScared && Math.hypot(cat.position.x - position.x, cat.position.z - position.z) <= AVALANCHE.sweepRadius) {
      catScared = true;
      cat.scare(position.x, position.z);
      deps.audio?.pop();
    }

    const mandarin = deps.mandarin;
    if (
      mandarin &&
      !mandarinKicked &&
      Math.hypot(mandarin.position.x - position.x, mandarin.position.z - position.z) <= AVALANCHE.sweepRadius
    ) {
      mandarinKicked = true;
      const dx = mandarin.position.x - position.x;
      const dz = mandarin.position.z - position.z;
      const len = Math.hypot(dx, dz) || 1;
      mandarin.release((dx / len) * 5, (dz / len) * 5);
    }
  };

  /** Удар в ракету: прогресс к минимуму, паника и ругань. */
  const crash = (): void => {
    phase = 'crashed';
    restoreLeft = AVALANCHE.restoreSeconds;
    ballGroup.visible = false;
    shakeLeft = AVALANCHE.shakeSeconds;
    deps.audio?.crash();
    deps.splat(targetX, 1.6, targetZ, 42);
    deps.onCrash();
    deps.panicAll();

    // Трое случайных героев ругаются на снеговика.
    const ground = deps.members
      .map((member, index) => ({ member, index }))
      .filter((item) => item.member.position.y < 0.3);
    const speakers = new Set<number>();
    for (let i = 0; i < 3 && ground.length > 0; i += 1) {
      const pick = ground[Math.floor(Math.random() * ground.length)];
      if (!pick || speakers.has(pick.index)) continue;
      speakers.add(pick.index);
      deps.say(pick.index, pickLine(AVALANCHE.cries));
    }
    deps.onToast(AVALANCHE.toastCrash);
  };

  const update = (dt: number): void => {
    if (shakeLeft > 0) shakeLeft = Math.max(0, shakeLeft - dt);

    if (phase === 'rolling') {
      t += dt / AVALANCHE.rollSeconds;
      const k = rollProgress();
      // Немного «ускоряющегося» хода: сначала разгон, потом ровно.
      const ease = 1 - (1 - k) * (1 - k);
      const x = startX + (targetX - startX) * ease;
      const z = startZ + (targetZ - startZ) * ease;
      radius = AVALANCHE.startRadius + (AVALANCHE.endRadius - AVALANCHE.startRadius) * ease;
      position.set(x, radius * 0.92, z);
      ballGroup.position.set(x, radius * 0.92, z);
      ballGroup.scale.setScalar(radius);
      ballGroup.rotation.z -= dt * 5;
      ballGroup.rotation.x += dt * 2;

      // Комки «налипают» по мере прокатки.
      chunks.forEach((chunk, index) => {
        chunk.visible = index < Math.floor(k * chunks.length);
      });

      sweep();

      sprayTimer -= dt;
      if (sprayTimer <= 0) {
        sprayTimer = AVALANCHE.sprayEverySeconds;
        sprayAt(x - (targetX - startX) * 0.01, radius * 0.9, z - (targetZ - startZ) * 0.01);
      }

      if (t >= 1) crash();
    } else if (phase === 'crashed') {
      restoreLeft = Math.max(0, restoreLeft - dt);
      if (restoreLeft === 0) {
        phase = 'idle';
        deps.snowman.setVisible(true);
        deps.onToast(AVALANCHE.toastRestore);
        position.set(startX, AVALANCHE.startRadius, startZ);
      }
    }

    spray.update(dt);
  };

  return {
    group,
    poke(): boolean {
      if (phase !== 'idle') return false;
      const now = performance.now();
      const cutoff = now - AVALANCHE.pokeWindowSeconds * 1000;
      while (pokeTimes.length > 0 && (pokeTimes[0] ?? 0) < cutoff) pokeTimes.shift();
      pokeTimes.push(now);
      if (pokeTimes.length >= AVALANCHE.pokes) {
        pokeTimes.length = 0;
        startRoll();
        return true;
      }
      deps.audio?.pop();
      deps.onToast(AVALANCHE.pokePhrases[pokeTimes.length - 1] ?? AVALANCHE.hover);
      return false;
    },
    alive(): boolean {
      return phase === 'idle';
    },
    shake(): number {
      return shakeLeft > 0 ? (shakeLeft / AVALANCHE.shakeSeconds) * AVALANCHE.shakeAmplitude : 0;
    },
    update,
    dispose(): void {
      group.removeFromParent();
      ballGeometry.dispose();
      ballMaterial.dispose();
      chunkGeometry.dispose();
      chunkMaterial.dispose();
      spray.dispose();
    },
  };
}
