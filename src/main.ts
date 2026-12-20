/**
 * Точка входа: собирает сцену, состояние, табло, пульт, команду, UI и крутит requestAnimationFrame-цикл (init.md §12).
 * Этапы 1–7: диорама, воксельная ракета «UR», 16 персонажей команды, цикл и LED-табло,
 * пульт на бортике, поломка/починка и сюжетные сцены (праздник у ёлки и покраска забора).
 */
import './styles.css';
import { createAudio } from './audio';
import { createBoard } from './board';
import { createBreakdown } from './breakdown';
import { createSnow } from './effects';
import { createDiorama } from './props';
import { createPult } from './pult';
import { createRocket } from './rocket';
import { createScene } from './scene';
import { createStoryScenes } from './scenes';
import { GameStore, type CycleMode, type GameState } from './state';
import { createTeam } from './team';
import { createUi } from './ui';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const overlay = document.querySelector<HTMLElement>('#overlay');
if (!canvas || !overlay) {
  throw new Error('Разметка index.html не найдена: нужны #scene и #overlay');
}

const view = createScene(canvas);
const store = new GameStore();
const audio = createAudio();
createUi(overlay, audio);

const diorama = createDiorama();
view.scene.add(diorama.group);

const rocket = createRocket();
view.scene.add(rocket.group);

const team = createTeam();
view.scene.add(team.group);

const board = createBoard();
view.scene.add(board.group);

// Пульт на переднем бортике: кнопки и клавиши 1/2/3/0 работают с состоянием цикла и камерой.
const pult = createPult(
  { camera: view.camera, domElement: view.renderer.domElement },
  {
    reset: () => store.reset(),
    speed: () => store.cycleSpeed(),
    break: () => store.breakRocket(),
    home: () => view.resetHome(),
  },
);
view.scene.add(pult.group);

// Поломка и починка: искры, дым, запчасти, чужаки, диагностика и сварка.
const breakdown = createBreakdown();
view.scene.add(breakdown.group);

// Сюжетные сцены: праздник у ёлки (вспышка, хлопушки, тост) и волна покраски забора.
const scenes = createStoryScenes({ fence: diorama.fence, tree: diorama.tree, members: team.members });
view.scene.add(scenes.group);

const snow = createSnow();
view.scene.add(snow.points);

// Dev-предпросмотр (в прод-сборку не попадает): ?progress=67&mode=CELEBRATE&speed=2&t=5.5
// (t — зафиксированное время сцены в секундах для проверки таймингов сюжетных сцен).
const params = import.meta.env.DEV ? new URLSearchParams(window.location.search) : null;
const MODES: readonly CycleMode[] = [
  'MAKING',
  'CELEBRATE',
  'FENCE',
  'BREAK',
  'REPAIR',
  'READY',
  'LAUNCH',
  'RESET',
];
const previewProgress = ((): number | null => {
  const raw = params?.get('progress');
  if (raw === null || raw === undefined) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null;
})();
const previewMode = ((): CycleMode | null => {
  const raw = params?.get('mode');
  return raw && (MODES as readonly string[]).includes(raw) ? (raw as CycleMode) : null;
})();
const previewSpeed = ((): number | null => {
  const raw = params?.get('speed');
  if (raw === null || raw === undefined) return null;
  const value = Number(raw);
  return value === 2 || value === 4 ? value : null;
})();
const previewTimeFixed = ((): number | null => {
  const raw = params?.get('t');
  if (raw === null || raw === undefined) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
})();

let last = performance.now();
let elapsed = 0;
/** Для предпросмотра фазы: секунды с момента запуска сцены (modeTime считается с нуля). */
let previewModeTime = previewTimeFixed ?? 0;

/** Состояние для рендера: в dev-режиме поверх него можно наложить предпросмотр. */
function frameState(): Readonly<GameState> {
  const base = store.state;
  if (
    previewProgress === null &&
    previewMode === null &&
    previewSpeed === null &&
    previewTimeFixed === null
  ) {
    return base;
  }
  return {
    ...base,
    mode: previewMode ?? base.mode,
    progress: previewProgress ?? base.progress,
    speedMultiplier: previewSpeed ?? base.speedMultiplier,
    modeTime: previewMode !== null || previewTimeFixed !== null ? previewModeTime : base.modeTime,
  };
}

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  elapsed += dt;
  if (previewTimeFixed === null) previewModeTime += dt;

  store.update(dt);
  const state = frameState();
  rocket.update(state);
  team.update(dt, state);
  scenes.update(dt, state, elapsed);
  board.update(state, elapsed);
  pult.update(dt, state);
  breakdown.update(dt, state);
  snow.update(dt, elapsed);
  view.render(dt);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
