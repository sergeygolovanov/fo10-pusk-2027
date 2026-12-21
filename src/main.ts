/**
 * Точка входа: собирает сцену, состояние, табло, пульт, команду, UI и крутит requestAnimationFrame-цикл (init.md §12).
 * Этапы 1–10: диорама, воксельная ракета «UR», 16 персонажей команды, цикл и LED-табло,
 * пульт на бортике, поломка/починка, сюжетные сцены (праздник у ёлки и покраска забора),
 * финал (отсчёт, осечка, взлёт, салют, конфетти и «HAPPY NEW YEAR 2027»),
 * фоновые события, клики по сцене с пасхалками и звук (WebAudio: SFX + чиптюн-мелодия).
 */
import './styles.css';
import { createAudio } from './audio';
import { createBoard } from './board';
import { createBreakdown } from './breakdown';
import { createSnow } from './effects';
import { createEventScheduler, EVENT_KINDS, type EventKind } from './events';
import { createFinale } from './finale';
import { showIntro } from './intro';
import { createInteractions } from './interactions';
import { createDiorama } from './props';
import { createPult } from './pult';
import { createRocket } from './rocket';
import { createSayings } from './sayings';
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
// Заставка при каждом запуске: размытая сцена и вступление в духе «Звёздных войн».
showIntro();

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
    reset: () => {
      audio.buttonClick();
      store.reset();
    },
    speed: () => {
      audio.buttonClick();
      store.cycleSpeed();
      if (store.state.mode !== 'RESET' && store.state.speedMultiplier > 1) audio.speedSiren();
    },
    break: () => {
      audio.buttonClick();
      store.breakRocket();
    },
    home: () => view.resetHome(),
  },
);
view.scene.add(pult.group);

// Поломка и починка: искры, дым, запчасти, чужаки, диагностика и сварка.
const breakdown = createBreakdown(audio);
view.scene.add(breakdown.group);

// Сюжетные сцены: праздник у ёлки (вспышка, хлопушки, тост) и волна покраски забора.
const scenes = createStoryScenes({ fence: diorama.fence, tree: diorama.tree, members: team.members, audio });
view.scene.add(scenes.group);

// Финал: отсчёт, осечка, взлёт, салют, конфетти и надпись «HAPPY NEW YEAR 2027».
const finale = createFinale(audio);
view.scene.add(finale.group);

// Фоновые события (этап 9): только в MAKING/REPAIR, прогресс не меняют.
// Dev-предпросмотр события: ?event=backlog|bosses|marketplace|nozzle|blizzard|idea.
const devParams = import.meta.env.DEV ? new URLSearchParams(window.location.search) : null;
const forcedEvent = ((): EventKind | null => {
  const raw = devParams?.get('event');
  return raw && (EVENT_KINDS as readonly string[]).includes(raw) ? (raw as EventKind) : null;
})();
const events = createEventScheduler({
  office: diorama.office,
  callbacks: {
    onBacklogOverflow: () => store.backlogOverflow(),
    onIdeaArrived: () => store.ideaArrived(),
  },
  forceKind: forcedEvent,
  audio,
  pp20: diorama.pp20,
});
view.scene.add(events.group);

// Болтовня персонажей за работой: короткие реплики по ролям в MAKING/REPAIR.
const sayings = createSayings({ members: team.members });
view.scene.add(sayings.group);

// Клики по сцене и пасхалки (этап 9): карточка персонажа, тикеты BACKLOG, ёлка, луна, кулер и др.
const interactions = createInteractions({
  camera: view.camera,
  domElement: view.renderer.domElement,
  pultGroup: pult.group,
  members: team.members,
  tree: diorama.tree,
  getState: () => store.state,
  audio,
  onMemberClick: (memberIndex) => sayings.say(memberIndex),
  marketplace: diorama.marketplace,
  pp20: diorama.pp20,
  tariff: diorama.tariff,
});
view.scene.add(interactions.group);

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
  audio.update(dt, state);
  rocket.update(state);
  team.update(dt, state);
  sayings.update(dt, state);
  scenes.update(dt, state, elapsed);
  diorama.tree.update(dt, elapsed);
  diorama.office.setSound(audio.enabled, elapsed);
  diorama.marketplace.update(dt);
  diorama.pp20.update(dt);
  diorama.tariff.update(dt);
  finale.update(dt, state, elapsed);
  board.update(state, elapsed);
  pult.update(dt, state);
  events.update(dt, state, elapsed);
  interactions.update(dt, state);
  breakdown.update(dt, state);
  snow.update(dt, elapsed, finale.snowBoost(state) * events.snowIntensity());
  const pullBack = state.mode === 'READY' || state.mode === 'LAUNCH' ? 1 : 0;
  view.render(dt, finale.shakeAmount(state), pullBack);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
