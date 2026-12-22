/**
 * Клики по сцене и пасхалки (этап 9, init.md §8.3, §10):
 * - hover-подсказки и курсор-указатель на интерактивных объектах;
 * - персонаж: карточка «роль (имя)» с занятием в текущей фазе и шуткой роли;
 * - ящик BACKLOG: счётчик идей и 5 случайных шуточных тикетов;
 * - ёлка: клик — переливы гирлянды, двойной клик — подпрыгивает;
 * - луна: звёздный дождь; «web2»: «Мы это пережили»; ракета: подсказка «собери меня до 100%»;
 * - забор: две чередующиеся фразы про показатели; кулер: «Бульк!» и пузырьки.
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import type { AvalancheView } from './avalanche';
import type { CatView } from './cat';
import { AVALANCHE, CAT, CLICKS, EVENTS, MANDARIN, PALETTE, PARTY, SNOW_ROLL, TEAM_CARDS, type RoleId } from './data';
import type { CollapseHandle } from './diorama/collapse';
import { LAYOUT } from './diorama/layout';
import type { TreeHandle } from './diorama/tree';
import { createVoxelParticlePool } from './effects';
import type { MandarinView } from './mandarin';
import type { SnowballsView } from './snowball';
import type { SnowRollView } from './snowroll';
import type { GameState } from './state';
import type { TeamMember } from './team';

export type PickKind =
  | 'member'
  | 'tree'
  | 'backlog'
  | 'moon'
  | 'web2'
  | 'rocket'
  | 'fence'
  | 'cooler'
  | 'sound'
  | 'market'
  | 'pp20'
  | 'tariff'
  | 'cat'
  | 'mandarin'
  | 'snowroll'
  | 'snowman'
  | 'keg';

export interface InteractionDeps {
  readonly camera: THREE.PerspectiveCamera;
  readonly domElement: HTMLElement;
  /** Группа пульта: перекрывает объекты сцены (клик по кнопке не должен задевать ракету за ней). */
  readonly pultGroup: THREE.Object3D;
  readonly members: readonly TeamMember[];
  readonly tree: TreeHandle;
  readonly getState: () => Readonly<GameState>;
  /** Звук (этап 10): щелчки, «бульк», переливы (если звук включён). */
  readonly audio?: AudioEngine;
  /** Клик по персонажу: он говорит случайную фразу своей роли (sayings.say). */
  readonly onMemberClick?: (memberIndex: number) => void;
  /** Ракета «marketplace»: кнопка «БАХ!» рассыпает её на кубики и собирает обратно. */
  readonly marketplace?: CollapseHandle;
  /** Монстр «PP20»: клик по нему рассыпает его на кубики и собирает обратно. */
  readonly pp20?: CollapseHandle;
  /** Луноход «tariff»: клик по нему рассыпает его на кубики и собирает обратно. */
  readonly tariff?: CollapseHandle;
  /** Кот-тимлид: клик — «мур». */
  readonly cat?: CatView;
  /** Перетаскиваемый мандарин: тянем мышкой, отпускаем — катится. */
  readonly mandarin?: MandarinView;
  /** Снежок: клик по пустому снегу бросает снежок к точке клика. */
  readonly snowball?: SnowballsView;
  /** Снежный ком: катается мышкой и растёт, клик запуливает его в ракету. */
  readonly snowroll?: SnowRollView;
  /** Снеговик: три клика — и он превращается в снежный ком, ломающий ракету. */
  readonly avalanche?: AvalancheView;
  /** Клик по пивному бочонку; true — только что начался пир «Все бухать!». */
  readonly onKegClick?: () => boolean;
  /** Идёт ли пир у бочонка (из крана льётся пена). */
  readonly isParty?: () => boolean;
  /** Камера OrbitControls: на время перетаскивания мандарина вращение отключается. */
  readonly controls?: { enabled: boolean };
}

export interface InteractionsView {
  readonly group: THREE.Group;
  /** Всплывающая фраза: без координат — по центру экрана. */
  toast(text: string, x?: number, y?: number): void;
  /** Всплывающая фраза над точкой сцены (x, z) на высоте height. */
  toastAbove(text: string, x: number, z: number, height?: number): void;
  update(dt: number, state: Readonly<GameState>): void;
  dispose(): void;
}

interface PickHit {
  readonly kind: PickKind;
  readonly memberIndex: number;
  readonly point: THREE.Vector3;
}

interface PointerDown {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

interface Toast {
  readonly el: HTMLDivElement;
  life: number;
  readonly total: number;
  readonly x: number;
  readonly y: number;
}

const PULT_CLICK_MOVE_PX = CLICKS.clickMaxMovePx;
const PULT_CLICK_MS = CLICKS.clickMaxMs;
/** prefers-reduced-motion: всплывающие фразы не подпрыгивают, а только тают. */
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function pickColor(list: readonly number[], fallback: number): number {
  return list[Math.floor(Math.random() * list.length)] ?? fallback;
}

/** Случайная шуточная строка из набора (например, сообщение при рассыпании PP20). */
function pickLine(list: readonly string[]): string {
  return list[Math.floor(Math.random() * list.length)] ?? '';
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function createInteractions(deps: InteractionDeps): InteractionsView {
  const { camera, domElement, pultGroup, members, tree, getState } = deps;
  const group = new THREE.Group();
  group.name = 'interactions';

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // -------------------------------------------------------------------------
  // Невидимые прокси-объекты для raycast (материал visible=false не рисуется)
  // -------------------------------------------------------------------------
  const proxyMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const proxies: THREE.Mesh[] = [];
  const addProxy = (kind: PickKind, mesh: THREE.Mesh, memberIndex = -1): void => {
    mesh.userData.pickKind = kind;
    mesh.userData.memberIndex = memberIndex;
    mesh.material = proxyMat;
    proxies.push(mesh);
    group.add(mesh);
  };

  const boxProxy = (kind: PickKind, w: number, h: number, d: number, x: number, y: number, z: number): void => {
    const geometry = track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geometry, proxyMat);
    mesh.position.set(x, y, z);
    addProxy(kind, mesh);
  };

  /**
   * Прокси, который живёт в чужой группе (мандарин сам двигается и вращается):
   * только регистрируем для raycast, не перевешиваем в группу взаимодействий.
   */
  const addExternalProxy = (kind: PickKind, object: THREE.Mesh): void => {
    object.userData.pickKind = kind;
    object.userData.memberIndex = -1;
    proxies.push(object);
  };

  // Персонажи: по сфере на каждого, позиции обновляются каждый кадр.
  const memberGeo = track(new THREE.SphereGeometry(0.95, 10, 8));
  const memberProxies: THREE.Mesh[] = [];
  for (let index = 0; index < members.length; index += 1) {
    const mesh = new THREE.Mesh(memberGeo, proxyMat);
    addProxy('member', mesh, index);
    memberProxies.push(mesh);
  }

  // Ёлка, BACKLOG, кулер, луна, web2, ракета, забор.
  boxProxy('tree', 4.9, 8.4, 4.9, LAYOUT.tree.x, 4.2, LAYOUT.tree.z);
  boxProxy('backlog', 2.7, 2.5, 2.7, LAYOUT.backlog.x, 1.1, LAYOUT.backlog.z);
  const coolerX = LAYOUT.coffee.x - 0.96;
  const coolerY = 1.62;
  const coolerZ = LAYOUT.coffee.z;
  boxProxy('cooler', 0.8, 1.7, 0.8, coolerX, coolerY, coolerZ);
  const moonGeo = track(new THREE.SphereGeometry(4.8, 12, 8));
  const moonMesh = new THREE.Mesh(moonGeo, proxyMat);
  moonMesh.position.set(CLICKS.moonPosition.x, CLICKS.moonPosition.y, CLICKS.moonPosition.z);
  addProxy('moon', moonMesh);
  boxProxy('web2', 3.0, 1.9, 0.9, LAYOUT.web2.x, 0.92, LAYOUT.web2.z - 0.25);
  const pad = LAYOUT.repairPad;
  const rocketGeo = track(new THREE.CylinderGeometry(1.0, 2.7, 12.5, 8));
  const rocketMesh = new THREE.Mesh(rocketGeo, proxyMat);
  rocketMesh.position.set(pad.x, 6.4, pad.z);
  addProxy('rocket', rocketMesh);
  // Забор: задняя стена с показателями (без зоны табло — оно выше забора).
  boxProxy('fence', 35.6, 4.3, 0.9, 0, 2.12, LAYOUT.fenceZ + 0.2);
  // Кнопка звука на крыше офиса PO (передняя панель консоли, развёрнутой к зрителю).
  const soundSpot = LAYOUT.officeSound;
  boxProxy(
    'sound',
    0.72,
    0.72,
    0.55,
    soundSpot.x + Math.sin(soundSpot.yaw) * 0.22,
    soundSpot.y + 0.4,
    soundSpot.z + Math.cos(soundSpot.yaw) * 0.22,
  );
  // Кнопка «БАХ!» у ракеты «marketplace»: рассыпает её на кубики.
  const marketSpot = LAYOUT.marketButton;
  boxProxy(
    'market',
    1.2,
    1.1,
    0.9,
    marketSpot.x + Math.sin(marketSpot.yaw) * 0.32,
    marketSpot.y + 0.56,
    marketSpot.z + Math.cos(marketSpot.yaw) * 0.32,
  );
  // Монстр «PP20» и луноход «tariff»: клик по самому сооружению рассыпает его на кубики.
  const scrapSpot = LAYOUT.scrap;
  boxProxy('pp20', 4.2, 3.2, 3.4, scrapSpot.x - 1.5, 1.6, scrapSpot.z - 0.4);
  const tariffSpot = LAYOUT.tariff;
  boxProxy('tariff', 4.2, 3.6, 2.8, tariffSpot.x, 1.8, tariffSpot.z);

  // Кот-тимлид: сфера следует за котом каждый кадр (как у персонажей).
  const catGeo = track(new THREE.SphereGeometry(1.0, 10, 8));
  const catProxy = new THREE.Mesh(catGeo, proxyMat);
  addProxy('cat', catProxy);
  // Мандарин: его собственный невидимый прокси уже прикреплён к группе мандарина.
  if (deps.mandarin) addExternalProxy('mandarin', deps.mandarin.proxy);
  // Снежный ком: сфера следует за комом каждый кадр.
  const snowRollGeo = track(new THREE.SphereGeometry(1.7, 10, 8));
  const snowRollProxy = new THREE.Mesh(snowRollGeo, proxyMat);
  addProxy('snowroll', snowRollProxy);
  // Снеговик: прокси прячется, пока он катится снежным комом и пока не встал обратно.
  boxProxy('snowman', 3.4, 3.6, 3.4, LAYOUT.snowman.x, 1.6, LAYOUT.snowman.z);
  const snowmanProxy = proxies[proxies.length - 1] ?? null;
  // Пивной бочонок слева от офиса PO: настойчивые клики поднимают команду.
  const kegSpot = LAYOUT.beerKeg;
  boxProxy('keg', 1.9, 2.9, 1.9, kegSpot.x, 1.35, kegSpot.z);

  // -------------------------------------------------------------------------
  // Частицы пасхалок: звёздный дождь с луны и пузырьки кулера
  // -------------------------------------------------------------------------
  const pool = createVoxelParticlePool(
    EVENTS.capacities.misc,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'click-particles',
  );
  group.add(pool.mesh);

  const spawnStarRain = (): void => {
    const m = CLICKS.moonPosition;
    for (let i = 0; i < CLICKS.moonRainCount; i += 1) {
      pool.spawn({
        x: m.x + rand(-3.4, 3.4),
        y: m.y + rand(-3.2, 2.8),
        z: m.z + rand(-3.4, 3.4),
        vx: rand(3.4, 8.6),
        vy: rand(-1.6, 1.2),
        vz: rand(3.4, 8.6),
        size: rand(0.5, 0.9),
        color: pickColor(EVENTS.colors.stars, PALETTE.gold),
        life: rand(2.0, 3.0),
        gravity: 3.6,
        drag: 0.22,
        spin: 2.6,
        fade: 0.32,
        ground: -60,
      });
    }
  };

  const spawnBubbles = (): void => {
    for (let i = 0; i < CLICKS.bubblesCount; i += 1) {
      pool.spawn({
        x: coolerX + rand(-0.22, 0.22),
        y: coolerY + rand(0.35, 0.65),
        z: coolerZ + rand(-0.22, 0.22),
        vx: rand(-0.18, 0.18),
        vy: rand(0.85, 1.7),
        vz: rand(-0.18, 0.18),
        size: rand(0.1, 0.18),
        color: pickColor(EVENTS.colors.bubbles, PALETTE.ice),
        life: rand(0.8, 1.35),
        gravity: 0,
        drag: 0.55,
        spin: 2.4,
        fade: 0.45,
        ground: -10,
      });
    }
  };

  // Пена из крана пивного бочонка (пасхалка «Все бухать!»).
  const keg = LAYOUT.beerKeg;
  const kegTap = {
    x: keg.x + Math.sin(keg.yaw) * 1.15,
    y: 0.72,
    z: keg.z + Math.cos(keg.yaw) * 1.15,
  };
  const spawnFoam = (strong: boolean): void => {
    const count = strong ? PARTY.foamCount * 2 : PARTY.foamCount;
    for (let i = 0; i < count; i += 1) {
      pool.spawn({
        x: kegTap.x + rand(-0.1, 0.1),
        y: kegTap.y + rand(-0.05, 0.08),
        z: kegTap.z + rand(-0.1, 0.1),
        vx: rand(-0.5, 0.5) + (strong ? Math.sin(keg.yaw) * rand(0.4, 1.3) : 0),
        vy: rand(0.8, strong ? 2.6 : 1.8),
        vz: rand(-0.5, 0.5) + (strong ? Math.cos(keg.yaw) * rand(0.4, 1.3) : 0),
        size: rand(0.07, 0.15),
        color: pickColor([PALETTE.cream, PALETTE.snow, PALETTE.gold], PALETTE.cream),
        life: rand(0.45, 0.9),
        gravity: 7.5,
        drag: 0.5,
        spin: 3.2,
        fade: 0.4,
        ground: 0.02,
      });
    }
  };

  // -------------------------------------------------------------------------
  // DOM: подсказка hover, карточка, всплывающие фразы
  // -------------------------------------------------------------------------
  const tip = document.createElement('div');
  tip.className = 'scene-tip';
  tip.hidden = true;
  document.body.appendChild(tip);

  const card = document.createElement('div');
  card.className = 'scene-card';
  card.hidden = true;
  document.body.appendChild(card);

  const toasts: Toast[] = [];
  const showToast = (text: string, x: number, y: number): void => {
    const el = document.createElement('div');
    el.className = 'scene-toast';
    el.textContent = text;
    document.body.appendChild(el);
    const total = CLICKS.toastSeconds;
    toasts.push({ el, life: total, total, x, y });
  };

  // -------------------------------------------------------------------------
  // Raycast: прокси сцены, перекрытые пультом
  // -------------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerX = 0;
  let pointerY = 0;
  let hovered: PickHit | null = null;
  let down: PointerDown | null = null;
  let fenceToggle = false;
  let foamTimer = 0;
  let lastState: Readonly<GameState> = getState();

  /** Плоскость катания мандарина — горизонталь на высоте его центра. */
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -MANDARIN.height);
  const dragPoint = new THREE.Vector3();

  interface DragState {
    readonly kind: 'mandarin' | 'snowroll';
    readonly pointerId: number;
    /** Пиксели нажатия — чтобы отличить клик от перетаскивания. */
    readonly startX: number;
    readonly startY: number;
    lastX: number;
    lastZ: number;
    vx: number;
    vz: number;
    lastTime: number;
  }
  let drag: DragState | null = null;

  /** Точка под курсором на плоскости катания (XZ) — null, если луч не попадает. */
  const pointOnSnow = (clientX: number, clientY: number): THREE.Vector3 | null => {
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.ray.intersectPlane(dragPlane, dragPoint) ? dragPoint.clone() : null;
  };

  const pickAt = (clientX: number, clientY: number): { hit: PickHit | null; blockedByPult: boolean } => {
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { hit: null, blockedByPult: false };
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(proxies, false);
    const first = hits[0];
    const pultHits = raycaster.intersectObject(pultGroup, true);
    const pultHit = pultHits[0];
    // Пульт стоит на переднем плане: если под курсором только пульт (без прокси-объекта),
    // клик всё равно его и не должен бросать снежок или закрывать карточку.
    if (!first) return { hit: null, blockedByPult: Boolean(pultHit) };
    if (pultHit && pultHit.distance < first.distance - 0.05) {
      return { hit: null, blockedByPult: true };
    }
    const kind = first.object.userData.pickKind as PickKind | undefined;
    if (!kind) return { hit: null, blockedByPult: false };
    const memberIndex = typeof first.object.userData.memberIndex === 'number' ? first.object.userData.memberIndex : -1;
    return { hit: { kind, memberIndex, point: first.point.clone() }, blockedByPult: false };
  };

  const hoverText = (hit: PickHit, state: Readonly<GameState>): string | null => {
    switch (hit.kind) {
      case 'member':
        // В подсказке при наведении — только имя персонажа, без роли.
        return members[hit.memberIndex]?.name ?? null;
      case 'cat':
        return CAT.hover;
      case 'mandarin':
        return MANDARIN.hover;
      case 'snowroll':
        if (!deps.snowroll?.alive()) return null;
        return deps.snowroll.ready() ? SNOW_ROLL.hoverReady : SNOW_ROLL.hover;
      case 'snowman':
        return deps.avalanche?.alive() ? AVALANCHE.hover : null;
      case 'backlog':
        return `${CLICKS.hover.backlogPrefix}${state.counters.ideas}`;
      case 'tree':
        return CLICKS.hover.tree;
      case 'rocket':
        return CLICKS.hover.rocket;
      case 'fence':
        return CLICKS.hover.fence;
      case 'web2':
        return CLICKS.hover.web2;
      case 'cooler':
        return CLICKS.hover.cooler;
      case 'keg':
        return PARTY.keg.hover;
      case 'sound':
        return deps.audio?.enabled ? CLICKS.sound.hoverOn : CLICKS.sound.hoverOff;
      case 'market': {
        const phase = deps.marketplace?.phase() ?? 'intact';
        if (phase === 'intact') return CLICKS.market.hoverCollapse;
        if (phase === 'collapsed') return CLICKS.market.hoverCollect;
        return CLICKS.market.hoverBusy;
      }
      case 'pp20': {
        const phase = deps.pp20?.phase() ?? 'intact';
        if (phase === 'intact') return CLICKS.pp20.hoverCollapse;
        if (phase === 'collapsed') return CLICKS.pp20.hoverCollect;
        return CLICKS.pp20.hoverBusy;
      }
      case 'tariff': {
        const phase = deps.tariff?.phase() ?? 'intact';
        if (phase === 'intact') return CLICKS.tariff.hoverCollapse;
        if (phase === 'collapsed') return CLICKS.tariff.hoverCollect;
        return CLICKS.tariff.hoverBusy;
      }
      case 'moon':
        return null;
    }
  };

  const refreshTip = (): void => {
    if (!hovered) {
      if (!tip.hidden) tip.hidden = true;
      return;
    }
    const text = hoverText(hovered, lastState);
    if (text === null) {
      if (!tip.hidden) tip.hidden = true;
      return;
    }
    if (tip.textContent !== text) tip.textContent = text;
    tip.hidden = false;
    const margin = 8;
    const offset = 16;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const left = Math.min(pointerX + offset, window.innerWidth - width - margin);
    const top = Math.min(pointerY + offset + 4, window.innerHeight - height - margin);
    tip.style.left = `${Math.max(margin, left)}px`;
    tip.style.top = `${Math.max(margin, top)}px`;
  };

  // -------------------------------------------------------------------------
  // Карточка: персонаж или BACKLOG
  // -------------------------------------------------------------------------
  type CardMode = 'none' | 'member' | 'backlog';
  let cardMode: CardMode = 'none';
  let cardMember = -1;
  let cardLife = 0;
  /** Последняя шутка роли — чтобы при повторном открытии карточки не повторяться. */
  const lastJokeByRole = new Map<RoleId, string>();

  const pickJoke = (role: RoleId): string => {
    const list: readonly string[] = TEAM_CARDS.jokes[role];
    if (list.length === 0) return '';
    const last = lastJokeByRole.get(role);
    let joke = list[Math.floor(Math.random() * list.length)] ?? '';
    if (list.length > 1 && joke === last) {
      const index = (list.indexOf(joke) + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
      joke = list[index] ?? joke;
    }
    lastJokeByRole.set(role, joke);
    return joke;
  };

  const hideCard = (): void => {
    cardMode = 'none';
    cardMember = -1;
    card.hidden = true;
  };

  const openMemberCard = (memberIndex: number, state: Readonly<GameState>): void => {
    const member = members[memberIndex];
    if (!member) return;
    const memberRole = member.role as RoleId;
    const busy = TEAM_CARDS.busy[memberRole][state.mode];
    const joke = pickJoke(memberRole);
    card.innerHTML = '';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'scene-card__close';
    close.textContent = CLICKS.card.close;
    close.setAttribute('aria-label', 'Закрыть карточку');
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      hideCard();
    });
    const title = document.createElement('h3');
    title.className = 'scene-card__title';
    title.textContent = member.name;
    const busyLine = document.createElement('p');
    busyLine.className = 'scene-card__line';
    busyLine.textContent = `${CLICKS.card.busyLabel}${busy}`;
    const jokeLine = document.createElement('p');
    jokeLine.className = 'scene-card__line scene-card__joke';
    jokeLine.textContent = `${CLICKS.card.jokeLabel}${joke}`;
    card.append(close, title, busyLine, jokeLine);
    cardMode = 'member';
    cardMember = memberIndex;
    cardLife = CLICKS.cardSeconds;
    card.hidden = false;
    deps.audio?.pop();
    // Кликнутый персонаж сразу говорит случайную фразу своей роли.
    deps.onMemberClick?.(memberIndex);
  };

  const openBacklogCard = (state: Readonly<GameState>): void => {
    // 5 случайных тикетов без повторов.
    const poolTickets = [...CLICKS.tickets];
    const chosen: string[] = [];
    for (let i = 0; i < 5 && poolTickets.length > 0; i += 1) {
      const index = Math.floor(Math.random() * poolTickets.length);
      const [picked] = poolTickets.splice(index, 1);
      if (picked) chosen.push(picked);
    }
    card.innerHTML = '';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'scene-card__close';
    close.textContent = CLICKS.card.close;
    close.setAttribute('aria-label', 'Закрыть карточку');
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      hideCard();
    });
    const title = document.createElement('h3');
    title.className = 'scene-card__title';
    title.textContent = CLICKS.card.backlogTitle;
    const ideas = document.createElement('p');
    ideas.className = 'scene-card__line';
    ideas.textContent = `${CLICKS.card.ideasLabel}${state.counters.ideas}`;
    const ticketsTitle = document.createElement('p');
    ticketsTitle.className = 'scene-card__line scene-card__joke';
    ticketsTitle.textContent = CLICKS.card.ticketsLabel;
    const list = document.createElement('ul');
    list.className = 'scene-card__tickets';
    for (const ticket of chosen) {
      const li = document.createElement('li');
      li.textContent = `${CLICKS.tips.ticketPrefix}${ticket}`;
      list.appendChild(li);
    }
    card.append(close, title, ideas, ticketsTitle, list);
    cardMode = 'backlog';
    cardMember = -1;
    cardLife = CLICKS.cardSeconds;
    card.hidden = false;
    deps.audio?.paper();
  };

  const projectToScreen = (x: number, y: number, z: number): { sx: number; sy: number; visible: boolean } => {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return {
      sx: (v.x * 0.5 + 0.5) * window.innerWidth,
      sy: (1 - (v.y * 0.5 + 0.5)) * window.innerHeight,
      visible: v.z <= 1 && v.z >= -1,
    };
  };

  /** Всплывающая фраза снаружи (deploy.ts, кот): без координат — по центру экрана. */
  const toast = (text: string, x?: number, y?: number): void => {
    if (x === undefined || y === undefined) {
      showToast(text, window.innerWidth / 2, window.innerHeight * 0.42);
      return;
    }
    showToast(text, x, y);
  };

  const toastAbove = (text: string, x: number, z: number, height = 2.2): void => {
    const p = projectToScreen(x, height, z);
    showToast(text, p.sx, p.sy);
  };

  const updateCardPosition = (): void => {
    if (cardMode === 'none') return;
    if (cardMode === 'member') {
      const member = members[cardMember];
      if (!member) {
        hideCard();
        return;
      }
      // Карточка персонажа — сбоку от него, чтобы не перекрывать облачко с репликой над головой.
      const { sx, sy, visible } = projectToScreen(member.position.x, member.position.y + 2.1, member.position.z);
      if (!visible) {
        card.style.visibility = 'hidden';
        return;
      }
      card.style.visibility = 'visible';
      const margin = 10;
      const gap = 34;
      const width = card.offsetWidth || 300;
      const height = card.offsetHeight || 150;
      let left = sx + gap;
      if (left + width > window.innerWidth - margin) left = sx - width - gap;
      left = Math.min(Math.max(margin, left), window.innerWidth - width - margin);
      const top = Math.min(Math.max(margin, sy - height * 0.55), window.innerHeight - height - margin);
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
      return;
    }
    // Карточка BACKLOG — над ящиком.
    const { sx, sy, visible } = projectToScreen(LAYOUT.backlog.x, 3.1, LAYOUT.backlog.z);
    if (!visible) {
      card.style.visibility = 'hidden';
      return;
    }
    card.style.visibility = 'visible';
    const margin = 10;
    const width = card.offsetWidth || 300;
    const height = card.offsetHeight || 150;
    const left = Math.min(Math.max(margin, sx - width / 2), window.innerWidth - width - margin);
    const top = Math.min(Math.max(margin, sy - height - 14), window.innerHeight - height - margin);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  };

  // -------------------------------------------------------------------------
  // Клики
  // -------------------------------------------------------------------------
  const handleClick = (hit: PickHit | null, state: Readonly<GameState>): void => {
    if (!hit) {
      hideCard();
      return;
    }
    const proj = (x: number, y: number, z: number): [number, number] => {
      const p = projectToScreen(x, y, z);
      return [p.sx, p.sy];
    };
    switch (hit.kind) {
      case 'member':
        openMemberCard(hit.memberIndex, state);
        break;
      case 'backlog':
        openBacklogCard(state);
        break;
      case 'tree': {
        tree.pulseFlash(CLICKS.treePulseSeconds, CLICKS.treePulseStrength);
        deps.audio?.sparkle();
        const [sx, sy] = proj(LAYOUT.tree.x, 7.4, LAYOUT.tree.z);
        showToast(CLICKS.tips.tree, sx, sy);
        break;
      }
      case 'moon': {
        spawnStarRain();
        deps.audio?.chime();
        const [sx, sy] = proj(CLICKS.moonPosition.x, CLICKS.moonPosition.y - 4.5, CLICKS.moonPosition.z);
        showToast(CLICKS.tips.moon, sx, sy);
        break;
      }
      case 'web2': {
        deps.audio?.pop();
        const [sx, sy] = proj(LAYOUT.web2.x, 2.1, LAYOUT.web2.z);
        showToast(CLICKS.tips.web2, sx, sy);
        break;
      }
      case 'rocket': {
        deps.audio?.pop();
        const [sx, sy] = proj(pad.x, 11.2, pad.z);
        showToast(CLICKS.tips.rocket, sx, sy);
        break;
      }
      case 'fence': {
        const phrase = CLICKS.fencePhrases[fenceToggle ? 1 : 0] ?? CLICKS.fencePhrases[0];
        fenceToggle = !fenceToggle;
        deps.audio?.pop();
        const [sx, sy] = proj(hit.point.x, Math.min(hit.point.y + 1.2, 4.8), hit.point.z);
        showToast(phrase, sx, sy);
        break;
      }
      case 'cooler': {
        spawnBubbles();
        deps.audio?.bubble();
        const [sx, sy] = proj(coolerX, coolerY + 1.2, coolerZ);
        showToast(CLICKS.tips.cooler, sx, sy);
        break;
      }
      case 'market': {
        const market = deps.marketplace;
        if (!market) break;
        const before = market.phase();
        if (before === 'assembling') break;
        market.press();
        if (before === 'intact') deps.audio?.crash();
        else {
          deps.audio?.pop();
          deps.audio?.chime();
        }
        const [sx, sy] = proj(LAYOUT.marketButton.x, 1.35, LAYOUT.marketButton.z);
        showToast(before === 'intact' ? CLICKS.market.toastCollapse : CLICKS.market.toastCollect, sx, sy);
        break;
      }
      case 'pp20':
      case 'tariff': {
        const isPp20 = hit.kind === 'pp20';
        const handle = isPp20 ? deps.pp20 : deps.tariff;
        const copy = isPp20 ? CLICKS.pp20 : CLICKS.tariff;
        if (!handle) break;
        const before = handle.phase();
        if (before === 'assembling') break;
        handle.press();
        if (before === 'intact') deps.audio?.crash();
        else {
          deps.audio?.pop();
          deps.audio?.chime();
        }
        const px = isPp20 ? LAYOUT.scrap.x - 1.5 : LAYOUT.tariff.x;
        const py = isPp20 ? 3.2 : 4.1;
        const pz = isPp20 ? LAYOUT.scrap.z - 0.4 : LAYOUT.tariff.z;
        const [sx, sy] = proj(px, py, pz);
        showToast(before === 'intact' ? pickLine(copy.toastCollapse) : pickLine(copy.toastCollect), sx, sy);
        break;
      }
      case 'sound': {
        const wasOn = deps.audio?.enabled ?? false;
        if (deps.audio) {
          if (wasOn) {
            // Щелчок слышен до выключения звука.
            deps.audio.buttonClick();
            deps.audio.toggle();
          } else {
            deps.audio.toggle();
            deps.audio.buttonClick();
          }
        }
        const [sx, sy] = proj(LAYOUT.officeSound.x, LAYOUT.officeSound.y + 1.05, LAYOUT.officeSound.z);
        showToast(wasOn ? CLICKS.sound.toastOff : CLICKS.sound.toastOn, sx, sy);
        break;
      }
      case 'cat': {
        const cat = deps.cat;
        if (!cat) break;
        // Кот-тимлид «муркает»: урчание и реплика над ним.
        const text = cat.purr();
        const [sx, sy] = proj(cat.position.x, CAT.bubbleAbove, cat.position.z);
        showToast(text, sx, sy);
        break;
      }
      case 'mandarin': {
        deps.audio?.pop();
        const spot = deps.mandarin?.position;
        const [sx, sy] = spot
          ? proj(spot.x, MANDARIN.height + 1.1, spot.z)
          : ([window.innerWidth / 2, window.innerHeight * 0.45] as const);
        showToast(MANDARIN.toastGrab, sx, sy);
        break;
      }
      case 'snowroll': {
        const roll = deps.snowroll;
        if (!roll) break;
        const [sx, sy] = proj(roll.position.x, roll.position.y + roll.radius() + 0.6, roll.position.z);
        if (!roll.launch()) showToast(SNOW_ROLL.toastHint, sx, sy);
        break;
      }
      case 'snowman': {
        // Три клика по снеговику — и он превращается в снежный ком (avalanche.ts).
        deps.avalanche?.poke();
        break;
      }
      case 'keg': {
        // Настойчивые клики по бочонку поднимают команду на пир (party.ts).
        const started = deps.onKegClick?.() ?? false;
        spawnFoam(true);
        deps.audio?.beerTap();
        const [sx, sy] = proj(LAYOUT.beerKeg.x, 2.95, LAYOUT.beerKeg.z);
        if (!started) showToast(pickLine(PARTY.keg.toasts), sx, sy);
        break;
      }
    }
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    down = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() };

    // Мандарин и снежный ком: сразу берём «в руку» и отключаем вращение камеры на время
    // перетаскивания. Для мандарина важна скорость броска, для кома — пройденный путь (рост).
    if (!deps.mandarin && !deps.snowroll) return;
    if (drag) return;
    const picked = pickAt(event.clientX, event.clientY);
    if (picked.blockedByPult) return;
    const kind = picked.hit?.kind;
    if (kind !== 'mandarin' && kind !== 'snowroll') return;
    if (kind === 'mandarin' && !deps.mandarin) return;
    if (kind === 'snowroll' && !deps.snowroll) return;
    const point = pointOnSnow(event.clientX, event.clientY);
    if (!point) return;
    drag = {
      kind,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: point.x,
      lastZ: point.z,
      vx: 0,
      vz: 0,
      lastTime: performance.now(),
    };
    if (deps.controls) deps.controls.enabled = false;
    domElement.style.cursor = 'grabbing';
    hovered = null;
    refreshTip();
  };

  const onPointerMove = (event: PointerEvent): void => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (drag && event.pointerId === drag.pointerId) {
      const point = pointOnSnow(event.clientX, event.clientY);
      if (point) {
        const now = performance.now();
        const dtMs = Math.max(1, now - drag.lastTime);
        const instVx = ((point.x - drag.lastX) / dtMs) * 1000;
        const instVz = ((point.z - drag.lastZ) / dtMs) * 1000;
        drag.vx = drag.vx * 0.5 + instVx * 0.5;
        drag.vz = drag.vz * 0.5 + instVz * 0.5;
        drag.lastX = point.x;
        drag.lastZ = point.z;
        drag.lastTime = now;
        if (drag.kind === 'mandarin') deps.mandarin?.dragTo(point.x, point.z);
        else deps.snowroll?.dragTo(point.x, point.z);
      }
      return;
    }
    if (down && event.pointerId === down.pointerId) {
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      if (moved > PULT_CLICK_MOVE_PX) {
        // Это вращение камеры, а не клик по объекту.
        down = null;
        hovered = null;
        refreshTip();
      }
      return;
    }
    if (event.pointerType === 'touch') {
      hovered = null;
      refreshTip();
      return;
    }
    const picked = pickAt(event.clientX, event.clientY);
    if (picked.blockedByPult) {
      hovered = null;
      refreshTip();
      return;
    }
    const prevKind = hovered?.kind ?? null;
    hovered = picked.hit;
    if (hovered) domElement.style.cursor = 'pointer';
    else if (prevKind !== null && domElement.style.cursor === 'pointer') domElement.style.cursor = '';
    refreshTip();
  };

  const onPointerUp = (event: PointerEvent): void => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (drag && event.pointerId === drag.pointerId) {
      const finished = drag;
      drag = null;
      if (deps.controls) deps.controls.enabled = true;
      if (domElement.style.cursor === 'grabbing') domElement.style.cursor = '';
      const moved = Math.hypot(event.clientX - finished.startX, event.clientY - finished.startY);
      down = null;
      if (finished.kind === 'snowroll') {
        deps.snowroll?.release();
        // Клик по кому (без перетаскивания) — запулить его в ракету.
        if (moved <= PULT_CLICK_MOVE_PX) {
          handleClick({ kind: 'snowroll', memberIndex: -1, point: new THREE.Vector3() }, getState());
        }
      } else if (moved <= PULT_CLICK_MOVE_PX) {
        // Это был клик, а не бросок: подсказка и мандарин на месте.
        deps.mandarin?.release(0, 0);
        handleClick({ kind: 'mandarin', memberIndex: -1, point: new THREE.Vector3() }, getState());
      } else {
        deps.mandarin?.release(finished.vx, finished.vz);
        if (Math.hypot(finished.vx, finished.vz) > 1.5) {
          deps.audio?.pop();
          const spot = deps.mandarin?.position;
          if (spot) toastAbove(MANDARIN.toastRoll, spot.x, spot.z, MANDARIN.height + 1.1);
        }
      }
      if (event.pointerType !== 'touch') {
        const picked = pickAt(event.clientX, event.clientY);
        hovered = picked.blockedByPult ? null : picked.hit;
        if (hovered) domElement.style.cursor = 'pointer';
        refreshTip();
      }
      return;
    }
    if (down && event.pointerId === down.pointerId) {
      const elapsed = performance.now() - down.time;
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      down = null;
      if (moved <= PULT_CLICK_MOVE_PX && elapsed <= PULT_CLICK_MS) {
        const picked = pickAt(event.clientX, event.clientY);
        if (!picked.blockedByPult) {
          if (picked.hit) {
            handleClick(picked.hit, getState());
          } else {
            // Клик по пустому снегу — бросок снежка (пасхалка этапа 12).
            hideCard();
            deps.snowball?.throwAt(event.clientX, event.clientY);
          }
        }
      }
    }
    if (event.pointerType !== 'touch') {
      const picked = pickAt(event.clientX, event.clientY);
      hovered = picked.blockedByPult ? null : picked.hit;
      if (hovered) domElement.style.cursor = 'pointer';
      refreshTip();
    }
  };

  const onPointerCancel = (): void => {
    if (drag) {
      drag = null;
      if (deps.controls) deps.controls.enabled = true;
      deps.mandarin?.release(0, 0);
      deps.snowroll?.release();
    }
    down = null;
    hovered = null;
    if (domElement.style.cursor === 'grabbing') domElement.style.cursor = '';
    refreshTip();
  };

  const onPointerLeave = (): void => {
    if (!down) {
      hovered = null;
      refreshTip();
      if (domElement.style.cursor === 'pointer') domElement.style.cursor = '';
    }
  };

  /** Двойной клик по ёлке (пасхалка) — перехватываем в capture, чтобы не сработал возврат камеры. */
  const onDoubleClick = (event: MouseEvent): void => {
    const picked = pickAt(event.clientX, event.clientY);
    if (picked.blockedByPult || picked.hit?.kind !== 'tree') return;
    tree.jump();
    deps.audio?.boing();
    const p = projectToScreen(LAYOUT.tree.x, 8.6, LAYOUT.tree.z);
    showToast(CLICKS.tips.treeJump, p.sx, p.sy);
    event.stopPropagation();
    event.preventDefault();
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerCancel);
  domElement.addEventListener('pointerleave', onPointerLeave);
  domElement.addEventListener('dblclick', onDoubleClick, true);

  // -------------------------------------------------------------------------
  // Кадр
  // -------------------------------------------------------------------------
  const update = (dt: number, state: Readonly<GameState>): void => {
    lastState = state;
    // Прокси персонажей следуют за чиби.
    for (let i = 0; i < members.length; i += 1) {
      const member = members[i];
      const mesh = memberProxies[i];
      if (!member || !mesh) continue;
      mesh.position.set(member.position.x, member.position.y + 1.25, member.position.z);
    }
    // Кот-тимлид гуляет — его прокси едет за ним.
    if (deps.cat) catProxy.position.set(deps.cat.position.x, 0.55, deps.cat.position.z);
    // Снежный ком катается — прокси следует за ним (и растёт вместе с комом);
    // пока ком летит или ждёт пересоздания, прокси убираем, чтобы не ловить клики.
    if (deps.snowroll) {
      if (deps.snowroll.alive()) {
        snowRollProxy.position.copy(deps.snowroll.position);
        snowRollProxy.scale.setScalar(Math.max(1, deps.snowroll.radius()));
      } else {
        snowRollProxy.position.set(0, -100, 0);
      }
    }
    // Снеговик есть только «в покое»: пока катится ком или идёт пересборка, его не кликнуть.
    if (snowmanProxy) {
      if (deps.avalanche?.alive() !== false) snowmanProxy.position.set(LAYOUT.snowman.x, 1.6, LAYOUT.snowman.z);
      else snowmanProxy.position.set(0, -100, 0);
    }

    // Лёгкое мерцание гирлянды при наведении на ёлку (init.md §8.3).
    if (hovered?.kind === 'tree') {
      tree.pulseFlash(CLICKS.treeHoverPulseSeconds, CLICKS.treeHoverStrength);
    }
    // Пока идёт пир у бочонка — из крана льётся пена.
    if (deps.isParty?.()) {
      foamTimer -= dt;
      if (foamTimer <= 0) {
        foamTimer = PARTY.foamEvery;
        spawnFoam(false);
      }
    } else {
      foamTimer = 0;
    }

    if (
      hovered?.kind === 'backlog' ||
      hovered?.kind === 'sound' ||
      hovered?.kind === 'market' ||
      hovered?.kind === 'pp20' ||
      hovered?.kind === 'tariff' ||
      hovered?.kind === 'keg'
    ) {
      refreshTip();
    }

    // Карточка: таймер жизни и следование за 3D-точкой.
    if (cardMode !== 'none') {
      cardLife -= dt;
      if (cardLife <= 0) hideCard();
      else updateCardPosition();
    }

    // Всплывающие фразы: поднимаются вверх и тают.
    for (let i = toasts.length - 1; i >= 0; i -= 1) {
      const item = toasts[i];
      if (!item) continue;
      item.life -= dt;
      if (item.life <= 0) {
        item.el.remove();
        toasts.splice(i, 1);
        continue;
      }
      const k = 1 - item.life / item.total;
      // При prefers-reduced-motion фраза не уезжает вверх — только гаснет.
      const rise = REDUCED_MOTION ? 0 : k * 34;
      item.el.style.transform = `translate(-50%, calc(-50% - ${rise.toFixed(1)}px))`;
      item.el.style.opacity = String(Math.min(1, (1 - k) * 2.4));
    }
    for (const item of toasts) {
      item.el.style.left = `${Math.min(Math.max(10, item.x), window.innerWidth - 10)}px`;
      item.el.style.top = `${Math.min(Math.max(10, item.y), window.innerHeight - 10)}px`;
    }

    pool.update(dt);
  };

  return {
    group,
    toast,
    toastAbove,
    update,
    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
      domElement.removeEventListener('pointerleave', onPointerLeave);
      domElement.removeEventListener('dblclick', onDoubleClick, true);
      tip.remove();
      card.remove();
      for (const toast of toasts) toast.el.remove();
      toasts.length = 0;
      pool.dispose();
      for (const item of disposables) item.dispose();
      disposables.length = 0;
      group.removeFromParent();
    },
  };
}
