/**
 * Табло процесса (этап 4, init.md §8.2, §9.3): LED-панель над забором на CanvasTexture
 * 1024×512 — режим, прогресс-бар 1:1 с ракетой, %, этапы с галочками, счётчики.
 * Рядом — табличка «УСКОРЯЕМСЯ», загорается на ×2/×4.
 */
import * as THREE from 'three';
import { BOARD, BOARD_GRAFFITI, PALETTE, TIMINGS } from './data';
import { LAYOUT } from './diorama/layout';
import { createCanvasTexture } from './labels';
import { finaleCaptionAt } from './finale';
import { celebrateQuoteAt, fenceCaptionAt } from './scenes';
import { createInitialState, type CycleMode, type GameState } from './state';
import type { GuestCounters } from './guest';

export interface BoardView {
  readonly group: THREE.Group;
  /** Обновляет картинку табло и табличку скорости (time — секунды с запуска сцены). */
  update(state: Readonly<GameState>, time: number, guest?: GuestCounters): void;
  dispose(): void;
}

const REDUCED_MOTION =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Мигание с учётом prefers-reduced-motion: при reduced motion — ровный яркий свет. */
function blinkAlpha(time: number, speed: number, low: number, high: number): number {
  if (REDUCED_MOTION) return high;
  return low + (high - low) * Math.abs(Math.sin(time * speed));
}

type StageStatus = 'done' | 'active' | 'pending';

interface StageItem {
  readonly label: string;
  readonly status: StageStatus;
}

/** Этапы для текущего состояния: изготовление или починка (с диагностикой). */
function stageItems(state: Readonly<GameState>): StageItem[] {
  const items: StageItem[] = [];
  if (state.mode === 'MAKING') {
    const stages = BOARD.stagesMaking;
    stages.forEach((stage, index) => {
      const nextFrom = stages[index + 1]?.from ?? 100;
      const status: StageStatus =
        state.progress >= nextFrom - 1e-6 ? 'done' : state.progress >= stage.from - 1e-6 ? 'active' : 'pending';
      items.push({ label: stage.label, status });
    });
    return items;
  }
  const diagnosing = state.modeTime < TIMINGS.diagnosticsSeconds;
  items.push({ label: BOARD.diagnosticLabel, status: diagnosing ? 'active' : 'done' });
  const stages = BOARD.stagesRepair;
  stages.forEach((stage, index) => {
    const nextFrom = stages[index + 1]?.from ?? 100;
    let status: StageStatus;
    if (diagnosing) status = 'pending';
    else if (state.progress >= nextFrom - 1e-6) status = 'done';
    else if (state.progress >= stage.from - 1e-6) status = 'active';
    else status = 'pending';
    items.push({ label: stage.label, status });
  });
  return items;
}

/** Прогресс-бар: корпус, полоса по прогрессу, риски этапов и «пауза» в сценах. */
function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  state: Readonly<GameState>,
  time: number,
): void {
  const c = BOARD.colors;
  const x = 56;
  const y = 108;
  const w = 690;
  const h = 58;
  const paused = state.mode === 'CELEBRATE' || state.mode === 'FENCE';

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = c.barBack;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = c.barEdge;
  ctx.stroke();

  const frac = Math.min(1, Math.max(0, state.progress / 100));
  const fillW = Math.max(0, (w - 8) * frac);
  const barColor =
    state.mode === 'REPAIR'
      ? '#ffd166'
      : state.mode === 'READY' || state.mode === 'LAUNCH'
        ? '#5fe3d3'
        : state.mode === 'RESET'
          ? '#a9b3c9'
          : '#7ee08a';

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 10);
  ctx.clip();
  if (paused) ctx.globalAlpha = blinkAlpha(time, 5, 0.4, 0.82);
  if (fillW > 0) {
    ctx.fillStyle = barColor;
    ctx.fillRect(x + 4, y + 4, fillW, h - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 4, y + 4, fillW, 10);
  }
  // Риски границ этапов: 20 / 45 / 65 / 85%.
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(7,20,38,0.55)';
  for (const mark of [20, 45, 65, 85]) {
    const tx = x + 4 + (w - 8) * (mark / 100);
    ctx.fillRect(tx - 1.5, y + 2, 3, h - 4);
  }
  ctx.restore();

  if (paused) {
    const alpha = blinkAlpha(time, 5, 0.55, 1);
    const midY = y + h / 2;
    const cx = x + w / 2 - 46;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx, midY - 12, 7, 24);
    ctx.fillRect(cx + 13, midY - 12, 7, 24);
    ctx.font = `800 28px ${BOARD.font}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(BOARD.pauseLabel, cx + 30, midY + 1);
    ctx.restore();
  }
}

/** Строка этапов процесса: пройденные — с галочкой, текущий — мигает. */
function drawStages(ctx: CanvasRenderingContext2D, state: Readonly<GameState>, time: number): void {
  const c = BOARD.colors;
  const items = stageItems(state);
  const maxX = BOARD.textureWidth - 56;
  const gap = 44;
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 36px ${BOARD.font}`;

  let x = 56;
  let y = 228;
  let inLine = 0;
  const lineH = 58;
  for (const item of items) {
    const icon = item.status === 'done' ? '✓' : item.status === 'active' ? '▶' : '○';
    const text = `${icon} ${item.label}`;
    const width = ctx.measureText(text).width;
    if (inLine > 0 && (x + width > maxX || inLine >= 3)) {
      x = 56;
      y += lineH;
      inLine = 0;
    }
    if (item.status === 'done') {
      ctx.fillStyle = c.done;
      ctx.globalAlpha = 1;
    } else if (item.status === 'active') {
      ctx.fillStyle = c.active;
      ctx.globalAlpha = blinkAlpha(time, 7, 0.55, 1);
    } else {
      ctx.fillStyle = c.dim;
      ctx.globalAlpha = 1;
    }
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
    x += width + gap;
    inLine += 1;
  }
  ctx.restore();
}

/** Крупная строка-статус для сцен и финала (когда этапов процесса нет). */
function drawNote(ctx: CanvasRenderingContext2D, state: Readonly<GameState>, time: number): void {
  const mode = state.mode;
  const view = BOARD.modes[mode];
  const c = BOARD.colors;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 42px ${BOARD.font}`;
  ctx.fillStyle = view.color;
  ctx.globalAlpha =
    mode === 'BREAK'
      ? blinkAlpha(time, 8, 0.45, 1)
      : mode === 'LAUNCH'
        ? REDUCED_MOTION
          ? 1
          : 0.8 + 0.2 * Math.sin(time * 5)
        : 1;
  ctx.fillText(view.note, BOARD.textureWidth / 2, 262);

  // В празднике и покраске забора строка дублирует тост PO и реплики lead (init.md §9.4–9.5).
  const quote = mode === 'CELEBRATE' ? celebrateQuoteAt(state.modeTime) : null;
  const subtitle =
    mode === 'RESET'
      ? 'Все на стартовые точки'
      : mode === 'LAUNCH'
        ? finaleCaptionAt(state.modeTime)
        : mode === 'READY'
          ? 'Все замерли и смотрят на ракету'
          : mode === 'CELEBRATE'
            ? (quote ?? 'Все к ёлке — PO толкает тост')
            : mode === 'FENCE'
              ? fenceCaptionAt(state.modeTime)
              : 'Искры, дым, сирена — тестеры довольны';
  ctx.fillStyle = quote ? '#ffe9c2' : c.dim;
  ctx.font = `600 26px ${BOARD.font}`;
  ctx.fillText(subtitle, BOARD.textureWidth / 2, 312);
  ctx.restore();
}

/** Нижняя строка счётчиков: идеи, упавшие тесты, шутка «До НГ». */
function drawCounters(ctx: CanvasRenderingContext2D, state: Readonly<GameState>, guest?: GuestCounters): void {
  const c = BOARD.colors;
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 32px ${BOARD.font}`;

  const ideasLabel = `${BOARD.counters.ideas}: `;
  ctx.fillStyle = c.dim;
  ctx.fillText(ideasLabel, 56, 436);
  const ideasWidth = ctx.measureText(ideasLabel).width;
  ctx.fillStyle = c.text;
  ctx.fillText(String(state.counters.ideas), 56 + ideasWidth, 436);

  const testsLabel = `${BOARD.counters.testsFailed}: `;
  ctx.fillStyle = c.dim;
  ctx.fillText(testsLabel, 320, 436);
  const testsWidth = ctx.measureText(testsLabel).width;
  ctx.fillStyle = state.counters.failedTests > 0 ? '#ff8f8f' : c.text;
  ctx.fillText(String(state.counters.failedTests), 320 + testsWidth, 436);

  ctx.textAlign = 'right';
  ctx.fillStyle = c.dim;
  ctx.fillText(BOARD.counters.daysLeft, BOARD.textureWidth - 56, 436);

  // Гостевые достижения: снежки, попадания и украденные мандарины (этап 12).
  if (guest) {
    ctx.textAlign = 'left';
    ctx.font = `600 24px ${BOARD.font}`;
    ctx.fillStyle = c.dim;
    ctx.fillText(
      `${BOARD.counters.snowballs}: ${guest.snowballs} · ${BOARD.counters.hits}: ${guest.hits}`,
      56,
      478,
    );
    ctx.textAlign = 'right';
    ctx.fillText(`${BOARD.counters.mandarins}: ${guest.mandarins}`, BOARD.textureWidth - 56, 478);
  }
  ctx.restore();
}

/** Полная отрисовка табло 1024×512 по состоянию игры. */
function drawBoard(
  ctx: CanvasRenderingContext2D,
  state: Readonly<GameState>,
  time: number,
  guest?: GuestCounters,
): void {
  const w = BOARD.textureWidth;
  const h = BOARD.textureHeight;
  const c = BOARD.colors;
  const view = BOARD.modes[state.mode];

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = c.background;
  ctx.fillRect(0, 0, w, h);

  // Панель с рамкой и лёгкими сканлайнами «LED».
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.fillStyle = c.panel;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = c.border;
  ctx.stroke();
  ctx.fillStyle = c.scanline;
  for (let y = 16; y < h - 12; y += 6) ctx.fillRect(16, y, w - 32, 2);

  // Заголовок режима (в ПОЛОМКЕ и ГОТОВО — мигает/пульсирует).
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 66px ${BOARD.font}`;
  ctx.fillStyle = view.color;
  ctx.globalAlpha =
    state.mode === 'BREAK'
      ? blinkAlpha(time, 8, 0.45, 1)
      : state.mode === 'READY'
        ? blinkAlpha(time, 5, 0.76, 1)
        : 1;
  ctx.shadowColor = view.color;
  ctx.shadowBlur = 18;
  ctx.fillText(view.title, w / 2, 64);
  ctx.restore();

  // Бейдж множителя скорости в левом верхнем углу.
  if (state.speedMultiplier > 1) {
    ctx.save();
    ctx.font = `800 46px ${BOARD.font}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.active;
    ctx.fillText(`${BOARD.speedBadge}${state.speedMultiplier}`, 42, 62);
    ctx.restore();
  }

  drawProgressBar(ctx, state, time);

  // Процент справа от полосы.
  ctx.save();
  ctx.font = `800 60px ${BOARD.font}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.percent;
  ctx.fillText(`${Math.floor(state.progress + 1e-6)}%`, w - 54, 139);
  ctx.restore();

  if (state.mode === 'MAKING' || state.mode === 'REPAIR') {
    drawStages(ctx, state, time);
  } else {
    drawNote(ctx, state, time);
  }

  // Разделитель и счётчики.
  ctx.fillStyle = c.border;
  ctx.fillRect(56, 368, w - 112, 3);
  drawCounters(ctx, state, guest);
}

/** Табличка «УСКОРЯЕМСЯ» рядом с табло: тёмная без ускорения, золотая и мигает на ×2/×4. */
function drawSpeedSign(
  ctx: CanvasRenderingContext2D,
  on: boolean,
  time: number,
): void {
  const w = BOARD.speedSign.width;
  const h = BOARD.speedSign.height;
  const s = BOARD.speedSign;
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 18);
  if (on) {
    ctx.fillStyle = s.onColor;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fff3c4';
    ctx.stroke();
  } else {
    ctx.fillStyle = '#141c2c';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = s.offColor;
    ctx.stroke();
  }

  // Лампочки по краям: на ×2/×4 попеременно вспыхивают (при reduced motion — ровно горят).
  const lampOn = REDUCED_MOTION ? true : Math.sin(time * 10) > 0;
  for (const cx of [20, w - 20]) {
    ctx.beginPath();
    ctx.arc(cx, h / 2, 8, 0, Math.PI * 2);
    ctx.fillStyle = on ? (lampOn ? '#ffffff' : '#ff8a3c') : s.offColor;
    ctx.fill();
  }

  ctx.font = `800 36px ${BOARD.font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = on ? s.ink : s.offColor;
  ctx.fillText(s.text, w / 2, h / 2 + 2);
}

/** Обратная сторона табло: граффити разного цвета, размера и наклона на железе корпуса. */
function drawGraffiti(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const g = BOARD_GRAFFITI;
  ctx.clearRect(0, 0, width, height);

  // Тёмное железо корпуса с вертикальным градиентом.
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#27314a');
  bg.addColorStop(0.45, g.background);
  bg.addColorStop(1, '#131a29');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Царапины и потёртости (детерминированно, чтобы рисунок не менялся при перерисовке).
  let seed = 2027;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  ctx.strokeStyle = 'rgba(190, 210, 240, 0.07)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 28; i += 1) {
    const x = rnd() * width;
    const y = rnd() * height;
    const len = 24 + rnd() * 110;
    const a = rnd() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  // Болты по углам панели.
  ctx.fillStyle = 'rgba(12, 18, 30, 0.85)';
  for (const [bx, by] of [
    [26, 26],
    [width - 26, 26],
    [26, height - 26],
    [width - 26, height - 26],
  ] as const) {
    ctx.beginPath();
    ctx.arc(bx, by, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Каракули: звёздочки и стрелки.
  for (const doodle of g.doodles) {
    ctx.save();
    ctx.translate(doodle.x, doodle.y);
    ctx.rotate(doodle.angle);
    ctx.strokeStyle = doodle.color;
    ctx.lineWidth = Math.max(4, doodle.size * 0.16);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (doodle.kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? doodle.size : doodle.size * 0.45;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-doodle.size, 0);
      ctx.lineTo(doodle.size, 0);
      ctx.moveTo(doodle.size * 0.45, -doodle.size * 0.45);
      ctx.lineTo(doodle.size, 0);
      ctx.lineTo(doodle.size * 0.45, doodle.size * 0.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Надписи: тёмная обводка, свечение и заливка — как баллончиком.
  for (const item of g.texts) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    let size: number = item.size;
    ctx.font = `${item.style} ${item.weight} ${size}px ${g.font}`;
    const maxWidth = width - 110;
    const measured = ctx.measureText(item.text).width;
    if (measured > maxWidth) {
      size = Math.floor((size * maxWidth) / measured);
      ctx.font = `${item.style} ${item.weight} ${size}px ${g.font}`;
    }
    const textWidth = ctx.measureText(item.text).width;
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = item.outline;
    ctx.strokeText(item.text, 0, 0);
    ctx.shadowColor = item.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, 0, 0);
    ctx.shadowBlur = 0;
    // Потёки краски под буквами.
    if (item.drip) {
      ctx.fillStyle = item.color;
      const baseY = size * 0.42;
      for (const drip of [
        { x: -textWidth * 0.3, w: size * 0.11, h: size * 0.5 },
        { x: textWidth * 0.22, w: size * 0.09, h: size * 0.34 },
      ]) {
        ctx.beginPath();
        ctx.roundRect(drip.x, baseY, drip.w, drip.h, drip.w / 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

export function createBoard(): BoardView {
  const group = new THREE.Group();
  group.name = 'board';
  const spot = LAYOUT.board;
  group.position.set(spot.x, spot.y, spot.z);

  const width = spot.width;
  const height = spot.height;
  const boardTexture = createCanvasTexture(BOARD.textureWidth, BOARD.textureHeight, (ctx) => {
    drawBoard(ctx, createInitialState(), 0);
  });
  const boardCanvas = boardTexture.image as HTMLCanvasElement;
  const boardCtx = boardCanvas.getContext('2d');
  if (!boardCtx) throw new Error('Canvas 2D context недоступен для табло');

  const signTexture = createCanvasTexture(BOARD.speedSign.width, BOARD.speedSign.height, (ctx) => {
    drawSpeedSign(ctx, false, 0);
  });
  const signCanvas = signTexture.image as HTMLCanvasElement;
  const signCtx = signCanvas.getContext('2d');
  if (!signCtx) throw new Error('Canvas 2D context недоступен для таблички скорости');

  const graffitiTexture = createCanvasTexture(BOARD_GRAFFITI.width, BOARD_GRAFFITI.height, (ctx, w, h) => {
    drawGraffiti(ctx, w, h);
  });

  const disposables: { dispose(): void }[] = [boardTexture, signTexture, graffitiTexture];

  const screenGeo = new THREE.PlaneGeometry(width, height);
  const screenMat = new THREE.MeshBasicMaterial({ map: boardTexture, toneMapped: false });
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.name = 'board-screen';
  screen.position.z = 0.08;
  group.add(screen);
  disposables.push(screenGeo, screenMat);

  // Корпус, рамка и стойки на заборе — общие материалы.
  const frameMat = new THREE.MeshStandardMaterial({ color: PALETTE.metalDark, roughness: 0.78, metalness: 0.35 });
  const backMat = new THREE.MeshStandardMaterial({ color: PALETTE.metalDeep, roughness: 0.88, metalness: 0.2 });
  const lampGold = new THREE.MeshBasicMaterial({ color: PALETTE.gold, toneMapped: false });
  const lampCyan = new THREE.MeshBasicMaterial({ color: PALETTE.cyan, toneMapped: false });
  disposables.push(frameMat, backMat, lampGold, lampCyan);

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    disposables.push(geo);
    return mesh;
  };
  const halfW = width / 2;
  const halfH = height / 2;
  addBox(width + 0.5, height + 0.5, 0.36, 0, 0, -0.16, backMat);
  // Обратная сторона корпуса: граффити, видно при облёте диорамы сзади.
  const graffitiGeo = new THREE.PlaneGeometry(width - 0.24, height - 0.24);
  const graffitiMat = new THREE.MeshBasicMaterial({ map: graffitiTexture, toneMapped: false });
  const graffiti = new THREE.Mesh(graffitiGeo, graffitiMat);
  graffiti.name = 'board-graffiti';
  graffiti.position.set(0, 0, -0.36);
  graffiti.rotation.y = Math.PI;
  group.add(graffiti);
  disposables.push(graffitiGeo, graffitiMat);
  addBox(width + 0.7, 0.3, 0.5, 0, halfH + 0.12, -0.06, frameMat);
  addBox(width + 0.7, 0.3, 0.5, 0, -halfH - 0.12, -0.06, frameMat);
  addBox(0.3, height + 0.55, 0.5, -halfW - 0.12, 0, -0.06, frameMat);
  addBox(0.3, height + 0.55, 0.5, halfW + 0.12, 0, -0.06, frameMat);
  // Лампочки-индикаторы по верхним углам.
  addBox(0.3, 0.3, 0.3, -halfW + 0.45, halfH + 0.36, 0, lampGold);
  addBox(0.3, 0.3, 0.3, halfW - 0.45, halfH + 0.36, 0, lampCyan);
  // Стойки от верха забора (y = 4.15) до низа табло.
  const fenceTop = 4.15;
  const postBottom = spot.y - halfH - 0.25;
  const postHeight = Math.max(0.4, postBottom - fenceTop);
  const postCenterY = (fenceTop + postBottom) / 2 - spot.y;
  for (const side of [-1, 1] as const) {
    addBox(0.36, postHeight, 0.36, side * (halfW - 1.3), postCenterY, -0.32, frameMat);
  }

  // Табличка «УСКОРЯЕМСЯ» справа от табло.
  const signX = halfW + 1.95;
  const signY = -0.35;
  const signGeo = new THREE.PlaneGeometry(3.1, 1.03);
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture, transparent: true, toneMapped: false });
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.name = 'speed-sign';
  signMesh.position.set(signX, signY, 0.1);
  group.add(signMesh);
  disposables.push(signGeo, signMat);
  addBox(3.25, 1.18, 0.24, signX, signY, -0.06, backMat);
  addBox(1.1, 0.16, 0.16, halfW + 0.55, signY, -0.06, frameMat);

  let lastKey = '';
  let lastSignOn: boolean | null = null;
  let lastMode: CycleMode | null = null;
  let lastDraw = Number.NEGATIVE_INFINITY;

  const update = (state: Readonly<GameState>, time: number, guest?: GuestCounters): void => {
    const signOn = state.speedMultiplier > 1 && state.mode !== 'RESET';
    const guestKey = guest ? `${guest.snowballs}/${guest.hits}/${guest.mandarins}` : '0/0/0';
    const key = `${state.mode}|${state.progress.toFixed(2)}|${state.counters.ideas}|${state.counters.failedTests}|${state.speedMultiplier}|${state.fencePainted}|${guestKey}`;
    const redraw = key !== lastKey || state.mode !== lastMode || time - lastDraw >= BOARD.redrawInterval;
    if (redraw) {
      lastKey = key;
      lastMode = state.mode;
      lastDraw = time;
      drawBoard(boardCtx, state, time, guest);
      boardTexture.needsUpdate = true;
    }
    if (signOn !== lastSignOn || (signOn && redraw)) {
      lastSignOn = signOn;
      drawSpeedSign(signCtx, signOn, time);
      signTexture.needsUpdate = true;
    }
  };

  update(createInitialState(), 0);

  return {
    group,
    update,
    dispose(): void {
      for (const item of disposables) item.dispose();
      disposables.length = 0;
      group.removeFromParent();
    },
  };
}
