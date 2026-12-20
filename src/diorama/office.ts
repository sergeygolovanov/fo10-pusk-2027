/**
 * D. Офис PO (init.md §5): стеклянная будка на 2-м уровне — постамент,
 * каркас с лестницей, прозрачные стены, крыша со снегом, стол, кресло
 * и большой экран «БОЛЬШИЕ БОССЫ». Экран умеет светиться на созвоне (фоновое событие).
 */
import * as THREE from 'three';
import { DIORAMA_TEXTS, PALETTE } from '../data';
import { makeRadialTexture } from '../effects';
import { createCanvasTexture } from '../labels';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { LAYOUT, TEAM_SPOTS } from './layout';

const OFFICE_W = 5.6;
const OFFICE_D = 4.8;
const OFFICE_H = 3.4;
const PODIUM_W = 5.8;
const PODIUM_D = 5.0;
const PODIUM_H = 3.9;
const SLAB_H = 0.3;
const FRAME_SIZE = 0.22;
const FURNITURE_SIZE = 0.18;
const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';

function drawPoScreen(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#081a33';
  ctx.fillRect(0, 0, w, h);

  // Сканлайны и рамка «экрана».
  ctx.fillStyle = 'rgba(92,200,255,0.06)';
  for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 2);
  ctx.strokeStyle = '#5cc8ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Красная точка «идёт созвон».
  ctx.fillStyle = '#d6453f';
  ctx.beginPath();
  ctx.arc(40, 40, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2c14e';
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText(DIORAMA_TEXTS.poScreenTitle, w / 2, h * 0.42);
  ctx.fillStyle = '#9ad1e8';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(DIORAMA_TEXTS.poScreenSub, w / 2, h / 2 + 46);
}

export interface OfficeHandle {
  /** Созвон с большими боссами: amount 0..1 — экран светится и пульсирует (фоновое событие). */
  setCall(amount: number, time: number): void;
}

export function buildOffice(kit: Kit): OfficeHandle {
  const { x, z } = LAYOUT.office;
  const floorY = LAYOUT.officeFloorY;

  // Постамент, плита пола, крыша и снежная шапка.
  kit.box(kit.matte(PALETTE.metalDark, 0.85, 0.2), PODIUM_W, PODIUM_H, PODIUM_D, x, PODIUM_H / 2, z);
  kit.box(kit.matte(PALETTE.metal, 0.8, 0.25), 6.3, SLAB_H, 5.5, x, floorY - SLAB_H / 2, z);
  kit.box(kit.matte(PALETTE.metalDeep, 0.85, 0.2), 6.3, 0.28, 5.5, x, floorY + OFFICE_H + 0.14, z);
  kit.box(
    kit.matte(PALETTE.snow, 0.96),
    6.4,
    0.22,
    5.6,
    x,
    floorY + OFFICE_H + 0.28 + 0.11,
    z,
  );

  // Стеклянные стены: один полупрозрачный бокс.
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.cyan,
    transparent: true,
    opacity: 0.2,
    roughness: 0.12,
    metalness: 0.1,
    depthWrite: false,
  });
  kit.track(() => glassMaterial.dispose());
  kit.box(glassMaterial, OFFICE_W, OFFICE_H, OFFICE_D, x, floorY + OFFICE_H / 2, z);

  // Каркас будки, лестница и фонарики — один воксельный меш (обычные + glow).
  const frame: Voxel[] = [];
  const halfW = OFFICE_W / 2 / FRAME_SIZE; // ~12.7
  const halfD = OFFICE_D / 2 / FRAME_SIZE; // ~10.9
  const colX = halfW - 0.3;
  const colZ = halfD - 0.4;
  const topLayer = Math.round(OFFICE_H / FRAME_SIZE) - 1; // 14

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      for (let gy = 0; gy <= topLayer; gy += 1) {
        frame.push({ x: sx * colX, y: gy + 0.5, z: sz * colZ, color: PALETTE.metalLight });
      }
    }
  }
  // Верхняя обвязка по периметру.
  const beamY = topLayer + 1.5;
  for (let gx = -Math.round(colX); gx <= Math.round(colX); gx += 1) {
    for (const sz of [-1, 1] as const) {
      frame.push({ x: gx, y: beamY, z: sz * colZ, color: PALETTE.metal });
    }
  }
  for (let gz = -Math.round(colZ); gz <= Math.round(colZ); gz += 1) {
    for (const sx of [-1, 1] as const) {
      frame.push({ x: sx * colX, y: beamY, z: gz, color: PALETTE.metal });
    }
  }

  // Тёплые фонарики под крышей, на линии передней стеклянной стены.
  const lampZ = 12.8;
  frame.push({ x: -colX, y: beamY, z: lampZ, color: PALETTE.warm, glow: true });
  frame.push({ x: colX, y: beamY, z: lampZ, color: PALETTE.warm, glow: true });
  frame.push({ x: 0, y: beamY, z: lampZ, color: PALETTE.gold, glow: true });

  kit.voxels(frame, FRAME_SIZE, x, floorY, z);

  // Лестница ведёт с земли на пол будки (слева на переднем ребре плиты, чтобы не закрывать экран).
  // Отдельная воксельная группа от нуля координат: 4,2 / 0,22 ≈ 19 вокселей в высоту.
  const ladderZ = 12.9;
  const ladderCenterX = (TEAM_SPOTS.poLadderTop.x - x) / FRAME_SIZE;
  const ladderTop = Math.round(floorY / FRAME_SIZE) + 0.5; // чуть выше плиты пола
  const ladder: Voxel[] = [];
  for (const sx of [-1, 1] as const) {
    for (let gy = 0; gy < ladderTop; gy += 1) {
      ladder.push({ x: ladderCenterX + sx * 3.2, y: gy + 0.5, z: ladderZ, color: PALETTE.metalLight });
    }
  }
  for (let gy = 3; gy < ladderTop; gy += 3) {
    for (let gx = -3; gx <= 3; gx += 1) {
      ladder.push({ x: ladderCenterX + gx, y: gy + 0.5, z: ladderZ, color: PALETTE.metal });
    }
  }
  kit.voxels(ladder, FRAME_SIZE, x, 0, z);

  // Большой экран на задней стене будки.
  const screenTexture = createCanvasTexture(512, 256, drawPoScreen);
  kit.labelMesh(screenTexture, 3.2, 1.6, x, floorY + 2.15, z - OFFICE_D / 2 + 0.04);

  // Свечение экрана на созвоне: аддитивный спрайт перед экраном (включает событие).
  const glowTexture = makeRadialTexture(
    [
      [0, 'rgba(140,220,255,0.95)'],
      [0.45, 'rgba(92,200,255,0.45)'],
      [1, 'rgba(92,200,255,0)'],
    ],
    128,
  );
  const glowMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    opacity: 0,
  });
  const glow = new THREE.Sprite(glowMaterial);
  glow.name = 'office-screen-glow';
  glow.position.set(x, floorY + 2.15, z - OFFICE_D / 2 + 0.35);
  glow.scale.set(5.4, 3.4, 1);
  glow.visible = false;
  kit.group.add(glow);
  kit.track(() => {
    glow.removeFromParent();
    glowTexture.dispose();
    glowMaterial.dispose();
  });

  let glowVisible = false;
  const setCall = (amount: number, time: number): void => {
    const k = Math.min(1, Math.max(0, amount));
    if (k <= 0.01) {
      if (glowVisible) {
        glow.visible = false;
        glowVisible = false;
      }
      return;
    }
    const pulse = 0.55 + 0.45 * Math.abs(Math.sin(time * 6.5));
    glowMaterial.opacity = k * 0.62 * pulse;
    const scale = 5.0 + 0.6 * pulse;
    glow.scale.set(scale, scale * 0.63, 1);
    glow.visible = true;
    glowVisible = true;
  };

  // Мебель: стол, кресло, светящийся монитор, кружка и бумаги.
  const furniture: Voxel[] = [];
  const push = (gx: number, gy: number, gz: number, color: number, glow = false): void => {
    furniture.push({ x: gx, y: gy + 0.5, z: gz, color, glow });
  };

  // Стол.
  for (let gx = -7; gx <= 7; gx += 1) {
    for (let gz = -10; gz <= -6; gz += 1) push(gx, 5, gz, PALETTE.wood);
  }
  for (const gx of [-6, 6]) {
    for (const gz of [-9, -7]) {
      for (let gy = 0; gy <= 4; gy += 1) push(gx, gy, gz, PALETTE.woodDark);
    }
  }
  // Монитор (светится), кружка, бумаги.
  for (let gx = -1; gx <= 1; gx += 1) {
    for (let gy = 6; gy <= 7; gy += 1) push(gx, gy, -10, PALETTE.cyan, true);
  }
  push(4, 6, -8, PALETTE.red);
  push(2, 6, -7, PALETTE.cream);
  push(3, 6, -8, PALETTE.warm);

  // Кресло PO.
  for (let gx = -2; gx <= 2; gx += 1) {
    for (let gz = -3; gz <= 1; gz += 1) push(gx, 2, gz, PALETTE.purple);
    for (let gy = 3; gy <= 6; gy += 1) push(gx, gy, 2, PALETTE.purple);
  }
  push(0, 0, -1, PALETTE.metalDark);
  push(0, 1, -1, PALETTE.metalDark);
  push(-1, 0, -1, PALETTE.metalLight);
  push(1, 0, -1, PALETTE.metalLight);

  kit.voxels(furniture, FURNITURE_SIZE, x, floorY, z);

  return { setCall };
}
