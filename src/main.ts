/**
 * Точка входа: собирает сцену, состояние, UI и крутит requestAnimationFrame-цикл (init.md §12).
 */
import './styles.css';
import { createAudio } from './audio';
import { createBase } from './props';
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

// Каркас (этап 0): снежное основание. Дальше подключаются ракета, персонажи, пульт, табло и эффекты.
view.scene.add(createBase());

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  store.update(dt);
  view.render();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
