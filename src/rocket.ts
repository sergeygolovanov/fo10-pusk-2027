/**
 * Ракета «UR»: воксельная модель из формулы, у каждого вокселя `order`.
 * Видимы те воксели, у которых `order < progress`; остальные — полупрозрачный «призрак»
 * (init.md §9.2). Этап 2.
 */
import * as THREE from 'three';
import type { GameState } from './state';

export interface RocketView {
  readonly group: THREE.Group;
  update(state: Readonly<GameState>): void;
}

export function createRocket(): RocketView {
  // TODO(этап 2): сгенерировать воксельную ракету, отсортировать по order, показывать по прогрессу.
  return {
    group: new THREE.Group(),
    update(_state: Readonly<GameState>): void {},
  };
}
