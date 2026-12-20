/**
 * Реквизит и пасхалки (init.md §5, §10): бочки, кабель, лопата, ящик с инструментом,
 * сугробы у «web2», плакат «Спринт 1 из 1», календарь «31.12» и burn-down.
 */
import { DIORAMA_TEXTS, PALETTE } from '../data';
import { createCanvasTexture, drawLabel, type LabelStyle } from '../labels';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { LAYOUT } from './layout';

const CLUTTER_SIZE = 0.24;
const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';

export function buildClutter(kit: Kit): void {
  const list: Voxel[] = [];
  const put = (gx: number, gy: number, gz: number, color: number): void => {
    list.push({ x: gx, y: gy + 0.5, z: gz, color });
  };

  // Бочки у ремонтной площадки: рёбра из тёмного металла и снежные шапки.
  const addBarrel = (gridX: number, gridZ: number, body: number): void => {
    for (let ix = 0; ix < 4; ix += 1) {
      for (let iz = 0; iz < 4; iz += 1) {
        const corner = (ix === 0 || ix === 3) && (iz === 0 || iz === 3);
        if (corner) continue;
        for (let gy = 0; gy < 7; gy += 1) {
          const color = gy === 6 ? PALETTE.snow : gy === 1 || gy === 5 ? PALETTE.metalDark : body;
          put(gridX + ix, gy, gridZ + iz, color);
        }
      }
    }
  };
  addBarrel(0, 11, PALETTE.red);
  addBarrel(5, 15, PALETTE.blue);

  // Бухта кабеля у площадки.
  const coilX = -8;
  const coilZ = 8;
  for (let ix = 0; ix <= 6; ix += 1) {
    for (let iz = 0; iz <= 4; iz += 1) {
      const inner = ix >= 1 && ix <= 5 && iz >= 1 && iz <= 3;
      if (!inner) put(coilX + ix, 0, coilZ + iz, PALETTE.ink);
    }
  }
  put(coilX + 7, 0, coilZ + 2, PALETTE.ink);
  put(coilX + 8, 0, coilZ + 2, PALETTE.ink);
  put(coilX + 9, 0, coilZ + 3, PALETTE.ink);

  // Кабель-шнур от площадки к офису PO (линия по сетке, без дублей).
  const seen = new Set<string>();
  const startX = -1.6;
  const startZ = -2.4;
  const endX = 7.2;
  const endZ = -8.6;
  for (let step = 0; step <= 140; step += 1) {
    const t = step / 140;
    const gx = Math.round((startX + (endX - startX) * t) / CLUTTER_SIZE);
    const gz = Math.round((startZ + (endZ - startZ) * t) / CLUTTER_SIZE);
    const key = `${gx}|${gz}`;
    if (seen.has(key)) continue;
    seen.add(key);
    put(gx, 0, gz, step % 9 === 0 ? PALETTE.metalDark : PALETTE.ink);
  }

  // Лопата у ящика BACKLOG.
  const shovelX = 1;
  const shovelZ = 39;
  put(shovelX, 0, shovelZ, PALETTE.metalLight);
  put(shovelX, 1, shovelZ, PALETTE.metalLight);
  put(shovelX, 2, shovelZ, PALETTE.metalLight);
  for (let gy = 3; gy <= 10; gy += 1) put(shovelX, gy, shovelZ, PALETTE.woodDark);
  put(shovelX - 1, 0, shovelZ, PALETTE.snowShade);
  put(shovelX + 1, 0, shovelZ, PALETTE.snowShade);
  put(shovelX, 0, shovelZ + 1, PALETTE.snow);

  // Ящик с инструментом у площадки.
  const boxX = -13;
  const boxZ = -21;
  for (let ix = 0; ix < 5; ix += 1) {
    for (let iz = 0; iz < 3; iz += 1) {
      for (let gy = 0; gy < 3; gy += 1) {
        if (gy === 2 && iz === 1 && ix >= 1 && ix <= 3) continue;
        put(boxX + ix, gy, boxZ + iz, gy === 2 ? PALETTE.redDark : PALETTE.red);
      }
    }
  }
  put(boxX + 2, 2, boxZ + 1, PALETTE.metalLight);
  put(boxX + 2, 3, boxZ + 1, PALETTE.metal);

  // Сугробы у старой таблички «web2».
  for (let gx = -57; gx <= -47; gx += 1) {
    put(gx, 0, -55, PALETTE.snowShade);
    if (gx % 4 === 0) put(gx, 1, -55, PALETTE.snow);
    if (gx % 3 !== 0) put(gx, 0, -56, PALETTE.snow);
  }

  kit.voxels(list, CLUTTER_SIZE);

  // Плакат «Спринт 1 из 1» на столбе перед забором.
  const posterX = -8.6;
  const posterZ = -13.82;
  kit.box(kit.matte(PALETTE.woodDark, 0.92), 0.18, 3.2, 0.18, posterX, 1.6, posterZ - 0.06);
  kit.box(kit.matte(PALETTE.wood, 0.9), 2.35, 1.3, 0.1, posterX, 2.75, posterZ);
  const posterStyle: LabelStyle = {
    width: 384,
    height: 192,
    background: '#f6ead2',
    color: '#2c3448',
    border: '#5e3b26',
    fontSize: 56,
  };
  const posterTexture = createCanvasTexture(384, 192, (ctx, w, h) =>
    drawLabel(ctx, w, h, DIORAMA_TEXTS.poster, posterStyle),
  );
  kit.labelMesh(posterTexture, 2.15, 1.075, posterX, 2.75, posterZ + 0.06);

  // Календарь «31.12» на постаменте офиса PO.
  const calendarStyle: LabelStyle = {
    width: 180,
    height: 210,
    background: '#f6ead2',
    color: '#2c3448',
    border: '#d6453f',
    fontSize: 62,
    radius: 16,
    decorate: (ctx, w, h) => {
      ctx.fillStyle = '#d6453f';
      ctx.fillRect(14, 12, w - 28, h * 0.24);
      ctx.fillStyle = '#f6ead2';
      for (const cx of [0.32, 0.68]) {
        ctx.beginPath();
        ctx.arc(cx * w, 12 + h * 0.12, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
  const calendarTexture = createCanvasTexture(180, 210, (ctx, w, h) =>
    drawLabel(ctx, w, h, DIORAMA_TEXTS.calendar, calendarStyle),
  );
  kit.labelMesh(
    calendarTexture,
    0.9,
    1.05,
    LAYOUT.office.x - 1.8,
    2.72,
    LAYOUT.office.z + 2.52,
  );

  // Burn-down, который не горит: доска на ножке у кофе-поинта.
  const burnX = 5.9;
  const burnZ = 8.6;
  kit.box(kit.matte(PALETTE.woodDark, 0.92), 0.16, 1.9, 0.16, burnX, 0.95, burnZ + 0.06);
  kit.box(kit.matte(PALETTE.wood, 0.9), 1.9, 1.35, 0.1, burnX, 2.05, burnZ);
  const burnTexture = createCanvasTexture(384, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, 12);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#5e3b26';
    ctx.stroke();
    ctx.fillStyle = '#2c3448';
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(DIORAMA_TEXTS.burnDown, 22, 16);

    // Оси.
    ctx.strokeStyle = '#8e9bb5';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(36, 64);
    ctx.lineTo(36, h - 24);
    ctx.lineTo(w - 26, h - 24);
    ctx.stroke();

    // «Идеальный» график: падает, но в конце выходит на плато.
    const points: readonly (readonly [number, number])[] = [
      [44, 78],
      [120, 108],
      [196, 148],
      [272, 170],
      [w - 40, 168],
    ];
    ctx.strokeStyle = '#d6453f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    points.forEach(([px, py], index) => {
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    for (const [px, py] of points) {
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  kit.labelMesh(burnTexture, 1.72, 1.15, burnX, 2.05, burnZ + 0.06);
}
