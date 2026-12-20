/**
 * L. Забор с показателями на задней стене (init.md §5, §9.5).
 * Два состояния на одной CanvasTexture: серый «черновик» с бледными набросками
 * и яркая покрашенная картина (график, «+15%», «100%», ракета, «FO10 · 2027»).
 * Переключение — setPainted(); на этапе 7 его дёргает сцена покраски забора.
 */
import * as THREE from 'three';
import { DIORAMA_TEXTS, PALETTE } from '../data';
import { createCanvasTexture } from '../labels';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { LAYOUT } from './layout';

const FENCE_WIDTH = 35.5;
const FENCE_HEIGHT = 4.15;
const TEX_W = 1848;
const TEX_H = 216;
const POST_SIZE = 0.34;
const POST_XS: readonly number[] = [-17.2, -12.9, -8.6, -4.3, 0, 4.3, 8.6, 12.9, 17.2];
const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';

export interface FenceHandle {
  readonly group: THREE.Group;
  setPainted(painted: boolean): void;
  isPainted(): boolean;
}

function centeredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Векторная ракета для забора: корпус, иллюминатор, пламя, стабилизаторы. */
function drawRocket(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  body: string,
  windowColor: string,
  flame: string,
): void {
  const bw = size * 0.19;
  ctx.save();
  // Пламя
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(cx - bw * 0.8, cy + size * 0.24);
  ctx.lineTo(cx, cy + size * 0.56);
  ctx.lineTo(cx + bw * 0.8, cy + size * 0.24);
  ctx.closePath();
  ctx.fill();
  // Стабилизаторы
  ctx.fillStyle = body;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + side * bw, cy + size * 0.2);
    ctx.lineTo(cx + side * bw * 2.0, cy + size * 0.44);
    ctx.lineTo(cx + side * bw, cy + size * 0.06);
    ctx.closePath();
    ctx.fill();
  }
  // Корпус
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.52);
  ctx.quadraticCurveTo(cx + bw * 1.15, cy - size * 0.12, cx + bw, cy + size * 0.24);
  ctx.lineTo(cx - bw, cy + size * 0.24);
  ctx.quadraticCurveTo(cx - bw * 1.15, cy - size * 0.12, cx, cy - size * 0.52);
  ctx.fill();
  // Иллюминатор
  ctx.fillStyle = windowColor;
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.08, bw * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFence(ctx: CanvasRenderingContext2D, w: number, h: number, painted: boolean): void {
  ctx.clearRect(0, 0, w, h);

  if (!painted) {
    // Серый «черновик»: вертикальные доски с лёгким бликом сверху.
    const boards = 40;
    const boardWidth = w / boards;
    for (let i = 0; i < boards; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#596479' : '#4d576b';
      ctx.fillRect(i * boardWidth, 0, boardWidth + 1, h);
      ctx.fillStyle = 'rgba(20,26,42,0.5)';
      ctx.fillRect(i * boardWidth, 0, 2, h);
    }
    const sheen = ctx.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, 'rgba(223,232,251,0.22)');
    sheen.addColorStop(0.2, 'rgba(223,232,251,0)');
    sheen.addColorStop(1, 'rgba(13,20,36,0.28)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Яркая покрашенная картина: праздничный градиент и блики-звёздочки.
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#6b4aa0');
    bg.addColorStop(0.35, '#3f7fa6');
    bg.addColorStop(0.65, '#3f9b5f');
    bg.addColorStop(1, '#f08a3c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    for (let i = 0; i < 28; i += 1) {
      const x = (i * 197 + 31) % w;
      const y = ((i * 83 + 17) % (h - 40)) + 14;
      ctx.fillRect(x, y, 6, 6);
    }
  }

  const ink = painted ? '#ffffff' : '#dfe8fb';
  ctx.save();
  ctx.globalAlpha = painted ? 1 : 0.26;

  // Столбчатый график слева.
  const bars = 8;
  const barW = 29;
  const gap = 14;
  const startX = 80;
  const baseline = 184;
  const barColors = [PALETTE.gold, PALETTE.cyan, PALETTE.pink, PALETTE.warm].map((c) => `#${c.toString(16).padStart(6, '0')}`);
  ctx.fillStyle = ink;
  ctx.fillRect(startX - 10, baseline, bars * (barW + gap) - gap + 20, 5);
  for (let i = 0; i < bars; i += 1) {
    const barHeight = 18 + i * 16;
    ctx.fillStyle = painted ? (barColors[i % barColors.length] ?? ink) : ink;
    ctx.fillRect(startX + i * (barW + gap), baseline - barHeight, barW, barHeight);
  }

  centeredText(ctx, DIORAMA_TEXTS.fenceGain, 626, h / 2, 86, painted ? '#fff3c4' : ink);
  drawRocket(ctx, 986, 108, 172, painted ? '#fff3dc' : ink, painted ? '#5cc8ff' : '#4d576b', painted ? '#f2c14e' : ink);
  centeredText(ctx, DIORAMA_TEXTS.fenceDone, 1323, h / 2, 86, ink);
  centeredText(ctx, DIORAMA_TEXTS.fenceBrand, 1658, h / 2, 44, ink);

  ctx.restore();
}

export function buildFence(kit: Kit): FenceHandle {
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'fence';
  kit.group.add(fenceGroup);

  // Столбы с деревянными шапками снега.
  const posts: Voxel[] = [];
  for (const worldX of POST_XS) {
    const gx = worldX / POST_SIZE;
    for (const side of [-0.5, 0.5]) {
      for (const dz of [-0.5, 0.5]) {
        for (let gy = 0; gy <= 12; gy += 1) {
          posts.push({
            x: gx + side,
            y: gy + 0.5,
            z: dz,
            color: gy % 4 === 0 ? PALETTE.woodDark : PALETTE.wood,
          });
        }
        posts.push({ x: gx + side, y: 13.5, z: dz, color: PALETTE.snow });
      }
    }
  }
  // kit.voxels сам регистрирует освобождение; переносим меш в группу забора.
  const postsMesh = kit.voxels(posts, POST_SIZE, 0, 0, LAYOUT.fenceZ + 0.17);
  fenceGroup.add(postsMesh);

  // Полотно забора: одна плоскость с CanvasTexture.
  const fenceTexture = createCanvasTexture(TEX_W, TEX_H, (ctx, w, h) => drawFence(ctx, w, h, false));
  const geometry = new THREE.PlaneGeometry(FENCE_WIDTH, FENCE_HEIGHT);
  const material = new THREE.MeshBasicMaterial({ map: fenceTexture, toneMapped: false });
  const plane = new THREE.Mesh(geometry, material);
  plane.name = 'fence-face';
  plane.position.set(0, FENCE_HEIGHT / 2 + 0.02, LAYOUT.fenceZ + 0.02);
  fenceGroup.add(plane);

  kit.track(() => {
    fenceGroup.removeFromParent();
    plane.removeFromParent();
    geometry.dispose();
    material.dispose();
    fenceTexture.dispose();
  });

  let painted = false;

  return {
    group: fenceGroup,
    setPainted(next: boolean): void {
      if (painted === next) return;
      painted = next;
      const canvas = fenceTexture.image as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context недоступен');
      drawFence(ctx, TEX_W, TEX_H, painted);
      fenceTexture.needsUpdate = true;
    },
    isPainted(): boolean {
      return painted;
    },
  };
}
