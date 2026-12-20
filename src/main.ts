/**
 * Точка входа: собирает сцену, состояние, команду, UI и крутит requestAnimationFrame-цикл (init.md §12).
 * Этапы 1–3: диорама, воксельная ракета «UR» с показом по прогрессу и 16 персонажей команды.
 */
import './styles.css';
import { createAudio } from './audio';
import { createSnow } from './effects';
import { createDiorama } from './props';
import { createRocket } from './rocket';
import { createScene } from './scene';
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

const snow = createSnow();
view.scene.add(snow.points);

// TODO(этап 4): предпросмотр прогресса и фазы в dev-режиме — ?progress=67&mode=CELEBRATE (в прод-сборку не попадает).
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

/** Состояние для рендера: в dev-режиме поверх него можно наложить предпросмотр. */
function frameState(): Readonly<GameState> {
  const base = store.state;
  if (previewProgress === null && previewMode === null) return base;
  return {
    ...base,
    mode: previewMode ?? base.mode,
    progress: previewProgress ?? base.progress,
  };
}

let last = performance.now();
let elapsed = 0;

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  elapsed += dt;

  store.update(dt);
  const state = frameState();
  rocket.update(state);
  team.update(dt, state);
  snow.update(dt, elapsed);
  view.render();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
