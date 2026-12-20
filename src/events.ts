/**
 * Фоновые события (init.md §7): не чаще 1 раза в 8–12 с, только в MAKING и REPAIR.
 * Никогда не меняют прогресс и не ломают цикл. Этап 9.
 */
import type { GameState } from './state';

export interface EventScheduler {
  update(dt: number, state: Readonly<GameState>): void;
  /** Вызывается при RESET: отменяет запланированные события. */
  clear(): void;
}

export function createEventScheduler(): EventScheduler {
  // TODO(этап 9): Backlog overflow, созвон с боссами, marketplace искрит, сопло, метель,
  // «идея прилетела», смена дня.
  return {
    update(_dt: number, _state: Readonly<GameState>): void {},
    clear(): void {},
  };
}
