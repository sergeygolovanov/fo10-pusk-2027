/**
 * Состояние цикла: единственный источник правды (init.md §9.1).
 * Рендер и UI только читают состояние и подписываются на изменения.
 *
 * Цикл: RESET → MAKING → (55%) CELEBRATE → MAKING → (75%) FENCE → MAKING →
 * (100%) BREAK → REPAIR → READY → LAUNCH → RESET → …
 * Сцены CELEBRATE и FENCE идут в реальном времени, прогресс в них замирает.
 */
import { IDEAS, TIMINGS } from './data';

export type CycleMode =
  | 'MAKING'
  | 'CELEBRATE'
  | 'FENCE'
  | 'BREAK'
  | 'REPAIR'
  | 'READY'
  | 'LAUNCH'
  | 'RESET';

export interface GameState {
  readonly mode: CycleMode;
  /** 0..100; всегда совпадает с долей видимых вокселей ракеты. */
  readonly progress: number;
  /** Множитель производства 1 | 2 | 4. Сюжетные сцены не ускоряет. */
  readonly speedMultiplier: number;
  /** Сцена «Праздник» уже сыграна в текущем цикле. */
  readonly celebrateDone: boolean;
  /** Сцена «Покраска забора» уже сыграна в текущем цикле. */
  readonly fenceDone: boolean;
  /** Забор покрашен (остаётся ярким до RESET). */
  readonly fencePainted: boolean;
  readonly counters: {
    readonly ideas: number;
    readonly failedTests: number;
  };
  /** Секунды в текущей фазе. */
  readonly modeTime: number;
}

/** Старт страницы = состояние после RESET (init.md §9.1). */
export function createInitialState(): GameState {
  return {
    mode: 'MAKING',
    progress: 0,
    speedMultiplier: 1,
    celebrateDone: false,
    fenceDone: false,
    fencePainted: false,
    counters: { ideas: 0, failedTests: 0 },
    modeTime: 0,
  };
}

export type GameListener = (state: Readonly<GameState>) => void;

/** Темп изготовления: 0 → 100% за makingSeconds (~2,2%/с). */
const MAKING_RATE = 100 / TIMINGS.makingSeconds;
/** Темп починки: с 50% до 100% за repairSeconds (~2,5%/с). */
const REPAIR_RATE = TIMINGS.breakPenalty / TIMINGS.repairSeconds;
/** Полная длительность запуска: отсчёт, взлёт, салют и пауза перед сбросом. */
const LAUNCH_TOTAL = TIMINGS.launchSeconds + TIMINGS.afterLaunchSeconds;

/**
 * Машина состояний цикла с подписчиками.
 * Публичные команды пульта: cycleSpeed() (УСКОРИТЬСЯ), breakRocket() (УЛУЧШИТЬ), reset() (СБРОС).
 * Счётчики идей меняют только фоновые события: backlogOverflow() и ideaArrived().
 */
export class GameStore {
  #state: GameState = createInitialState();
  readonly #listeners = new Set<GameListener>();
  /** Режим производства, в который вернётся сцена CELEBRATE/FENCE. */
  #resumeMode: 'MAKING' | 'REPAIR' = 'MAKING';
  /** Накопленный прогресс для следующей идеи аналитиков. */
  #ideaProgress = 0;
  /** Прогресс на старте RESET — от него ракета рассыпается к нулю. */
  #resetFrom = 0;

  get state(): Readonly<GameState> {
    return this.#state;
  }

  subscribe(listener: GameListener): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Продвинуть цикл на dt секунд. */
  update(dt: number): void {
    if (!(dt > 0)) return;
    const s = this.#state;
    const modeTime = s.modeTime + dt;
    switch (s.mode) {
      case 'MAKING':
      case 'REPAIR':
        this.#tickProduction(dt);
        return;
      case 'CELEBRATE':
        if (modeTime >= TIMINGS.celebrateSeconds) {
          this.#set({ ...s, mode: this.#resumeMode, modeTime: 0 });
        } else {
          this.#set({ ...s, modeTime });
        }
        return;
      case 'FENCE':
        if (modeTime >= TIMINGS.fenceSeconds) {
          // Забор покрашен — возвращаемся к прерванному производству.
          this.#set({ ...s, mode: this.#resumeMode, modeTime: 0, fencePainted: true });
        } else {
          this.#set({ ...s, modeTime });
        }
        return;
      case 'BREAK': {
        // Поломка — часть производства: на ×2/×4 идёт быстрее.
        const breakTime = s.modeTime + dt * s.speedMultiplier;
        if (breakTime >= TIMINGS.breakSeconds) {
          this.#set({ ...s, mode: 'REPAIR', modeTime: 0 });
        } else {
          this.#set({ ...s, modeTime: breakTime });
        }
        return;
      }
      case 'READY':
        if (modeTime >= TIMINGS.readySeconds) {
          this.#set({ ...s, mode: 'LAUNCH', modeTime: 0 });
        } else {
          this.#set({ ...s, modeTime });
        }
        return;
      case 'LAUNCH':
        if (modeTime >= LAUNCH_TOTAL) {
          this.reset();
        } else {
          this.#set({ ...s, modeTime });
        }
        return;
      case 'RESET': {
        const t = Math.min(1, modeTime / TIMINGS.resetSeconds);
        if (modeTime >= TIMINGS.resetSeconds) {
          this.#ideaProgress = 0;
          this.#set({ ...s, mode: 'MAKING', modeTime: 0, progress: 0 });
        } else {
          this.#set({ ...s, modeTime, progress: Math.max(0, this.#resetFrom * (1 - t)) });
        }
        return;
      }
    }
  }

  /** УСКОРИТЬ: множитель производства ×1 → ×2 → ×4 → ×1. В СБРОСЕ не действует. */
  cycleSpeed(): void {
    const s = this.#state;
    if (s.mode === 'RESET') return;
    const list: readonly number[] = TIMINGS.speedMultipliers;
    const index = list.indexOf(s.speedMultiplier);
    const next = list[(index + 1) % list.length] ?? 1;
    this.#set({ ...s, speedMultiplier: next });
  }

  /**
   * УЛУЧШИТЬ (кнопка-шутка, бывшая СЛОМАТЬ): прогресс −50 пунктов (не ниже 5%), запускает BREAK → REPAIR.
   * В CELEBRATE/FENCE прерывает сцену (забор остаётся серым), в READY/LAUNCH отменяет запуск.
   * В СБРОСЕ и уже идущей ПОЛОМКЕ не действует.
   */
  breakRocket(): void {
    const s = this.#state;
    if (s.mode === 'RESET' || s.mode === 'BREAK') return;
    this.#enterBreak(s);
  }

  /**
   * Снежная авария (снеговик-ком): ракета разбита вдребезги — прогресс падает
   * до минимума, начинается BREAK → REPAIR «с начала».
   */
  crashRocket(): void {
    const s = this.#state;
    if (s.mode === 'RESET' || s.mode === 'BREAK') return;
    this.#set({
      ...s,
      mode: 'BREAK',
      modeTime: 0,
      progress: TIMINGS.minProgress,
      counters: { ...s.counters, failedTests: s.counters.failedTests + 1 },
    });
  }

  /**
   * Фоновое событие «Backlog overflow»: ящик переполнился, счётчик идей сбрасывается в 0
   * (init.md §8.2). Прогресс не меняется; в сюжетных фазах игнорируется.
   */
  backlogOverflow(): void {
    const s = this.#state;
    if (s.mode !== 'MAKING' && s.mode !== 'REPAIR') return;
    this.#set({ ...s, counters: { ...s.counters, ideas: 0 } });
  }

  /**
   * Фоновое событие «Идея прилетела»: +1 идея (при переполнении — снова 0), прогресс не меняется.
   * В сюжетных фазах игнорируется.
   */
  ideaArrived(): void {
    const s = this.#state;
    if (s.mode !== 'MAKING' && s.mode !== 'REPAIR') return;
    const ideas = s.counters.ideas + 1;
    this.#set({
      ...s,
      counters: { ...s.counters, ideas: ideas >= IDEAS.backlogCapacity ? 0 : ideas },
    });
  }

  /** СБРОС: всё на стартовые условия; прогресс плавно рассыпается к нулю за resetSeconds. */
  reset(): void {
    const s = this.#state;
    this.#resetFrom = s.progress;
    this.#ideaProgress = 0;
    this.#set({
      ...s,
      mode: 'RESET',
      modeTime: 0,
      speedMultiplier: 1,
      celebrateDone: false,
      fenceDone: false,
      fencePainted: false,
      counters: { ideas: 0, failedTests: 0 },
    });
  }

  /** Производство: рост прогресса, счётчик идей, сцены на 55% и 75%, финал на 100%. */
  #tickProduction(dt: number): void {
    const s = this.#state;
    const mode = s.mode === 'REPAIR' ? 'REPAIR' : 'MAKING';
    // Производственное время фазы ускоряется множителем (включая диагностику починки).
    const modeTime = s.modeTime + dt * s.speedMultiplier;
    // Диагностика в начале починки: прогресс стоит.
    if (mode === 'REPAIR' && modeTime < TIMINGS.diagnosticsSeconds) {
      this.#set({ ...s, modeTime });
      return;
    }
    const rate = mode === 'MAKING' ? MAKING_RATE : REPAIR_RATE;
    const nextProgress = Math.min(100, s.progress + rate * s.speedMultiplier * dt);

    // Идеи аналитиков: +1 за каждые stepPercent прогресса; полный BACKLOG обнуляет счётчик.
    let ideas = s.counters.ideas;
    this.#ideaProgress += nextProgress - s.progress;
    while (this.#ideaProgress >= IDEAS.stepPercent) {
      this.#ideaProgress -= IDEAS.stepPercent;
      ideas += 1;
      if (ideas >= IDEAS.backlogCapacity) ideas = 0;
    }

    const next: GameState = {
      ...s,
      mode,
      modeTime,
      progress: nextProgress,
      counters: { ...s.counters, ideas },
    };

    // Сюжетные сцены срабатывают один раз за цикл при пересечении порога.
    if (!next.celebrateDone && nextProgress >= TIMINGS.celebrateAt) {
      this.#resumeMode = mode;
      this.#set({ ...next, mode: 'CELEBRATE', modeTime: 0, celebrateDone: true });
      return;
    }
    if (!next.fenceDone && nextProgress >= TIMINGS.fenceAt) {
      this.#resumeMode = mode;
      this.#set({ ...next, mode: 'FENCE', modeTime: 0, fenceDone: true });
      return;
    }
    if (nextProgress >= 100) {
      if (mode === 'MAKING') {
        // Скриптовый кризис на 100%: поломка и починка.
        this.#enterBreak(next);
      } else {
        this.#set({ ...next, mode: 'READY', modeTime: 0 });
      }
      return;
    }
    this.#set(next);
  }

  /** Вход в BREAK из любого режима: −50 пунктов прогресса (не ниже 5%) и +1 упавший тест. */
  #enterBreak(base: GameState): void {
    const progress = Math.max(TIMINGS.minProgress, base.progress - TIMINGS.breakPenalty);
    this.#set({
      ...base,
      mode: 'BREAK',
      modeTime: 0,
      progress,
      counters: { ...base.counters, failedTests: base.counters.failedTests + 1 },
    });
  }

  #set(next: GameState): void {
    this.#state = next;
    for (const listener of this.#listeners) {
      listener(this.#state);
    }
  }
}
