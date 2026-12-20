/**
 * Ракета «UR» (init.md §9.2): воксельная модель из формулы, у каждого вокселя `order`.
 * Видимы воксели с `order < progress`, остальные — полупрозрачный «призрак».
 *
 * Полосы прогресса:
 *   0–18%  — каркас (стрингеры и шпангоуты);
 *   18–45% — обшивка серым металлом, слой за слоем;
 *   45–65% — двигатели (сопла, юбка) и стальные плавники;
 *   65–85% — покраска: цветная обшивка и красные плавники поверх серых;
 *   85–100% — приёмка: золотые ободки, иллюминатор, огни, надпись «UR» и наклейка «QA approved».
 */
import * as THREE from 'three';
import { DIORAMA_TEXTS, FINALE, HAVOC, PALETTE, TIMINGS } from './data';
import { LAYOUT, REPAIR_PAD } from './diorama/layout';
import { createBlobShadow } from './effects';
import { launchLiftAt } from './finale';
import { createCanvasTexture } from './labels';
import type { GameState } from './state';
import { buildProgressVoxelMesh, type OrderedVoxel } from './voxel';

export interface RocketView {
  readonly group: THREE.Group;
  update(state: Readonly<GameState>): void;
  dispose(): void;
}

const ROCKET_SIZE = 0.26;
const HULL_BASE = 4;
const HULL_TOP = 45;
const HULL_LAYERS = HULL_TOP - HULL_BASE + 1;
const FRAME_INSET = 0.95;
const PAINT_SCALE = 1.045;
const DETAIL_SCALE = 1.09;
const KEEP_BELOW_ONE = 0.999;
const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';

/** Направление на домашнюю камеру: иллюминатор, «UR» и наклейка смотрят на зрителя. */
const FRONT_ANGLE = 0.868;
const FRONT = { x: Math.cos(FRONT_ANGLE), z: Math.sin(FRONT_ANGLE) } as const;
const TANGENT = { x: -FRONT.z, z: FRONT.x } as const;

/** Накладки-декали — цилиндрические сегменты на 1 воксель снаружи обшивки. */
const DECAL_LIFT = 1.0;

/** Порог прогресса для накладных элементов приёмки. */
const UR_LABEL_AT = 93;
const QA_STICKER_AT = 99.2;

interface Band {
  readonly start: number;
  readonly end: number;
}

const BAND = {
  frame: { start: 0, end: 18 },
  hull: { start: 18, end: 45 },
  engines: { start: 45, end: 65 },
  paint: { start: 65, end: 85 },
  details: { start: 85, end: 100 },
} as const satisfies Record<string, Band>;

/** Порядок появления внутри полосы: t ∈ [0, 1] → order строго меньше end. */
function orderIn(band: Band, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return band.start + (band.end - band.start) * clamped * KEEP_BELOW_ONE;
}

/** Профиль корпуса: доля высоты от низа обшивки → радиус в вокселях сетки. */
const PROFILE: readonly (readonly [number, number])[] = [
  [0, 5.6],
  [0.08, 6.4],
  [0.3, 7.5],
  [0.5, 6.8],
  [0.66, 5.4],
  [0.78, 3.9],
  [0.9, 2.3],
  [1, 1.0],
];

function radiusAt(gy: number): number {
  const t = Math.min(1, Math.max(0, (gy - HULL_BASE) / (HULL_TOP - HULL_BASE)));
  for (let i = 0; i < PROFILE.length - 1; i += 1) {
    const from = PROFILE[i];
    const to = PROFILE[i + 1];
    if (!from || !to || t > to[0]) continue;
    const u = to[0] === from[0] ? 1 : (t - from[0]) / (to[0] - from[0]);
    return from[1] + (to[1] - from[1]) * u;
  }
  return PROFILE[PROFILE.length - 1]?.[1] ?? 1;
}

function angleFraction(x: number, z: number): number {
  return (Math.atan2(z, x) + Math.PI) / (Math.PI * 2);
}

interface Cell {
  readonly x: number;
  readonly z: number;
}

interface HullLayer {
  readonly gy: number;
  readonly cells: readonly Cell[];
}

function buildHullLayers(): HullLayer[] {
  const layers: HullLayer[] = [];
  for (let gy = HULL_BASE; gy <= HULL_TOP; gy += 1) {
    const radius = radiusAt(gy);
    const inside = (x: number, z: number): boolean => x * x + z * z <= radius * radius + 0.35;
    const limit = Math.ceil(radius) + 1;
    const cells: Cell[] = [];
    for (let x = -limit; x <= limit; x += 1) {
      for (let z = -limit; z <= limit; z += 1) {
        if (!inside(x, z)) continue;
        const shell =
          !inside(x + 1, z) || !inside(x - 1, z) || !inside(x, z + 1) || !inside(x, z - 1);
        if (shell || gy === HULL_TOP) cells.push({ x, z });
      }
    }
    layers.push({ gy, cells });
  }
  return layers;
}

/** Фирменная окраска обшивки: кремовый корпус, красные юбка и нос, бирюзовый пояс. */
function liveryColor(gy: number, x: number, z: number): number {
  const speck = (((x * 3 + z * 5 + gy * 7) % 11) + 11) % 11;
  if (gy <= 4) return PALETTE.redDark;
  if (gy <= 6) return PALETTE.red;
  if (gy === 22) return PALETTE.gold;
  if (gy === 23 || gy === 24) return PALETTE.cyan;
  if (gy === 25) return PALETTE.blue;
  if (gy === 45) return PALETTE.gold;
  if (gy >= 44) return PALETTE.redDark;
  if (gy >= 37) return speck === 0 ? PALETTE.redDark : PALETTE.red;
  return speck === 0 ? PALETTE.warm : PALETTE.cream;
}

/** Длина выступа плавника от обшивки на высоте gy (сходит на нет к gy = 18). */
function finReach(gy: number): number {
  const t = (gy - 3) / 15;
  if (t >= 1) return 0;
  return 3.6 * Math.pow(1 - t, 0.7);
}

const FIN_DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function buildRocketVoxels(): OrderedVoxel[] {
  const voxels: OrderedVoxel[] = [];
  const layers = buildHullLayers();
  const paintT = (gy: number, x: number, z: number): number =>
    (gy - HULL_BASE + angleFraction(x, z)) / HULL_LAYERS;

  // --- 1. Каркас: 8 стрингеров и шпангоуты через каждые 5 слоёв ---
  const frameSeen = new Set<string>();
  const addFrame = (x: number, gy: number, z: number, color: number): void => {
    const key = `${x}|${gy}|${z}`;
    if (frameSeen.has(key)) return;
    frameSeen.add(key);
    voxels.push({
      x,
      y: gy + 0.5,
      z,
      color,
      order: orderIn(BAND.frame, (gy - HULL_BASE + 0.5) / HULL_LAYERS),
    });
  };

  for (let k = 0; k < 8; k += 1) {
    const angle = (k / 8) * Math.PI * 2 + Math.PI / 8;
    for (let gy = HULL_BASE; gy <= HULL_TOP - 2; gy += 1) {
      const r = Math.max(radiusAt(gy) - FRAME_INSET, 0.25);
      addFrame(
        Math.round(Math.cos(angle) * r),
        gy,
        Math.round(Math.sin(angle) * r),
        k % 2 === 0 ? PALETTE.metalDark : PALETTE.metal,
      );
    }
  }

  for (let gy = HULL_BASE + 1; gy <= HULL_TOP - 4; gy += 5) {
    const r = Math.max(radiusAt(gy) - FRAME_INSET + 0.1, 0.6);
    const limit = Math.ceil(r + 1);
    for (let x = -limit; x <= limit; x += 1) {
      for (let z = -limit; z <= limit; z += 1) {
        if (Math.abs(Math.hypot(x, z) - r) > 0.62) continue;
        addFrame(x, gy, z, gy % 10 === 0 ? PALETTE.metalLight : PALETTE.metal);
      }
    }
  }

  // --- 2. Обшивка (серая), покраска и золотые ободки приёмки ---
  for (const layer of layers) {
    const { gy, cells } = layer;
    for (const cell of cells) {
      const t = paintT(gy, cell.x, cell.z);
      const speck = (((cell.x * 3 + cell.z * 5 + gy * 7) % 13) + 13) % 13;
      const hullColor =
        speck === 0 ? PALETTE.metalLight : speck === 5 ? PALETTE.metalDark : PALETTE.metal;
      voxels.push({
        x: cell.x,
        y: gy + 0.5,
        z: cell.z,
        color: hullColor,
        order: orderIn(BAND.hull, t),
      });

      voxels.push({
        x: cell.x,
        y: gy + 0.5,
        z: cell.z,
        color: liveryColor(gy, cell.x, cell.z),
        scale: PAINT_SCALE,
        order: orderIn(BAND.paint, t),
      });

      // Золотые ободки на стыке юбки и корпуса и у основания носа.
      if (gy === 7 || gy === 37) {
        voxels.push({
          x: cell.x,
          y: gy + 0.5,
          z: cell.z,
          color: PALETTE.gold,
          scale: DETAIL_SCALE,
          order: orderIn(BAND.details, 0.02 + 0.1 * angleFraction(cell.x, cell.z)),
        });
      }
    }
  }

  // --- 3. Двигатели: сопла и стальные плавники ---
  const engineSeen = new Set<string>();
  const addBell = (
    cx: number,
    cz: number,
    radii: readonly number[],
    colors: readonly number[],
  ): void => {
    radii.forEach((radius, gy) => {
      const limit = Math.ceil(radius);
      for (let dx = -limit; dx <= limit; dx += 1) {
        for (let dz = -limit; dz <= limit; dz += 1) {
          if (dx * dx + dz * dz > radius * radius + 0.35) continue;
          const key = `${cx + dx}|${gy}|${cz + dz}`;
          if (engineSeen.has(key)) continue;
          engineSeen.add(key);
          voxels.push({
            x: cx + dx,
            y: gy + 0.5,
            z: cz + dz,
            color: colors[gy] ?? PALETTE.metalDark,
            order: orderIn(BAND.engines, 0.02 + 0.2 * (gy / 3)),
          });
        }
      }
    });
  };

  addBell(0, 0, [2.8, 3.4, 4.0, 4.6], [PALETTE.metalDeep, PALETTE.metalDeep, PALETTE.metalDark, PALETTE.metal]);
  for (const side of [-1, 1] as const) {
    addBell(
      side * 5.3,
      0,
      [1.1, 1.25, 1.4, 1.55],
      [PALETTE.metalDeep, PALETTE.metalDark, PALETTE.metalDark, PALETTE.metal],
    );
  }

  const finSeen = new Set<string>();
  for (const [ux, uz] of FIN_DIRS) {
    for (let gy = 3; gy <= 18; gy += 1) {
      const reach = finReach(gy);
      if (reach <= 0.05) continue;
      const hullR = radiusAt(gy);
      const outer = hullR + reach;
      const limit = Math.ceil(outer) + 1;
      for (let x = -limit; x <= limit; x += 1) {
        for (let z = -limit; z <= limit; z += 1) {
          const along = x * ux + z * uz;
          const perp = -x * uz + z * ux;
          if (along < hullR - 1.3 || along > outer || Math.abs(perp) > 0.58) continue;
          const key = `${x}|${gy}|${z}`;
          if (finSeen.has(key)) continue;
          finSeen.add(key);
          const edge = along > outer - 0.9;
          const grey = edge
            ? PALETTE.metal
            : (x + z + gy) % 4 === 0
              ? PALETTE.metalLight
              : PALETTE.metalDark;
          voxels.push({
            x,
            y: gy + 0.5,
            z,
            color: grey,
            order: orderIn(BAND.engines, 0.24 + 0.76 * ((gy - 3) / 15)),
          });

          const stripe = gy === 9 || gy === 10;
          const red = stripe
            ? PALETTE.cream
            : (x * 3 + z * 5 + gy) % 7 === 0
              ? PALETTE.redDark
              : PALETTE.red;
          voxels.push({
            x,
            y: gy + 0.5,
            z,
            color: red,
            scale: PAINT_SCALE,
            order: orderIn(BAND.paint, paintT(gy, x, z)),
          });
        }
      }
    }
  }

  // --- 4. Приёмка: иллюминатор, огни на плавниках, маячок на макушке ---
  const detailSeen = new Set<string>();
  const PORTHOLE_Y = 31;
  for (let dv = -3; dv <= 3; dv += 1) {
    for (let ds = -3; ds <= 3; ds += 1) {
      const dist = Math.hypot(dv, ds);
      if (dist > 3.25) continue;
      const glass = dist <= 1.9;
      const lit = dv === 0 && ds === 0;
      const corner = Math.abs(dv) === 1 && Math.abs(ds) === 1;
      const gy = PORTHOLE_Y + dv;
      const radius = radiusAt(gy) + 0.75;
      const x = Math.round(FRONT.x * radius + TANGENT.x * ds);
      const z = Math.round(FRONT.z * radius + TANGENT.z * ds);
      const y = PORTHOLE_Y + 0.5 + dv;
      const key = `${x}|${y}|${z}`;
      if (detailSeen.has(key)) continue;
      detailSeen.add(key);
      voxels.push({
        x,
        y,
        z,
        color: glass ? (lit ? PALETTE.cyan : corner ? PALETTE.blue : PALETTE.ice) : PALETTE.gold,
        glow: lit,
        scale: glass ? 1.05 : 1.12,
        order: orderIn(BAND.details, 0.22 + 0.36 * ((dv + 3) / 6)),
      });
    }
  }

  FIN_DIRS.forEach(([ux, uz], index) => {
    const gy = 8;
    const radius = radiusAt(gy) + finReach(gy) + 0.15;
    voxels.push({
      x: Math.round(ux * radius),
      y: gy + 0.5,
      z: Math.round(uz * radius),
      color: index % 2 === 0 ? PALETTE.gold : PALETTE.cyan,
      glow: true,
      scale: 1.2,
      order: orderIn(BAND.details, 0.68 + index * 0.02),
    });
  });

  voxels.push({
    x: 0,
    y: HULL_TOP + 1.5,
    z: 0,
    color: PALETTE.gold,
    glow: true,
    scale: 1.35,
    order: orderIn(BAND.details, 0.8),
  });

  return voxels;
}

interface Decal {
  readonly root: THREE.Group;
  readonly threshold: number;
  readonly popRange: number;
  dispose(): void;
}

/**
 * Декаль-сегмент цилиндра вокруг оси ракеты: повторяет изгиб корпуса, поэтому
 * плоская картинка не проваливается в ступеньки вокселей.
 * angle — полярный угол центра (рад, от +X к +Z), arcWidth — ширина по дуге.
 */
function addHullDecal(
  parent: THREE.Group,
  texture: THREE.CanvasTexture,
  radius: number,
  height: number,
  angle: number,
  y: number,
  arcWidth: number,
  threshold: number,
  popRange: number,
): Decal {
  const thetaLength = arcWidth / radius;
  const thetaCenter = Math.PI / 2 - angle;
  const geometry = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    8,
    1,
    true,
    thetaCenter - thetaLength / 2,
    thetaLength,
  );
  // Центр сегмента — в начало координат, чтобы «выпрыгивание» масштабировалось от него.
  geometry.translate(-Math.cos(angle) * radius, 0, -Math.sin(angle) * radius);

  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;

  const root = new THREE.Group();
  root.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  root.add(mesh);
  root.visible = false;
  parent.add(root);

  return {
    root,
    threshold,
    popRange,
    dispose(): void {
      root.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

/** Радиус декали: максимальный радиус обшивки в диапазоне слоёв плюс зазор над вокселями. */
function decalRadius(gyFrom: number, gyTo: number): number {
  let max = 0;
  for (let gy = gyFrom; gy <= gyTo; gy += 1) max = Math.max(max, radiusAt(gy));
  return (max + DECAL_LIFT) * ROCKET_SIZE;
}

function drawRocketName(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height);
  ctx.font = `900 150px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 26;
  ctx.strokeStyle = '#f2c14e';
  ctx.strokeText(DIORAMA_TEXTS.rocketName, width / 2, height / 2 + 8);
  ctx.fillStyle = '#d6453f';
  ctx.fillText(DIORAMA_TEXTS.rocketName, width / 2, height / 2 + 8);
}

function drawQaSticker(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.055);

  const w = width - 56;
  const h = height - 56;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 30);
  ctx.fillStyle = '#f6ead2';
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#3f9b5f';
  ctx.stroke();

  const cx = -w / 2 + 78;
  ctx.fillStyle = '#3f9b5f';
  ctx.beginPath();
  ctx.arc(cx, 0, 50, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 24, 2);
  ctx.lineTo(cx - 5, 22);
  ctx.lineTo(cx + 27, -21);
  ctx.stroke();

  ctx.fillStyle = '#1c2233';
  ctx.font = `800 58px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(DIORAMA_TEXTS.qaApproved, cx + 66, 4, w - 66 - 78 - 16);
  ctx.restore();
}

export function createRocket(): RocketView {
  const group = new THREE.Group();
  group.name = 'rocket';
  group.position.set(LAYOUT.repairPad.x, REPAIR_PAD.size, LAYOUT.repairPad.z);

  const voxels = buildProgressVoxelMesh(buildRocketVoxels(), { voxelSize: ROCKET_SIZE });
  group.add(voxels.group);

  const shadow = createBlobShadow(2.7, 0.36);
  shadow.mesh.position.set(0, 0.02, 0);
  group.add(shadow.mesh);

  // Надпись «UR» на борту (напротив зрителя).
  const nameTexture = createCanvasTexture(320, 192, drawRocketName);
  const nameDecal = addHullDecal(
    group,
    nameTexture,
    decalRadius(13, 17),
    0.9,
    FRONT_ANGLE,
    15.5 * ROCKET_SIZE,
    1.5,
    UR_LABEL_AT,
    1.5,
  );

  // Наклейка «QA approved» — появляется на 100% (init.md §10).
  const qaAngle = FRONT_ANGLE - 0.3;
  const qaTexture = createCanvasTexture(640, 256, drawQaSticker);
  const qaDecal = addHullDecal(
    group,
    qaTexture,
    decalRadius(9, 12),
    0.568,
    qaAngle,
    10.5 * ROCKET_SIZE,
    1.42,
    QA_STICKER_AT,
    0.8,
  );

  const decals = [nameDecal, qaDecal];
  let applied = Number.NaN;

  const applyProgress = (progress: number): void => {
    if (progress === applied) return;
    applied = progress;

    voxels.setProgress(progress);
    for (const decal of decals) {
      const visible = progress >= decal.threshold;
      decal.root.visible = visible;
      if (visible) {
        const pop = Math.min(1, Math.max(0, (progress - decal.threshold) / decal.popRange));
        decal.root.scale.setScalar(0.72 + 0.28 * pop);
      }
    }
  };

  const baseX = LAYOUT.repairPad.x;
  const baseY = REPAIR_PAD.size;
  const baseZ = LAYOUT.repairPad.z;
  const update = (state: Readonly<GameState>): void => {
    applyProgress(state.progress);
    const t = state.modeTime;
    // Тряска при поломке: ракета дрожит и кренится, к концу BREAK затухает.
    if (state.mode === 'BREAK') {
      const k = Math.max(0, 1 - t / TIMINGS.breakSeconds);
      group.position.set(
        baseX + Math.sin(t * 53) * HAVOC.shake.x * k,
        baseY,
        baseZ + Math.cos(t * 47) * HAVOC.shake.z * k,
      );
      group.rotation.z = Math.sin(t * 41) * HAVOC.shake.rot * k;
    } else if (state.mode === 'LAUNCH' && t >= FINALE.liftStart) {
      // Взлёт: ракета уходит вверх с лёгким покачиванием.
      const u = t - FINALE.liftStart;
      const lift = launchLiftAt(t);
      group.position.set(baseX + Math.sin(u * 15) * 0.1, baseY + lift, baseZ + Math.cos(u * 13) * 0.07);
      group.rotation.z = Math.sin(u * 10) * 0.035;
    } else if (state.mode === 'LAUNCH' && t >= FINALE.misfireStart) {
      // Осечка: дёргается на месте и «чихает».
      const u = t - FINALE.misfireStart;
      group.position.set(
        baseX + Math.sin(u * 61) * 0.06,
        baseY + Math.abs(Math.sin(u * 24)) * 0.14,
        baseZ + Math.cos(u * 53) * 0.05,
      );
      group.rotation.z = Math.sin(u * 47) * 0.045;
    } else if (group.position.x !== baseX || group.position.y !== baseY || group.rotation.z !== 0) {
      group.position.set(baseX, baseY, baseZ);
      group.rotation.z = 0;
    }
  };
  applyProgress(0);

  return {
    group,
    update,
    dispose(): void {
      voxels.dispose();
      shadow.dispose();
      for (const decal of decals) decal.dispose();
      group.removeFromParent();
    },
  };
}
