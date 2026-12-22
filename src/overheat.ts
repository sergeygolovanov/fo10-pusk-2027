/**
 * Перегрев на «УСКОРИТЬСЯ ×4» (init.md §19): если держать ×4 OVERHEAT.holdSeconds подряд,
 * команда падает, дёргается и причитает («мне нужно в отпуск»…), а через
 * OVERHEAT.collapseSeconds встаёт и работает дальше. Состояние цикла не трогаем — только позы и облачка.
 * Счёт идёт по реальному времени и не сбрасывается на сюжетных сценах (×4 остаётся включённым),
 * кроме финала READY/LAUNCH — там команда не падает.
 */
import type { AudioEngine } from './audio';
import { OVERHEAT } from './data';
import type { GameState } from './state';
import type { Team } from './team';

export interface OverheatView {
  update(dt: number, state: Readonly<GameState>): void;
  /** Dev-отладка: уронить команду немедленно, не дожидаясь ×4. */
  trigger(): void;
}

export interface OverheatDeps {
  readonly team: Pick<Team, 'setOverride'>;
  /** Показать облачка с причитаниями (sayings.sayAll): count героев из списка lines. */
  readonly sayAll: (lines: readonly string[], seconds: number, count?: number) => void;
  readonly onToast?: (text: string) => void;
  readonly audio?: AudioEngine;
}

export function createOverheat(deps: OverheatDeps): OverheatView {
  /** Сколько секунд подряд держится ×4. */
  let held = 0;
  /** Пауза после перегрева, чтобы команда не падала сразу же снова. */
  let cooldown = 0;

  const trigger = (): void => {
    held = 0;
    cooldown = OVERHEAT.cooldownSeconds;
    deps.team.setOverride('faint', OVERHEAT.collapseSeconds);
    // Не заваливаем экран облачками: причитают 4–5 случайных героев.
    const min = Math.min(OVERHEAT.linesMin, OVERHEAT.linesMax);
    const max = Math.max(OVERHEAT.linesMin, OVERHEAT.linesMax);
    const count = min + Math.floor(Math.random() * (max - min + 1));
    deps.sayAll(OVERHEAT.lines, OVERHEAT.lineSeconds, count);
    deps.audio?.boing();
    const toasts = OVERHEAT.toasts;
    deps.onToast?.(toasts[Math.floor(Math.random() * toasts.length)] ?? '');
  };

  return {
    update(dt: number, state: Readonly<GameState>): void {
      cooldown = Math.max(0, cooldown - dt);
      const finale = state.mode === 'READY' || state.mode === 'LAUNCH';
      if (finale || state.speedMultiplier !== OVERHEAT.speed) {
        held = 0;
        return;
      }
      if (cooldown > 0) return;
      held += dt;
      if (held >= OVERHEAT.holdSeconds) trigger();
    },
    trigger,
  };
}
