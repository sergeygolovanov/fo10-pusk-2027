/**
 * Состояние цикла: единственный источник правды (init.md §9.1).
 * Рендер и UI только читают состояние и подписываются на изменения.
 */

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

/**
 * Хранилище состояния с подписчиками.
 * Заготовка: переходы, таймеры и сцены добавляются на этапе 4.
 */
export class GameStore {
  #state: GameState = createInitialState();
  readonly #listeners = new Set<GameListener>();

  get state(): Readonly<GameState> {
    return this.#state;
  }

  subscribe(listener: GameListener): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Продвинуть цикл на dt секунд (этап 4). */
  update(_dt: number): void {
    // TODO(этап 4): MAKING → CELEBRATE (55%) → FENCE (75%) → BREAK → REPAIR → READY → LAUNCH → RESET.
  }

  /** СБРОС: всё на стартовые условия, флаги сцен и счётчики обнуляются. */
  reset(): void {
    this.#set(createInitialState());
  }

  #set(next: GameState): void {
    this.#state = next;
    for (const listener of this.#listeners) {
      listener(this.#state);
    }
  }
}
