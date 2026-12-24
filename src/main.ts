/**
 * Точка входа: собирает сцену, состояние, табло, пульт, команду, UI и крутит requestAnimationFrame-цикл (init.md §12).
 * Этапы 1–11: диорама, воксельная ракета «UR», 17 персонажей команды, цикл и LED-табло,
 * пульт на бортике, поломка/починка, сюжетные сцены (праздник у ёлки и покраска забора),
 * финал (отсчёт, осечка, взлёт, салют, конфетти и «С НОВЫМ 2027 ГОДОМ!»),
 * фоновые события, клики по сцене с пасхалками, звук (WebAudio: SFX + чиптюн-мелодия),
 * пресеты качества и замер производительности, пасхалки (кот-тимлид, мандарин, «Деплой в прод»,
 * Konami-код, следы на снегу) и распространение (?to=Имя и кнопка «📸 Открытка»).
 */
import './styles.css';
import { createAudio } from './audio';
import { createAvalanche } from './avalanche';
import { createBoard } from './board';
import { createBreakdown } from './breakdown';
import { createCat, type CatView } from './cat';
import { CAT, GUEST, HAVOC, KONAMI, SNOWBALL, SNOW_ROLL } from './data';
import { createDeploy, type DeployHandle } from './deploy';
import { createSnow } from './effects';
import { createEventScheduler, EVENT_KINDS, type EventKind } from './events';
import { createFinale } from './finale';
import { createFootprints } from './footprints';
import { createGuest } from './guest';
import { showIntro } from './intro';
import { createInteractions, type InteractionsView } from './interactions';
import { createKonamiCode } from './konami';
import { createMandarin } from './mandarin';
import { createOverheat } from './overheat';
import { createParty } from './party';
import { createPostcard, type Postcard } from './postcard';
import { createDiorama } from './props';
import { createPult } from './pult';
import { createPerfMeter, presetFor, QUALITY_PRESET } from './quality';
import { readRecipient } from './recipient';
import { createRocket } from './rocket';
import { createSayings } from './sayings';
import { createScene } from './scene';
import { createStoryScenes } from './scenes';
import { createShare, type Share } from './share';
import { createSnowballs } from './snowball';
import { createSnowRoll } from './snowroll';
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
// draw calls считаем суммарно по всем проходам (композер сбрасывает счётчики каждый render).
view.renderer.info.autoReset = false;

// Открытка и копирование ссылки создаются после взаимодействий (им нужен тост), а кнопки — сразу.
let postcard: Postcard | null = null;
let share: Share | null = null;
createUi(overlay, audio, {
  onPostcard: () => postcard?.save(),
  onShare: () => {
    void share?.copy();
  },
});
// Заставка при каждом запуске: размытая сцена, вступление в духе «Звёздных войн»,
// персональное приветствие при ?to=Имя.
showIntro();

const diorama = createDiorama();
view.scene.add(diorama.group);

const rocket = createRocket();
view.scene.add(rocket.group);

const team = createTeam();
view.scene.add(team.group);

const board = createBoard();
view.scene.add(board.group);

// Следы на снегу: пул плоских отпечатков за идущими героями и котом.
const footprints = createFootprints();
view.scene.add(footprints.mesh);

// Пасхалка «УЛУЧШИТЬ» 3 раза подряд → «Деплой в прод» (создаётся после interactions).
let deploy: DeployHandle | null = null;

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
      // Три нажатия подряд превращаются в «Деплой в прод» — он ломает ракету сам.
      const deployed = deploy?.noteImprove() ?? false;
      if (!deployed) store.breakRocket();
    },
    home: () => view.resetHome(),
  },
);
view.scene.add(pult.group);

// Поломка и починка: искры, дым, запчасти, чужаки, диагностика и сварка.
// Когда сверху начинают сыпаться чужаки, вся команда ругается в облачках.
const breakdown = createBreakdown({
  audio,
  onStrangers: () => sayings.sayAll(HAVOC.strangers.curses, HAVOC.strangers.curseSeconds),
});
view.scene.add(breakdown.group);

// Сюжетные сцены: праздник у ёлки (вспышка, хлопушки, тост) и волна покраски забора.
const scenes = createStoryScenes({ fence: diorama.fence, tree: diorama.tree, members: team.members, audio });
view.scene.add(scenes.group);

// Финал: отсчёт, осечка, взлёт, салют, конфетти и надпись «С НОВЫМ 2027 ГОДОМ!».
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

// Пасхалка «Все бухать!»: настойчивые клики по Эльдару или по пивному бочонку
// поднимают команду — все бегут к бочонку, пьют и празднуют, потом возвращаются к работе.
const party = createParty({
  members: team.members,
  team,
  getState: () => store.state,
  sayLine: (memberIndex, text) => sayings.sayLine(memberIndex, text),
  onToast: (text) => interactions?.toast(text),
  audio,
});

// Гостевые достижения (этап 12): снежки, попадания и украденные мандарины — на LED-табло.
const guest = createGuest();

// Кот-тимлид (пасхалка): гуляет по снегу, спит у ракеты и ворует мандарин.
// Фразы кота показывает interactions (ему же принадлежит всплывающий текстовый слой).
let sayAbove: ((text: string, x: number, z: number, height?: number) => void) | null = null;
let cat: CatView;
cat = createCat({
  audio,
  footprints,
  onEvent: (text) => sayAbove?.(text, cat.position.x, cat.position.z, CAT.bubbleAbove),
  onSteal: () => guest.addMandarin(),
});
view.scene.add(cat.group);

// Перетаскиваемый мандарин у ёлки: тянем мышкой, отпускаем — катится по снегу.
const mandarin = createMandarin();
view.scene.add(mandarin.group);

// Снежок зрителя: клик по пустому снегу — бросок, плюх, испуг героев, кота и мандарина.
const snowball = createSnowballs({
  camera: view.camera,
  domElement: view.renderer.domElement,
  members: team.members,
  audio,
  react: (memberIndex) =>
    team.react(memberIndex, Math.random() > 0.6 ? 'panic' : 'awe', SNOWBALL.reactSeconds),
  say: (memberIndex, text) => sayings.sayLine(memberIndex, text),
  cat: { position: cat.position, scare: (x, z) => cat.scare(x, z) },
  mandarin,
  onEvent: (text) => sayAbove?.(text, cat.position.x, cat.position.z, CAT.bubbleAbove),
  onThrow: () => guest.addSnowball(),
  onHit: () => {
    // Каждые GUEST.snowModeEvery попаданий — «Снежный режим».
    if (guest.addHit()) {
      audio.chime();
      diorama.tree.pulseFlash(1.6, 1);
      interactions?.toast(GUEST.toastSnowMode);
    }
  },
  onRetaliate: (text) => interactions?.toast(text),
});
view.scene.add(snowball.group);

// Снежный ком: катается мышкой, растёт и улетает в ракету по клику.
const snowroll = createSnowRoll({
  audio,
  onToast: (text) => interactions?.toast(text),
  onHit: (x, y, z) => {
    snowball.splatAt(x, y, z, 36);
    team.setOverride('awe', 1.1);
    interactions?.toast(SNOW_ROLL.toastHit);
  },
});
view.scene.add(snowroll.group);

// Снеговик-авария: три клика по снеговику — огромный ком катится в ракету,
// прогресс откатывается к минимуму, все ругаются и начинают чинить «с нуля».
const avalanche = createAvalanche({
  audio,
  members: team.members,
  cat: { position: cat.position, scare: (x, z) => cat.scare(x, z) },
  mandarin,
  react: (memberIndex) =>
    team.react(memberIndex, Math.random() > 0.5 ? 'panic' : 'awe', SNOWBALL.reactSeconds),
  panicAll: () => team.setOverride('panic', 2),
  say: (memberIndex, text) => sayings.sayLine(memberIndex, text),
  onToast: (text) => interactions?.toast(text),
  onCrash: () => store.crashRocket(),
  splat: (x, y, z, count) => snowball.splatAt(x, y, z, count),
  snowman: diorama.snowman,
});
view.scene.add(avalanche.group);

// Клики по сцене и пасхалки: карточка персонажа, тикеты BACKLOG, ёлка, луна, кулер, кот и мандарин.
let interactions: InteractionsView | null = null;
interactions = createInteractions({
  camera: view.camera,
  domElement: view.renderer.domElement,
  pultGroup: pult.group,
  members: team.members,
  tree: diorama.tree,
  getState: () => store.state,
  audio,
  onMemberClick: (memberIndex) => {
    // Клик по герою: короткий подскок и реплика (или старт пира «Все бухать!»).
    team.jump(memberIndex);
    const started = party.pokeMember(memberIndex);
    if (!started) sayings.say(memberIndex);
  },
  marketplace: diorama.marketplace,
  pp20: diorama.pp20,
  tariff: diorama.tariff,
  cat,
  mandarin,
  snowball,
  snowroll,
  avalanche,
  onKegClick: () => party.pokeKeg(),
  isParty: () => team.isParty(),
  controls: view.controls,
});
view.scene.add(interactions.group);
sayAbove = interactions.toastAbove;

// Перегрев на «УСКОРИТЬСЯ ×4»: слишком долгое ускорение роняет команду — она дёргается,
// причитает про отпуск и выходные, а потом встаёт и работает дальше.
const overheat = createOverheat({
  team,
  sayAll: (lines, seconds, count) => sayings.sayAll(lines, seconds, count),
  onToast: (text) => interactions?.toast(text),
  audio,
});

// «Деплой в прод»: ракета, marketplace, PP20 и tariff ломаются одновременно, тестеры ликуют.
deploy = createDeploy({
  audio,
  marketplace: diorama.marketplace,
  pp20: diorama.pp20,
  tariff: diorama.tariff,
  breakRocket: () => store.breakRocket(),
  cheerTesters: (seconds) => team.setOverride('cheer', seconds, ['tester']),
  toast: (text) => interactions?.toast(text),
});

// Konami-код: ↑↑↓↓←→←→BA — вся команда танцует.
createKonamiCode(() => {
  audio.fanfare();
  team.setOverride('dance', KONAMI.danceSeconds);
  interactions?.toast(KONAMI.toast);
});

// «📸 Открытка»: PNG-скриншот сцены с подписью «ФО10 · 2027».
postcard = createPostcard({
  capture: () => view.capture(),
  recipient: () => readRecipient(),
  onSaved: (text) => interactions?.toast(text),
});

// «🔗 Ссылка»: копирует адрес открытки (с ?to=Имя) в буфер обмена.
share = createShare({
  onToast: (text) => interactions?.toast(text),
});

// Снегопад: объём зависит от пресета качества (этап 11).
const snow = createSnow();
snow.setCount(QUALITY_PRESET.snowCount);
view.scene.add(snow.points);

// Замер производительности: ?perf=1 показывает FPS и draw calls (работает и в прод-сборке —
// удобно проверить телефон), на слабом устройстве пресет автоматически понижается до low.
const showPerf = new URLSearchParams(window.location.search).get('perf') === '1';
const perf = createPerfMeter({
  level: QUALITY_PRESET.level,
  overlay: showPerf,
  sample: () => ({
    calls: view.renderer.info.render.calls,
    triangles: view.renderer.info.render.triangles,
  }),
  onDowngrade: (level) => {
    view.setQuality(level);
    snow.setCount(presetFor(level).snowCount);
  },
});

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
  party.update(dt, state);
  overheat.update(dt, state);
  scenes.update(dt, state, elapsed);
  diorama.tree.update(dt, elapsed);
  diorama.office.setSound(audio.enabled, elapsed);
  diorama.marketplace.update(dt);
  diorama.pp20.update(dt);
  diorama.tariff.update(dt);
  finale.update(dt, state, elapsed);
  board.update(state, elapsed, guest.counters);
  pult.update(dt, state);
  events.update(dt, state, elapsed);
  cat.update(dt, state);
  mandarin.update(dt, state);
  snowball.update(dt);
  snowroll.update(dt);
  avalanche.update(dt);
  guest.update(dt);
  footprints.update(dt, team.members, state);
  interactions?.update(dt, state);
  breakdown.update(dt, state);
  snow.update(dt, elapsed, finale.snowBoost(state) * events.snowIntensity() * guest.snowBoost());
  const pullBack = state.mode === 'READY' || state.mode === 'LAUNCH' ? 1 : 0;
  view.renderer.info.reset();
  view.render(dt, Math.max(finale.shakeAmount(state), avalanche.shake()), pullBack);
  perf.update(dt);

  requestAnimationFrame(frame);
}

// Dev-отладка: ссылки на системы для проверки пасхалок и производительности (в прод не попадает).
if (import.meta.env.DEV) {
  (window as Window & typeof globalThis & { __fo10?: Record<string, unknown> }).__fo10 = {
    store,
    view,
    team,
    cat,
    mandarin,
    snowball,
    snowroll,
    avalanche,
    guest,
    footprints,
    interactions,
    deploy,
    overheat,
    party,
    share,
  };
}

requestAnimationFrame(frame);
