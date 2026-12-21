/**
 * Заставка при каждом запуске: сцена на фоне размыта и затемнена, поверх
 * в духе «Звёздных войн» проявляется вступление (текст — в data.ts, INTRO).
 * Закрывается по клику, любой клавише или сама через INTRO.dismissSeconds;
 * пока открыта, перехватывает клики и клавиши, чтобы пульт и сцена не реагировали.
 */
import { INTRO } from './data';

export function showIntro(): void {
  const root = document.createElement('div');
  root.className = 'intro';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', INTRO.ariaLabel);

  const content = document.createElement('div');
  content.className = 'intro__content';

  const galaxy = document.createElement('p');
  galaxy.className = 'intro__galaxy';
  galaxy.textContent = INTRO.galaxy;
  galaxy.style.animationDelay = `${INTRO.galaxyDelay}s`;
  galaxy.style.animationDuration = `${INTRO.galaxyAnimSeconds}s`;
  content.appendChild(galaxy);

  const story = document.createElement('div');
  story.className = 'intro__story';
  INTRO.paragraphs.forEach((text, index) => {
    const paragraph = document.createElement('p');
    paragraph.className = 'intro__paragraph';
    if (index === INTRO.paragraphs.length - 1) paragraph.classList.add('intro__paragraph--last');
    paragraph.textContent = text;
    paragraph.style.animationDelay = `${(INTRO.paragraphsDelay + index * INTRO.paragraphStagger).toFixed(2)}s`;
    paragraph.style.animationDuration = `${INTRO.paragraphAnimSeconds}s`;
    story.appendChild(paragraph);
  });
  content.appendChild(story);
  root.appendChild(content);

  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'intro__skip';
  skip.textContent = INTRO.skipLabel;
  root.appendChild(skip);

  const hint = document.createElement('div');
  hint.className = 'intro__hint';
  hint.textContent = INTRO.skipHint;
  root.appendChild(hint);

  document.body.appendChild(root);

  let closed = false;
  let autoTimer = 0;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (closed) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  };

  const close = (): void => {
    if (closed) return;
    closed = true;
    window.clearTimeout(autoTimer);
    window.removeEventListener('keydown', onKeyDown, true);
    root.removeEventListener('click', close);
    root.classList.add('intro--leaving');
    window.setTimeout(() => root.remove(), Math.round(INTRO.leaveSeconds * 1000));
  };

  window.addEventListener('keydown', onKeyDown, true);
  root.addEventListener('click', close);
  autoTimer = window.setTimeout(close, Math.round(INTRO.dismissSeconds * 1000));
}
