/**
 * B. Свалка запчастей (init.md §5, §10): обломки «PP20», корпус «tariff»,
 * дымящаяся ракета «marketplace», куча металлолома и светящиеся угли.
 */
import { DIORAMA_TEXTS, PALETTE } from '../data';
import { createCanvasTexture, drawLabel, type LabelStyle } from '../labels';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { LAYOUT } from './layout';

const SCRAP_SIZE = 0.4;
const SCRAP_COLORS: readonly number[] = [
  PALETTE.metal,
  PALETTE.metalDark,
  PALETTE.wood,
  PALETTE.ink,
  PALETTE.metalLight,
  PALETTE.redDark,
];
const LABEL_TEXTURE_W = 256;
const LABEL_TEXTURE_H = 96;

export function buildScrap(kit: Kit): void {
  const { x, z } = LAYOUT.scrap;
  const voxels: Voxel[] = [];
  // Локальные координаты сетки: мировые = origin + grid * SCRAP_SIZE.
  const push = (gx: number, gy: number, gz: number, color: number, glow = false): void => {
    voxels.push({ x: gx, y: gy + 0.5, z: gz, color, glow });
  };

  // «PP20»: обломок ракеты, лежит на боку вдоль X.
  for (let gx = -5; gx <= 1; gx += 1) {
    for (let gy = 0; gy <= 2; gy += 1) {
      for (let gz = -3; gz <= -1; gz += 1) {
        // Рваный край слева и пробоина сверху.
        if (gx === -5 && (gy + gz + 10) % 2 === 0) continue;
        if (gx === -4 && gy === 2 && gz === -3) continue;
        let color: number = PALETTE.metal;
        if (gx === -5 || gx === 0) color = PALETTE.metalDark;
        if (gx === 1) color = PALETTE.metalLight;
        if (gx === -2) color = PALETTE.red;
        push(gx, gy, gz, color);
      }
    }
  }
  // Нос обломка «PP20».
  for (let gy = 0; gy <= 2; gy += 1) {
    for (let gz = -3; gz <= -1; gz += 1) push(2, gy, gz, PALETTE.redDark);
  }
  for (let gy = 0; gy <= 2; gy += 1) push(3, gy, -2, PALETTE.red);
  push(4, 1, -2, PALETTE.cream);

  // Корпус «tariff»: пустой контейнер с пробоиной сверху и в боку.
  for (let gx = 1; gx <= 6; gx += 1) {
    for (let gy = 0; gy <= 3; gy += 1) {
      for (let gz = 1; gz <= 5; gz += 1) {
        const surface = gy === 0 || gy === 3 || gx === 1 || gx === 6 || gz === 1 || gz === 5;
        if (!surface) continue;
        if (gy === 3 && gx >= 3 && gx <= 5 && gz >= 2 && gz <= 4) continue;
        if (gx === 6 && gy >= 1 && gy <= 2 && gz >= 2 && gz <= 4) continue;
        if (gy === 3 && gx === 2 && gz === 5) continue;
        const color: number = gy === 0 ? PALETTE.metalDark : (gx + gy) % 3 === 0 ? PALETTE.blueDark : PALETTE.blue;
        push(gx, gy, gz, color);
      }
    }
  }

  // Ракета «marketplace»: маленькая, с трещиной и светящимся иллюминатором.
  const cx = -6;
  const cz = 4;
  for (let gy = 0; gy <= 4; gy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue; // скругляем углы
        if (gy === 3 && dx === 0 && dz === 1) {
          push(cx, gy, cz + dz, PALETTE.cyan, true);
          continue;
        }
        const color: number =
          gy === 0 ? PALETTE.metalDark : gy % 2 === 1 ? PALETTE.cream : PALETTE.metalLight;
        push(cx + dx, gy, cz + dz, color);
      }
    }
  }
  for (const [dx, dz] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    push(cx + dx, 5, cz + dz, PALETTE.orange);
  }
  push(cx, 6, cz, PALETTE.red);
  // Тлеющие угли у подножия «marketplace».
  push(-4, 0, 4, PALETTE.orange, true);
  push(-4, 0, 3, PALETTE.gold, true);
  push(-3, 0, 4, PALETTE.warm, true);

  // Куча металлолома перед свалкой.
  for (let gx = -3; gx <= 0; gx += 1) {
    for (let gz = 5; gz <= 7; gz += 1) {
      const height = (gx * 5 + gz * 3 + 60) % 3;
      for (let gy = 0; gy < height; gy += 1) {
        const index = (gx * 7 + gz * 11 + gy * 13 + 60) % SCRAP_COLORS.length;
        push(gx, gy, gz, SCRAP_COLORS[index] ?? PALETTE.metal);
      }
    }
  }

  kit.voxels(voxels, SCRAP_SIZE, x, 0, z);

  const label = (text: string, border: string, width: number, worldX: number, worldY: number, worldZ: number): void => {
    const style: LabelStyle = {
      width: LABEL_TEXTURE_W,
      height: LABEL_TEXTURE_H,
      background: '#16223a',
      color: '#f6ead2',
      border,
      fontSize: 46,
    };
    const texture = createCanvasTexture(LABEL_TEXTURE_W, LABEL_TEXTURE_H, (ctx, w, h) =>
      drawLabel(ctx, w, h, text, style),
    );
    kit.labelSprite(texture, width, width * (LABEL_TEXTURE_H / LABEL_TEXTURE_W), worldX, worldY, worldZ);
  };

  label(DIORAMA_TEXTS.pp20, '#f0b13a', 1.7, x - 0.6, 2.3, z - 0.8);
  label(DIORAMA_TEXTS.tariff, '#5cc8ff', 2.0, x + 1.4, 2.9, z + 1.2);
  label(DIORAMA_TEXTS.marketplace, '#f08a3c', 2.6, x - 2.4, 3.7, z + 1.6);
}
