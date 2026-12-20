/**
 * Объекты диорамы (init.md §5): основание, бокс, ёлка, забор с показателями,
 * ящик BACKLOG, свалка (PP20, tariff, marketplace), офис PO, реквизит,
 * буквы «HAPPY NEW YEAR 2027». Этап 1.
 */
import * as THREE from 'three';
import { PALETTE } from './data';

const BASE_SIZE = 32;

/**
 * Временное снежное основание, чтобы каркас был виден в браузере.
 * Этап 1 заменит его на полную диораму.
 */
export function createBase(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'base';

  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(BASE_SIZE, 1, BASE_SIZE),
    new THREE.MeshStandardMaterial({ color: PALETTE.snow, roughness: 0.95 }),
  );
  ground.position.y = -0.5;
  group.add(ground);

  return group;
}
