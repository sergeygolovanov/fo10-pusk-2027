/**
 * 16 воксельных человечков и их конечные автоматы (init.md §6):
 * idle → walk → work → react → flee → celebrate → paint → return.
 * Движение — по waypoint-точкам, без физики и коллизий. Этап 3.
 */
import * as THREE from 'three';
import type { GameState } from './state';

export interface CharactersView {
  readonly group: THREE.Group;
  update(dt: number, state: Readonly<GameState>): void;
}

export function createCharacters(): CharactersView {
  // TODO(этап 3): фабрика человечков из CHARACTERS (data.ts), FSM ролей, сцены у ёлки и у забора.
  return {
    group: new THREE.Group(),
    update(_dt: number, _state: Readonly<GameState>): void {},
  };
}
