/**
 * C. Ёлка (init.md §5): воксельная ступенчатая ёлка со снежной присыпкой,
 * гирлянда из glow-вокселей, звезда, подарки, мандарины и оливье.
 * Умеет вспыхивать переливами в празднике (setFlash, init.md §9.4).
 */
import * as THREE from 'three';
import { CLICKS, PALETTE, SCENES } from '../data';
import { createBlobShadow } from '../effects';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { LAYOUT } from './layout';

export interface TreeHandle {
  /** Базовый сигнал сцен: amount 0 — обычный режим, 1 — переливы всеми цветами (вызывает scenes.ts). */
  setFlash(amount: number, time: number): void;
  /** Разовый перелив гирлянды от клика или наведения: длится seconds с силой strength (0..1). */
  pulseFlash(seconds: number, strength?: number): void;
  /** Пасхалка: двойной клик по ёлке — подпрыгивает. */
  jump(): void;
  /** Применяет переливы и подпрыгивание (вызывать раз в кадр после scenes.update). */
  update(dt: number, time: number): void;
}

const TREE_SIZE = 0.62;
const DRESS_SIZE = 0.3;
const FOLIAGE_LAYERS = 12;
const TRUNK_LAYERS = 2;
const BULB_COLORS: readonly number[] = [
  PALETTE.gold,
  PALETTE.red,
  PALETTE.cyan,
  PALETTE.pink,
  PALETTE.orange,
  PALETTE.warm,
  PALETTE.purple,
];

export function buildTree(kit: Kit): TreeHandle {
  const { x, z } = LAYOUT.tree;
  const treeVoxels: Voxel[] = [];

  // Ствол: 2×2 вокселя, два слоя.
  for (const dx of [-0.5, 0.5]) {
    for (const dz of [-0.5, 0.5]) {
      for (let layer = 0; layer < TRUNK_LAYERS; layer += 1) {
        treeVoxels.push({ x: dx, y: layer + 0.5, z: dz, color: PALETTE.woodDark });
      }
    }
  }

  // Крона: ступенчатый конус из слоёв-дисков, радиус убывает кверху.
  const radiusAt = (layer: number): number => 3.4 - layer * 0.26;
  const filled = new Set<string>();
  const key = (dx: number, layer: number, dz: number): string => `${dx}|${layer}|${dz}`;

  for (let layer = 0; layer < FOLIAGE_LAYERS; layer += 1) {
    const radius = radiusAt(layer);
    const limit = Math.ceil(radius);
    for (let dx = -limit; dx <= limit; dx += 1) {
      for (let dz = -limit; dz <= limit; dz += 1) {
        if (dx * dx + dz * dz <= radius * radius + 0.45) filled.add(key(dx, layer, dz));
      }
    }
  }

  for (let layer = 0; layer < FOLIAGE_LAYERS; layer += 1) {
    const radius = radiusAt(layer);
    const limit = Math.ceil(radius);
    const vy = TRUNK_LAYERS + layer + 0.5;
    for (let dx = -limit; dx <= limit; dx += 1) {
      for (let dz = -limit; dz <= limit; dz += 1) {
        if (!filled.has(key(dx, layer, dz))) continue;
        const exposedAbove = !filled.has(key(dx, layer + 1, dz));
        let color: number = (dx * 3 + dz * 5 + layer * 7) % 4 === 0 ? PALETTE.greenDark : PALETTE.green;
        // Снежная присыпка на открытых сверху вокселях.
        if (exposedAbove && (((dx * 11 + dz * 7 + layer * 3) & 3) === 0)) {
          color = (dx + dz) & 1 ? PALETTE.snow : PALETTE.snowShade;
        }
        treeVoxels.push({ x: dx, y: vy, z: dz, color });
      }
    }
  }

  // Гирлянда: спираль из светящихся вокселей вокруг кроны.
  for (let layer = 0; layer < FOLIAGE_LAYERS; layer += 1) {
    const angle = layer * 1.05 + 0.4;
    const radius = radiusAt(layer) + 0.55;
    const bx = Math.round(Math.cos(angle) * radius * 2) / 2;
    const bz = Math.round(Math.sin(angle) * radius * 2) / 2;
    treeVoxels.push({
      x: bx,
      y: TRUNK_LAYERS + layer + 0.5,
      z: bz,
      color: BULB_COLORS[layer % BULB_COLORS.length] ?? PALETTE.gold,
      glow: true,
    });
  }

  // Звезда на макушке: объёмный крест из золотых glow-вокселей.
  const starY = TRUNK_LAYERS + FOLIAGE_LAYERS + 0.3;
  const star: readonly (readonly [number, number, number])[] = [
    [0, 0, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
  ];
  for (const [sx, sy, sz] of star) {
    treeVoxels.push({ x: sx, y: starY + sy, z: sz, color: PALETTE.gold, glow: true });
  }

  const treeGroup = kit.voxels(treeVoxels, TREE_SIZE, x, 0, z);

  // Светящийся меш гирлянды и звёзд: его цвета перекрашиваем при вспышке праздника.
  const findGlowMesh = (): THREE.InstancedMesh | null => {
    for (const child of treeGroup.children) {
      if (child instanceof THREE.InstancedMesh && child.material instanceof THREE.MeshBasicMaterial) return child;
    }
    return null;
  };
  const glowMesh = findGlowMesh();
  const originalColors =
    glowMesh && glowMesh.instanceColor ? Float32Array.from(glowMesh.instanceColor.array as Float32Array) : null;
  const flashCfg = SCENES.celebrate.treeFlash;
  const flashColor = new THREE.Color();
  let flashing = false;
  /** Базовый уровень перелива от сцен (праздник/финал) и разовый импульс от клика. */
  let baseAmount = 0;
  let pulseRemaining = 0;
  let pulseSeconds = 0.001;
  let pulseStrength = 0;
  /** Подпрыгивание: прошло секунд (jumpTime < 0 — не прыгает). */
  let jumpTime = -1;
  const baseTreeY = treeGroup.position.y;

  const applyFlash = (amount: number, time: number): void => {
    const mesh = glowMesh;
    if (!mesh || !originalColors || !mesh.instanceColor) return;
    const array = mesh.instanceColor.array as Float32Array;
    if (amount <= 0.01) {
      if (flashing) {
        array.set(originalColors);
        mesh.instanceColor.needsUpdate = true;
        flashing = false;
      }
      return;
    }
    const count = mesh.count;
    const shift = Math.floor(time * flashCfg.cycleSpeed);
    const span = flashCfg.brightnessMax - flashCfg.brightnessMin;
    for (let i = 0; i < count; i += 1) {
      const hex = flashCfg.palette[(i + shift) % flashCfg.palette.length] ?? PALETTE.gold;
      flashColor.setHex(hex);
      const luma = 0.2126 * flashColor.r + 0.7152 * flashColor.g + 0.0722 * flashColor.b;
      const pulse = flashCfg.brightnessMin + span * Math.abs(Math.sin(time * flashCfg.pulseSpeed + i * 0.85));
      const k = pulse / Math.max(luma, 0.001);
      const i3 = i * 3;
      array[i3] = (originalColors[i3] ?? 0) * (1 - amount) + flashColor.r * k * amount;
      array[i3 + 1] = (originalColors[i3 + 1] ?? 0) * (1 - amount) + flashColor.g * k * amount;
      array[i3 + 2] = (originalColors[i3 + 2] ?? 0) * (1 - amount) + flashColor.b * k * amount;
    }
    mesh.instanceColor.needsUpdate = true;
    flashing = true;
  };

  const setFlash = (amount: number, time: number): void => {
    // Запоминаем базовый сигнал; применяем в update() вместе с импульсами от кликов.
    baseAmount = amount;
    void time;
  };

  const pulseFlash = (seconds: number, strength = 0.8): void => {
    // Не даём короткому импульсу наведения сбить длинный перелив от клика.
    if (pulseRemaining > seconds && pulseStrength > strength) return;
    pulseSeconds = Math.max(0.001, seconds);
    pulseRemaining = Math.max(pulseRemaining, seconds);
    pulseStrength = strength;
  };

  const jump = (): void => {
    jumpTime = 0;
  };

  const update = (dt: number, time: number): void => {
    let pulse = 0;
    if (pulseRemaining > 0) {
      pulseRemaining = Math.max(0, pulseRemaining - dt);
      const k = pulseRemaining / pulseSeconds;
      pulse = pulseStrength * k * k;
    }
    applyFlash(Math.min(1.15, baseAmount + pulse), time);

    if (jumpTime >= 0) {
      jumpTime += dt;
      const u = jumpTime / CLICKS.jumpSeconds;
      if (u >= 1) {
        jumpTime = -1;
        treeGroup.position.y = baseTreeY;
      } else {
        // Один упругий подскок: вверх и обратно, с лёгким «пружинным» приземлением.
        treeGroup.position.y = baseTreeY + Math.sin(u * Math.PI) * CLICKS.jumpHeight;
      }
    }
  };

  // Украшения у подножия: подарки, мандарины, миска оливье.
  const dress: Voxel[] = [];

  const addGift = (
    gx: number,
    gz: number,
    w: number,
    h: number,
    d: number,
    color: number,
    ribbon: number,
  ): void => {
    const x0 = gx - Math.floor(w / 2);
    const z0 = gz - Math.floor(d / 2);
    const midX = Math.floor(w / 2);
    const midY = Math.floor(h / 2);
    for (let ix = 0; ix < w; ix += 1) {
      for (let iy = 0; iy < h; iy += 1) {
        for (let iz = 0; iz < d; iz += 1) {
          const isRibbon = ix === midX || iy === midY;
          dress.push({
            x: x0 + ix,
            y: iy + 0.5,
            z: z0 + iz,
            color: isRibbon ? ribbon : color,
          });
        }
      }
    }
    // Снежок на крышке подарка.
    dress.push({ x: x0, y: h + 0.5, z: z0, color: PALETTE.snow });
    dress.push({ x: x0 + w - 1, y: h + 0.5, z: z0 + d - 1, color: PALETTE.snow });
  };

  addGift(-6, 1, 3, 3, 3, PALETTE.red, PALETTE.gold);
  addGift(5, 2, 5, 3, 3, PALETTE.cyan, PALETTE.warm);
  addGift(6, -3, 3, 2, 3, PALETTE.pink, PALETTE.purple);

  // Мандарины.
  const mandarins: readonly (readonly [number, number])[] = [
    [-4, 5],
    [-3, 6],
    [3, 6],
    [4, 5],
  ];
  for (const [gx, gz] of mandarins) {
    dress.push({ x: gx, y: 0.5, z: gz, color: PALETTE.orange });
  }

  // Миска оливье: борт крема + горошек и картошка внутри.
  for (let gx = -2; gx <= 2; gx += 1) {
    for (let gz = 5; gz <= 7; gz += 1) {
      dress.push({ x: gx, y: 0.5, z: gz, color: (gx + gz) & 1 ? PALETTE.cream : PALETTE.snow });
      const border = Math.abs(gx) === 2 || gz === 5 || gz === 7;
      const topColor: number = border
        ? PALETTE.cream
        : (gx + gz) & 1
          ? PALETTE.green
          : PALETTE.warm;
      dress.push({ x: gx, y: 1.5, z: gz, color: topColor });
    }
  }

  kit.voxels(dress, DRESS_SIZE, x, 0, z);

  // Мягкая тень под ёлкой.
  const shadow = createBlobShadow(3.8, 0.34);
  shadow.mesh.position.set(x, 0.03, z);
  kit.group.add(shadow.mesh);
  kit.track(() => {
    kit.group.remove(shadow.mesh);
    shadow.dispose();
  });

  return { setFlash, pulseFlash, jump, update };
}
