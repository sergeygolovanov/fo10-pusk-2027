/**
 * Пул эффектов: искры, дым, салют, конфетти, хлопушки, мишура,
 * спичбаблы (спрайт с CanvasTexture). init.md §12.
 */
import * as THREE from 'three';

export interface EffectsView {
  readonly group: THREE.Group;
  update(dt: number): void;
}

export function createEffects(): EffectsView {
  // TODO: пул частиц (THREE.Points / спрайты) и спичбаблы; подключается по мере этапов 6–8.
  return {
    group: new THREE.Group(),
    update(_dt: number): void {},
  };
}
