/**
 * Заставка при каждом запуске: сцена на фоне размыта и затемнена, поверх
 * в духе «Звёздных войн» проявляется вступление (текст — в data.ts, INTRO).
 * Закрывается по клику, любой клавише или сама через INTRO.dismissSeconds;
 * пока открыта, перехватывает клики и клавиши, чтобы пульт и сцена не реагировали.
 *
 * ?to=Имя — персональная открытка: над вступлением появляется строка «для Имя».
 * prefers-reduced-motion — текст показывается сразу и заставка закрывается раньше.
 */
import { INTRO } from './data';
import { greeting } from './greeting';
import { readRecipient } from './recipient';

export function showIntro(): void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const recipient = readRecipient();

  const root = document.createElement('div');
  root.className = 'intro';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', INTRO.ariaLabel);

  const content = document.createElement('div');
  content.className = 'intro__content';

  if (recipient) {
    const to = document.createElement('p');
    to.className = 'intro__to';
    // Имя — отдельным текстовым узлом: никакого innerHTML и подстановки разметки.
    const strong = document.createElement('strong');
    strong.textContent = recipient;
    to.append(strong, INTRO.personal.lineSuffix);
    const hint = document.createElement('span');
    hint.className = 'intro__to-hint';
    hint.textContent = greeting().personal;
    to.appendChild(hint);
    content.appendChild(to);
  }

  const galaxy = document.createElement('p');
  galaxy.className = 'intro__galaxy';
  galaxy.textContent = INTRO.galaxy;
  if (!reducedMotion) {
    galaxy.style.animationDelay = `${INTRO.galaxyDelay}s`;
    galaxy.style.animationDuration = `${INTRO.galaxyAnimSeconds}s`;
  }
  content.appendChild(galaxy);

  const story = document.createElement('div');
  story.className = 'intro__story';
  INTRO.paragraphs.forEach((text, index) => {
    const paragraph = document.createElement('p');
    paragraph.className = 'intro__paragraph';
    if (index === INTRO.paragraphs.length - 1) paragraph.classList.add('intro__paragraph--last');
    paragraph.textContent = text;
    if (!reducedMotion) {
      paragraph.style.animationDelay = `${(INTRO.paragraphsDelay + index * INTRO.paragraphStagger).toFixed(2)}s`;
      paragraph.style.animationDuration = `${INTRO.paragraphAnimSeconds}s`;
    }
    story.appendChild(paragraph);
  });
  content.appendChild(story);

  // Мелкая приписка внизу заставки (PPS).
  const pps = document.createElement('p');
  pps.className = 'intro__pps';
  pps.textContent = INTRO.pps;
  if (!reducedMotion) {
    const ppsDelay = INTRO.paragraphsDelay + INTRO.paragraphs.length * INTRO.paragraphStagger;
    pps.style.animationDelay = `${ppsDelay.toFixed(2)}s`;
    pps.style.animationDuration = `${INTRO.paragraphAnimSeconds}s`;
  }
  content.appendChild(pps);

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
  const dismissSeconds = reducedMotion ? INTRO.reducedDismissSeconds : INTRO.dismissSeconds;
  autoTimer = window.setTimeout(close, Math.round(dismissSeconds * 1000));
}
