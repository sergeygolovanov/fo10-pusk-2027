/**
 * Табло процесса: CanvasTexture 1024×512 на LED-панели (init.md §8.2, §9.3).
 * Режим, прогресс-бар, %, этапы, счётчики; прогресс-бар совпадает с ракетой 1:1. Этап 4.
 */
import * as THREE from 'three';
import type { GameState } from './state';

export interface BoardView {
  readonly group: THREE.Group;
  update(state: Readonly<GameState>): void;
}

export function createBoard(): BoardView {
  // TODO(этап 4): нарисовать CanvasTexture и перерисовывать при изменении состояния.
  return {
    group: new THREE.Group(),
    update(_state: Readonly<GameState>): void {},
  };
}
