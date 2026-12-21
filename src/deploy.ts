/**
 * Пасхалка «Деплой в прод» (init.md §10): если нажать «УЛУЧШИТЬ» три раза подряд
 * (в пределах DEPLOY.windowSeconds), ломается всё сразу — ракета, marketplace,
 * PP20 и tariff, — а тестеры ликуют.
 */
import type { AudioEngine } from './audio';
import { DEPLOY } from './data';
import type { CollapseHandle } from './diorama/collapse';

export interface DeployDeps {
  readonly audio?: AudioEngine;
  readonly marketplace: CollapseHandle;
  readonly pp20: CollapseHandle;
  readonly tariff: CollapseHandle;
  /** Сломать ракету (GameStore.breakRocket). */
  readonly breakRocket: () => void;
  /** Заставить тестеров ликовать (team.setOverride('cheer', …)). */
  readonly cheerTesters: (seconds: number) => void;
  /** Всплывающая фраза по центру экрана. */
  readonly toast: (text: string) => void;
}

export interface DeployHandle {
  /** Нажали «УЛУЧШИТЬ»: считает нажатия; true — сработал «Деплой в прод». */
  noteImprove(): boolean;
  dispose(): void;
}

export function createDeploy(deps: DeployDeps): DeployHandle {
  /** Моменты последних нажатий «УЛУЧШИТЬ» (performance.now). */
  const presses: number[] = [];

  const collapse = (handle: CollapseHandle): void => {
    if (handle.phase() === 'intact') handle.press();
  };

  return {
    noteImprove(): boolean {
      const now = performance.now();
      const windowMs = DEPLOY.windowSeconds * 1000;
      while (presses.length > 0 && now - (presses[0] ?? 0) > windowMs) presses.shift();
      presses.push(now);
      if (presses.length < DEPLOY.presses) return false;
      presses.length = 0;

      deps.audio?.deploy();
      deps.breakRocket();
      collapse(deps.marketplace);
      collapse(deps.pp20);
      collapse(deps.tariff);
      deps.cheerTesters(DEPLOY.cheerSeconds);
      const lines = DEPLOY.toast;
      deps.toast(lines[Math.floor(Math.random() * lines.length)] ?? 'Деплой в прод! 🚀');
      return true;
    },
    dispose(): void {
      presses.length = 0;
    },
  };
}
