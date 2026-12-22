/**
 * Поломка и починка (этап 6, init.md §9.1–9.2):
 * — BREAK: случайный вариант «тестер бьёт молотком» или «сверху падают чужаки»
 *   (а при аварии из READY/LAUNCH — дымный выброс у сопел), искры, дым из сопел,
 *   летящие запчасти, вспышка;
 * — REPAIR: сканирующее кольцо диагностики первые 2 секунды, затем сварка —
 *   искры в точках сварки у разработчиков;
 * — частицы — воксельные кубики в общих пулах (по одному InstancedMesh на пул).
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { HAVOC, TIMINGS } from './data';
import { LAYOUT } from './diorama/layout';
import { createVoxelParticlePool, makeRadialTexture } from './effects';
import type { CycleMode, GameState } from './state';

export interface BreakdownView {
  readonly group: THREE.Group;
  update(dt: number, state: Readonly<GameState>): void;
  dispose(): void;
}

export interface BreakdownDeps {
  readonly audio?: AudioEngine;
  /** Начался вариант «сверху падают чужаки» — в этот момент вся команда ругается. */
  readonly onStrangers?: () => void;
}

type BreakVariant = 'tester' | 'strangers' | 'crash';
type StrangerState = 'hidden' | 'fall' | 'bounce' | 'landed';

interface StrangerRuntime {
  state: StrangerState;
  spawnAt: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  hitY: number;
  timer: number;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickColor(list: readonly number[], fallback: number): number {
  return list[Math.floor(Math.random() * list.length)] ?? fallback;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createBreakdown(deps: BreakdownDeps = {}): BreakdownView {
  const { audio, onStrangers } = deps;
  const group = new THREE.Group();
  group.name = 'breakdown';
  const pad = LAYOUT.repairPad;
  const rocketFx = HAVOC.rocket;

  // --- Пулы частиц: искры, дым, запчасти ---
  const sparks = createVoxelParticlePool(
    HAVOC.sparks.capacity,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'sparks',
  );
  const smoke = createVoxelParticlePool(
    HAVOC.smoke.capacity,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      toneMapped: false,
    }),
    'smoke',
  );
  smoke.mesh.renderOrder = 3;
  const debris = createVoxelParticlePool(
    HAVOC.debris.capacity,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3 }),
    'debris',
  );
  group.add(sparks.mesh, smoke.mesh, debris.mesh);

  // --- Вспышка в точке удара (один спрайт с аддитивным свечением) ---
  const flashTexture = makeRadialTexture(
    [
      [0, 'rgba(255,244,214,1)'],
      [0.35, 'rgba(255,196,96,0.85)'],
      [1, 'rgba(255,120,40,0)'],
    ],
    128,
  );
  const flashMaterial = new THREE.SpriteMaterial({
    map: flashTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    opacity: 0,
  });
  const flash = new THREE.Sprite(flashMaterial);
  flash.visible = false;
  group.add(flash);
  let flashTime = -1;

  const triggerFlash = (x: number, y: number, z: number): void => {
    flash.position.set(x, y, z);
    flashTime = 0;
    flash.visible = true;
  };

  // --- Сканирующее кольцо диагностики ---
  const scanGeo = new THREE.TorusGeometry(HAVOC.scan.radius, HAVOC.scan.tube, 8, 40);
  const scanMat = new THREE.MeshBasicMaterial({
    color: HAVOC.colors.scan,
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
    depthWrite: false,
  });
  const scanRing = new THREE.Mesh(scanGeo, scanMat);
  scanRing.rotation.x = Math.PI / 2;
  scanRing.visible = false;
  group.add(scanRing);

  // --- Чужаки: один батч на тела (PBR) и один на светящиеся глаза (unlit) ---
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const strangerCount = HAVOC.strangers.count;
  const partCount = HAVOC.strangers.parts.length;
  const eyeCount = HAVOC.strangers.eyes.length;
  const strangerBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0.22 });
  const strangerEyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const strangerBodies = new THREE.InstancedMesh(boxGeo, strangerBodyMat, HAVOC.strangers.bodyCapacity);
  strangerBodies.name = 'strangers-body';
  strangerBodies.frustumCulled = false;
  strangerBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const strangerEyes = new THREE.InstancedMesh(boxGeo, strangerEyeMat, HAVOC.strangers.eyeCapacity);
  strangerEyes.name = 'strangers-eyes';
  strangerEyes.frustumCulled = false;
  strangerEyes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(strangerBodies, strangerEyes);

  const color = new THREE.Color();
  for (let i = 0; i < HAVOC.strangers.bodyCapacity; i += 1) {
    strangerBodies.setMatrixAt(i, zeroMatrix);
    const bodyHex = HAVOC.colors.strangers[0] ?? 0x5b3f9e;
    strangerBodies.setColorAt(i, color.setHex(bodyHex));
  }
  for (let s = 0; s < strangerCount; s += 1) {
    const bodyHex = HAVOC.colors.strangers[s % HAVOC.colors.strangers.length] ?? 0x5b3f9e;
    HAVOC.strangers.parts.forEach((part, p) => {
      const slot = s * partCount + p;
      const isAccent = part[6] === 1;
      strangerBodies.setColorAt(slot, color.setHex(isAccent ? HAVOC.colors.strangerHorn : bodyHex));
    });
  }
  if (strangerBodies.instanceColor) strangerBodies.instanceColor.needsUpdate = true;
  for (let i = 0; i < HAVOC.strangers.eyeCapacity; i += 1) {
    strangerEyes.setMatrixAt(i, zeroMatrix);
    strangerEyes.setColorAt(i, color.setHex(HAVOC.colors.strangerEye));
  }
  if (strangerEyes.instanceColor) strangerEyes.instanceColor.needsUpdate = true;

  const strangers: StrangerRuntime[] = Array.from({ length: strangerCount }, () => ({
    state: 'hidden',
    spawnAt: 0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    spinX: 0,
    spinY: 0,
    spinZ: 0,
    hitY: HAVOC.strangers.hitY,
    timer: 0,
  }));

  // --- Сценарий BREAK ---
  let lastMode: CycleMode | null = null;
  let variant: BreakVariant = 'tester';
  let breakElapsed = 0;
  let impactDone = false;
  let tailDone = false;
  let tail2Done = false;
  let engineSmokeTimer = 0;
  let hullSparkTimer = 0;
  let weldTimer = 0;
  let weldSoundTimer = 0;
  /** Ругань команды уже запущена для текущего падения чужаков. */
  let strangersCursed = false;

  // --- Спавнеры частиц ---
  const spawnSmoke = (x: number, y: number, z: number, scale = 1): void => {
    smoke.spawn({
      x,
      y,
      z,
      vx: rand(-0.5, 0.5),
      vy: HAVOC.smoke.rise * rand(0.7, 1.15),
      vz: rand(-0.35, 0.5),
      size: rand(0.55, 0.95) * scale,
      color: pickColor(HAVOC.colors.smoke, 0x6a7690),
      life: rand(1.6, 2.6),
      gravity: 0,
      drag: HAVOC.smoke.drag,
      grow: HAVOC.smoke.grow * rand(0.85, 1.15),
      spin: 1.3,
      fade: 0.42,
      ground: 0.02,
    });
  };

  const spawnEngineSmoke = (): void => {
    const angle = rand(0, Math.PI * 2);
    if (Math.random() < 0.6) {
      // Клубы из сопел у основания ракеты.
      const r = rocketFx.engineRadius * rand(0.35, 1.05);
      spawnSmoke(pad.x + Math.cos(angle) * r, rocketFx.engineY + rand(0, 0.5), pad.z + Math.sin(angle) * r);
    } else {
      // Дымок из пробоины на корпусе — выше толпы, хорошо виден.
      const r = rocketFx.hullRadius * rand(0.75, 1.0);
      const y = rand(rocketFx.engineY + 2.0, rocketFx.hullY + 1.6);
      spawnSmoke(pad.x + Math.cos(angle) * r, y, pad.z + Math.sin(angle) * r, 0.8);
    }
  };

  const spawnSparks = (
    x: number,
    y: number,
    z: number,
    count: number,
    palette: readonly number[],
    speed: number,
  ): void => {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const sp = speed * rand(0.35, 1.0);
      sparks.spawn({
        x: x + rand(-0.18, 0.18),
        y: y + rand(-0.18, 0.18),
        z: z + rand(-0.18, 0.18),
        vx: Math.cos(angle) * sp,
        vy: sp * rand(0.25, 0.95),
        vz: Math.sin(angle) * sp,
        size: rand(0.13, 0.28),
        color: pickColor(palette, 0xffc14d),
        life: rand(0.38, 0.9),
        gravity: HAVOC.sparks.gravity,
        drag: HAVOC.sparks.drag,
        bounce: HAVOC.sparks.bounce,
        spin: 9,
        fade: 0.35,
        ground: 0.03,
      });
    }
  };

  const spawnWeldSparks = (x: number, y: number, z: number, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const sp = rand(1.4, 4.0);
      sparks.spawn({
        x: x + rand(-0.12, 0.12),
        y: y + rand(-0.12, 0.12),
        z: z + rand(-0.12, 0.12),
        vx: Math.cos(angle) * sp,
        vy: rand(0.5, 3.0),
        vz: Math.sin(angle) * sp,
        size: rand(0.11, 0.22),
        color: pickColor(HAVOC.colors.weldSparks, 0xd8f6ff),
        life: rand(0.35, 0.75),
        gravity: 12,
        drag: 1.0,
        spin: 10,
        fade: 0.4,
        ground: 0.03,
      });
    }
  };

  const spawnDebris = (x: number, y: number, z: number, count: number, speed: number): void => {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const sp = speed * rand(0.35, 1.0);
      debris.spawn({
        x: x + rand(-0.35, 0.35),
        y: y + rand(-0.35, 0.55),
        z: z + rand(-0.35, 0.35),
        vx: Math.cos(angle) * sp,
        vy: rand(1.2, 4.6),
        vz: Math.sin(angle) * sp + 0.4,
        size: rand(0.18, 0.36),
        color: pickColor(HAVOC.colors.debris, 0x8e9bb5),
        life: rand(1.4, 2.6),
        gravity: HAVOC.debris.gravity,
        drag: 0.12,
        bounce: HAVOC.debris.bounce,
        spin: 8,
        fade: 0.3,
        ground: 0.02,
      });
    }
  };

  const startImpactBurst = (x: number, y: number, z: number, sparksCount: number, debrisCount: number): void => {
    triggerFlash(x, y, z);
    spawnSparks(x, y, z, sparksCount, HAVOC.colors.sparks, HAVOC.bursts.sparkSpeed);
    spawnDebris(x, y + 0.3, z, debrisCount, HAVOC.bursts.debrisSpeed);
    for (let i = 0; i < HAVOC.bursts.smokeEveryImpact; i += 1) {
      spawnSmoke(x + rand(-0.4, 0.4), y + rand(0, 0.9), z + rand(-0.4, 0.4));
    }
  };

  // --- Чужаки: падение на ракету, отскок, приземление и исчезновение ---
  const strangerImpact = (stranger: StrangerRuntime): void => {
    const st = HAVOC.strangers;
    startImpactBurst(stranger.x, stranger.y + 0.4, stranger.z, HAVOC.bursts.strangerSparks, HAVOC.bursts.strangerDebris);
    const dx = stranger.x - pad.x;
    const dz = stranger.z - pad.z;
    const len = Math.hypot(dx, dz) || 1;
    stranger.vx = (dx / len) * st.bounceOut + rand(-0.7, 0.7);
    stranger.vz = (dz / len) * st.bounceOut + st.bounceForward + rand(-0.5, 0.5);
    stranger.vy = st.bounceVy + rand(0, 0.9);
    stranger.spinX = rand(-7, 7);
    stranger.spinY = rand(-9, 9);
    stranger.spinZ = rand(-7, 7);
    stranger.state = 'bounce';
  };

  const tickStrangers = (dt: number): void => {
    const st = HAVOC.strangers;
    strangers.forEach((stranger, index) => {
      if (stranger.state === 'hidden') {
        if (breakElapsed >= stranger.spawnAt) {
          if (!strangersCursed) {
            strangersCursed = true;
            onStrangers?.();
          }
          stranger.state = 'fall';
          stranger.x = pad.x + (index - (strangerCount - 1) / 2) * 0.58 + rand(-0.2, 0.2);
          stranger.z = pad.z + rand(-st.spreadZ, st.spreadZ);
          stranger.y = st.startY + index * 1.5;
          stranger.vx = rand(-0.4, 0.4);
          stranger.vy = st.initialVy;
          stranger.vz = rand(-0.2, 0.25);
          stranger.rx = rand(0, Math.PI * 2);
          stranger.ry = rand(0, Math.PI * 2);
          stranger.rz = rand(0, Math.PI * 2);
          stranger.spinX = rand(-3, 3);
          stranger.spinY = rand(-4.5, 4.5);
          stranger.spinZ = rand(-3, 3);
          stranger.hitY = st.hitY + rand(-0.5, 0.7);
          stranger.timer = 0;
        }
        return;
      }
      if (stranger.state === 'landed') {
        stranger.timer += dt;
        if (stranger.timer >= st.vanishAfter) {
          stranger.state = 'hidden';
          spawnSmoke(stranger.x, stranger.y + 0.3, stranger.z, 0.75);
        }
        return;
      }
      // Падение или отскок: гравитация и кувыркание.
      stranger.vy -= st.gravity * dt;
      stranger.x += stranger.vx * dt;
      stranger.y += stranger.vy * dt;
      stranger.z += stranger.vz * dt;
      stranger.rx += stranger.spinX * dt;
      stranger.ry += stranger.spinY * dt;
      stranger.rz += stranger.spinZ * dt;
      if (stranger.state === 'fall') {
        if (stranger.y <= stranger.hitY) {
          stranger.y = stranger.hitY;
          strangerImpact(stranger);
        }
        return;
      }
      // 'bounce'
      if (stranger.y <= st.landY && stranger.vy < 0) {
        stranger.y = st.landY;
        stranger.vx = 0;
        stranger.vy = 0;
        stranger.vz = 0;
        stranger.rx = 0;
        stranger.rz = 0;
        stranger.timer = 0;
        stranger.state = 'landed';
        for (let i = 0; i < 2; i += 1) {
          spawnSmoke(stranger.x + rand(-0.3, 0.3), 0.35, stranger.z + rand(-0.3, 0.3), 0.7);
        }
      }
    });
  };

  const renderStrangers = (): void => {
    const st = HAVOC.strangers;
    const scale = st.scale;
    const euler = new THREE.Euler();
    const quat = new THREE.Quaternion();
    const offset = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    strangers.forEach((stranger, s) => {
      const active = stranger.state !== 'hidden';
      let vanish = scale;
      if (active && stranger.state === 'landed') {
        vanish *= Math.max(0, 1 - stranger.timer / st.vanishAfter);
      }
      if (active) {
        euler.set(stranger.rx, stranger.ry, stranger.rz);
        quat.setFromEuler(euler);
      }
      st.parts.forEach((part, p) => {
        const slot = s * partCount + p;
        if (!active || vanish <= 0.01) {
          strangerBodies.setMatrixAt(slot, zeroMatrix);
          return;
        }
        offset.set(part[0], part[1], part[2]).applyQuaternion(quat).multiplyScalar(scale);
        pos.set(stranger.x + offset.x, stranger.y + offset.y, stranger.z + offset.z);
        scl.set(part[3] * vanish, part[4] * vanish, part[5] * vanish);
        matrix.compose(pos, quat, scl);
        strangerBodies.setMatrixAt(slot, matrix);
      });
      st.eyes.forEach((eye, e) => {
        const slot = s * eyeCount + e;
        if (!active || vanish <= 0.01) {
          strangerEyes.setMatrixAt(slot, zeroMatrix);
          return;
        }
        offset.set(eye[0], eye[1], eye[2]).applyQuaternion(quat).multiplyScalar(scale);
        pos.set(stranger.x + offset.x, stranger.y + offset.y, stranger.z + offset.z);
        scl.set(eye[3] * vanish, eye[4] * vanish, eye[5] * vanish);
        matrix.compose(pos, quat, scl);
        strangerEyes.setMatrixAt(slot, matrix);
      });
    });
    strangerBodies.instanceMatrix.needsUpdate = true;
    strangerEyes.instanceMatrix.needsUpdate = true;
  };

  // --- Тики фаз ---
  const tickBreak = (dt: number): void => {
    breakElapsed += dt;
    const strike = HAVOC.testerStrike;

    if (variant === 'crash') {
      if (!impactDone) {
        impactDone = true;
        startImpactBurst(pad.x, rocketFx.hullY, pad.z, HAVOC.bursts.crashSparks, HAVOC.bursts.crashDebris);
        for (let i = 0; i < 8; i += 1) spawnEngineSmoke();
      }
    } else if (variant === 'tester') {
      const ix = pad.x + Math.cos(strike.angle) * strike.radius;
      const iz = pad.z + Math.sin(strike.angle) * strike.radius;
      if (!impactDone && breakElapsed >= strike.time) {
        impactDone = true;
        audio?.hammer();
        startImpactBurst(ix, strike.y, iz, HAVOC.bursts.testerSparks, HAVOC.bursts.testerDebris);
      }
      if (!tailDone && breakElapsed >= strike.secondsBurst) {
        tailDone = true;
        spawnSparks(ix, strike.y + 0.6, iz, HAVOC.bursts.tailSparks, HAVOC.colors.sparks, 4.2);
      }
      if (!tail2Done && breakElapsed >= strike.tailBurst) {
        tail2Done = true;
        spawnSparks(ix, strike.y - 0.3, iz, HAVOC.bursts.tailSparks, HAVOC.colors.sparks, 3.4);
        spawnSmoke(ix, strike.y + 0.8, iz, 0.8);
      }
    } else {
      tickStrangers(dt);
    }

    // Дым из сопел и редкие искры по корпусу — на протяжении всей поломки.
    engineSmokeTimer += dt;
    while (engineSmokeTimer >= HAVOC.bursts.engineSmokeEvery) {
      engineSmokeTimer -= HAVOC.bursts.engineSmokeEvery;
      spawnEngineSmoke();
    }
    hullSparkTimer += dt;
    while (hullSparkTimer >= HAVOC.bursts.hullSparksEvery) {
      hullSparkTimer -= HAVOC.bursts.hullSparksEvery;
      const angle = rand(0, Math.PI * 2);
      const y = rand(rocketFx.engineY + 0.8, rocketFx.hullY + 2.4);
      spawnSparks(
        pad.x + Math.cos(angle) * rocketFx.hullRadius * 0.85,
        y,
        pad.z + Math.sin(angle) * rocketFx.hullRadius * 0.85,
        2,
        HAVOC.colors.sparks,
        2.8,
      );
    }
  };

  const tickRepair = (dt: number, state: Readonly<GameState>): void => {
    if (state.modeTime < TIMINGS.diagnosticsSeconds) {
      // Диагностика: кольцо-сканер ходит по ракете вверх-вниз.
      scanRing.visible = true;
      const k = Math.min(0.999, state.modeTime / TIMINGS.diagnosticsSeconds);
      const sweep = (k * HAVOC.scan.cycles) % 1;
      scanRing.position.set(pad.x, lerp(HAVOC.scan.fromY, HAVOC.scan.toY, sweep), pad.z);
      scanMat.opacity = 0.55 + 0.35 * Math.abs(Math.sin(state.modeTime * 14));
      return;
    }
    scanRing.visible = false;
    if (state.progress >= 100) return;
    // Сварка и замена деталей: искры в точках сварки у разработчиков.
    weldTimer += dt;
    weldSoundTimer += dt;
    if (weldSoundTimer >= 0.22) {
      weldSoundTimer = 0;
      audio?.weld();
    }
    while (weldTimer >= HAVOC.bursts.weldEvery) {
      weldTimer -= HAVOC.bursts.weldEvery;
      const point = rocketFx.weld[Math.floor(Math.random() * rocketFx.weld.length)] ?? rocketFx.weld[0];
      if (!point) continue;
      const wx = pad.x + Math.cos(point.angle) * point.radius;
      const wz = pad.z + Math.sin(point.angle) * point.radius;
      const wy = point.y + rand(-0.4, 0.6);
      const count = Math.round(rand(HAVOC.bursts.weldSparksMin, HAVOC.bursts.weldSparksMax));
      spawnWeldSparks(wx, wy, wz, count);
      // Короткая яркая вспышка-блик в точке сварки.
      sparks.spawn({
        x: wx,
        y: wy,
        z: wz,
        size: rand(0.24, 0.36),
        color: 0xd8f6ff,
        life: 0.11,
        gravity: 0,
        spin: 6,
        fade: 0.6,
        ground: 0.03,
      });
      if (Math.random() < 0.22) spawnSmoke(wx, point.y + 0.5, wz, 0.45);
    }
  };

  const updateFlash = (dt: number): void => {
    if (flashTime < 0) return;
    flashTime += dt;
    const k = flashTime / HAVOC.flash.life;
    if (k >= 1) {
      flashTime = -1;
      flash.visible = false;
      return;
    }
    const scale = lerp(HAVOC.flash.fromScale, HAVOC.flash.toScale, k);
    flash.scale.set(scale, scale, 1);
    flashMaterial.opacity = HAVOC.flash.opacity * (1 - k) * (1 - k);
  };

  const update = (dt: number, state: Readonly<GameState>): void => {
    const mode = state.mode;
    if (mode !== lastMode) {
      const prev = lastMode;
      lastMode = mode;
      if (mode === 'BREAK') {
        breakElapsed = 0;
        impactDone = false;
        tailDone = false;
        tail2Done = false;
        engineSmokeTimer = 0;
        hullSparkTimer = 0;
        weldTimer = 0;
        weldSoundTimer = 0;
        strangersCursed = false;
        audio?.crash();
        variant = prev === 'READY' || prev === 'LAUNCH' ? 'crash' : Math.random() < 0.5 ? 'tester' : 'strangers';
        strangers.forEach((stranger, index) => {
          stranger.state = 'hidden';
          stranger.timer = 0;
          stranger.spawnAt = HAVOC.strangers.spawnDelay + index * HAVOC.strangers.stagger + rand(0, 0.05);
        });
      } else {
        for (const stranger of strangers) stranger.state = 'hidden';
        if (mode !== 'REPAIR') scanRing.visible = false;
      }
    }

    const productionDt =
      mode === 'MAKING' || mode === 'REPAIR' || mode === 'BREAK' ? dt * state.speedMultiplier : dt;
    if (mode === 'BREAK') {
      tickBreak(productionDt);
    } else if (mode === 'REPAIR') {
      tickRepair(productionDt, state);
    }

    updateFlash(dt);
    sparks.update(dt);
    smoke.update(dt);
    debris.update(dt);
    renderStrangers();
  };

  return {
    group,
    update,
    dispose(): void {
      sparks.dispose();
      smoke.dispose();
      debris.dispose();
      flashTexture.dispose();
      flashMaterial.dispose();
      flash.removeFromParent();
      scanGeo.dispose();
      scanMat.dispose();
      scanRing.removeFromParent();
      boxGeo.dispose();
      strangerBodyMat.dispose();
      strangerEyeMat.dispose();
      strangerBodies.removeFromParent();
      strangerBodies.dispose();
      strangerEyes.removeFromParent();
      strangerEyes.dispose();
      group.removeFromParent();
    },
  };
}
