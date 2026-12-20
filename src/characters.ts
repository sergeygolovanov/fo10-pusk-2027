/**
 * Воксельные чиби-человечки (init.md §3, §6).
 * Этап 0: фабрика одного персонажа из боксов + idle-анимация.
 * Этап 3: все 16 персонажей из CHARACTERS и FSM ролей (idle → walk → work → react → flee → celebrate → paint → return).
 */
import * as THREE from 'three';
import { CHARACTER_SCALE, PALETTE, type ChibiConfig, type Headgear } from './data';
import { createBlobShadow, type BlobShadow } from './effects';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

type CachedMaterial = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
const materialCache = new Map<string, CachedMaterial>();

function matte(color: number, roughness = 0.82): THREE.MeshStandardMaterial {
  const key = `matte:${color}:${roughness}`;
  const cached = materialCache.get(key);
  if (cached instanceof THREE.MeshStandardMaterial) return cached;
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
  materialCache.set(key, material);
  return material;
}

function unlit(color: number): THREE.MeshBasicMaterial {
  const key = `unlit:${color}`;
  const cached = materialCache.get(key);
  if (cached instanceof THREE.MeshBasicMaterial) return cached;
  const material = new THREE.MeshBasicMaterial({ color });
  materialCache.set(key, material);
  return material;
}

function box(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(UNIT_BOX, material);
  mesh.scale.set(width, height, depth);
  mesh.position.set(x, y, z);
  return mesh;
}

// Пропорции чиби в локальных вокселях: рост ~13,3, голова ~1/3 роста.
const LEG_HEIGHT = 3.2;
const TORSO_Y = 3.2;
const TORSO_H = 4.0;
const TORSO_W = 6.0;
const TORSO_D = 3.0;
const SHOULDER_Y = 6.75;
const SHOULDER_X = 3.85;
const ARM_W = 1.85;
const ARM_H = 2.9;
const HAND_Y = -3.1;
const HEAD_Y = 7.2;
const HEAD_W = 6.3;
const HEAD_H = 4.5;
const HEAD_D = 5.7;
/** Правая рука поднята вперёд с ключом; ключ компенсирует поворот и остаётся вертикальным. */
const RIGHT_ARM_REST = -1.2;

function addHeadgear(
  head: THREE.Group,
  kind: Headgear,
  gear: THREE.Material,
  hair: THREE.Material,
): void {
  switch (kind) {
    case 'helmet': {
      head.add(box(HEAD_W + 0.6, 1.3, HEAD_D + 0.5, gear, 0, 4.95, 0));
      head.add(box(2.0, 0.5, HEAD_D + 0.1, gear, 0, 5.85, 0));
      head.add(box(HEAD_W + 0.8, 0.45, 1.9, gear, 0, 4.4, HEAD_D / 2 + 0.65));
      break;
    }
    case 'headphones': {
      head.add(box(HEAD_W + 0.5, 0.55, 1.4, gear, 0, 4.95, 0));
      head.add(box(0.9, 1.9, 1.9, gear, -(HEAD_W / 2 + 0.35), 2.7, 0));
      head.add(box(0.9, 1.9, 1.9, gear, HEAD_W / 2 + 0.35, 2.7, 0));
      break;
    }
    case 'beret': {
      const beret = new THREE.Group();
      beret.position.set(0.4, 4.8, 0);
      beret.rotation.z = -0.14;
      beret.add(box(HEAD_W + 0.5, 1.1, HEAD_D + 0.4, gear, 0, 0, 0));
      beret.add(box(0.55, 0.5, 0.55, gear, 0.8, 0.75, 0));
      head.add(beret);
      break;
    }
    case 'none': {
      head.add(box(HEAD_W + 0.1, 1.1, HEAD_D + 0.1, hair, 0, 4.7, 0));
      break;
    }
  }
}

export interface ChibiCharacter {
  /** Корень: тень-«блоб» + модель (масштаб уже применён). Ставится на поверхность пола. */
  readonly group: THREE.Group;
  /** Idle-анимация; t — время в секундах. */
  update(t: number): void;
  dispose(): void;
}

export function createChibi(config: ChibiConfig): ChibiCharacter {
  const root = new THREE.Group();
  root.name = 'chibi';

  const body = new THREE.Group();
  body.scale.setScalar(CHARACTER_SCALE);
  root.add(body);

  const jacket = matte(config.jacket);
  const pants = matte(config.pants);
  const shoes = matte(config.shoes);
  const skin = matte(config.skin, 0.9);
  const hair = matte(config.hair, 0.95);
  const ink = unlit(PALETTE.ink);
  const highlight = unlit(0xffffff);
  const blush = matte(PALETTE.blush, 0.95);
  const mouth = matte(0x8a4b3b, 0.9);

  // Ноги: пивот в бедре — пригодится для походки на этапе 3.
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Group();
    leg.position.set(side * 1.3, LEG_HEIGHT, 0);
    leg.add(box(2.1, LEG_HEIGHT, 2.3, pants, 0, -LEG_HEIGHT / 2, 0));
    leg.add(box(2.3, 1.0, 2.9, shoes, 0, -LEG_HEIGHT + 0.5, 0.3));
    body.add(leg);
  }

  // Туловище: куртка, пояс, молния.
  body.add(box(TORSO_W, TORSO_H, TORSO_D, jacket, 0, TORSO_Y + TORSO_H / 2, 0));
  body.add(box(TORSO_W + 0.15, 0.5, TORSO_D + 0.15, pants, 0, TORSO_Y + 0.25, 0));
  body.add(box(0.5, TORSO_H - 1.0, 0.25, matte(PALETTE.ink, 0.7), 0, TORSO_Y + TORSO_H / 2, TORSO_D / 2 + 0.05));

  // Руки: пивот в плече.
  const createArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * SHOULDER_X, SHOULDER_Y, 0);
    arm.add(box(ARM_W, ARM_H, ARM_W, jacket, 0, -ARM_H / 2, 0));
    arm.add(box(ARM_W - 0.3, 1.25, ARM_W - 0.3, skin, 0, HAND_Y, 0));
    body.add(arm);
    return arm;
  };
  const leftArm = createArm(-1);
  const rightArm = createArm(1);

  // Гаечный ключ в правой руке.
  let item: THREE.Group | null = null;
  if (config.item === 'wrench') {
    const metal = matte(PALETTE.metalLight, 0.45);
    item = new THREE.Group();
    item.position.set(0, HAND_Y, 0.55);
    item.add(box(0.5, 2.3, 0.5, metal, 0, 0.75, 0));
    item.add(box(1.6, 0.65, 0.55, metal, 0, 2.1, 0));
    item.add(box(0.45, 0.65, 0.55, metal, -0.58, 2.65, 0));
    item.add(box(0.45, 0.65, 0.55, metal, 0.58, 2.65, 0));
    rightArm.add(item);
  }

  // Голова: пивот на шее.
  const head = new THREE.Group();
  head.position.set(0, HEAD_Y, 0);
  body.add(head);

  head.add(box(HEAD_W, HEAD_H, HEAD_D, skin, 0, HEAD_H / 2, 0));
  head.add(box(HEAD_W + 0.1, 2.3, 0.8, hair, 0, 2.9, -HEAD_D / 2 + 0.35));
  head.add(box(HEAD_W - 0.6, 0.55, 0.5, hair, 0, 3.85, HEAD_D / 2 - 0.15));

  const faceZ = HEAD_D / 2 + 0.05;
  const eyeGroups: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Group();
    eye.position.set(side * 1.45, 2.45, 0);
    eye.add(box(0.85, 1.15, 0.3, ink, 0, 0, faceZ));
    eye.add(box(0.3, 0.38, 0.12, highlight, -0.2, 0.3, faceZ + 0.17));
    head.add(eye);
    eyeGroups.push(eye);

    head.add(box(0.8, 0.42, 0.16, blush, side * 2.3, 1.6, faceZ + 0.02));
  }
  head.add(box(1.0, 0.3, 0.18, mouth, 0, 1.35, faceZ + 0.02));

  addHeadgear(head, config.headgear, matte(config.headgearColor, 0.55), hair);

  // Поза: левая рука свободна, правая поднята с ключом.
  leftArm.rotation.z = 0.08;
  rightArm.rotation.z = -0.16;
  rightArm.rotation.x = RIGHT_ARM_REST;
  if (item) item.rotation.x = -RIGHT_ARM_REST;

  const shadow: BlobShadow = createBlobShadow(1.45);
  shadow.mesh.position.y = 0.015;
  root.add(shadow.mesh);

  function update(t: number): void {
    // Дыхание: лёгкое покачивание тела.
    body.position.y = Math.sin(t * 2.1) * 0.16;

    // Голова: неспешный поворот и кивок.
    head.rotation.y = Math.sin(t * 0.7) * 0.16;
    head.rotation.x = Math.sin(t * 1.4) * 0.035;

    // Руки: левая покачивается в такт, правая «дышит» ключом.
    leftArm.rotation.x = Math.sin(t * 1.1) * 0.09;
    const rightAngle = RIGHT_ARM_REST + Math.sin(t * 1.3) * 0.07;
    rightArm.rotation.x = rightAngle;
    if (item) item.rotation.x = -rightAngle;

    // Моргание примерно раз в 3,6 с.
    const blink = t % 3.6 < 0.13 ? 0.12 : 1;
    for (const eye of eyeGroups) eye.scale.y = blink;
  }

  function dispose(): void {
    root.removeFromParent();
    shadow.dispose();
  }

  return { group: root, update, dispose };
}
