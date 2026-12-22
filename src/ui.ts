/**
 * Минимальный HTML-оверлей (init.md §8.4): заголовок, кнопки звука и открытки,
 * легенда клавиш. Управление — на 3D-пульте и горячих клавишах; карточка
 * персонажа и подсказки — в interactions.ts.
 */
import type { AudioEngine } from './audio';
import { POSTCARD, SHARE, TEXTS } from './data';
import { greeting } from './greeting';

export interface UiOptions {
  /** Кнопка «📸 Открытка»: сохранить PNG-скриншот с подписью. */
  readonly onPostcard?: () => void;
  /** Кнопка «🔗 Ссылка»: скопировать адрес открытки в буфер обмена. */
  readonly onShare?: () => void;
}

export function createUi(root: HTMLElement, audio: AudioEngine, options: UiOptions = {}): void {
  root.innerHTML = `
    <header class="hud hud--title">
      <h1>${greeting().title}</h1>
      <p>${TEXTS.hint}</p>
    </header>
    <div class="hud hud--actions">
      <button type="button" class="hud-button sound-toggle" aria-pressed="false">🔇 Звук</button>
      <button type="button" class="hud-button share-button">${SHARE.label}</button>
      <button type="button" class="hud-button postcard-button">${POSTCARD.label}</button>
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

  const share = root.querySelector<HTMLButtonElement>('.share-button');
  if (share) {
    share.setAttribute('aria-label', SHARE.ariaLabel);
    share.addEventListener('click', () => options.onShare?.());
  }

  const postcard = root.querySelector<HTMLButtonElement>('.postcard-button');
  if (postcard) {
    postcard.setAttribute('aria-label', POSTCARD.ariaLabel);
    postcard.addEventListener('click', () => options.onPostcard?.());
  }
}
