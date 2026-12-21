/**
 * Минимальный HTML-оверлей (init.md §8.4): заголовок, кнопка звука, легенда клавиш.
 * Управление — на 3D-пульте и горячих клавишах; карточка персонажа и подсказки — в interactions.ts.
 */
import type { AudioEngine } from './audio';
import { TEXTS } from './data';

export function createUi(root: HTMLElement, audio: AudioEngine): void {
  root.innerHTML = `
    <header class="hud hud--title">
      <h1>${TEXTS.title}</h1>
      <p>${TEXTS.hint}</p>
    </header>
    <div class="hud hud--actions">
      <button type="button" class="sound-toggle" aria-pressed="false">🔇 Звук</button>
    </div>
    <footer class="hud hud--keys" aria-label="Горячие клавиши">
      <span><kbd>1</kbd> Сброс</span>
      <span><kbd>2</kbd> Ускориться</span>
      <span><kbd>3</kbd> Улучшить</span>
      <span><kbd>0</kbd> Камера</span>
    </footer>
  `;

  const button = root.querySelector<HTMLButtonElement>('.sound-toggle');
  const sync = (on: boolean): void => {
    if (!button) return;
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? '🔊 Звук' : '🔇 Звук';
  };
  // Кнопку можно переключить и в HUD, и на крыше офиса — подписка держит их синхронными.
  audio.subscribe(sync);
  sync(audio.enabled);
  button?.addEventListener('click', () => {
    audio.toggle();
  });
}
