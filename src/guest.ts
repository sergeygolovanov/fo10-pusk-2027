/**
 * Гостевые достижения (этап 12): считаем брошенные снежки, попадания и украденные
 * мандарины, показываем их на LED-табло. Каждые GUEST.snowModeEvery попаданий
 * включают «Снежный режим» — на время усиливается снегопад.
 */
import { GUEST } from './data';

export interface GuestCounters {
  readonly snowballs: number;
  readonly hits: number;
  readonly mandarins: number;
}

export interface Guest {
  readonly counters: GuestCounters;
  addSnowball(): void;
  /** +1 попадание; true — только что включился «Снежный режим». */
  addHit(): boolean;
  addMandarin(): void;
  update(dt: number): void;
  /** Множитель снегопада: 1 в обычное время, больше — в «Снежном режиме». */
  snowBoost(): number;
}

export function createGuest(): Guest {
  let counters: GuestCounters = { snowballs: 0, hits: 0, mandarins: 0 };
  let snowModeLeft = 0;

  return {
    get counters(): GuestCounters {
      return counters;
    },
    addSnowball(): void {
      counters = { ...counters, snowballs: counters.snowballs + 1 };
    },
    addHit(): boolean {
      const hits = counters.hits + 1;
      counters = { ...counters, hits };
      if (hits % GUEST.snowModeEvery === 0) {
        snowModeLeft = GUEST.snowModeSeconds;
        return true;
      }
      return false;
    },
    addMandarin(): void {
      counters = { ...counters, mandarins: counters.mandarins + 1 };
    },
    update(dt: number): void {
      if (snowModeLeft > 0) snowModeLeft = Math.max(0, snowModeLeft - dt);
    },
    snowBoost(): number {
      return snowModeLeft > 0 ? GUEST.snowModeSnowBoost : 1;
    },
  };
}
