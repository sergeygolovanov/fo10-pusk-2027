/**
 * Воксельные чиби-человечки (init.md §3, §6): фабрика рига из боксов и общий батч.
 * Все 17 персонажей рисуются тремя InstancedMesh (PBR, металл, unlit) — 3 draw call на команду.
 * Позы (анимации) задаёт team.ts через группы рига: body, head, руки, ноги, предмет.
 */
import * as THREE from 'three';
import { CHARACTER_SCALE, CLICKS, PALETTE, type ChibiConfig, type HandItem, type Headgear } from './data';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/** prefers-reduced-motion: отключаем моргание глаз (остальные анимации — в позах команды). */
const REDUCED_MOTION =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

/** На сколько мир. единиц опустить корень сидящего персонажа, чтобы бёдра были на сиденье. */
export const SIT_OFFSET = LEG_HEIGHT * CHARACTER_SCALE - 0.12;

export type ChibiPose =
  | 'idle'
  | 'walk'
  | 'run'
  | 'climb'
  | 'sit'
  | 'sitPanic'
  | 'point'
  | 'throw'
  | 'hammer'
  | 'pickaxe'
  | 'device'
  | 'weld'
  | 'wrench'
  | 'paint'
  | 'cheer'
  | 'clap'
  | 'dance'
  | 'panic'
  | 'faint'
  | 'drink'
  | 'jump'
  | 'awe'
  | 'smug';

export interface ChibiRig {
  /** Корень рига: НЕ добавляется в сцену — матрицы боксов пишутся в батч. */
  readonly root: THREE.Group;
  readonly body: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly leftLeg: THREE.Group;
  readonly rightLeg: THREE.Group;
  /** Основной предмет роли в правой руке (молоток, ключ, письмо, планшет…). */
  readonly item: THREE.Group | null;
  /** Кисть/валик для сцены покраски забора (у фронтендеров её заменяет основной предмет). */
  readonly paintItem: THREE.Group | null;
  /** Пивная кружка для пасхалки «Все бухать!». */
  readonly mugItem: THREE.Group | null;
  readonly eyeGroups: readonly THREE.Group[];
  /** Предмет в руке можно спрятать (письмо улетело в BACKLOG). */
  setItemVisible(visible: boolean): void;
  /** Режим покраски забора: основной предмет прячется, кисть/валик показываются. */
  setPaintMode(paint: boolean): void;
  /** Пир у бочонка: инструменты прячутся, в руке появляется пивная кружка. */
  setMugMode(on: boolean): void;
}

export interface CharacterBatch {
  readonly group: THREE.Group;
  createRig(config: ChibiConfig, item: HandItem, paintItem?: HandItem): ChibiRig;
  /** Пересчитывает матрицы всех боксов по текущим позам ригов. */
  update(): void;
  dispose(): void;
}

type PartKind = 'pbr' | 'metal' | 'unlit';
type AddBox = (
  node: THREE.Object3D,
  kind: PartKind,
  color: number,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx?: number,
  ry?: number,
  rz?: number,
) => void;

interface PartDef {
  readonly rig: ChibiRig;
  readonly node: THREE.Object3D;
  readonly local: THREE.Matrix4;
  /** Группа-переключатель (основной предмет или кисть): при visible = false деталь скрывается. */
  readonly hiddenGroup: THREE.Group | null;
}

interface Pool {
  readonly parts: PartDef[];
  readonly mesh: THREE.InstancedMesh;
  readonly capacity: number;
}

const POOL_CAPACITY: Record<PartKind, number> = {
  pbr: 1280,
  metal: 256,
  unlit: 384,
};

export function createCharacterBatch(): CharacterBatch {
  const group = new THREE.Group();
  group.name = 'characters';

  const materials: Record<PartKind, THREE.Material> = {
    pbr: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.6 }),
    unlit: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  };

  const makePool = (kind: PartKind): Pool => {
    const mesh = new THREE.InstancedMesh(UNIT_BOX, materials[kind], POOL_CAPACITY[kind]);
    mesh.name = `characters-${kind}`;
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return { parts: [], mesh, capacity: POOL_CAPACITY[kind] };
  };

  const pools: Record<PartKind, Pool> = {
    pbr: makePool('pbr'),
    metal: makePool('metal'),
    unlit: makePool('unlit'),
  };

  const rigs: ChibiRig[] = [];
  const color = new THREE.Color();
  const euler = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();

  const register = (
    rig: ChibiRig,
    node: THREE.Object3D,
    kind: PartKind,
    hex: number,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
  ): void => {
    const pool = pools[kind];
    const index = pool.parts.length;
    if (index >= pool.capacity) {
      throw new Error(`Батч персонажей переполнен: ${kind} > ${pool.capacity}`);
    }
    position.set(x, y, z);
    scale.set(w, h, d);
    euler.set(rx, ry, rz);
    quaternion.setFromEuler(euler);
    const local = new THREE.Matrix4().compose(position, quaternion, scale);
    const hiddenGroup =
      node === rig.item ? rig.item : node === rig.paintItem ? rig.paintItem : node === rig.mugItem ? rig.mugItem : null;
    pool.parts.push({ rig, node, local, hiddenGroup });
    color.setHex(hex);
    pool.mesh.setColorAt(index, color);
    pool.mesh.count = pool.parts.length;
  };

  const createRig = (config: ChibiConfig, itemName: HandItem, paintItemName: HandItem = 'none'): ChibiRig => {
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(CHARACTER_SCALE);
    root.add(body);

    const pending: Parameters<AddBox>[] = [];
    const add: AddBox = (node, kind, hex, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
      pending.push([node, kind, hex, w, h, d, x, y, z, rx, ry, rz]);
    };

    const jacket = config.jacket;
    const pants = config.pants;
    const shoes = config.shoes;
    const skin = config.skin;
    const hair = config.hair;
    const accent = config.accent;
    const ink = PALETTE.ink;

    // Ноги: пивот в бедре.
    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    for (const [side, leg] of [
      [-1, leftLeg],
      [1, rightLeg],
    ] as const) {
      leg.position.set(side * 1.3, LEG_HEIGHT, 0);
      add(leg, 'pbr', pants, 2.1, LEG_HEIGHT, 2.3, 0, -LEG_HEIGHT / 2, 0);
      add(leg, 'pbr', shoes, 2.3, 1.0, 2.9, 0, -LEG_HEIGHT + 0.5, 0.3);
      body.add(leg);
    }

    // Туловище: куртка, пояс, молния и аксессуары роли.
    add(body, 'pbr', jacket, TORSO_W, TORSO_H, TORSO_D, 0, TORSO_Y + TORSO_H / 2, 0);
    add(body, 'pbr', pants, TORSO_W + 0.15, 0.5, TORSO_D + 0.15, 0, TORSO_Y + 0.25, 0);
    add(body, 'pbr', ink, 0.5, TORSO_H - 1.0, 0.25, 0, TORSO_Y + TORSO_H / 2, TORSO_D / 2 + 0.05);
    const chestZ = TORSO_D / 2 + 0.07;
    if (config.tie) {
      add(body, 'pbr', PALETTE.cream, 2.4, 2.7, 0.14, 0, TORSO_Y + 3.1, chestZ);
      add(body, 'pbr', accent, 0.8, 0.55, 0.18, 0, TORSO_Y + 4.15, chestZ + 0.06);
      add(body, 'pbr', accent, 0.7, 1.95, 0.18, 0, TORSO_Y + 2.85, chestZ + 0.06);
    }
    if (config.scarf) {
      add(body, 'pbr', accent, TORSO_W + 0.5, 0.95, TORSO_D + 0.5, 0, TORSO_Y + TORSO_H - 0.3, 0);
      add(body, 'pbr', accent, 0.95, 1.9, 0.32, 1.7, TORSO_Y + 2.4, TORSO_D / 2 + 0.2);
    }
    if (config.vest) {
      add(body, 'pbr', PALETTE.cream, TORSO_W + 0.18, 0.42, TORSO_D + 0.18, 0, TORSO_Y + 1.25, 0);
      add(body, 'pbr', PALETTE.cream, TORSO_W + 0.18, 0.42, TORSO_D + 0.18, 0, TORSO_Y + 2.55, 0);
    }
    if (config.apron) {
      add(body, 'pbr', PALETTE.cream, TORSO_W - 0.9, 3.1, 0.2, 0, TORSO_Y + 1.2, chestZ + 0.08);
      add(body, 'pbr', accent, 1.9, 0.85, 0.14, 0, TORSO_Y + 1.3, chestZ + 0.2);
    }
    if (config.bag) {
      add(body, 'pbr', accent, 0.55, 4.4, 0.18, -1.5, TORSO_Y + 2.0, chestZ + 0.16, 0, 0, 0.52);
      add(body, 'pbr', accent, 2.1, 1.75, 0.95, -TORSO_W / 2 - 0.15, TORSO_Y + 0.95, 0.25);
    }
    if (config.girl) {
      // Девочки: платье-туника с пояском — силуэт отличается от ребят.
      add(body, 'pbr', jacket, TORSO_W + 0.5, 1.35, TORSO_D + 0.5, 0, TORSO_Y + 0.42, 0);
      add(body, 'pbr', accent, TORSO_W + 0.58, 0.34, TORSO_D + 0.58, 0, TORSO_Y + 1.02, 0);
    }

    // Руки: пивот в плече.
    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();
    for (const [side, arm] of [
      [-1, leftArm],
      [1, rightArm],
    ] as const) {
      arm.position.set(side * SHOULDER_X, SHOULDER_Y, 0);
      add(arm, 'pbr', jacket, ARM_W, ARM_H, ARM_W, 0, -ARM_H / 2, 0);
      add(arm, 'pbr', skin, ARM_W - 0.3, 1.25, ARM_W - 0.3, 0, HAND_Y, 0);
      body.add(arm);
    }

    // Предмет в правой руке (рукоять в начале координат, растёт вдоль +Y):
    // основной предмет роли и отдельно — кисть/валик для сцены покраски забора.
    const makeItem = (name: HandItem): THREE.Group | null => {
      if (name === 'none') return null;
      const holder = new THREE.Group();
      holder.position.set(0, HAND_Y, 0.55);
      rightArm.add(holder);
      buildHandItem(name, holder, add, config);
      return holder;
    };
    const item = makeItem(itemName);
    const paintItem = makeItem(paintItemName);
    if (paintItem) paintItem.visible = false;
    const mugItem = makeItem('mug');
    if (mugItem) mugItem.visible = false;

    // Голова: пивот на шее.
    const head = new THREE.Group();
    head.position.set(0, HEAD_Y, 0);
    body.add(head);
    add(head, 'pbr', skin, HEAD_W, HEAD_H, HEAD_D, 0, HEAD_H / 2, 0);
    add(head, 'pbr', hair, HEAD_W + 0.1, 2.3, 0.8, 0, 2.9, -HEAD_D / 2 + 0.35);
    add(head, 'pbr', hair, HEAD_W - 0.6, 0.55, 0.5, 0, 3.85, HEAD_D / 2 - 0.15);

    const faceZ = HEAD_D / 2 + 0.05;
    const girl = config.girl === true;
    const beard = config.beard === true;
    const hairstyle = config.hairstyle ?? 'short';
    const eyeGroups: THREE.Group[] = [];
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Group();
      eye.position.set(side * 1.45, 2.45, 0);
      add(eye, 'unlit', ink, 0.85, 1.15, 0.3, 0, 0, faceZ);
      add(eye, 'unlit', 0xffffff, 0.3, 0.38, 0.12, -0.2, 0.3, faceZ + 0.17);
      head.add(eye);
      eyeGroups.push(eye);
      add(head, 'pbr', PALETTE.blush, 0.8, 0.42, 0.16, side * 2.3, 1.6, faceZ + 0.02);
      if (girl) {
        // Реснички у девочек — заметные, с разлётом к вискам.
        add(head, 'unlit', ink, 0.95, 0.3, 0.16, side * 1.72, 3.16, faceZ + 0.06, 0, 0, side * 0.46);
      }
    }
    if (girl) {
      add(head, 'pbr', 0xc25666, 0.74, 0.28, 0.18, 0, 1.35, faceZ + 0.02);
    } else {
      add(head, 'pbr', 0x8a4b3b, 1.0, 0.3, 0.18, 0, 1.35, faceZ + 0.02);
    }

    // Причёски девочек (поверх базовой короткой причёски и под головным убором).
    // Передние пряди у лица делаем выступающими по бокам, чтобы причёска читалась спереди.
    if (hairstyle === 'long') {
      add(head, 'pbr', hair, HEAD_W + 1.0, 4.7, 1.15, 0, 1.65, -HEAD_D / 2 - 0.2);
      for (const side of [-1, 1] as const) {
        add(head, 'pbr', hair, 1.0, 3.95, 1.5, side * (HEAD_W / 2 + 0.24), 1.72, 1.95);
      }
    } else if (hairstyle === 'ponytail') {
      add(head, 'pbr', hair, HEAD_W + 0.55, 3.9, 0.95, 0, 2.15, -HEAD_D / 2 - 0.15);
      for (const side of [-1, 1] as const) {
        add(head, 'pbr', hair, 0.85, 3.2, 1.3, side * (HEAD_W / 2 + 0.18), 2.05, 1.9);
      }
      add(head, 'pbr', hair, 1.4, 3.4, 1.4, 0, 2.05, -HEAD_D / 2 - 1.0, 0.3, 0, 0);
      add(head, 'pbr', accent, 1.65, 0.55, 1.65, 0, 3.65, -HEAD_D / 2 - 0.68, 0.3, 0, 0);
      add(head, 'pbr', accent, 1.25, 0.62, 0.7, 2.05, 4.98, 1.55, 0, 0, -0.28);
    } else if (hairstyle === 'bun') {
      add(head, 'pbr', hair, HEAD_W + 0.7, 3.8, 1.05, 0, 2.1, -HEAD_D / 2 - 0.15);
      for (const side of [-1, 1] as const) {
        add(head, 'pbr', hair, 0.85, 3.1, 1.3, side * (HEAD_W / 2 + 0.18), 2.15, 1.95);
      }
      add(head, 'pbr', hair, 2.5, 1.95, 2.35, 0, 5.7, -0.95);
      add(head, 'pbr', accent, 1.7, 0.45, 1.7, 0, 4.62, -0.95);
    } else if (hairstyle === 'pigtails') {
      add(head, 'pbr', hair, HEAD_W + 0.45, 3.0, 0.95, 0, 2.45, -HEAD_D / 2 - 0.12);
      for (const side of [-1, 1] as const) {
        add(head, 'pbr', hair, 1.35, 3.6, 1.4, side * (HEAD_W / 2 + 0.86), 1.85, -0.45, 0, 0, -side * 0.32);
        add(head, 'pbr', accent, 1.55, 0.55, 1.55, side * (HEAD_W / 2 + 0.46), 3.72, -0.45);
        add(head, 'pbr', hair, 0.72, 2.5, 1.1, side * (HEAD_W / 2 + 0.12), 2.4, 1.95);
      }
    }

    // Борода и усы (Лёша, Иван, Арц): широкая борода по нижней челюсти, усы и бачки.
    if (beard) {
      add(head, 'pbr', hair, HEAD_W - 0.5, 1.45, 0.72, 0, 0.62, HEAD_D / 2 + 0.08);
      add(head, 'pbr', hair, 3.5, 1.1, 0.62, 0, -0.08, HEAD_D / 2 - 0.02);
      add(head, 'pbr', hair, 0.72, 1.9, 0.66, -(HEAD_W / 2 - 0.36), 1.35, HEAD_D / 2 - 0.06);
      add(head, 'pbr', hair, 0.72, 1.9, 0.66, HEAD_W / 2 - 0.36, 1.35, HEAD_D / 2 - 0.06);
      add(head, 'pbr', hair, 2.45, 0.54, 0.42, 0, 1.73, faceZ + 0.12);
      add(head, 'pbr', hair, 0.85, 0.5, 0.42, -1.22, 1.58, faceZ + 0.1, 0, 0, 0.35);
      add(head, 'pbr', hair, 0.85, 0.5, 0.42, 1.22, 1.58, faceZ + 0.1, 0, 0, -0.35);
    }

    addHeadgear(head, add, config.headgear, config.headgearColor, hair);

    const rig: ChibiRig = {
      root,
      body,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      item,
      paintItem,
      mugItem,
      eyeGroups,
      setItemVisible(visible: boolean): void {
        if (item) item.visible = visible;
      },
      setPaintMode(paint: boolean): void {
        if (mugItem) mugItem.visible = false;
        if (paintItem) {
          paintItem.visible = paint;
          if (item) item.visible = !paint;
        } else if (item) {
          item.visible = true;
        }
      },
      setMugMode(on: boolean): void {
        if (mugItem) mugItem.visible = on;
        if (on) {
          if (item) item.visible = false;
          if (paintItem) paintItem.visible = false;
        } else {
          if (item) item.visible = true;
          if (paintItem) paintItem.visible = false;
        }
      },
    };

    for (const args of pending) {
      const [node, kind, hex, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0] = args;
      register(rig, node, kind, hex, w, h, d, x, y, z, rx, ry, rz);
    }
    rigs.push(rig);
    return rig;
  };

  const updated = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  const update = (): void => {
    for (const rig of rigs) rig.root.updateMatrixWorld(true);
    for (const kind of ['pbr', 'metal', 'unlit'] as const) {
      const pool = pools[kind];
      const { mesh, parts } = pool;
      for (let i = 0; i < parts.length; i += 1) {
        const part = parts[i];
        if (!part) continue;
        if (part.hiddenGroup && !part.hiddenGroup.visible) {
          mesh.setMatrixAt(i, hidden);
        } else {
          updated.multiplyMatrices(part.node.matrixWorld, part.local);
          mesh.setMatrixAt(i, updated);
        }
      }
      mesh.count = parts.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  return {
    group,
    createRig,
    update,
    dispose(): void {
      for (const pool of Object.values(pools)) {
        pool.mesh.removeFromParent();
        pool.mesh.dispose();
        pool.parts.length = 0;
      }
      rigs.length = 0;
      for (const material of Object.values(materials)) material.dispose();
      group.removeFromParent();
    },
  };
}

/** Боксы предмета в правой руке (рукоять в начале координат, растёт вдоль +Y). */
function buildHandItem(itemName: HandItem, holder: THREE.Group, add: AddBox, config: ChibiConfig): void {
  const wood = PALETTE.wood;
  const dark = PALETTE.metalDark;
  const light = PALETTE.metalLight;
  const accent = config.accent;
  switch (itemName) {
    case 'wrench':
      add(holder, 'metal', light, 0.5, 2.3, 0.5, 0, 0.75, 0);
      add(holder, 'metal', light, 1.6, 0.65, 0.55, 0, 2.1, 0);
      add(holder, 'metal', light, 0.45, 0.65, 0.55, -0.58, 2.65, 0);
      add(holder, 'metal', light, 0.45, 0.65, 0.55, 0.58, 2.65, 0);
      break;
    case 'hammer':
      add(holder, 'pbr', wood, 0.5, 2.4, 0.5, 0, 0.9, 0);
      add(holder, 'metal', light, 1.9, 0.85, 0.9, 0, 2.25, 0);
      break;
    case 'pickaxe':
      add(holder, 'pbr', wood, 0.5, 2.6, 0.5, 0, 1.0, 0);
      add(holder, 'metal', light, 2.4, 0.55, 0.55, 0, 2.35, 0);
      add(holder, 'metal', light, 0.55, 0.95, 0.55, -1.28, 2.05, 0, 0, 0, -0.5);
      add(holder, 'metal', light, 0.55, 0.95, 0.55, 1.28, 2.05, 0, 0, 0, 0.5);
      break;
    case 'letter':
      add(holder, 'pbr', PALETTE.cream, 1.5, 1.9, 0.16, 0, 1.1, 0.1);
      add(holder, 'pbr', PALETTE.red, 0.45, 0.45, 0.2, 0, 1.0, 0.2);
      break;
    case 'tablet':
      add(holder, 'metal', PALETTE.metalDeep, 2.0, 2.5, 0.3, 0, 1.25, 0.1);
      add(holder, 'unlit', PALETTE.cyan, 1.6, 2.0, 0.12, 0, 1.3, 0.28);
      break;
    case 'torch':
      add(holder, 'metal', dark, 0.6, 1.6, 0.6, 0, 0.5, 0);
      add(holder, 'metal', light, 0.8, 0.6, 0.8, 0, 1.5, 0);
      add(holder, 'unlit', PALETTE.cyan, 0.45, 0.7, 0.45, 0, 2.1, 0);
      break;
    case 'device':
      add(holder, 'metal', dark, 1.7, 1.2, 1.1, 0, 0.6, 0);
      add(holder, 'unlit', PALETTE.red, 0.35, 0.35, 0.16, -0.45, 0.95, 0.58);
      add(holder, 'unlit', PALETTE.cyan, 0.35, 0.35, 0.16, 0.35, 0.95, 0.58);
      break;
    case 'brush':
      add(holder, 'pbr', wood, 0.45, 2.0, 0.45, 0, 0.8, 0);
      add(holder, 'metal', light, 0.9, 0.45, 0.7, 0, 1.9, 0);
      add(holder, 'pbr', accent, 1.0, 1.1, 0.8, 0, 2.65, 0);
      break;
    case 'roller':
      add(holder, 'pbr', wood, 0.45, 1.9, 0.45, 0, 0.75, 0);
      add(holder, 'metal', light, 0.35, 0.35, 1.3, 0, 1.72, 0.4);
      add(holder, 'pbr', accent, 2.1, 0.8, 0.8, 0, 1.95, 1.05);
      break;
    case 'mug':
      // Пивная кружка: янтарное пиво, пенная шапка и ручка.
      add(holder, 'pbr', PALETTE.gold, 1.5, 1.75, 1.1, 0, 0.95, 0);
      add(holder, 'pbr', PALETTE.orange, 1.5, 0.5, 1.1, 0, 0.3, 0);
      add(holder, 'pbr', PALETTE.cream, 1.7, 0.55, 1.3, 0, 1.95, 0);
      add(holder, 'pbr', PALETTE.cream, 0.42, 1.15, 0.55, -1.0, 1.05, 0);
      break;
    case 'none':
      break;
  }
}

function addHeadgear(
  head: THREE.Group,
  add: AddBox,
  kind: Headgear,
  gear: number,
  hair: number,
): void {
  switch (kind) {
    case 'helmet':
      add(head, 'pbr', gear, HEAD_W + 0.6, 1.3, HEAD_D + 0.5, 0, 4.95, 0);
      add(head, 'pbr', gear, 2.0, 0.5, HEAD_D + 0.1, 0, 5.85, 0);
      add(head, 'pbr', gear, HEAD_W + 0.8, 0.45, 1.9, 0, 4.4, HEAD_D / 2 + 0.65);
      break;
    case 'headphones':
      add(head, 'pbr', gear, HEAD_W + 0.5, 0.55, 1.4, 0, 4.95, 0);
      add(head, 'pbr', gear, 0.9, 1.9, 1.9, -(HEAD_W / 2 + 0.35), 2.7, 0);
      add(head, 'pbr', gear, 0.9, 1.9, 1.9, HEAD_W / 2 + 0.35, 2.7, 0);
      break;
    case 'beret':
      add(head, 'pbr', gear, HEAD_W + 0.5, 1.1, HEAD_D + 0.4, 0.4, 4.95, 0, 0, 0, -0.14);
      add(head, 'pbr', gear, 0.55, 0.5, 0.55, 1.2, 5.75, 0);
      break;
    case 'none':
      add(head, 'pbr', hair, HEAD_W + 0.1, 1.1, HEAD_D + 0.1, 0, 4.7, 0);
      break;
  }
}

/** Сбрасывает конечности рига в нейтральную позу перед наложением анимации. */
function resetPose(rig: ChibiRig): void {
  rig.body.position.set(0, 0, 0);
  rig.body.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0.08);
  rig.rightArm.rotation.set(0, 0, -0.1);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  if (rig.item) rig.item.rotation.set(0, 0, 0);
  if (rig.paintItem) rig.paintItem.rotation.set(0, 0, 0);
  if (rig.mugItem) rig.mugItem.rotation.set(0, 0, 0);
}

/** Наклон предмета в руке по оси X (основной предмет и кисть/валик вместе). */
function tiltItem(rig: ChibiRig, angle: number): void {
  if (rig.item) rig.item.rotation.x = angle;
  if (rig.paintItem) rig.paintItem.rotation.x = angle;
}

/** Инструмент/предмет остаётся вертикальным, пока рука двигается. */
function uprightItem(rig: ChibiRig): void {
  tiltItem(rig, -rig.rightArm.rotation.x);
}

function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/**
 * Накладывает позу на риг. t — секунды с момента входа в состояние (уже с учётом
 * темпа: производство ускоряется множителем, сцены идут в реальном времени).
 */
export function applyPose(rig: ChibiRig, pose: ChibiPose, t: number): void {
  resetPose(rig);
  const { body, head, leftArm, rightArm, leftLeg, rightLeg } = rig;

  switch (pose) {
    case 'idle': {
      body.position.y = Math.sin(t * 2.1) * 0.04;
      head.rotation.y = Math.sin(t * 0.7) * 0.18;
      head.rotation.x = Math.sin(t * 1.4) * 0.04;
      leftArm.rotation.x = Math.sin(t * 1.1) * 0.08;
      rightArm.rotation.x = Math.sin(t * 1.3) * 0.08;
      break;
    }
    case 'walk': {
      const w = t * 9;
      const s = Math.sin(w);
      leftLeg.rotation.x = s * 0.62;
      rightLeg.rotation.x = -s * 0.62;
      leftArm.rotation.x = -s * 0.55;
      rightArm.rotation.x = s * 0.55;
      body.position.y = Math.abs(Math.sin(w)) * 0.06;
      body.rotation.x = 0.05;
      head.rotation.y = Math.sin(w * 0.5) * 0.06;
      break;
    }
    case 'run': {
      const w = t * 14;
      const s = Math.sin(w);
      leftLeg.rotation.x = s * 0.9;
      rightLeg.rotation.x = -s * 0.9;
      leftArm.rotation.x = -s * 0.85 - 0.25;
      rightArm.rotation.x = s * 0.85 - 0.25;
      body.position.y = Math.abs(Math.sin(w)) * 0.11;
      body.rotation.x = 0.2;
      head.rotation.x = -0.12;
      break;
    }
    case 'climb': {
      const w = t * 10;
      const s = Math.sin(w);
      leftArm.rotation.x = -2.2 + s * 0.4;
      rightArm.rotation.x = -2.2 - s * 0.4;
      leftLeg.rotation.x = -0.45 + s * 0.35;
      rightLeg.rotation.x = -0.45 - s * 0.35;
      break;
    }
    case 'sit': {
      leftLeg.rotation.x = -1.45;
      rightLeg.rotation.x = -1.45;
      leftArm.rotation.x = -0.85 + Math.sin(t * 1.9) * 0.1;
      rightArm.rotation.x = -1.2 + Math.sin(t * 2.6) * 0.32 + Math.sin(t * 5.2) * 0.1;
      rightArm.rotation.z = -0.25 + Math.sin(t * 2.1) * 0.25;
      head.rotation.y = Math.sin(t * 1.3) * 0.35;
      head.rotation.x = Math.sin(t * 2.2) * 0.05;
      uprightItem(rig);
      break;
    }
    case 'sitPanic': {
      leftLeg.rotation.x = -1.45;
      rightLeg.rotation.x = -1.45;
      leftArm.rotation.x = -2.5 + Math.sin(t * 14) * 0.15;
      leftArm.rotation.z = 0.55;
      rightArm.rotation.x = -2.5 - Math.sin(t * 14) * 0.15;
      rightArm.rotation.z = -0.55;
      head.rotation.y = Math.sin(t * 16) * 0.2;
      uprightItem(rig);
      break;
    }
    case 'point': {
      body.position.y = Math.sin(t * 2.2) * 0.03;
      rightArm.rotation.x = -1.5 + Math.sin(t * 3) * 0.08;
      rightArm.rotation.z = 0.18;
      leftArm.rotation.x = 0.25;
      leftArm.rotation.z = -0.45;
      head.rotation.y = Math.sin(t * 1.7) * 0.4;
      uprightItem(rig);
      break;
    }
    case 'throw': {
      const p = (t * 1.8) % 1;
      if (p < 0.45) {
        const k = easeInOut(p / 0.45);
        rightArm.rotation.x = -0.6 - k * 1.9;
        body.rotation.x = -0.06 * k;
      } else {
        const k = (p - 0.45) / 0.55;
        rightArm.rotation.x = -2.5 + easeInOut(k) * 2.4;
        body.rotation.x = 0.08 + Math.sin(k * Math.PI) * 0.16;
      }
      rightArm.rotation.z = -0.05;
      leftArm.rotation.x = -0.55;
      head.rotation.x = 0.05;
      uprightItem(rig);
      break;
    }
    case 'hammer':
    case 'pickaxe': {
      const p = (t / 0.6) % 1;
      let angle: number;
      if (p < 0.55) angle = -1.1 - easeInOut(p / 0.55) * 1.65;
      else if (p < 0.88) angle = -2.75 + easeInOut((p - 0.55) / 0.33) * 2.4;
      else angle = -0.35 - ((p - 0.88) / 0.12) * 0.75;
      const impact = p > 0.84 && p < 0.96 ? Math.sin(((p - 0.84) / 0.12) * Math.PI) : 0;
      rightArm.rotation.x = angle;
      rightArm.rotation.z = -0.08;
      leftArm.rotation.x = -0.55;
      leftArm.rotation.z = -0.28;
      body.rotation.x = 0.06 + impact * 0.14;
      head.rotation.x = 0.1;
      tiltItem(rig, pose === 'pickaxe' ? 1.15 - angle : -angle - 0.1);
      break;
    }
    case 'device': {
      body.position.y = -0.26 + Math.sin(t * 19) * 0.02;
      body.rotation.x = 0.22;
      leftArm.rotation.x = -1.2 + Math.sin(t * 18) * 0.04;
      leftArm.rotation.z = 0.16;
      rightArm.rotation.x = -1.2 + Math.sin(t * 19 + 1) * 0.04;
      rightArm.rotation.z = -0.16;
      head.rotation.x = 0.2;
      uprightItem(rig);
      break;
    }
    case 'weld': {
      body.position.y = -0.22 + Math.sin(t * 20) * 0.015;
      body.rotation.x = 0.3;
      rightArm.rotation.x = -1.25 + Math.sin(t * 17) * 0.07;
      rightArm.rotation.z = -0.2;
      leftArm.rotation.x = -1.15;
      leftArm.rotation.z = 0.25;
      head.rotation.x = 0.15;
      tiltItem(rig, 1.15 - rightArm.rotation.x);
      break;
    }
    case 'wrench': {
      body.position.y = -0.1;
      body.rotation.x = 0.18;
      rightArm.rotation.x = -1.3 + Math.sin(t * 6) * 0.25;
      rightArm.rotation.z = -0.15 + Math.sin(t * 6 + 1) * 0.2;
      leftArm.rotation.x = -1.0;
      head.rotation.x = 0.12;
      tiltItem(rig, -rightArm.rotation.x + Math.sin(t * 6) * 0.1);
      break;
    }
    case 'paint': {
      const stroke = Math.sin(t * 7.5);
      body.rotation.z = Math.sin(t * 3.75) * 0.04;
      rightArm.rotation.x = -1.55 + stroke * 0.5;
      rightArm.rotation.z = -0.2 + Math.sin(t * 3.75) * 0.2;
      leftArm.rotation.x = -0.3 + stroke * 0.1;
      head.rotation.x = -0.05;
      tiltItem(rig, -rightArm.rotation.x + stroke * 0.1);
      break;
    }
    case 'cheer': {
      body.position.y = Math.abs(Math.sin(t * 3.2)) * 0.08;
      body.rotation.z = Math.sin(t * 1.2) * 0.05;
      // Рука поднята вверх и отведена в сторону, чтобы тост было видно спереди.
      rightArm.rotation.x = -2.45 + Math.sin(t * 3.2) * 0.12;
      rightArm.rotation.z = 0.62;
      leftArm.rotation.x = -0.2 + Math.sin(t * 2.5) * 0.05;
      leftArm.rotation.z = 0.2;
      head.rotation.y = Math.sin(t * 1.1) * 0.25;
      head.rotation.x = -0.05;
      uprightItem(rig);
      break;
    }
    case 'clap': {
      body.position.y = Math.abs(Math.sin(t * 5.2)) * 0.5;
      body.rotation.z = Math.sin(t * 5.2) * 0.05;
      const clap = Math.sin(t * 13);
      rightArm.rotation.x = -2.45 + Math.sin(t * 10.4) * 0.12;
      rightArm.rotation.z = -0.3 + clap * 0.18;
      leftArm.rotation.x = -2.45 - Math.sin(t * 10.4) * 0.12;
      leftArm.rotation.z = 0.3 - clap * 0.18;
      head.rotation.x = -0.15;
      uprightItem(rig);
      break;
    }
    case 'dance': {
      const beat = t * 5.4;
      const s = Math.sin(beat);
      body.position.y = Math.abs(s) * 0.3;
      body.rotation.z = Math.sin(t * 2.7) * 0.16;
      body.rotation.y = Math.sin(t * 2.7) * 0.15;
      rightArm.rotation.x = -2.3 + s * 0.5;
      rightArm.rotation.z = 0.35;
      leftArm.rotation.x = -2.3 - s * 0.5;
      leftArm.rotation.z = -0.35;
      head.rotation.z = Math.sin(t * 2.7) * 0.1;
      leftLeg.rotation.x = s * 0.25;
      rightLeg.rotation.x = -s * 0.25;
      uprightItem(rig);
      break;
    }
    case 'panic': {
      body.position.y = -0.28 + Math.sin(t * 26) * 0.03;
      body.rotation.x = -0.06;
      leftArm.rotation.x = -2.55 + Math.sin(t * 22) * 0.12;
      leftArm.rotation.z = 0.55;
      rightArm.rotation.x = -2.55 - Math.sin(t * 22) * 0.12;
      rightArm.rotation.z = -0.55;
      head.rotation.y = Math.sin(t * 20) * 0.18;
      uprightItem(rig);
      break;
    }
    case 'faint': {
      // Перегрев на ×4: лежит на спине, мелко дёргается, руки и ноги подрагивают.
      const jerk = Math.sin(t * 21) * Math.sin(t * 7.7);
      body.position.y = 0.36 + Math.abs(jerk) * 0.04;
      body.rotation.x = -1.4 + jerk * 0.05;
      body.rotation.z = Math.sin(t * 3.1) * 0.05;
      leftLeg.rotation.x = -0.2 + Math.sin(t * 15) * 0.2;
      rightLeg.rotation.x = -0.15 - Math.sin(t * 13.5) * 0.22;
      leftArm.rotation.x = -0.2 + Math.sin(t * 17) * 0.3;
      leftArm.rotation.z = 0.75;
      rightArm.rotation.x = -0.15 + Math.sin(t * 19 + 1.3) * 0.32;
      rightArm.rotation.z = -0.75;
      head.rotation.x = -0.1 + Math.sin(t * 11) * 0.1;
      head.rotation.z = Math.sin(t * 5.2) * 0.16;
      tiltItem(rig, 1.4);
      break;
    }
    case 'drink': {
      // Пир у бочонка: покачивается, поднимает кружку и отхлёбывает.
      const cycle = (t * 0.85) % 1;
      let raise: number;
      if (cycle < 0.22) raise = easeInOut(cycle / 0.22);
      else if (cycle < 0.58) raise = 1;
      else if (cycle < 0.86) raise = 1 - easeInOut((cycle - 0.58) / 0.28);
      else raise = 0;
      body.position.y = Math.sin(t * 2.4) * 0.04;
      body.position.x = Math.sin(t * 1.3) * 0.12;
      body.rotation.z = Math.sin(t * 1.7) * 0.07;
      body.rotation.x = 0.04 + raise * 0.1;
      head.rotation.x = -0.03 + raise * 0.16 + Math.sin(t * 2.1) * 0.04;
      head.rotation.z = Math.sin(t * 1.4) * 0.1;
      rightArm.rotation.x = -1.15 - raise * 1.0;
      rightArm.rotation.z = 0.32;
      leftArm.rotation.x = -0.25 + Math.sin(t * 2.2) * 0.1;
      leftArm.rotation.z = 0.24;
      if (rig.mugItem) rig.mugItem.rotation.x = raise * 0.9;
      break;
    }
    case 'jump': {
      // Клик по герою: короткий радостный подскок с поднятыми руками.
      // t — время с начала подскока (сек, реальное).
      const k = Math.min(1, Math.max(0, t / CLICKS.heroJumpSeconds));
      const hop = Math.sin(k * Math.PI);
      body.position.y = hop * CLICKS.heroJumpHeight;
      body.rotation.x = 0.04 - hop * 0.08;
      body.rotation.z = Math.sin(k * Math.PI * 2) * 0.08;
      leftArm.rotation.x = -0.3 - hop * 2.1;
      leftArm.rotation.z = 0.35 + hop * 0.3;
      rightArm.rotation.x = -0.3 - hop * 2.1;
      rightArm.rotation.z = -0.35 - hop * 0.3;
      leftLeg.rotation.x = hop * 0.35;
      rightLeg.rotation.x = -hop * 0.35;
      head.rotation.x = -hop * 0.18;
      uprightItem(rig);
      break;
    }
    case 'awe': {
      body.position.y = Math.sin(t * 1.8) * 0.03;
      body.rotation.x = 0.05;
      leftArm.rotation.x = 0.08;
      rightArm.rotation.x = 0.08;
      head.rotation.x = -0.24;
      uprightItem(rig);
      break;
    }
    case 'smug': {
      body.position.y = Math.sin(t * 2) * 0.03;
      leftArm.rotation.z = -0.5;
      leftArm.rotation.x = 0.25;
      rightArm.rotation.x = -2.55 + Math.sin(t * 2) * 0.04;
      rightArm.rotation.z = 0.25;
      head.rotation.x = 0.08 + Math.max(0, Math.sin(t * 4.5)) * 0.22;
      tiltItem(rig, -rightArm.rotation.x - 0.4);
      break;
    }
  }

  // Моргание примерно раз в 3,6 с (в панике глаза широко открыты, в перегреве — закрыты).
  // При prefers-reduced-motion моргание отключаем — глаза всегда открыты.
  const blinking = !REDUCED_MOTION && pose !== 'panic' && pose !== 'sitPanic' && t % 3.6 < 0.13;
  const blink = pose === 'faint' || blinking ? 0.12 : 1;
  for (const eye of rig.eyeGroups) eye.scale.y = blink;
}
