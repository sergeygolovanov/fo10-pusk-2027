/**
 * Точка входа: собирает сцену, состояние, UI и крутит requestAnimationFrame-цикл (init.md §12).
 * Этап 1: диорама целиком — подиум, ёлка, забор, офис PO, свалка, реквизит, небо.
 * Один чиби-разработчик пока стоит на снегу как эталон масштаба (этап 3 заменит его 16 персонажами).
 */
import './styles.css';
import { createAudio } from './audio';
import { createChibi } from './characters';
import { STYLE_HERO } from './data';
import { createSnow } from './effects';
import { createDiorama } from './props';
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
  hero.update(elapsed);
  snow.update(dt, elapsed);
  view.render();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
