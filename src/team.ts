/**
 * Команда ФО10 — 16 воксельных чиби (init.md §6, §9): конечный автомат ролей,
 * движение по точкам без физики и привязка к фазам цикла.
 *
 * FSM: idle → walk → work → react → flee → celebrate → paint → return.
 * В MAKING/REPAIR у каждой роли своя задача (PO на созвоне, lead командует,
 * аналитики носят письма, тестеры стучат, разработчики варят, фронтендеры красят),
 * в CELEBRATE все бегут к ёлке, в FENCE — двумя рядами красят забор, в BREAK
 * прячутся (тестеры довольны), в READY замирают, в LAUNCH танцуют, в RESET
 * возвращаются на стартовые точки.
 */
import * as THREE from 'three';
import {
  applyPose,
  createCharacterBatch,
  SIT_OFFSET,
  type ChibiPose,
  type ChibiRig,
} from './characters';
import { CLICKS, FINALE, PARTY, TEAM_TUNING, TEAMMATES, type HandItem, type RoleId, type TeammateConfig } from './data';
import { LAYOUT, TEAM_SPOTS } from './diorama/layout';
import { createBlobShadowBatch } from './effects';
import type { CycleMode, GameState } from './state';
import { IDEA_SPOTS, isFreePoint, planRoute, planRouteTo, type RouteStop } from './teamRoute';

type FsmState = 'idle' | 'walk' | 'work' | 'react' | 'flee' | 'celebrate' | 'paint' | 'return';

export interface TeamMember {
  readonly id: string;
  readonly role: RoleId;
  readonly name: string;
  /** Подпись «роль (имя)» — только для карточки и hover (init.md §6). */
  readonly label: string;
  /** Текущая позиция ног в мировых координатах. */
  readonly position: THREE.Vector3;
}

export interface Team {
  readonly group: THREE.Group;
  readonly members: readonly TeamMember[];
  update(dt: number, state: Readonly<GameState>): void;
  /**
   * Пасхалки («Деплой в прод», Konami-код): временно заставить героев играть позу
   * на месте, не двигаясь по маршрутам. roles не задан — вся команда.
   */
  setOverride(pose: ChibiPose, seconds: number, roles?: readonly RoleId[]): void;
  /** Разово удивить одного героя (в него попал снежок): поза на reactSeconds. */
  react(memberIndex: number, pose?: ChibiPose, seconds?: number): void;
  /** Клик по герою: короткий радостный подскок (вне пира и override). */
  jump(memberIndex: number): void;
  /**
   * Пасхалка «Все бухать!»: все бегут к пивному бочонку, пьют и празднуют seconds секунд,
   * потом возвращаются к делам текущей фазы (смена фазы тоже прерывает пир).
   */
  startParty(seconds: number): void;
  /** Идёт ли сейчас пир у бочонка. */
  isParty(): boolean;
  dispose(): void;
}

interface Waypoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

interface Actor {
  readonly index: number;
  readonly cfg: TeammateConfig;
  readonly role: RoleId;
  readonly roleIndex: number;
  readonly rig: ChibiRig;
  readonly member: TeamMember;
  x: number;
  y: number;
  z: number;
  yaw: number;
  readonly homeX: number;
  readonly homeZ: number;
  readonly homeYaw: number;
  state: FsmState;
  pose: ChibiPose;
  animTime: number;
  timer: number;
  // производство
  spotIndex: number;
  leg: 'idea' | 'backlog';
  visit: number;
  readonly slotAngle: number;
  patrolSign: 1 | -1;
  targetAngle: number;
  dir: 1 | -1;
  // сцены и пути
  targetX: number;
  targetZ: number;
  path: Waypoint[] | null;
  pathIndex: number;
  /** Разовое удивление от снежка: сколько секунд ещё играть позу и какую. */
  reactTime: number;
  reactPose: ChibiPose;
  /** Клик по герою: время с начала подскока (сек, реальное); -1 — не прыгает. */
  jumpTime: number;
}

const PAD = LAYOUT.repairPad;

const SEAT_TOP_Y = LAYOUT.officeFloorY + 0.45;
const PO_SEAT_Y = SEAT_TOP_Y - SIT_OFFSET;
const PO_SEAT_X = TEAM_SPOTS.poSeat.x;
const PO_SEAT_Z = TEAM_SPOTS.poSeat.z;
/** PO сидит за столом, развёрнут к экрану и немного к зрителю. */
const PO_SEAT_YAW = -2.75;
const PO_CELEBRATE = TEAM_SPOTS.celebrate.po;
/** PO с тостом стоит лицом к зрителю. */
const PO_CELEBRATE_YAW = TEAM_SPOTS.celebrate.yaw;
const SEAT_SIDE = TEAM_SPOTS.poSeatSide;
const OFFICE_FRONT = TEAM_SPOTS.poOfficeFront;
const LADDER_TOP = TEAM_SPOTS.poLadderTop;
const LADDER_BOTTOM = TEAM_SPOTS.poLadderBottom;

/**
 * Ракету собирают и чинят только разработчики — они работают на кольце вокруг площадки.
 * Тестеры ракету не чинят: в производстве они обходят площадку с проверками, а в BREAK
 * подбегают к ракете и ломают её (точки атаки — во фронтальном секторе).
 */
const RING_ASSIGN = {
  tester: { breakRadius: 3.15, angles: [0.7, 1.3, 1.9] },
  developer: { radius: TEAM_SPOTS.rocketRing, angles: [0.5, 1.25, 2.35] },
} as const;

/** Фронтендеры красят не ракету, а «marketplace» — ходят у её видимого бока. */
const MARKET_PAINT = TEAM_SPOTS.marketplacePaint;

/** Маршрут QA-проверок тестеров в MAKING/REPAIR: точки на площадке вдали от ракеты. */
const TESTER_PATROL: readonly { x: number; z: number }[] = [
  { x: 4.6, z: 3.6 },
  { x: -7.8, z: 10.9 },
  { x: 7.4, z: 9.4 },
  { x: 11.2, z: 13.4 },
];
const TESTER_WORK_YAW = TEAM_SPOTS.celebrate.yaw;

const LEAD_HOME = { x: 2.2, z: 1.6 };
const LEAD_PATROL: readonly { x: number; z: number }[] = [
  { x: 10.6, z: -6.4 },
  { x: 1.4, z: -0.6 },
  { x: 0.9, z: 7.0 },
  { x: 4.2, z: 0.8 },
];

const ANALYST_HOMES: readonly { x: number; z: number }[] = [
  { x: -6.8, z: 9.8 },
  { x: -1.2, z: 11.2 },
  { x: 1.2, z: 8.4 },
  { x: -8.1, z: 8.0 },
  { x: 6.2, z: 8.6 },
  { x: -5.2, z: 16.4 },
  { x: -11.8, z: 14.8 },
];

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function ringPoint(angle: number, radius: number): { x: number; z: number } {
  return { x: PAD.x + Math.cos(angle) * radius, z: PAD.z + Math.sin(angle) * radius };
}

/** Курс «лицом к ракете» из точки (x, z). */
function padYawFrom(x: number, z: number): number {
  return Math.atan2(PAD.x - x, PAD.z - z);
}

/** Точка на окружности вокруг «marketplace» (для покраски фронтендерами). */
function marketPoint(angle: number, radius: number): { x: number; z: number } {
  return {
    x: LAYOUT.marketplace.x + Math.cos(angle) * radius,
    z: LAYOUT.marketplace.z + Math.sin(angle) * radius,
  };
}

/** Курс «лицом к marketplace» из точки (x, z). */
function marketYawFrom(x: number, z: number): number {
  return Math.atan2(LAYOUT.marketplace.x - x, LAYOUT.marketplace.z - z);
}

function yawTo(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

function nearestIndex(actor: Actor, spots: readonly { x: number; z: number }[]): number {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  spots.forEach((spot, index) => {
    const dist = Math.hypot(spot.x - actor.x, spot.z - actor.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = index;
    }
  });
  return best;
}

function slotAngleFor(role: RoleId, roleIndex: number): number {
  if (role === 'tester') return RING_ASSIGN.tester.angles[roleIndex] ?? RING_ASSIGN.tester.angles[0];
  if (role === 'developer') return RING_ASSIGN.developer.angles[roleIndex] ?? RING_ASSIGN.developer.angles[0];
  if (role === 'frontend') return MARKET_PAINT.angles[roleIndex % MARKET_PAINT.angles.length] ?? MARKET_PAINT.angles[0];
  return 0;
}

function homeSpotFor(actor: { role: RoleId; roleIndex: number }): { x: number; z: number; yaw: number } {
  const { role, roleIndex } = actor;
  if (role === 'po') return { x: PO_SEAT_X, z: PO_SEAT_Z, yaw: PO_SEAT_YAW };
  if (role === 'lead') return { x: LEAD_HOME.x, z: LEAD_HOME.z, yaw: padYawFrom(LEAD_HOME.x, LEAD_HOME.z) };
  if (role === 'analyst') {
    const home = ANALYST_HOMES[roleIndex % ANALYST_HOMES.length] ?? LEAD_HOME;
    return { x: home.x, z: home.z, yaw: yawTo(home.x, home.z, LAYOUT.backlog.x, LAYOUT.backlog.z) };
  }
  if (role === 'tester') {
    const home = TESTER_PATROL[roleIndex % TESTER_PATROL.length] ?? LEAD_HOME;
    return {
      x: home.x,
      z: home.z,
      yaw: TESTER_WORK_YAW + (hash01(roleIndex * 3.3 + 1) - 0.5) * 0.4,
    };
  }
  if (role === 'frontend') {
    const point = marketPoint(slotAngleFor('frontend', roleIndex), MARKET_PAINT.radius);
    return { x: point.x, z: point.z, yaw: marketYawFrom(point.x, point.z) };
  }
  const point = ringPoint(slotAngleFor('developer', roleIndex), RING_ASSIGN.developer.radius);
  return { x: point.x, z: point.z, yaw: padYawFrom(point.x, point.z) };
}

/**
 * Точка сбора на праздник: PO в центре, по бокам от него — крылья ближнего ряда
 * (по 4 человека), за спиной — дальний ряд в шахматном порядке. Дуги слегка
 * выгнуты, разброс детерминированный.
 */
function celebrateSpot(orderIndex: number): { x: number; z: number } {
  const { front, back, far, right, toward } = TEAM_SPOTS.celebrate;
  let bowS: number;
  let offsetS: number;
  let depthBase: number;
  if (orderIndex < front.order.length) {
    const slot = front.order[orderIndex] ?? 0;
    const wing = front.count / 2;
    const side = slot < wing ? -1 : 1;
    const rank = slot % wing;
    bowS = side * (front.inner + rank * front.spacing);
    const halfSpan = front.inner + (wing - 1) * front.spacing;
    offsetS = front.offset;
    depthBase = front.depth + front.bow * (bowS / halfSpan) ** 2;
  } else if (orderIndex < front.order.length + back.count) {
    const slot = orderIndex - front.order.length;
    const half = (back.count - 1) / 2;
    bowS = (slot - half) * back.spacing;
    const halfSpan = half * back.spacing;
    offsetS = back.offset;
    depthBase = back.depth + back.bow * (bowS / halfSpan) ** 2;
  } else {
    // Третий ряд (17-й герой): один человек за спинами, чуть в стороне от центра.
    const slot = orderIndex - front.order.length - back.count;
    const half = Math.max(0, (far.count - 1) / 2);
    bowS = (slot - half) * far.spacing;
    offsetS = far.offset;
    depthBase = far.depth;
  }
  const jitterS = (hash01(orderIndex * 3.1 + 7) - 0.5) * 0.12;
  const jitterD = (hash01(orderIndex * 5.7 + 2) - 0.5) * 0.14;
  const s = bowS + offsetS + jitterS;
  const d = depthBase + jitterD;
  return {
    x: PO_CELEBRATE.x + right[0] * s + toward[0] * d,
    z: PO_CELEBRATE.z + right[1] * s + toward[1] * d,
  };
}

/** Курс лица в празднике: к зрителю, у каждого свой лёгкий наклон. */
function celebrateFaceYaw(actor: Actor): number {
  return TEAM_SPOTS.celebrate.yaw + (hash01(actor.index * 4.7 + 1) - 0.5) * 0.28;
}

/**
 * Место у забора. Левый видимый участок (левее ёлки): в переднем ряду — тестеры
 * и разработчики, в заднем — аналитики. Правый участок (правее ёлки): впереди
 * фронтендеры «за старших», за ними PO и lead. row 0 — ближе к полотну.
 */
function fenceSlot(actor: Actor): { zone: 'left' | 'right'; row: 0 | 1; index: number } {
  const { role, roleIndex } = actor;
  if (role === 'tester') return { zone: 'left', row: 0, index: roleIndex };
  if (role === 'developer') return { zone: 'left', row: 0, index: 3 + roleIndex };
  if (role === 'analyst') return { zone: 'left', row: 1, index: roleIndex };
  if (role === 'frontend') return { zone: 'right', row: 0, index: roleIndex };
  if (role === 'po') return { zone: 'right', row: 1, index: 0 };
  return { zone: 'right', row: 1, index: 1 };
}

function fenceSpot(actor: Actor): { x: number; z: number } {
  const { rowsZ, left, right } = TEAM_SPOTS.fence;
  const slot = fenceSlot(actor);
  if (slot.zone === 'right') {
    const xs = slot.row === 0 ? right.front : right.back;
    return { x: xs[slot.index] ?? 0, z: slot.row === 0 ? rowsZ[0] : rowsZ[1] };
  }
  const step = (left.xTo - left.xFrom) / (left.count - 1);
  const x = left.xFrom + slot.index * step + (slot.row === 1 ? left.backShift : 0);
  return { x, z: slot.row === 0 ? rowsZ[0] : rowsZ[1] };
}

/** Две шеренги для танцев на запуске: все лицом к зрителю, ракета — слева-позади. */
function launchSpot(index: number): { x: number; z: number } {
  const { center, right, toward, rows } = TEAM_SPOTS.launch;
  const row = rows[index % rows.length] ?? rows[0];
  const slot = (Math.floor(index / rows.length) + Math.floor(row.count / 2)) % row.count;
  const half = (row.count - 1) / 2;
  const halfSpan = half * row.spacing;
  const baseS = (slot - half) * row.spacing;
  const jitterS = (hash01(index * 2.9 + 11) - 0.5) * 0.12;
  const jitterD = (hash01(index * 4.3 + 5) - 0.5) * 0.14;
  const s = baseS + row.offset + jitterS;
  const d = row.depth + row.bow * (baseS / halfSpan) ** 2 + jitterD;
  return {
    x: center.x + right[0] * s + toward[0] * d,
    z: center.z + right[1] * s + toward[1] * d,
  };
}

/** Курс лица на запуске: к зрителю, у каждого свой лёгкий наклон. */
function launchFaceYaw(actor: Actor): number {
  return TEAM_SPOTS.launch.yaw + (hash01(actor.index * 5.3 + 2) - 0.5) * 0.3;
}

/** 17 мест у пивного бочонка для пасхалки «Все бухать!» (четыре колонны слева от него). */
const PARTY_SPOTS: readonly { readonly x: number; readonly z: number }[] = TEAM_SPOTS.party.spots.map((spot) => ({
  x: LAYOUT.beerKeg.x + spot.dx,
  z: LAYOUT.beerKeg.z + spot.dz,
}));

function partySpot(index: number): { x: number; z: number } {
  return PARTY_SPOTS[index % PARTY_SPOTS.length] ?? { x: LAYOUT.beerKeg.x - 2.4, z: LAYOUT.beerKeg.z + 1.2 };
}

/** Курс «лицом к бочонку» из точки (x, z). */
function partyFaceYaw(actor: Actor): number {
  return Math.atan2(LAYOUT.beerKeg.x - actor.x, LAYOUT.beerKeg.z - actor.z);
}

/**
 * Поведение на запуске по времени сцены: отсчёт — все смотрят на ракету (awe);
 * осечка — тестеры ликуют, разработчики хватаются за голову; взлёт — все танцуют.
 */
function launchPoseFor(actor: Actor, modeTime: number): { pose: ChibiPose; yaw: number } {
  if (modeTime < FINALE.liftStart) {
    const yaw = padYawFrom(actor.x, actor.z);
    if (modeTime >= FINALE.misfireStart) {
      if (actor.role === 'tester') return { pose: 'cheer', yaw };
      if (actor.role === 'developer') return { pose: 'panic', yaw };
    }
    return { pose: 'awe', yaw };
  }
  return { pose: 'dance', yaw: launchFaceYaw(actor) };
}

/** Куда убежать от ракеты при поломке: радиально наружу, в свободную точку. */
function scatterPoint(actor: Actor): { x: number; z: number } {
  let dx = actor.x - PAD.x;
  let dz = actor.z - PAD.z;
  let dist = Math.hypot(dx, dz);
  if (dist < 0.05) {
    dx = 0;
    dz = 1;
    dist = 1;
  }
  const maxDist = Math.min(Math.max(dist + 2.6, 7.4), 9.5);
  for (let targetDist = maxDist; targetDist >= 5.6; targetDist -= 0.45) {
    const x = Math.min(13, Math.max(-13, PAD.x + (dx / dist) * targetDist));
    const z = Math.min(9.8, Math.max(-10.6, PAD.z + (dz / dist) * targetDist));
    if (isFreePoint(x, z)) return { x, z };
  }
  return {
    x: Math.min(13, Math.max(-13, PAD.x + (dx / dist) * 5.8)),
    z: Math.min(9.8, Math.max(-10.6, PAD.z + (dz / dist) * 5.8)),
  };
}

function toGroundPath(stops: readonly RouteStop[]): Waypoint[] {
  return stops.map((stop) => ({ x: stop.x, y: 0, z: stop.z }));
}

/** Ставит цель на земле и прокладывает к ней маршрут в обход крупных объектов. */
function setGroundTarget(actor: Actor, x: number, z: number): void {
  actor.targetX = x;
  actor.targetZ = z;
  actor.path = toGroundPath(planRouteTo(actor.x, actor.z, x, z));
  actor.pathIndex = 0;
}

/** Маршрут к точке на кольце вокруг ракеты: подходим снаружи и заходим в свой сектор. */
function setRingTarget(actor: Actor, angle: number, radius: number): void {
  const spot = ringPoint(angle, radius);
  const approach = ringPoint(angle, 5.25);
  actor.targetX = spot.x;
  actor.targetZ = spot.z;
  actor.path = toGroundPath(planRouteTo(actor.x, actor.z, approach.x, approach.z));
  actor.path.push({ x: spot.x, y: 0, z: spot.z });
  actor.pathIndex = 0;
}

/** Ведёт по маршруту на земле; true — маршрут пройден (или его нет). */
function followGroundPath(actor: Actor, speed: number, dt: number, arrive: number): boolean {
  const wp = actor.path?.[actor.pathIndex];
  if (!wp) {
    actor.path = null;
    actor.pathIndex = 0;
    return true;
  }
  if (moveToward(actor, wp.x, 0, wp.z, speed, dt, arrive)) {
    actor.pathIndex += 1;
    if (!actor.path || actor.pathIndex >= actor.path.length) {
      actor.path = null;
      actor.pathIndex = 0;
      return true;
    }
  }
  return false;
}

function inOffice(actor: Actor): boolean {
  return actor.y > 2.5;
}

/** PO на перекладинах лестницы: середина подъёма или спуска. */
function onRungs(actor: Actor): boolean {
  if (actor.y <= 0.05 || actor.y >= LAYOUT.officeFloorY - 0.05) return false;
  const midZ = (LADDER_TOP.z + LADDER_BOTTOM.z) / 2;
  return Math.abs(actor.x - LADDER_TOP.x) < 0.6 && Math.abs(actor.z - midZ) < 1.0;
}

/** Путь PO из будки (или с текущего места) к точке на земле: сиденье → лестница → маршрут. */
function poOutPath(actor: Actor, tx: number, tz: number): Waypoint[] {
  const floorY = LAYOUT.officeFloorY;
  const path: Waypoint[] = [];
  if (inOffice(actor)) {
    if (Math.hypot(actor.x - PO_SEAT_X, actor.z - PO_SEAT_Z) < 0.9) {
      path.push({ x: SEAT_SIDE.x, y: floorY, z: SEAT_SIDE.z });
    }
    path.push({ x: OFFICE_FRONT.x, y: floorY, z: OFFICE_FRONT.z });
    path.push({ x: LADDER_TOP.x, y: floorY, z: LADDER_TOP.z });
    path.push({ x: LADDER_BOTTOM.x, y: 0, z: LADDER_BOTTOM.z });
    path.push(...toGroundPath(planRouteTo(LADDER_BOTTOM.x, LADDER_BOTTOM.z, tx, tz)));
    return path;
  }
  return toGroundPath(planRouteTo(actor.x, actor.z, tx, tz));
}

/** Путь PO домой, за стол в будку (с земли, с лестницы или из будки). */
function poHomePath(actor: Actor): Waypoint[] {
  const floorY = LAYOUT.officeFloorY;
  const path: Waypoint[] = [];
  if (onRungs(actor)) {
    path.push({ x: LADDER_TOP.x, y: floorY, z: LADDER_TOP.z });
  } else if (!inOffice(actor)) {
    path.push(...toGroundPath(planRouteTo(actor.x, actor.z, LADDER_BOTTOM.x, LADDER_BOTTOM.z)));
    path.push({ x: LADDER_TOP.x, y: floorY, z: LADDER_TOP.z });
  }
  path.push({ x: OFFICE_FRONT.x, y: floorY, z: OFFICE_FRONT.z });
  path.push({ x: SEAT_SIDE.x, y: floorY, z: SEAT_SIDE.z });
  path.push({ x: PO_SEAT_X, y: PO_SEAT_Y, z: PO_SEAT_Z });
  return path;
}

function atSeat(actor: Actor): boolean {
  return inOffice(actor) && Math.hypot(actor.x - PO_SEAT_X, actor.z - PO_SEAT_Z) < 0.7;
}

function placePoAtSeat(actor: Actor): void {
  actor.x = PO_SEAT_X;
  actor.y = PO_SEAT_Y;
  actor.z = PO_SEAT_Z;
  actor.yaw = PO_SEAT_YAW;
}

function setState(actor: Actor, state: FsmState, pose: ChibiPose): void {
  if (actor.state === state && actor.pose === pose) return;
  actor.state = state;
  actor.pose = pose;
  actor.animTime = 0;
}

function turnToward(
  actor: Actor,
  targetYaw: number,
  dt: number,
  speed: number = TEAM_TUNING.turnSpeed,
): void {
  let diff = targetYaw - actor.yaw;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const maxTurn = speed * dt;
  actor.yaw += Math.abs(diff) <= maxTurn ? diff : Math.sign(diff) * maxTurn;
}

/** Шаг к точке в 3D; возвращает true по прибытии. */
function moveToward(
  actor: Actor,
  tx: number,
  ty: number,
  tz: number,
  speed: number,
  dt: number,
  arrive: number,
): boolean {
  const dx = tx - actor.x;
  const dy = ty - actor.y;
  const dz = tz - actor.z;
  const dist = Math.hypot(dx, dy, dz);
  if (Math.hypot(dx, dz) > 0.05) turnToward(actor, Math.atan2(dx, dz), dt);
  if (dist <= arrive) {
    actor.x = tx;
    actor.y = ty;
    actor.z = tz;
    return true;
  }
  const step = Math.min(dist, speed * dt);
  actor.x += (dx / dist) * step;
  actor.y += (dy / dist) * step;
  actor.z += (dz / dist) * step;
  return false;
}

function workDuration(actor: Actor): number {
  const span = TEAM_TUNING.workMax - TEAM_TUNING.workMin;
  return TEAM_TUNING.workMin + hash01(actor.index * 7.3 + actor.visit * 1.7) * span;
}

function testerPose(actor: Actor): ChibiPose {
  const item = actor.cfg.look.item;
  if (item === 'pickaxe') return 'pickaxe';
  if (item === 'device') return 'device';
  return 'hammer';
}

function developerPose(actor: Actor): ChibiPose {
  return actor.cfg.look.item === 'torch' ? 'weld' : 'wrench';
}

/** Кисть или валик для сцены покраски забора; у фронтендеров уже есть свой инструмент. */
function paintItemFor(cfg: TeammateConfig, roleIndex: number): HandItem {
  if (cfg.role === 'frontend') return 'none';
  if (cfg.role === 'analyst') return roleIndex % 2 === 0 ? 'brush' : 'roller';
  if (cfg.role === 'tester') return roleIndex === 2 ? 'brush' : 'roller';
  if (cfg.role === 'developer') return roleIndex === 1 ? 'brush' : 'roller';
  return cfg.role === 'lead' ? 'roller' : 'brush';
}

// ---------------------------------------------------------------------------
// Вход в фазы
// ---------------------------------------------------------------------------

function enterProduction(actor: Actor): void {
  if (actor.role === 'po') {
    if (atSeat(actor)) {
      actor.path = null;
      placePoAtSeat(actor);
      setState(actor, 'work', 'sit');
    } else if (actor.state === 'return' && actor.path) {
      // Уже идёт домой (например, после RESET) — не сбрасываем маршрут.
    } else {
      actor.path = poHomePath(actor);
      actor.pathIndex = 0;
      setState(actor, 'return', inOffice(actor) ? 'walk' : 'run');
    }
    return;
  }
  actor.timer = 0;
  if (actor.role === 'lead') {
    actor.spotIndex = nearestIndex(actor, LEAD_PATROL);
    const target = LEAD_PATROL[actor.spotIndex] ?? LEAD_HOME;
    setGroundTarget(actor, target.x, target.z);
    setState(actor, 'walk', 'walk');
  } else if (actor.role === 'analyst') {
    actor.leg = 'idea';
    actor.spotIndex = nearestIndex(actor, IDEA_SPOTS);
    actor.rig.setItemVisible(true);
    const spot = IDEA_SPOTS[actor.spotIndex];
    actor.path = spot ? toGroundPath(planRoute(actor.x, actor.z, spot.id)) : null;
    actor.pathIndex = 0;
    setState(actor, 'walk', 'run');
  } else if (actor.role === 'tester') {
    // Тестеры не чинят ракету — идут по своим точкам проверок.
    actor.spotIndex = nearestIndex(actor, TESTER_PATROL);
    const spot = TESTER_PATROL[actor.spotIndex] ?? LEAD_HOME;
    setGroundTarget(actor, spot.x, spot.z);
    setState(actor, 'walk', 'walk');
  } else if (actor.role === 'developer') {
    actor.patrolSign = hash01(actor.index * 4.1) > 0.5 ? 1 : -1;
    const angle = actor.slotAngle + actor.patrolSign * 0.16;
    const target = ringPoint(angle, RING_ASSIGN.developer.radius);
    if (Math.hypot(actor.x - target.x, actor.z - target.z) > 0.6) {
      setRingTarget(actor, angle, RING_ASSIGN.developer.radius);
    } else {
      actor.path = null;
    }
    setState(actor, 'walk', 'walk');
  } else {
    // Фронтендеры идут красить «marketplace».
    actor.dir = actor.roleIndex % 2 === 0 ? -1 : 1;
    actor.targetAngle = actor.slotAngle + actor.dir * MARKET_PAINT.swing;
    const target = marketPoint(actor.targetAngle, MARKET_PAINT.radius);
    if (Math.hypot(actor.x - target.x, actor.z - target.z) > 1.0) {
      setGroundTarget(actor, target.x, target.z);
    } else {
      actor.path = null;
    }
    setState(actor, 'walk', 'walk');
  }
}

function enterCelebrate(actor: Actor): void {
  if (actor.role === 'po') {
    actor.path = poOutPath(actor, PO_CELEBRATE.x, PO_CELEBRATE.z);
    actor.pathIndex = 0;
    setState(actor, 'walk', 'run');
    return;
  }
  const order = actor.index - 1;
  const spot = celebrateSpot(order);
  setGroundTarget(actor, spot.x, spot.z);
  actor.timer = actor.role === 'lead' ? 0.25 : 0.45 + order * TEAM_TUNING.celebrateStagger;
  setState(actor, 'react', actor.role === 'lead' ? 'cheer' : 'idle');
}

function enterFence(actor: Actor): void {
  const spot = fenceSpot(actor);
  if (actor.role === 'po') {
    actor.path = poOutPath(actor, spot.x, spot.z);
    actor.pathIndex = 0;
    setState(actor, 'walk', 'run');
    return;
  }
  setGroundTarget(actor, spot.x, spot.z);
  actor.timer = actor.role === 'lead' ? 0.15 : 0.5 + (actor.index - 1) * TEAM_TUNING.fenceStagger;
  setState(actor, 'react', actor.role === 'lead' ? 'cheer' : 'idle');
}

function enterBreak(actor: Actor): void {
  actor.path = null;
  if (actor.role === 'po') {
    if (inOffice(actor)) {
      placePoAtSeat(actor);
      setState(actor, 'react', 'sitPanic');
    } else {
      setState(actor, 'react', 'panic');
    }
    return;
  }
  if (actor.role === 'tester') {
    // Тестеры бросаются к ракете и ломают её.
    const angle = RING_ASSIGN.tester.angles[actor.roleIndex] ?? RING_ASSIGN.tester.angles[0];
    setRingTarget(actor, angle, RING_ASSIGN.tester.breakRadius);
    setState(actor, 'flee', 'run');
    return;
  }
  const spot = scatterPoint(actor);
  setGroundTarget(actor, spot.x, spot.z);
  actor.timer = 0.45 + hash01(actor.index * 2.3) * 0.25;
  setState(actor, 'react', 'panic');
}

function enterReady(actor: Actor): void {
  actor.path = null;
  if (actor.role === 'po') {
    if (inOffice(actor)) {
      placePoAtSeat(actor);
      setState(actor, 'work', 'sit');
    } else {
      setState(actor, 'react', 'awe');
    }
    return;
  }
  setState(actor, 'react', 'awe');
}

function enterLaunch(actor: Actor): void {
  const spot = launchSpot(actor.index);
  if (actor.role === 'po') {
    actor.path = poOutPath(actor, spot.x, spot.z);
    actor.pathIndex = 0;
    setState(actor, 'walk', 'run');
    return;
  }
  setGroundTarget(actor, spot.x, spot.z);
  setState(actor, 'flee', 'run');
}

function enterReset(actor: Actor): void {
  if (actor.role === 'po') {
    if (atSeat(actor)) {
      actor.path = null;
      placePoAtSeat(actor);
      setState(actor, 'work', 'sit');
    } else {
      actor.path = poHomePath(actor);
      actor.pathIndex = 0;
      setState(actor, 'return', 'run');
    }
    return;
  }
  if (actor.role === 'developer') {
    setRingTarget(actor, actor.slotAngle, RING_ASSIGN.developer.radius);
  } else {
    // Тестеры, фронтендеры, аналитики и lead возвращаются на свои места на площадке.
    setGroundTarget(actor, actor.homeX, actor.homeZ);
  }
  setState(actor, 'return', 'run');
}

function enterMode(actor: Actor, state: Readonly<GameState>): void {
  actor.rig.setPaintMode(state.mode === 'FENCE');
  switch (state.mode) {
    case 'MAKING':
    case 'REPAIR':
      enterProduction(actor);
      break;
    case 'CELEBRATE':
      enterCelebrate(actor);
      break;
    case 'FENCE':
      enterFence(actor);
      break;
    case 'BREAK':
      enterBreak(actor);
      break;
    case 'READY':
      enterReady(actor);
      break;
    case 'LAUNCH':
      enterLaunch(actor);
      break;
    case 'RESET':
      enterReset(actor);
      break;
  }
}

// ---------------------------------------------------------------------------
// Поведение по фазам
// ---------------------------------------------------------------------------

function arrivePo(actor: Actor, mode: CycleMode): void {
  switch (mode) {
    case 'CELEBRATE':
      setState(actor, 'celebrate', 'cheer');
      actor.yaw = PO_CELEBRATE_YAW;
      break;
    case 'FENCE':
      setState(actor, 'paint', 'paint');
      actor.yaw = Math.PI;
      break;
    case 'LAUNCH': {
      const lp = launchPoseFor(actor, 0);
      setState(actor, 'celebrate', lp.pose);
      actor.yaw = lp.yaw;
      break;
    }
    default:
      placePoAtSeat(actor);
      setState(actor, 'work', 'sit');
      break;
  }
}

function tickPo(actor: Actor, dt: number, state: Readonly<GameState>): void {
  const mode = state.mode;
  if (actor.path) {
    const wp = actor.path[actor.pathIndex];
    if (!wp) {
      actor.path = null;
      actor.pathIndex = 0;
      arrivePo(actor, mode);
      return;
    }
    const climbing = Math.abs(wp.y - actor.y) > 0.6;
    const returning = mode === 'MAKING' || mode === 'REPAIR';
    const resetting = mode === 'RESET';
    const groundSpeed = returning ? TEAM_TUNING.poWalkSpeed : TEAM_TUNING.poSceneSpeed;
    const speed = climbing ? TEAM_TUNING.climbSpeed : groundSpeed;
    let pose: ChibiPose;
    if (climbing) pose = 'climb';
    else if (returning) pose = 'walk';
    else pose = 'run';
    setState(actor, returning || resetting ? 'return' : 'walk', pose);
    if (moveToward(actor, wp.x, wp.y, wp.z, speed, dt, 0.12)) {
      actor.pathIndex += 1;
      if (actor.pathIndex >= actor.path.length) {
        actor.path = null;
        actor.pathIndex = 0;
        arrivePo(actor, mode);
      }
    }
    return;
  }

  switch (mode) {
    case 'MAKING':
    case 'REPAIR':
      placePoAtSeat(actor);
      setState(actor, 'work', 'sit');
      break;
    case 'CELEBRATE':
      setState(actor, 'celebrate', 'cheer');
      actor.yaw = PO_CELEBRATE_YAW;
      break;
    case 'FENCE':
      setState(actor, 'paint', 'paint');
      actor.yaw = Math.PI;
      break;
    case 'LAUNCH': {
      const lp = launchPoseFor(actor, state.modeTime);
      setState(actor, 'celebrate', lp.pose);
      turnToward(actor, lp.yaw, dt);
      break;
    }
    case 'READY':
      if (inOffice(actor)) {
        placePoAtSeat(actor);
        setState(actor, 'work', 'sit');
      } else {
        setState(actor, 'react', 'awe');
        turnToward(actor, padYawFrom(actor.x, actor.z), dt, TEAM_TUNING.turnSpeed * 0.7);
      }
      break;
    case 'BREAK':
      if (inOffice(actor)) {
        placePoAtSeat(actor);
        setState(actor, 'react', 'sitPanic');
      } else {
        setState(actor, 'react', 'panic');
      }
      break;
    case 'RESET':
      break;
  }
}

function arriveAnalyst(actor: Actor): void {
  if (actor.leg === 'idea') {
    setState(actor, 'work', 'point');
    actor.timer = 0.7 + hash01(actor.index * 3.7 + actor.visit) * 0.4;
    actor.visit += 1;
  } else {
    actor.yaw = Math.PI;
    setState(actor, 'work', 'throw');
    actor.timer = 1.15;
  }
}

function tickAnalyst(actor: Actor, dt: number, rate: number): void {
  if (actor.state === 'walk') {
    if (followGroundPath(actor, TEAM_TUNING.runSpeed, dt, 0.18)) arriveAnalyst(actor);
    return;
  }
  if (actor.state === 'work') {
    actor.timer -= dt * rate;
    if (actor.pose === 'point') {
      if (actor.timer <= 0) {
        actor.leg = 'backlog';
        actor.path = toGroundPath(planRoute(actor.x, actor.z, 'drop'));
        actor.pathIndex = 0;
        setState(actor, 'walk', 'run');
      }
    } else {
      if (actor.animTime >= 0.36) actor.rig.setItemVisible(false);
      if (actor.timer <= 0) {
        actor.rig.setItemVisible(true);
        actor.leg = 'idea';
        actor.spotIndex = (actor.spotIndex + 1 + (actor.index % 2)) % IDEA_SPOTS.length;
        const spot = IDEA_SPOTS[actor.spotIndex];
        actor.path = spot ? toGroundPath(planRoute(actor.x, actor.z, spot.id)) : null;
        actor.pathIndex = 0;
        setState(actor, 'walk', 'run');
      }
    }
  }
}

function tickProduction(actor: Actor, dt: number, state: Readonly<GameState>, rate: number): void {
  const mult = state.speedMultiplier;
  if (actor.role === 'lead') {
    if (actor.state === 'walk') {
      const speed = TEAM_TUNING.leadSpeed * (1 + 0.12 * (mult - 1));
      if (followGroundPath(actor, speed, dt, 0.2)) {
        setState(actor, 'work', 'point');
        actor.timer = TEAM_TUNING.workMin + hash01(actor.index * 5.3 + actor.visit) * 0.6;
        actor.visit += 1;
      }
    } else if (actor.state === 'work') {
      turnToward(actor, padYawFrom(actor.x, actor.z), dt);
      actor.timer -= dt * rate;
      if (actor.timer <= 0) {
        actor.spotIndex = (actor.spotIndex + 1) % LEAD_PATROL.length;
        const next = LEAD_PATROL[actor.spotIndex] ?? LEAD_HOME;
        setGroundTarget(actor, next.x, next.z);
        setState(actor, 'walk', 'walk');
      }
    }
    return;
  }

  if (actor.role === 'analyst') {
    tickAnalyst(actor, dt, rate);
    return;
  }

  if (actor.role === 'tester') {
    // QA-обход: тестеры проверяют точки на площадке и не трогают ракету до поры до времени.
    if (actor.state === 'walk') {
      if (followGroundPath(actor, TEAM_TUNING.walkSpeed, dt, 0.16)) {
        setState(actor, 'work', testerPose(actor));
        actor.timer = workDuration(actor);
        actor.visit += 1;
      }
    } else if (actor.state === 'work') {
      const yaw = TESTER_WORK_YAW + (hash01(actor.index * 2.7 + 0.7) - 0.5) * 0.5;
      turnToward(actor, yaw, dt);
      actor.timer -= dt * rate;
      if (actor.timer <= 0) {
        actor.spotIndex = (actor.spotIndex + 1) % TESTER_PATROL.length;
        const next = TESTER_PATROL[actor.spotIndex] ?? LEAD_HOME;
        setGroundTarget(actor, next.x, next.z);
        setState(actor, 'walk', 'walk');
      }
    }
    return;
  }

  if (actor.role === 'developer') {
    const assign = RING_ASSIGN.developer;
    const workPose = developerPose(actor);
    if (actor.state === 'walk') {
      const target = ringPoint(actor.slotAngle + actor.patrolSign * 0.16, assign.radius);
      const arrived = actor.path
        ? followGroundPath(actor, TEAM_TUNING.walkSpeed, dt, 0.16)
        : moveToward(actor, target.x, 0, target.z, TEAM_TUNING.walkSpeed, dt, 0.16);
      if (arrived) {
        setState(actor, 'work', workPose);
        actor.timer = workDuration(actor);
        actor.visit += 1;
      }
    } else if (actor.state === 'work') {
      turnToward(actor, padYawFrom(actor.x, actor.z), dt);
      actor.timer -= dt * rate;
      if (actor.timer <= 0) {
        actor.patrolSign = actor.patrolSign === 1 ? -1 : 1;
        setState(actor, 'walk', 'walk');
      }
    }
    return;
  }

  // Фронтендеры: медленно ходят у «marketplace» в своих секторах и красят её кистями и валиками.
  const assign = MARKET_PAINT;
  if (actor.state === 'walk') {
    const target = marketPoint(actor.targetAngle, assign.radius);
    const arrived = actor.path
      ? followGroundPath(actor, TEAM_TUNING.frontendSpeed, dt, 0.12)
      : moveToward(actor, target.x, 0, target.z, TEAM_TUNING.frontendSpeed, dt, 0.12);
    if (arrived) {
      setState(actor, 'work', 'paint');
      actor.timer = 1.3 + hash01(actor.index * 6.1 + actor.visit) * 0.8;
      actor.visit += 1;
    }
  } else if (actor.state === 'work') {
    turnToward(actor, marketYawFrom(actor.x, actor.z), dt);
    actor.timer -= dt * rate;
    if (actor.timer <= 0) {
      actor.dir = actor.dir === 1 ? -1 : 1;
      actor.targetAngle = actor.slotAngle + actor.dir * assign.swing;
      const next = marketPoint(actor.targetAngle, assign.radius);
      setGroundTarget(actor, next.x, next.z);
      setState(actor, 'walk', 'walk');
    }
  }
}

function tickCelebrate(actor: Actor, dt: number): void {
  const face = celebrateFaceYaw(actor);
  if (actor.state === 'react') {
    turnToward(actor, face, dt);
    actor.timer -= dt;
    if (actor.timer <= 0) setState(actor, 'flee', 'run');
    return;
  }
  if (actor.state === 'flee') {
    if (followGroundPath(actor, TEAM_TUNING.sceneRunSpeed, dt, 0.2)) {
      setState(actor, 'celebrate', 'clap');
    }
    return;
  }
  turnToward(actor, face, dt);
}

function tickFence(actor: Actor, dt: number): void {
  if (actor.state === 'react') {
    turnToward(actor, Math.PI, dt);
    actor.timer -= dt;
    if (actor.timer <= 0) setState(actor, 'flee', 'run');
    return;
  }
  if (actor.state === 'flee') {
    if (followGroundPath(actor, TEAM_TUNING.sceneRunSpeed, dt, 0.18)) {
      actor.yaw = Math.PI;
      setState(actor, 'paint', 'paint');
    }
    return;
  }
  turnToward(actor, Math.PI, dt);
}

function tickBreak(actor: Actor, dt: number): void {
  if (actor.role === 'tester') {
    // Подбежали и ломают: бегут к своему сектору у ракеты, затем бьют молотком/киркой.
    if (actor.state === 'flee') {
      if (followGroundPath(actor, TEAM_TUNING.testerBreakSpeed, dt, 0.16)) {
        setState(actor, 'work', testerPose(actor));
      }
      return;
    }
    setState(actor, 'work', testerPose(actor));
    turnToward(actor, padYawFrom(actor.x, actor.z), dt);
    return;
  }
  if (actor.state === 'react' && actor.pose === 'panic') {
    if (actor.role !== 'po') {
      actor.timer -= dt;
      if (actor.timer <= 0) setState(actor, 'flee', 'run');
    }
    return;
  }
  if (actor.state === 'flee') {
    if (followGroundPath(actor, TEAM_TUNING.sceneRunSpeed, dt, 0.2)) {
      setState(actor, 'react', 'panic');
    }
  }
}

/** Пир у пивного бочонка: короткое ликование, рывок к своему месту и «пьём» лицом к бочонку. */
function tickParty(actor: Actor, dt: number): void {
  if (actor.state === 'react') {
    actor.timer -= dt;
    if (actor.timer <= 0) setState(actor, 'flee', 'run');
    return;
  }
  if (actor.state === 'flee') {
    if (actor.role === 'po') {
      // PO спускается по лестнице из будки — идём по 3D-маршруту.
      const wp = actor.path?.[actor.pathIndex];
      if (!wp) {
        actor.path = null;
        actor.pathIndex = 0;
        setState(actor, 'celebrate', 'drink');
        return;
      }
      const climbing = Math.abs(wp.y - actor.y) > 0.6;
      setState(actor, 'flee', climbing ? 'climb' : 'run');
      const speed = climbing ? TEAM_TUNING.climbSpeed : TEAM_TUNING.partyRunSpeed;
      if (moveToward(actor, wp.x, wp.y, wp.z, speed, dt, 0.12)) {
        actor.pathIndex += 1;
        if (!actor.path || actor.pathIndex >= actor.path.length) {
          actor.path = null;
          actor.pathIndex = 0;
          setState(actor, 'celebrate', 'drink');
        }
      }
      return;
    }
    if (followGroundPath(actor, TEAM_TUNING.partyRunSpeed, dt, 0.16)) {
      setState(actor, 'celebrate', 'drink');
    }
    return;
  }
  turnToward(actor, partyFaceYaw(actor), dt);
}

function tickReady(actor: Actor, dt: number): void {
  if (actor.role === 'po' && inOffice(actor)) return;
  turnToward(actor, padYawFrom(actor.x, actor.z), dt, TEAM_TUNING.turnSpeed * 0.7);
}

function tickLaunch(actor: Actor, dt: number, state: Readonly<GameState>): void {
  if (actor.state === 'flee') {
    if (!followGroundPath(actor, TEAM_TUNING.sceneRunSpeed, dt, 0.2)) return;
  }
  const lp = launchPoseFor(actor, state.modeTime);
  setState(actor, 'celebrate', lp.pose);
  turnToward(actor, lp.yaw, dt);
}

function tickReset(actor: Actor, dt: number): void {
  if (actor.state === 'return') {
    if (followGroundPath(actor, TEAM_TUNING.sceneRunSpeed, dt, 0.15)) {
      actor.yaw = actor.homeYaw;
      setState(actor, 'idle', 'idle');
    }
    return;
  }
  turnToward(actor, actor.homeYaw, dt);
}

function tick(actor: Actor, dt: number, state: Readonly<GameState>, rate: number): void {
  if (actor.role === 'po') {
    tickPo(actor, dt, state);
    return;
  }
  switch (state.mode) {
    case 'MAKING':
    case 'REPAIR':
      tickProduction(actor, dt, state, rate);
      break;
    case 'CELEBRATE':
      tickCelebrate(actor, dt);
      break;
    case 'FENCE':
      tickFence(actor, dt);
      break;
    case 'BREAK':
      tickBreak(actor, dt);
      break;
    case 'READY':
      tickReady(actor, dt);
      break;
    case 'LAUNCH':
      tickLaunch(actor, dt, state);
      break;
    case 'RESET':
      tickReset(actor, dt);
      break;
  }
}

export function createTeam(): Team {
  const group = new THREE.Group();
  group.name = 'team';

  const batch = createCharacterBatch();
  group.add(batch.group);

  const shadows = createBlobShadowBatch(TEAMMATES.length, 1.45, 0.42);
  group.add(shadows.mesh);

  const actors: Actor[] = [];
  const members: TeamMember[] = [];
  const roleCounters: Partial<Record<RoleId, number>> = {};

  TEAMMATES.forEach((cfg, index) => {
    const roleIndex = roleCounters[cfg.role] ?? 0;
    roleCounters[cfg.role] = roleIndex + 1;

    const rig = batch.createRig(cfg.look, cfg.look.item ?? 'none', paintItemFor(cfg, roleIndex));
    const member: TeamMember = {
      id: cfg.id,
      role: cfg.role,
      name: cfg.name,
      label: cfg.label,
      position: new THREE.Vector3(),
    };
    const home = homeSpotFor({ role: cfg.role, roleIndex });
    const isPo = cfg.role === 'po';

    const actor: Actor = {
      index,
      cfg,
      role: cfg.role,
      roleIndex,
      rig,
      member,
      x: home.x,
      y: isPo ? PO_SEAT_Y : 0,
      z: home.z,
      yaw: home.yaw,
      homeX: home.x,
      homeZ: home.z,
      homeYaw: home.yaw,
      state: 'idle',
      pose: 'idle',
      animTime: hash01(index * 9.7) * 3,
      timer: 0,
      spotIndex: 0,
      leg: 'idea',
      visit: 0,
      slotAngle: slotAngleFor(cfg.role, roleIndex),
      patrolSign: 1,
      targetAngle: 0,
      dir: 1,
      targetX: home.x,
      targetZ: home.z,
      path: null,
      pathIndex: 0,
      reactTime: 0,
      reactPose: 'awe',
      jumpTime: -1,
    };
    actors.push(actor);
    members.push(member);

    rig.root.position.set(actor.x, actor.y, actor.z);
    rig.root.rotation.y = actor.yaw;
    member.position.set(actor.x, actor.y, actor.z);
  });

  let lastMode: CycleMode | null = null;
  /** Пасхалка: временная поза поверх обычного поведения (танец, ликование). */
  let override: { readonly pose: ChibiPose; readonly roles: readonly RoleId[] | null; time: number } | null = null;
  /** Пасхалка «Все бухать!»: пир у бочонка, пока time > 0. */
  let party: { time: number } | null = null;

  /** Завершает пир и возвращает инструменты; поведение фазы перезапустится из текущей точки. */
  const stopParty = (): void => {
    if (!party) return;
    party = null;
    for (const actor of actors) {
      actor.path = null;
      actor.rig.setMugMode(false);
    }
    lastMode = null;
  };

  const update = (dt: number, state: Readonly<GameState>): void => {
    if (state.mode !== lastMode) {
      if (party) stopParty();
      lastMode = state.mode;
      for (const actor of actors) enterMode(actor, state);
    }
    if (override) {
      override = { ...override, time: override.time - dt };
      if (override.time <= 0) override = null;
    }
    const rate =
      state.mode === 'MAKING' || state.mode === 'REPAIR' ? state.speedMultiplier : 1;

    if (party) {
      party.time -= dt;
      for (const actor of actors) tickParty(actor, dt);
      if (party.time <= 0) {
        stopParty();
        lastMode = state.mode;
        for (const actor of actors) enterMode(actor, state);
      }
    }

    for (const actor of actors) {
      const ov = !party && override && (override.roles === null || override.roles.includes(actor.role)) ? override : null;
      if (!party && !ov) tick(actor, dt, state, rate);
      const reacting = !party && actor.reactTime > 0;
      if (reacting) actor.reactTime = Math.max(0, actor.reactTime - dt);
      // Подскок от клика идёт в реальном времени (не ускоряется множителем ×2/×4).
      const jumping = !party && !ov && actor.jumpTime >= 0;
      if (jumping) {
        actor.jumpTime += dt;
        if (actor.jumpTime >= CLICKS.heroJumpSeconds) actor.jumpTime = -1;
      }
      actor.animTime += dt * (party ? 1 : rate);
      actor.rig.root.position.set(actor.x, actor.y, actor.z);
      actor.rig.root.rotation.y = actor.yaw;
      let pose: ChibiPose;
      let poseTime = actor.animTime;
      if (party) pose = actor.pose;
      else if (ov) pose = ov.pose;
      else if (jumping) {
        pose = 'jump';
        poseTime = Math.max(0, actor.jumpTime);
      } else if (reacting) pose = actor.reactPose;
      else pose = actor.pose;
      applyPose(actor.rig, pose, poseTime);
      actor.member.position.set(actor.x, actor.y, actor.z);
      // Тень на снегу сжимается при подъёме по лестнице; в будке — на полу офиса.
      const onUpperFloor = actor.y > LAYOUT.officeFloorY - 0.4;
      const shadowY = onUpperFloor ? LAYOUT.officeFloorY + 0.03 : 0.015;
      const shadowScale = onUpperFloor ? 0.8 : Math.max(0.45, 1 - Math.max(0, actor.y) * 0.09);
      shadows.set(actor.index, actor.x, shadowY, actor.z, shadowScale);
    }
    batch.update();
  };

  return {
    group,
    members,
    update,
    setOverride(pose: ChibiPose, seconds: number, roles?: readonly RoleId[]): void {
      if (party) stopParty();
      for (const actor of actors) actor.jumpTime = -1;
      override = { pose, roles: roles && roles.length > 0 ? roles : null, time: seconds };
    },
    startParty(seconds: number): void {
      if (party) return;
      override = null;
      for (const actor of actors) {
        actor.reactTime = 0;
        actor.jumpTime = -1;
        actor.rig.setMugMode(true);
        const spot = partySpot(actor.index);
        if (actor.role === 'po') {
          actor.path = poOutPath(actor, spot.x, spot.z);
          actor.pathIndex = 0;
        } else {
          setGroundTarget(actor, spot.x, spot.z);
        }
        actor.timer = PARTY.startDelay + hash01(actor.index * 3.7 + 1.1) * PARTY.startStagger;
        setState(actor, 'react', actor.cfg.name === PARTY.heraldName ? 'cheer' : 'clap');
      }
      party = { time: seconds };
    },
    isParty(): boolean {
      return party !== null;
    },
    react(memberIndex: number, pose: ChibiPose = 'awe', seconds = 1.2): void {
      const actor = actors[memberIndex];
      if (!actor) return;
      actor.reactPose = pose;
      actor.reactTime = Math.max(actor.reactTime, seconds);
    },
    jump(memberIndex: number): void {
      const actor = actors[memberIndex];
      if (!actor || party || override) return;
      actor.jumpTime = 0;
      actor.reactTime = 0;
    },
    dispose(): void {
      batch.dispose();
      shadows.dispose();
      group.removeFromParent();
    },
  };
}
