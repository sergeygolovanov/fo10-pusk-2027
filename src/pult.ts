/**
 * Пульт на переднем бортике диорамы (init.md §8.1): три физические кнопки,
 * raycast на pointerup (порог клика 5 px / 300 мс), hover, анимация нажатия,
 * горячие клавиши 1/2/3/0. Этап 5.
 */
import * as THREE from 'three';

export type PultButton = 'reset' | 'speed' | 'break';

export interface PultView {
  readonly group: THREE.Group;
  update(dt: number): void;
  dispose(): void;
}

export function createPult(_callbacks: Record<PultButton, () => void>): PultView {
  // TODO(этап 5): воксельные кнопки СБРОС / УСКОРИТЬ / СЛОМАТЬ, подписи, raycast, клавиши.
  return {
    group: new THREE.Group(),
    update(_dt: number): void {},
    dispose(): void {},
  };
}
