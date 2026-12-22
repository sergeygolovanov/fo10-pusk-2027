/**
 * Финал: запуск ракеты (этап 8, init.md §9.6).
 * Отсчёт 3·2·1 воксельными цифрами над ракетой → осечка (ракета чихает дымком) →
 * взлёт (пламя, дым, лёгкая тряска камеры) → салют, конфетти, усиленный снегопад,
 * светящаяся надпись «С НОВЫМ 2027 ГОДОМ!» в небе; танцы и мигание ёлки — в scenes/team.
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { FINALE, PALETTE } from './data';
import { LAYOUT, REPAIR_PAD } from './diorama/layout';
import { createVoxelParticlePool, makeRadialTexture } from './effects';
import type { GameState } from './state';
import { buildVoxelMesh, disposeVoxelMesh, type Voxel } from './voxel';

export interface FinaleView {
  readonly group: THREE.Group;
  update(dt: number, state: Readonly<GameState>, time: number): void;
  /** Сила лёгкой тряски камеры (0..1) в текущей фазе. */
  shakeAmount(state: Readonly<GameState>): number;
  /** Множитель интенсивности снегопада (1 — обычный, >1 — метель финала). */
  snowBoost(state: Readonly<GameState>): number;
  dispose(): void;
}

/** Воксельные глифы 3×5 для цифр отсчёта и надписи в небе («С НОВЫМ 2027 ГОДОМ!»). */
const GLYPHS: Record<string, readonly string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '7': ['111', '001', '010', '010', '010'],
  A: ['010', '101', '111', '101', '101'],
  E: ['111', '100', '110', '100', '111'],
  H: ['101', '101', '111', '101', '101'],
  N: ['101', '111', '101', '101', '101'],
  P: ['110', '101', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  W: ['101', '101', '111', '111', '101'],
  Y: ['101', '101', '010', '010', '010'],
  // Кириллица для праздничной надписи.
  'С': ['111', '100', '100', '100', '111'],
  'Н': ['101', '101', '111', '101', '101'],
  'О': ['111', '101', '101', '101', '111'],
  'В': ['110', '101', '110', '101', '110'],
  'Ы': ['101', '101', '101', '101', '111'],
  'М': ['101', '111', '111', '101', '101'],
  'Г': ['111', '100', '100', '100', '100'],
  'Д': ['111', '101', '101', '111', '101'],
  '!': ['1', '1', '1', '0', '1'],
};

/** Высота подъёма ракеты в момент modeTime (0 до старта). */
export function launchLiftAt(modeTime: number): number {
  if (modeTime < FINALE.liftStart) return 0;
  const t = modeTime - FINALE.liftStart;
  return FINALE.liftSpeed0 * t + 0.5 * FINALE.liftAccel * t * t;
}

/** Подпись-статус на табло для режима ЗАПУСК по времени сцены. */
export function finaleCaptionAt(modeTime: number): string {
  for (let i = 0; i < FINALE.digits.length; i += 1) {
    const start = FINALE.countdownStart + i * FINALE.digitSeconds;
    if (modeTime >= start && modeTime < start + FINALE.digitSeconds) {
      return `Отсчёт: ${FINALE.digits[i] ?? ''}…`;
    }
  }
  if (modeTime < FINALE.misfireStart) return 'Приготовиться к запуску…';
  if (modeTime < FINALE.liftStart) return 'Осечка… сейчас полетит!';
  if (modeTime < FINALE.liftStart + 2.2) return 'Взлёт! Салют и конфетти';
  return 'Все танцуют · ёлка мигает в такт';
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickColor(list: readonly number[], fallback: number): number {
  return list[Math.floor(Math.random() * list.length)] ?? fallback;
}

function easeOutBack(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (c - 1) ** 3 + c1 * (c - 1) ** 2;
}

/** Строит воксельный текст из глифов 3×5; возвращает группу, отцентрированную по (0,0,0). */
function buildTextVoxels(
  text: string,
  voxel: number,
  colorAt: (charIndex: number) => number,
): { readonly group: THREE.Group; readonly width: number } {
  const voxels: Voxel[] = [];
  const cols: { ch: string; x: number; index: number }[] = [];
  let cursor = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? ' ';
    const glyph = GLYPHS[ch];
    const width = glyph ? Math.max(...glyph.map((row) => row.length)) : 1;
    cols.push({ ch, x: cursor, index: i });
    cursor += width + 1;
  }
  const total = Math.max(1, cursor - 1);
  const startX = -total / 2 + 0.5;
  for (const col of cols) {
    const glyph = GLYPHS[col.ch];
    if (!glyph) continue;
    const color = colorAt(col.index);
    glyph.forEach((row, rowIndex) => {
      for (let dx = 0; dx < row.length; dx += 1) {
        if (row[dx] !== '1') continue;
        voxels.push({
          x: startX + col.x + dx,
          y: 2 - rowIndex,
          z: 0,
          color,
          glow: true,
        });
      }
    });
  }
  const group = buildVoxelMesh(voxels, { voxelSize: voxel });
  return { group, width: total * voxel };
}

export function createFinale(audio?: AudioEngine): FinaleView {
  const group = new THREE.Group();
  group.name = 'finale';
  const pad = LAYOUT.repairPad;
  const baseY = REPAIR_PAD.size;

  // --- Пулы частиц: искры/пламя, дым, конфетти ---
  const sparks = createVoxelParticlePool(
    FINALE.capacities.sparks,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'finale-sparks',
  );
  const smoke = createVoxelParticlePool(
    FINALE.capacities.smoke,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      toneMapped: false,
    }),
    'finale-smoke',
  );
  smoke.mesh.renderOrder = 3;
  const confetti = createVoxelParticlePool(
    FINALE.capacities.confetti,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'finale-confetti',
  );
  group.add(sparks.mesh, smoke.mesh, confetti.mesh);

  // --- Вспышка салюта ---
  const flashTexture = makeRadialTexture(
    [
      [0, 'rgba(255,255,255,1)'],
      [0.3, 'rgba(255,255,255,0.8)'],
      [1, 'rgba(255,255,255,0)'],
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
  let flashLife = 0.4;
  let flashPeak = 5;
  const triggerFlash = (x: number, y: number, z: number, peak: number, hex: number, life = 0.4): void => {
    flash.position.set(x, y, z);
    flashMaterial.color.setHex(hex);
    flashPeak = peak;
    flashLife = life;
    flashTime = 0;
    flash.visible = true;
  };

  // --- Цифры отсчёта 3·2·1 ---
  const digits: THREE.Group[] = [];
  FINALE.digits.forEach((digit, index) => {
    const color = FINALE.digitsColors[index] ?? PALETTE.gold;
    const built = buildTextVoxels(digit, FINALE.digitsVoxel, () => color);
    built.group.rotation.y = FINALE.digitsYaw;
    built.group.position.set(pad.x, FINALE.digitsY, pad.z);
    built.group.visible = false;
    group.add(built.group);
    digits.push(built.group);
  });

  // --- Надпись «С НОВЫМ 2027 ГОДОМ!» ---
  const palette = FINALE.lettersPalette;
  const wordColors = [palette.happy, palette.new, palette.number, palette.year];
  const lettersBuilt = buildTextVoxels(FINALE.lettersText, FINALE.lettersVoxel, (charIndex) => {
    let word = 0;
    for (let i = 0; i < charIndex; i += 1) {
      if (FINALE.lettersText[i] === ' ') word += 1;
    }
    return wordColors[word % wordColors.length] ?? PALETTE.gold;
  });
  lettersBuilt.group.rotation.y = FINALE.lettersYaw;
  lettersBuilt.group.position.set(
    FINALE.lettersPosition.x,
    FINALE.lettersPosition.y,
    FINALE.lettersPosition.z,
  );
  lettersBuilt.group.visible = false;
  group.add(lettersBuilt.group);

  // --- Сценарий ---
  let lastMode: string | null = null;
  let fireworkTimer = 0.15;
  let confettiTimer = 0;
  let smokeTimer = 0;
  let flameTimer = 0;
  let misfireDone = false;
  let liftBurstDone = false;
  let beepDigit = -1;

  const spawnSmoke = (x: number, y: number, z: number, scale = 1, vy = 1.6): void => {
    smoke.spawn({
      x: x + rand(-0.25, 0.25),
      y,
      z: z + rand(-0.25, 0.25),
      vx: rand(-0.7, 0.7),
      vy: vy * rand(0.7, 1.2),
      vz: rand(-0.6, 0.8),
      size: rand(0.5, 0.9) * scale,
      color: pickColor(FINALE.colors.smoke, 0x6a7690),
      life: rand(1.3, 2.2),
      gravity: 0,
      drag: 0.7,
      grow: rand(1.5, 2.1),
      spin: 1.4,
      fade: 0.55,
      ground: 0.02,
    });
  };

  const spawnFlame = (x: number, y: number, z: number, count: number, speed: number, spread: number): void => {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const radius = rand(0, spread);
      sparks.spawn({
        x: x + Math.cos(angle) * radius,
        y: y + rand(-0.1, 0.2),
        z: z + Math.sin(angle) * radius,
        vx: Math.cos(angle) * rand(0.3, 1.8),
        vy: -speed * rand(0.45, 1.0),
        vz: Math.sin(angle) * rand(0.3, 1.8),
        size: rand(0.22, 0.44),
        color: pickColor(FINALE.colors.flame, 0xffc14d),
        life: rand(0.22, 0.5),
        gravity: -1.5,
        drag: 0.8,
        spin: 6,
        fade: 0.4,
        ground: 0.02,
      });
    }
  };

  const spawnConfetti = (): void => {
    for (let i = 0; i < FINALE.confettiPerTick; i += 1) {
      confetti.spawn({
        x: rand(-11, 13),
        y: rand(11, 15.5),
        z: rand(-9, 9),
        vx: rand(-0.5, 0.9),
        vy: rand(-2.4, -1.2),
        vz: rand(-0.6, 0.8),
        size: rand(0.13, 0.22),
        color: pickColor(FINALE.fireworkColors, PALETTE.gold),
        life: rand(3.2, 4.8),
        gravity: 1.1,
        drag: 0.35,
        spin: 8,
        fade: 0.3,
        ground: 0.05,
      });
    }
  };

  const burstFirework = (): void => {
    audio?.firework();
    const sky = FINALE.fireworkSky;
    const cx = rand(sky.minX, sky.maxX);
    const cy = rand(sky.minY, sky.maxY);
    const cz = rand(sky.minZ, sky.maxZ);
    const primary = pickColor(FINALE.fireworkColors, PALETTE.gold);
    const secondary = pickColor(FINALE.fireworkColors, PALETTE.warm);
    triggerFlash(cx, cy, cz, 5.2, primary, 0.42);
    for (let i = 0; i < FINALE.fireworkBurst; i += 1) {
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const ring = Math.sqrt(Math.max(0, 1 - u * u));
      const speed = rand(3.4, 7.2);
      sparks.spawn({
        x: cx,
        y: cy,
        z: cz,
        vx: ring * Math.cos(theta) * speed,
        vy: u * speed,
        vz: ring * Math.sin(theta) * speed,
        size: rand(0.2, 0.34),
        color: Math.random() < 0.72 ? primary : secondary,
        life: rand(0.95, 1.65),
        gravity: 3.0,
        drag: 1.35,
        spin: 5,
        fade: 0.35,
        ground: -20,
      });
    }
  };

  const updateFlash = (dt: number): void => {
    if (flashTime < 0) return;
    flashTime += dt;
    const k = flashTime / flashLife;
    if (k >= 1) {
      flashTime = -1;
      flash.visible = false;
      return;
    }
    const scale = flashPeak * (0.6 + 0.8 * k);
    flash.scale.set(scale, scale, 1);
    flashMaterial.opacity = 0.85 * (1 - k) * (1 - k);
  };

  const tickLaunch = (dt: number, state: Readonly<GameState>, time: number): void => {
    const t = state.modeTime;

    // Цифры отсчёта 3·2·1.
    let shown = -1;
    let digitPop = 0;
    for (let i = 0; i < digits.length; i += 1) {
      const start = FINALE.countdownStart + i * FINALE.digitSeconds;
      if (t >= start && t < start + FINALE.digitSeconds) {
        shown = i;
        digitPop = Math.min(1, (t - start) / 0.18);
      }
    }
    digits.forEach((digit, index) => {
      digit.visible = index === shown;
      if (digit.visible) {
        const ease = easeOutBack(digitPop);
        const s = 0.5 + 0.5 * ease;
        digit.scale.setScalar(s);
        digit.position.y = FINALE.digitsY + Math.sin(time * 5) * 0.12;
      }
    });
    if (shown >= 0 && shown !== beepDigit) {
      beepDigit = shown;
      audio?.countdownBeep();
    }

    // Осечка: ракета «чихает» дымком.
    if (!misfireDone && t >= FINALE.misfireStart) {
      misfireDone = true;
      audio?.misfire();
      for (let i = 0; i < FINALE.misfirePuffs; i += 1) {
        spawnSmoke(pad.x + rand(-0.6, 0.6), baseY + rand(0.2, 0.8), pad.z + rand(-0.6, 0.6), 0.8, 0.8);
      }
      spawnFlame(pad.x, baseY + 0.3, pad.z, 10, 3.2, 0.7);
    }

    // Взлёт: стартовый залп пламени, затем шлейф дыма и огня.
    if (!liftBurstDone && t >= FINALE.liftStart) {
      liftBurstDone = true;
      audio?.chord();
      audio?.launchRoar();
      triggerFlash(pad.x, baseY + 1.2, pad.z, 7.0, 0xffd27a, 0.5);
      spawnFlame(pad.x, baseY + 0.5, pad.z, FINALE.liftoffFlameBurst, 5.5, 1.2);
      for (let i = 0; i < 12; i += 1) {
        const a = rand(0, Math.PI * 2);
        spawnSmoke(
          pad.x + Math.cos(a) * rand(0.3, 1.8),
          baseY + rand(0.1, 1.0),
          pad.z + Math.sin(a) * rand(0.3, 1.8),
          1.05,
          1.1,
        );
      }
    }
    if (t >= FINALE.liftStart && t < FINALE.liftStart + FINALE.liftSmokeSeconds) {
      const liftY = launchLiftAt(t);
      smokeTimer += dt;
      while (smokeTimer >= FINALE.liftoffSmokeEvery) {
        smokeTimer -= FINALE.liftoffSmokeEvery;
        spawnSmoke(
          pad.x + rand(-0.5, 0.5),
          baseY + liftY + rand(0.1, 0.5),
          pad.z + rand(-0.5, 0.5),
          rand(0.8, 1.1),
          0.4,
        );
        if (liftY < 4) {
          const a = rand(0, Math.PI * 2);
          spawnSmoke(
            pad.x + Math.cos(a) * rand(0.5, 2.2),
            baseY + rand(0.1, 0.7),
            pad.z + Math.sin(a) * rand(0.5, 2.2),
            1.15,
            0.9,
          );
        }
      }
      flameTimer += dt;
      while (flameTimer >= FINALE.liftoffFlameEvery) {
        flameTimer -= FINALE.liftoffFlameEvery;
        spawnFlame(pad.x, baseY + liftY + 0.25, pad.z, 2, 7.0, 0.55);
      }
    }

    // Салют.
    if (t >= FINALE.fireworkStart && t <= FINALE.fireworkEnd) {
      fireworkTimer -= dt;
      if (fireworkTimer <= 0) {
        burstFirework();
        const gap =
          t > FINALE.fireworkSparseAfter
            ? FINALE.fireworkSparseGap
            : t < FINALE.fireworkStart + 0.9
              ? FINALE.fireworkFirstGap
              : FINALE.fireworkGap;
        fireworkTimer = rand(gap[0], gap[1]);
      }
    }

    // Конфетти.
    if (t >= FINALE.confettiStart && t <= FINALE.confettiEnd) {
      confettiTimer += dt;
      while (confettiTimer >= FINALE.confettiEvery) {
        confettiTimer -= FINALE.confettiEvery;
        spawnConfetti();
      }
    }

    // Надпись «С НОВЫМ 2027 ГОДОМ!».
    if (t >= FINALE.lettersIn) {
      lettersBuilt.group.visible = true;
      const pop = Math.min(1, (t - FINALE.lettersIn) / FINALE.lettersPop);
      const scale = 0.35 + 0.65 * easeOutBack(pop);
      lettersBuilt.group.scale.setScalar(scale);
      lettersBuilt.group.position.set(
        FINALE.lettersPosition.x,
        FINALE.lettersPosition.y + Math.sin(time * 1.7) * 0.14,
        FINALE.lettersPosition.z,
      );
    } else {
      lettersBuilt.group.visible = false;
    }
  };

  const update = (dt: number, state: Readonly<GameState>, time: number): void => {
    const mode = state.mode;
    if (mode !== lastMode) {
      lastMode = mode;
      fireworkTimer = 0.15;
      confettiTimer = 0;
      smokeTimer = 0;
      flameTimer = 0;
      misfireDone = false;
      liftBurstDone = false;
      beepDigit = -1;
    }
    if (mode === 'LAUNCH') {
      tickLaunch(dt, state, time);
    } else {
      for (const digit of digits) digit.visible = false;
      lettersBuilt.group.visible = false;
    }
    updateFlash(dt);
    sparks.update(dt);
    smoke.update(dt);
    confetti.update(dt);
  };

  const shakeAmount = (state: Readonly<GameState>): number => {
    if (state.mode !== 'LAUNCH') return 0;
    const t = state.modeTime;
    if (t >= FINALE.misfireStart && t < FINALE.misfireStart + 0.4) {
      return FINALE.shake.misfire * (1 - (t - FINALE.misfireStart) / 0.4);
    }
    if (t >= FINALE.liftStart && t < FINALE.liftStart + FINALE.shake.liftoffSeconds) {
      const k = 1 - (t - FINALE.liftStart) / FINALE.shake.liftoffSeconds;
      return FINALE.shake.liftoffMax * k * k;
    }
    return 0;
  };

  const snowBoost = (state: Readonly<GameState>): number => {
    if (state.mode !== 'LAUNCH') return 1;
    const t = state.modeTime;
    if (t < FINALE.liftStart) return 1;
    const ramp = Math.min(1, (t - FINALE.liftStart) / 1.2);
    return 1 + (FINALE.snowBoost - 1) * ramp;
  };

  return {
    group,
    update,
    shakeAmount,
    snowBoost,
    dispose(): void {
      sparks.dispose();
      smoke.dispose();
      confetti.dispose();
      flashTexture.dispose();
      flashMaterial.dispose();
      flash.removeFromParent();
      for (const digit of digits) {
        disposeVoxelMesh(digit);
        digit.removeFromParent();
      }
      disposeVoxelMesh(lettersBuilt.group);
      lettersBuilt.group.removeFromParent();
      group.removeFromParent();
    },
  };
}
