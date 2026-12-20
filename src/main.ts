/**
 * Точка входа: собирает сцену, состояние, UI и крутит requestAnimationFrame-цикл (init.md §12).
 * Этапы 1–2: диорама целиком и воксельная ракета «UR» с показом по прогрессу.
 * Один чиби-разработчик пока стоит на снегу как эталон масштаба (этап 3 заменит его 16 персонажами).
 */
import './styles.css';
import { createAudio } from './audio';
import { createChibi } from './characters';
import { STYLE_HERO } from './data';
import { createSnow } from './effects';
import { createDiorama } from './props';
import { createRocket } from './rocket';
import { createScene } from './scene';
import { GameStore } from './state';
import { createUi } from './ui';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const overlay = document.querySelector<HTMLElement>('#overlay');
if (!canvas || !overlay) {
  throw new Error('Разметка index.html не найдена: нужны #scene и #overlay');
}

const view = createScene(canvas);
const store = new GameStore();
const audio = createAudio();
createUi(overlay, audio);

const diorama = createDiorama();
view.scene.add(diorama.group);

const rocket = createRocket();
view.scene.add(rocket.group);

// TODO(этап 4): предпросмотр прогресса ракеты в dev-режиме — ?progress=67 (в прод-сборку не попадает).
const previewProgress = ((): number | null => {
  if (!import.meta.env.DEV) return null;
  const raw = new URLSearchParams(window.location.search).get('progress');
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null;
})();

const hero = createChibi(STYLE_HERO);
hero.group.position.set(-7.1, 0, 3.9);
hero.group.rotation.y = 0.45;
view.scene.add(hero.group);

const snow = createSnow();
view.scene.add(snow.points);

let last = performance.now();
let elapsed = 0;

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  elapsed += dt;

  store.update(dt);
  if (previewProgress === null) rocket.update(store.state);
  else rocket.update({ ...store.state, progress: previewProgress });
  hero.update(elapsed);
  snow.update(dt, elapsed);
  view.render();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
