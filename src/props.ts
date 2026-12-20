/**
 * Объекты диорамы (init.md §5): основание, бокс, ёлка, забор с показателями,
 * ящик BACKLOG, свалка (PP20, tariff, marketplace), офис PO, реквизит,
 * буквы «HAPPY NEW YEAR 2027». Этап 1.
 *
 * Сейчас здесь витрина стайлгайда (этап 0) — на этапе 1 её заменит полная диорама.
 */
import * as THREE from 'three';
import { PALETTE } from './data';
import { buildVoxelMesh, disposeVoxelMesh, type Voxel } from './voxel';

const WIDTH = 13;
const DEPTH = 11;
const SNOW_HEIGHT = 0.35;
const BASE_HEIGHT = 0.6;
const POST_X = 2.85;
const POST_Z = -2.5;
const POST_HEIGHT = 5.6;
const GARLAND_SIZE = 0.42;
const GARLAND_Y = 4.65;
const LUMP_SIZE = 0.5;
const SWATCH_SIZE = 0.42;

const SWATCH_COLORS: readonly number[] = [
  PALETTE.gold,
  PALETTE.orange,
  PALETTE.red,
  PALETTE.pink,
  PALETTE.purple,
  PALETTE.blue,
  PALETTE.cyan,
  PALETTE.green,
  PALETTE.metalLight,
  PALETTE.wood,
];

const GARLAND_COLORS: readonly number[] = [
  PALETTE.gold,
  PALETTE.red,
  PALETTE.cyan,
  PALETTE.green,
  PALETTE.pink,
  PALETTE.orange,
  PALETTE.warm,
];

export interface Showcase {
  readonly group: THREE.Group;
  dispose(): void;
}

/** Витрина стайлгайда: снежный подиум, сугробы, образцы палитры и гирлянда на столбах. */
export function createShowcase(): Showcase {
  const group = new THREE.Group();
  group.name = 'showcase';

  // Срез диорамы: тёмное основание + снежная шапка (верх ровно на y = 0).
  const baseGeometry = new THREE.BoxGeometry(WIDTH + 0.3, BASE_HEIGHT, DEPTH + 0.3);
  const baseMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.dusk, roughness: 0.96 });
  const base = new THREE.Mesh(baseGeometry, baseMaterial);
  base.position.y = -SNOW_HEIGHT - BASE_HEIGHT / 2;
  group.add(base);

  const snowGeometry = new THREE.BoxGeometry(WIDTH, SNOW_HEIGHT, DEPTH);
  const snowMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.snow, roughness: 0.95 });
  const snowTop = new THREE.Mesh(snowGeometry, snowMaterial);
  snowTop.position.y = -SNOW_HEIGHT / 2;
  group.add(snowTop);

  // Сугробы по краям подиума: воксельные комья, один InstancedMesh.
  const halfW = WIDTH / 2 / LUMP_SIZE;
  const halfD = DEPTH / 2 / LUMP_SIZE;
  const lumps: Voxel[] = [];
  const addLump = (gx: number, gz: number, layers: number): void => {
    for (let layer = 0; layer < layers; layer += 1) {
      lumps.push({
        x: gx,
        y: layer + 0.5,
        z: gz,
        color: layer === layers - 1 ? PALETTE.snow : PALETTE.snowShade,
      });
    }
  };

  for (let gx = -halfW + 1; gx <= halfW - 1; gx += 1) {
    addLump(gx, -halfD + 0.4, (Math.abs(gx) + 2) % 3 === 0 ? 2 : 1);
  }
  for (let gx = -halfW + 1; gx <= halfW - 1; gx += 1) {
    if (Math.abs(gx) <= 4 && gx % 2 === 0) continue; // спереди оставляем просвет
    addLump(gx, halfD - 0.4, (gx + 13) % 4 === 0 ? 2 : 1);
  }
  for (let gz = -halfD + 2; gz <= halfD - 2; gz += 2) {
    addLump(-halfW + 0.3, gz, 1);
    addLump(halfW - 0.3, gz, 1);
  }
  const lumpsMesh = buildVoxelMesh(lumps, { voxelSize: LUMP_SIZE });
  group.add(lumpsMesh);

  // Образцы палитры у переднего края: два ряда по пять кубиков.
  const swatches: Voxel[] = SWATCH_COLORS.map((color, index) => ({
    x: index % 5,
    y: 0.5,
    z: Math.floor(index / 5),
    color,
  }));
  const swatchMesh = buildVoxelMesh(swatches, { voxelSize: SWATCH_SIZE });
  swatchMesh.position.set(3.1, 0, 3.5);
  group.add(swatchMesh);

  // Столбы гирлянды с снежными шапками.
  const postMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.9 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.snow, roughness: 0.95 });
  const postGeometry = new THREE.BoxGeometry(0.32, POST_HEIGHT, 0.32);
  const capGeometry = new THREE.BoxGeometry(0.48, 0.22, 0.48);
  for (const side of [-1, 1] as const) {
    const post = new THREE.Mesh(postGeometry, postMaterial);
    post.position.set(side * POST_X, POST_HEIGHT / 2, POST_Z);
    group.add(post);

    const cap = new THREE.Mesh(capGeometry, capMaterial);
    cap.position.set(side * POST_X, POST_HEIGHT + 0.11, POST_Z);
    group.add(cap);
  }

  // Гирлянда: 13 светящихся вокселей дугой между столбами.
  const bulbs: Voxel[] = [];
  for (let gx = -6; gx <= 6; gx += 1) {
    const sag = Math.round(2.2 * (gx / 6) ** 2);
    bulbs.push({
      x: gx,
      y: sag,
      z: 0,
      color: GARLAND_COLORS[(gx + 6) % GARLAND_COLORS.length] ?? PALETTE.gold,
      glow: true,
    });
  }
  const garland = buildVoxelMesh(bulbs, { voxelSize: GARLAND_SIZE });
  garland.position.set(0, GARLAND_Y, POST_Z);
  group.add(garland);

  function dispose(): void {
    group.removeFromParent();
    baseGeometry.dispose();
    baseMaterial.dispose();
    snowGeometry.dispose();
    snowMaterial.dispose();
    postGeometry.dispose();
    postMaterial.dispose();
    capGeometry.dispose();
    capMaterial.dispose();
    disposeVoxelMesh(lumpsMesh);
    disposeVoxelMesh(swatchMesh);
    disposeVoxelMesh(garland);
  }

  return { group, dispose };
}
