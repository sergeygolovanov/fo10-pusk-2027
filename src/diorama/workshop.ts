/**
 * E. Ящик BACKLOG, I. Кофе-поинт, G. Вход/КПП «ФО10 →», H. угол «web2», снеговик.
 * init.md §5, §10, §14.
 */
import * as THREE from 'three';
import { DIORAMA_TEXTS, PALETTE } from '../data';
import { createCanvasTexture, drawLabel, type LabelStyle } from '../labels';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { LAYOUT } from './layout';

function drawSnowmanFace(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  // Глаза.
  ctx.fillStyle = '#1c2233';
  for (const cx of [0.36, 0.64]) {
    ctx.beginPath();
    ctx.arc(cx * w, 0.4 * h, w * 0.065, 0, Math.PI * 2);
    ctx.fill();
  }
  // Морковка.
  ctx.fillStyle = '#f08a3c';
  ctx.beginPath();
  ctx.moveTo(0.5 * w, 0.46 * h);
  ctx.lineTo(0.5 * w + w * 0.1, 0.6 * h);
  ctx.lineTo(0.5 * w, 0.66 * h);
  ctx.closePath();
  ctx.fill();
  // Уголёчки-улыбка.
  ctx.fillStyle = '#1c2233';
  for (const [cx, cy] of [
    [0.34, 0.74],
    [0.42, 0.8],
    [0.5, 0.82],
    [0.58, 0.8],
    [0.66, 0.74],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx * w, cy * h, w * 0.028, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** E. Деревянный ящик BACKLOG с торчащими письмами-идеями и табличкой. */
export function buildBacklog(kit: Kit): void {
  const { x, z } = LAYOUT.backlog;
  const size = 0.26;
  const half = 4; // 9×9 вокселей ≈ 2,34
  const crate: Voxel[] = [];

  for (let gy = 0; gy < 7; gy += 1) {
    for (let ix = -half; ix <= half; ix += 1) {
      for (let iz = -half; iz <= half; iz += 1) {
        const edgeX = Math.abs(ix) === half;
        const edgeZ = Math.abs(iz) === half;
        if (!edgeX && !edgeZ) continue;
        const frame = (edgeX && edgeZ) || gy === 0 || gy === 6;
        crate.push({
          x: ix,
          y: gy + 0.5,
          z: iz,
          color: frame ? PALETTE.woodDark : PALETTE.wood,
        });
      }
    }
  }

  // Письма-идеи торчат из ящика.
  const papers: readonly (readonly [number, number, number, number])[] = [
    [-2, 7, 0, PALETTE.cream],
    [0, 7, 1, PALETTE.warm],
    [2, 7, -1, PALETTE.snow],
    [-1, 7, -2, PALETTE.pink],
    [1, 8, 0, PALETTE.cyan],
    [-1, 8, 1, PALETTE.cream],
    [0, 9, -1, PALETTE.warm],
    [2, 8, 1, PALETTE.snow],
  ];
  for (const [gx, gy, gz, color] of papers) {
    crate.push({ x: gx, y: gy + 0.5, z: gz, color });
  }

  kit.voxels(crate, size, x, 0, z);

  const style: LabelStyle = {
    width: 384,
    height: 112,
    background: '#f6ead2',
    color: '#2c3448',
    border: '#5e3b26',
    fontSize: 56,
  };
  const texture = createCanvasTexture(384, 112, (ctx, w, h) => drawLabel(ctx, w, h, DIORAMA_TEXTS.backlog, style));
  const width = 1.9;
  kit.labelMesh(texture, width, width * (112 / 384), x, 0.92, z + (half + 0.5) * size + 0.02);
}

/** I. Кофе-поинт: стол, кулер, чайник, кружки и коробка печенья. */
export function buildCoffee(kit: Kit): void {
  const { x, z } = LAYOUT.coffee;
  const size = 0.16;
  const list: Voxel[] = [];
  const put = (gx: number, gy: number, gz: number, color: number): void => {
    list.push({ x: gx, y: gy + 0.5, z: gz, color });
  };

  // Столешница с заплатками снега и ножки.
  for (let gx = -9; gx <= 9; gx += 1) {
    for (let gz = -3; gz <= 3; gz += 1) {
      const snowPatch = (gx * 3 + gz * 5 + 60) % 11 === 0;
      put(gx, 5, gz, snowPatch ? PALETTE.snow : (gz + 3) % 2 === 0 ? PALETTE.wood : PALETTE.woodDark);
    }
  }
  for (const lx of [-8, 8]) {
    for (const lz of [-2, 2]) {
      for (let gy = 0; gy <= 4; gy += 1) put(lx, gy, lz, PALETTE.woodDark);
    }
  }

  // Кулер: белый корпус, голубая бутыль, крышка.
  for (let gx = -7; gx <= -5; gx += 1) {
    for (let gz = -1; gz <= 1; gz += 1) {
      for (let gy = 6; gy <= 8; gy += 1) put(gx, gy, gz, PALETTE.snow);
      for (let gy = 9; gy <= 12; gy += 1) put(gx, gy, gz, PALETTE.ice);
    }
  }
  put(-6, 13, 0, PALETTE.cyan);

  // Чайник: тёмный корпус, носик, крышка, ручка.
  for (let gx = 1; gx <= 3; gx += 1) {
    for (let gz = -1; gz <= 0; gz += 1) put(gx, 6, gz, PALETTE.metalDark);
  }
  put(4, 6, 0, PALETTE.metal);
  put(2, 7, 0, PALETTE.metalLight);
  put(0, 6, 0, PALETTE.metalDark);

  // Кружки и коробка печенья.
  put(5, 6, 0, PALETTE.red);
  put(6, 6, 1, PALETTE.cyan);
  put(7, 6, -1, PALETTE.pink);
  for (let gx = -3; gx <= -1; gx += 1) {
    for (let gz = 2; gz <= 3; gz += 1) put(gx, 6, gz, (gx + gz) & 1 ? PALETTE.cream : PALETTE.warm);
  }
  put(-2, 7, 2, PALETTE.orange);

  kit.voxels(list, size, x, 0, z);
}

/** G. Вход/КПП: арка с вывеской «ФО10 →», фонарики и следы на снегу. */
export function buildEntrance(kit: Kit): void {
  const { x, z } = LAYOUT.entrance;
  const size = 0.3;
  const gate: Voxel[] = [];
  const push = (gx: number, gy: number, gz: number, color: number, glow = false): void => {
    gate.push({ x: gx, y: gy + 0.5, z: gz, color, glow });
  };

  // Столбы арки.
  for (const side of [-1, 1] as const) {
    for (const gx of [side * 5, side * 6]) {
      for (const gz of [-1, 0]) {
        for (let gy = 0; gy <= 10; gy += 1) {
          push(gx, gy, gz, gy % 3 === 0 ? PALETTE.woodDark : PALETTE.wood);
        }
      }
    }
  }
  // Перекладина и снег на ней.
  for (let gx = -6; gx <= 6; gx += 1) {
    for (const gz of [-1, 0]) {
      push(gx, 11, gz, PALETTE.woodDark);
      push(gx, 12, gz, PALETTE.wood);
      push(gx, 13, gz, PALETTE.snow);
    }
  }
  // Тёплые фонарики под перекладиной.
  push(-3, 10, 0, PALETTE.gold, true);
  push(3, 10, 0, PALETTE.gold, true);

  kit.voxels(gate, size, x, 0, z);

  // Вывеска «ФО10 →».
  const style: LabelStyle = {
    width: 384,
    height: 112,
    background: '#f2c14e',
    color: '#1c2233',
    border: '#f08a3c',
    fontSize: 58,
  };
  const texture = createCanvasTexture(384, 112, (ctx, w, h) => drawLabel(ctx, w, h, DIORAMA_TEXTS.entrance, style));
  kit.labelMesh(texture, 2.4, 2.4 * (112 / 384), x, 3.62, z + 0.17);

  // Следы на снегу: цепочка от арки в сторону сцены (один InstancedMesh).
  const prints = 12;
  const from = new THREE.Vector2(x, z);
  const to = new THREE.Vector2(8.1, 9.6);
  const direction = to.clone().sub(from);
  const length = direction.length();
  direction.divideScalar(length);
  const perpendicular = new THREE.Vector2(-direction.y, direction.x);
  const yaw = Math.atan2(-direction.x, -direction.y);

  const geometry = new THREE.PlaneGeometry(0.34, 0.52);
  const material = new THREE.MeshBasicMaterial({
    color: 0x9fb3dc,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, prints);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
  const position = new THREE.Vector3();
  const unitScale = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < prints; i += 1) {
    const along = 1.9 + i * 0.72;
    const side = i % 2 === 0 ? 0.2 : -0.2;
    position.set(
      from.x + direction.x * along + perpendicular.x * side,
      0.015,
      from.y + direction.y * along + perpendicular.y * side,
    );
    matrix.compose(position, quaternion, unitScale);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.name = 'footprints';
  kit.group.add(mesh);
  kit.track(() => {
    mesh.removeFromParent();
    mesh.dispose();
    geometry.dispose();
    material.dispose();
  });
}

/** H. Угол «web2»: старая табличка, прислонённая к забору, в снегу и паутинке. */
export function buildWeb2(kit: Kit): void {
  const wx = LAYOUT.web2.x;
  const wz = LAYOUT.web2.z - 0.35;
  const board = kit.box(kit.matte(PALETTE.woodDark, 0.94), 2.7, 1.5, 0.16, wx, 0.82, wz);
  board.rotation.x = -0.2;

  const style: LabelStyle = {
    width: 256,
    height: 128,
    background: '#e9dfc7',
    color: '#2c3448',
    border: '#5e3b26',
    fontSize: 62,
    overlay: (ctx, w, h) => {
      // Паутинка в правом верхнем углу.
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      const ox = w - 10;
      const oy = 10;
      for (let i = 0; i <= 4; i += 1) {
        const angle = (Math.PI / 2) * (i / 4);
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox - Math.cos(angle) * w * 0.3, oy + Math.sin(angle) * h * 0.62);
        ctx.stroke();
      }
      for (const radius of [0.3, 0.55, 0.8]) {
        ctx.beginPath();
        ctx.arc(ox, oy, w * 0.3 * radius, Math.PI * 0.5, Math.PI);
        ctx.stroke();
      }
    },
  };
  const texture = createCanvasTexture(256, 128, (ctx, w, h) => drawLabel(ctx, w, h, DIORAMA_TEXTS.web2, style));
  const label = kit.labelMesh(texture, 2.5, 1.25, wx, 0.82, wz);
  board.add(label);
  label.position.set(0, 0, 0.1);
}

/**
 * Табличка команды на заборе: та же доска с кремовой плашкой, что и у «web2»,
 * но без паутинки — висит на заборе между «+15%» и ракетой.
 */
export function buildTeamPlate(kit: Kit): void {
  const { x, y, z } = LAYOUT.fencePlate;
  const board = kit.box(kit.matte(PALETTE.woodDark, 0.94), 2.7, 1.5, 0.16, x, y, z);
  board.rotation.x = -0.06;

  const style: LabelStyle = {
    width: 256,
    height: 128,
    background: '#e9dfc7',
    color: '#2c3448',
    border: '#5e3b26',
    fontSize: 62,
  };
  const texture = createCanvasTexture(256, 128, (ctx, w, h) =>
    drawLabel(ctx, w, h, DIORAMA_TEXTS.teamPlate, style),
  );
  const label = kit.labelMesh(texture, 2.5, 1.25, x, y, z);
  board.add(label);
  label.position.set(0, 0, 0.1);

  // Две тёмные планки-крепления между доской и забором.
  const bracketMat = kit.matte(PALETTE.metalDark, 0.8, 0.3);
  kit.box(bracketMat, 0.2, 1.35, 0.22, x - 0.9, y, z - 0.14);
  kit.box(bracketMat, 0.2, 1.35, 0.22, x + 0.9, y, z - 0.14);
}

/** Снеговик с ведром-шляпой, пуговицами, руками-ветками и лицом на CanvasTexture. */
export interface SnowmanHandle {
  /** Прячет/показывает снеговика: он превращается в снежный ком и возвращается после аварии. */
  setVisible(visible: boolean): void;
  /** Позиция снеговика в мире (для прокси и точки старта кома). */
  readonly position: { readonly x: number; readonly z: number };
}

export function buildSnowman(kit: Kit): SnowmanHandle {
  const { x, z } = LAYOUT.snowman;
  const size = 0.28;
  const list: Voxel[] = [];

  const addLayer = (gy: number, radius: number, color: number): void => {
    const limit = Math.ceil(radius);
    for (let dx = -limit; dx <= limit; dx += 1) {
      for (let dz = -limit; dz <= limit; dz += 1) {
        if (dx * dx + dz * dz <= radius * radius + 0.35) {
          list.push({ x: dx, y: gy + 0.5, z: dz, color });
        }
      }
    }
  };

  // Нижний, средний комы и голова.
  addLayer(0, 2.0, PALETTE.snowShade);
  addLayer(1, 2.7, PALETTE.snow);
  addLayer(2, 2.7, PALETTE.snow);
  addLayer(3, 2.0, PALETTE.snow);
  addLayer(4, 1.8, PALETTE.snow);
  addLayer(5, 2.1, PALETTE.snow);
  addLayer(6, 1.5, PALETTE.snow);
  addLayer(7, 1.4, PALETTE.snow);
  addLayer(8, 1.2, PALETTE.snow);

  // Ведро-шляпа.
  addLayer(9, 1.4, PALETTE.red);
  addLayer(10, 1.1, PALETTE.red);
  addLayer(11, 0.5, PALETTE.redDark);

  // Пуговицы и руки-ветки.
  list.push({ x: 0, y: 1.5, z: 3, color: PALETTE.ink });
  list.push({ x: 0, y: 5.5, z: 3, color: PALETTE.ink });
  for (const side of [-1, 1] as const) {
    list.push({ x: side * 3, y: 5.5, z: 0, color: PALETTE.woodDark });
    list.push({ x: side * 4, y: 5.5, z: 0, color: PALETTE.woodDark });
    list.push({ x: side * 5, y: 6.5, z: 0, color: PALETTE.woodDark });
  }

  // Всё в одну группу — чтобы прятать снеговика целиком (снежный ком, этап 12).
  const group = new THREE.Group();
  group.name = 'snowman';
  group.add(kit.voxels(list, size, x, 0, z));
  const faceTexture = createCanvasTexture(128, 96, drawSnowmanFace);
  group.add(kit.labelMesh(faceTexture, 0.75, 0.56, x, 2.26, z + 0.45));
  kit.group.add(group);

  return {
    setVisible(visible: boolean): void {
      group.visible = visible;
    },
    position: { x, z },
  };
}
