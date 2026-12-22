/**
 * Маршруты команды по waypoint-точкам (init.md §6, этап 3).
 * Физики и коллизий нет — граф лишь помогает обегать крупные объекты
 * (ракету с бригадой, ёлку, офис, снеговика, кофе-поинт, BACKLOG, свалку, бочки),
 * чтобы аналитики с письмами и PO не пробегали сквозь ракету, ёлку и забор.
 */
import { LAYOUT, TEAM_SPOTS } from './diorama/layout';

export interface RouteStop {
  readonly x: number;
  readonly z: number;
}

export type RouteNodeId =
  | 'officeFront'
  | 'rightLane'
  | 'snowman'
  | 'entrance'
  | 'entranceGate'
  | 'frontTree'
  | 'frontCenter'
  | 'coffeeLane'
  | 'barrelTop'
  | 'barrelLeft'
  | 'corridor'
  | 'drop'
  | 'backlogLeft'
  | 'frontLeft'
  | 'leftLane'
  | 'scrap'
  | 'padFront'
  | 'behindRight'
  | 'web2';

interface GraphNode extends RouteStop {
  readonly id: RouteNodeId;
}

/** Опорные точки территории: идея-точки, коридор к BACKLOG и обходы препятствий. */
const NODES: readonly GraphNode[] = [
  { id: 'officeFront', x: 11.2, z: -7.6 },
  { id: 'rightLane', x: 12.4, z: 2.8 },
  { id: 'snowman', x: 11.6, z: 5.6 },
  { id: 'entrance', x: 14.6, z: 11.8 },
  { id: 'entranceGate', x: 11.4, z: 10.2 },
  { id: 'frontTree', x: 4.6, z: 3.6 },
  { id: 'frontCenter', x: 3.2, z: 8.2 },
  { id: 'coffeeLane', x: 1.8, z: 10.2 },
  { id: 'barrelTop', x: -1.4, z: 7.2 },
  { id: 'barrelLeft', x: -3.2, z: 6.2 },
  { id: 'corridor', x: 0.2, z: 15.2 },
  { id: 'drop', x: TEAM_SPOTS.backlogDrop.x, z: TEAM_SPOTS.backlogDrop.z },
  { id: 'backlogLeft', x: -6.4, z: 15.2 },
  { id: 'frontLeft', x: -9.2, z: 13.6 },
  { id: 'leftLane', x: -8.8, z: 7.4 },
  { id: 'scrap', x: -14.6, z: 1.2 },
  { id: 'padFront', x: 0.9, z: 0.4 },
  { id: 'behindRight', x: 1.6, z: -6.2 },
  { id: 'web2', x: -15.6, z: -14.6 },
];

/** Идея-точки, куда аналитики бегают за письмами (порядок обхода — по кругу). */
export const IDEA_SPOTS: readonly { readonly id: RouteNodeId; readonly x: number; readonly z: number }[] = [
  'officeFront',
  'frontTree',
  'snowman',
  'entrance',
  'scrap',
  'frontLeft',
  'coffeeLane',
  'web2',
].flatMap((id) => {
  const node = NODES.find((item) => item.id === id);
  return node ? [{ id: node.id, x: node.x, z: node.z }] : [];
});

/**
 * Крупные объекты, сквозь которые не ходим (уже с запасом на габарит чиби):
 * круг — вокруг округлых объектов, прямоугольник — вокруг коробок и столов.
 */
type Obstacle =
  | { readonly kind: 'circle'; readonly x: number; readonly z: number; readonly r: number }
  | { readonly kind: 'rect'; readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };

const OBSTACLES: readonly Obstacle[] = [
  // Площадка, ракета и бригада на кольце вокруг неё.
  { kind: 'circle', x: LAYOUT.repairPad.x, z: LAYOUT.repairPad.z, r: 5.0 },
  // Ёлка с подарками, мандаринами и оливье.
  { kind: 'circle', x: LAYOUT.tree.x, z: LAYOUT.tree.z, r: 2.7 },
  // Постамент офиса PO (с лестницей).
  { kind: 'rect', minX: 10.9, maxX: 17.9, minZ: -16.5, maxZ: -10.3 },
  // Пивной бочонок слева от офиса PO.
  { kind: 'circle', x: LAYOUT.beerKeg.x, z: LAYOUT.beerKeg.z, r: 1.15 },
  // Снеговик с руками-ветками.
  { kind: 'circle', x: LAYOUT.snowman.x, z: LAYOUT.snowman.z, r: 1.85 },
  // Кофе-поинт.
  { kind: 'rect', minX: 1.6, maxX: 5.6, minZ: 11.95, maxZ: 14.05 },
  // Доска burn-down на ножке.
  { kind: 'rect', minX: 5.25, maxX: 8.15, minZ: 11.6, maxZ: 12.8 },
  // Ящик BACKLOG.
  { kind: 'rect', minX: -5.52, maxX: -2.08, minZ: 10.68, maxZ: 14.12 },
  // Свалка запчастей.
  { kind: 'rect', minX: -17.9, maxX: -11.5, minZ: 2.1, maxZ: 7.5 },
  // Ракета «marketplace» в левом ближнем углу (крупнее прежней) и увеличенный луноход «tariff» правее неё.
  { kind: 'circle', x: LAYOUT.marketplace.x, z: LAYOUT.marketplace.z, r: 2.6 },
  { kind: 'circle', x: LAYOUT.tariff.x, z: LAYOUT.tariff.z, r: 2.7 },
  // Бочки у площадки.
  { kind: 'rect', minX: -2.3, maxX: 0.86, minZ: 2.5, maxZ: 5.42 },
];

/** Пересекает ли отрезок A→B отрезок C→D (ориентации и границы). */
function segmentsIntersect(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): boolean {
  const d1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  const d2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
  const d3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx);
  const d4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return false;
}

/** Лежит ли точка внутри прямоугольника (с учётом границ). */
function pointInRect(x: number, z: number, rect: Extract<Obstacle, { kind: 'rect' }>): boolean {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

/** Задевает ли отрезок A→B прямоугольное препятствие. */
function hitsRect(ax: number, az: number, bx: number, bz: number, rect: Extract<Obstacle, { kind: 'rect' }>): boolean {
  if (pointInRect(ax, az, rect) || pointInRect(bx, bz, rect)) return true;
  return (
    segmentsIntersect(ax, az, bx, bz, rect.minX, rect.minZ, rect.maxX, rect.minZ) ||
    segmentsIntersect(ax, az, bx, bz, rect.maxX, rect.minZ, rect.maxX, rect.maxZ) ||
    segmentsIntersect(ax, az, bx, bz, rect.maxX, rect.maxZ, rect.minX, rect.maxZ) ||
    segmentsIntersect(ax, az, bx, bz, rect.minX, rect.maxZ, rect.minX, rect.minZ)
  );
}

function obstacleDistance(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obstacle: { readonly x: number; readonly z: number },
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const raw = lengthSq === 0 ? 0 : ((obstacle.x - ax) * dx + (obstacle.z - az) * dz) / lengthSq;
  const t = Math.min(1, Math.max(0, raw));
  return Math.hypot(obstacle.x - (ax + dx * t), obstacle.z - (az + dz * t));
}

/** Свободен ли прямой отрезок между точками (не задевает препятствия). */
function isClear(ax: number, az: number, bx: number, bz: number): boolean {
  for (const obstacle of OBSTACLES) {
    if (obstacle.kind === 'circle') {
      if (obstacleDistance(ax, az, bx, bz, obstacle) < obstacle.r) return false;
    } else if (hitsRect(ax, az, bx, bz, obstacle)) {
      return false;
    }
  }
  return true;
}

interface DijkstraResult {
  readonly dist: readonly number[];
  readonly prev: readonly number[];
}

/** Волновой поиск от точки старта по видимым опорным точкам (старт — «виртуальный» узел). */
function runDijkstra(fromX: number, fromZ: number): DijkstraResult {
  const count = NODES.length;
  const dist: number[] = new Array<number>(count).fill(Number.POSITIVE_INFINITY);
  const prev: number[] = new Array<number>(count).fill(-1);
  const done: boolean[] = new Array<boolean>(count).fill(false);

  for (let i = 0; i < count; i += 1) {
    const node = NODES[i];
    if (node && isClear(fromX, fromZ, node.x, node.z)) {
      dist[i] = Math.hypot(node.x - fromX, node.z - fromZ);
    }
  }

  for (let step = 0; step < count; step += 1) {
    let best = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < count; i += 1) {
      if (done[i]) continue;
      const value = dist[i] ?? Number.POSITIVE_INFINITY;
      if (value < bestDist) {
        bestDist = value;
        best = i;
      }
    }
    if (best < 0) break;
    done[best] = true;
    const from = NODES[best];
    if (!from) continue;
    for (let j = 0; j < count; j += 1) {
      if (done[j]) continue;
      const to = NODES[j];
      if (!to || !isClear(from.x, from.z, to.x, to.z)) continue;
      const candidate = bestDist + Math.hypot(to.x - from.x, to.z - from.z);
      if (candidate < (dist[j] ?? Number.POSITIVE_INFINITY)) {
        dist[j] = candidate;
        prev[j] = best;
      }
    }
  }

  return { dist, prev };
}

/** Восстанавливает маршрут до узла nodeIndex (без стартовой точки). */
function reconstruct(fromX: number, fromZ: number, nodeIndex: number, prev: readonly number[]): RouteStop[] {
  const chain: number[] = [];
  let cursor = nodeIndex;
  while (cursor >= 0) {
    chain.push(cursor);
    cursor = prev[cursor] ?? -1;
  }
  chain.reverse();
  const route: RouteStop[] = [];
  for (const index of chain) {
    const node = NODES[index];
    if (!node) continue;
    if (Math.hypot(node.x - fromX, node.z - fromZ) < 0.05) continue;
    route.push({ x: node.x, z: node.z });
  }
  return route;
}

/**
 * Кратчайший маршрут по графу опорных точек от (fromX, fromZ) до узла toId.
 * Возвращает список waypoint-точек (последняя — цель); пустой список, если уже на месте.
 */
export function planRoute(fromX: number, fromZ: number, toId: RouteNodeId): RouteStop[] {
  const targetIndex = NODES.findIndex((node) => node.id === toId);
  if (targetIndex < 0) return [];
  const { dist, prev } = runDijkstra(fromX, fromZ);
  if (!Number.isFinite(dist[targetIndex] ?? Number.POSITIVE_INFINITY)) {
    const target = NODES[targetIndex];
    return target ? [{ x: target.x, z: target.z }] : [];
  }
  return reconstruct(fromX, fromZ, targetIndex, prev);
}

/** Свободна ли точка (не внутри препятствия и не на его границе). */
export function isFreePoint(x: number, z: number): boolean {
  return isClear(x, z, x, z);
}

/** Если старт оказался внутри препятствия (например, на кольце у ракеты) — выводим наружу. */
function escapeFromObstacles(x: number, z: number): RouteStop {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 4; pass += 1) {
    let moved = false;
    for (const obstacle of OBSTACLES) {
      if (obstacle.kind === 'circle') {
        const dx = px - obstacle.x;
        const dz = pz - obstacle.z;
        const dist = Math.hypot(dx, dz);
        if (dist < obstacle.r + 0.12) {
          const ux = dist < 0.001 ? 1 : dx / dist;
          const uz = dist < 0.001 ? 0 : dz / dist;
          px = obstacle.x + ux * (obstacle.r + 0.12);
          pz = obstacle.z + uz * (obstacle.r + 0.12);
          moved = true;
        }
      } else if (pointInRect(px, pz, obstacle)) {
        const pad = 0.12;
        const dl = px - obstacle.minX;
        const dr = obstacle.maxX - px;
        const dt = pz - obstacle.minZ;
        const db = obstacle.maxZ - pz;
        const min = Math.min(dl, dr, dt, db);
        if (min === dl) px = obstacle.minX - pad;
        else if (min === dr) px = obstacle.maxX + pad;
        else if (min === dt) pz = obstacle.minZ - pad;
        else pz = obstacle.maxZ + pad;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { x: px, z: pz };
}

/**
 * Маршрут до произвольной точки (tx, tz): по прямой, если она свободна,
 * иначе — по графу до ближайшей видимой опорной точки и от неё к цели.
 * Если старт внутри препятствия, сначала выводим его наружу.
 */
export function planRouteTo(fromX: number, fromZ: number, toX: number, toZ: number): RouteStop[] {
  if (Math.hypot(toX - fromX, toZ - fromZ) < 0.05) return [];
  if (isClear(fromX, fromZ, toX, toZ)) return [{ x: toX, z: toZ }];

  const escaped = escapeFromObstacles(fromX, fromZ);
  const prefix: RouteStop[] = Math.hypot(escaped.x - fromX, escaped.z - fromZ) > 0.02 ? [escaped] : [];
  if (prefix.length > 0 && isClear(escaped.x, escaped.z, toX, toZ)) {
    return [...prefix, { x: toX, z: toZ }];
  }

  const { dist, prev } = runDijkstra(escaped.x, escaped.z);
  let bestCost = Number.POSITIVE_INFINITY;
  let bestIndex = -1;
  for (let i = 0; i < NODES.length; i += 1) {
    const node = NODES[i];
    const value = dist[i] ?? Number.POSITIVE_INFINITY;
    if (!node || !Number.isFinite(value)) continue;
    if (!isClear(node.x, node.z, toX, toZ)) continue;
    const cost = value + Math.hypot(toX - node.x, toZ - node.z);
    if (cost < bestCost) {
      bestCost = cost;
      bestIndex = i;
    }
  }
  if (bestIndex < 0) return [...prefix, { x: toX, z: toZ }];
  const route = reconstruct(escaped.x, escaped.z, bestIndex, prev);
  route.push({ x: toX, z: toZ });
  return [...prefix, ...route];
}
