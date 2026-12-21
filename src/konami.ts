/**
 * Konami-код (пасхалка этапа 11, init.md §10): ↑↑↓↓←→←→BA — вся команда танцует.
 * Слушаем клавиатуру в фазе всплытия: заставка перехватывает клавиши раньше и не мешает.
 */
import { KONAMI } from './data';

/** Подписка на код; возвращает функцию отписки. */
export function createKonamiCode(onUnlock: () => void): () => void {
  let progress = 0;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const origin = event.target;
    if (
      origin instanceof HTMLElement &&
      (origin.isContentEditable || origin.tagName === 'INPUT' || origin.tagName === 'TEXTAREA' || origin.tagName === 'SELECT')
    ) {
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const expected = KONAMI.sequence[progress];
    if (key === expected) {
      progress += 1;
      if (progress >= KONAMI.sequence.length) {
        progress = 0;
        onUnlock();
      }
      return;
    }
    // Не совпало: код можно начать заново с этой же клавиши, если она — первая.
    progress = key === KONAMI.sequence[0] ? 1 : 0;
  };

  window.addEventListener('keydown', onKeyDown);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
  };
}
