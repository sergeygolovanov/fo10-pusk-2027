/**
 * Фоновые события (этап 9, init.md §7): случайные живые сценки, которые не влияют
 * на сюжет и никогда не меняют прогресс. Не чаще раза в 8–12 с, только в MAKING и REPAIR;
 * в сюжетных фазах (CELEBRATE, FENCE, BREAK, READY, LAUNCH) — на паузе; в RESET — clear().
 *
 * События: Backlog overflow (ящик лопается, письма разлетаются, счётчик идей в 0),
 * созвон с большими боссами (экран светится, PO бормочет «Бу-бу-бу…»), marketplace искрит
 * (дым и искры), сопло стреляет (пламя и дым у площадки), метель (снег усиливается),
 * идея прилетела (письмо летит по дуге в BACKLOG, +1 идея).
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { EVENTS, PALETTE, TIMINGS } from './data';
import type { CollapseHandle } from './diorama/collapse';
import { LAYOUT, REPAIR_PAD } from './diorama/layout';
import type { OfficeHandle } from './diorama/office';
import { createSpeechBubble, createVoxelParticlePool } from './effects';
import type { GameState } from './state';

export interface EventCallbacks {
  /** Backlog overflow: счётчик идей сбрасывается в 0 (прогресс не меняется). */
  readonly onBacklogOverflow: () => void;
  /** Идея прилетела: +1 идея (прогресс не меняется). */
  readonly onIdeaArrived: () => void;
}

export interface EventScheduler {
  readonly group: THREE.Group;
  update(dt: number, state: Readonly<GameState>, time: number): void;
  /** Множитель интенсивности снегопада: 1 — обычный, >1 — метель. */
  snowIntensity(): number;
  /** Вызывается при RESET: отменяет активные эффекты и запланированные события. */
  clear(): void;
  dispose(): void;
}

export interface EventDeps {
  readonly office: OfficeHandle;
  readonly callbacks: EventCallbacks;
  /** Только для dev-предпросмотра (?event=...): запускать выбранное событие вне очереди. */
  readonly forceKind?: EventKind | null;
  /** Звук (этап 10): событие озвучивается, если звук включён. */
  readonly audio?: AudioEngine;
  /** PP20: пока монстр рассыпан на кубики, дымок не идёт. */
  readonly pp20?: CollapseHandle;
}

export type EventKind = 'backlog' | 'bosses' | 'marketplace' | 'nozzle' | 'blizzard' | 'idea';
export const EVENT_KINDS: readonly EventKind[] = ['backlog', 'bosses', 'marketplace', 'nozzle', 'blizzard', 'idea'];

const EVENT_WEIGHTS: readonly (readonly [EventKind, number])[] = [
  ['backlog', 2],
  ['bosses', 2],
  ['marketplace', 2],
  ['nozzle', 1.4],
  ['blizzard', 2],
  ['idea', 2.4],
];

const EVENT_DURATIONS: Record<EventKind, number> = {
  backlog: 0.3,
  bosses: EVENTS.bossesSeconds,
  marketplace: EVENTS.marketplaceSeconds,
  nozzle: EVENTS.nozzleSeconds,
  blizzard: EVENTS.blizzardSeconds,
  idea: EVENTS.ideaSeconds,
};

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickColor(list: readonly number[], fallback: number): number {
  return list[Math.floor(Math.random() * list.length)] ?? fallback;
}

function randomGap(): number {
  const [min, max] = TIMINGS.eventCooldown;
  return rand(min, max);
}

export function createEventScheduler(deps: EventDeps): EventScheduler {
  const group = new THREE.Group();
  group.name = 'events';

  // --- Пулы частиц ---
  const sparks = createVoxelParticlePool(
    EVENTS.capacities.sparks,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'event-sparks',
  );
  const smoke = createVoxelParticlePool(
    EVENTS.capacities.smoke,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      toneMapped: false,
    }),
    'event-smoke',
  );
  smoke.mesh.renderOrder = 3;
  const papers = createVoxelParticlePool(
    EVENTS.capacities.papers,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'event-papers',
  );
  group.add(sparks.mesh, smoke.mesh, papers.mesh);

  // --- Письмо «Идея прилетела»: летит по дуге от стола аналитиков в BACKLOG ---
  const ideaGeo = new THREE.BoxGeometry(0.62, 0.09, 0.42);
  const ideaMat = new THREE.MeshStandardMaterial({
    color: PALETTE.cream,
    roughness: 0.9,
    metalness: 0.0,
    emissive: PALETTE.warm,
    emissiveIntensity: 0.25,
  });
  const ideaPaper = new THREE.Mesh(ideaGeo, ideaMat);
  ideaPaper.name = 'idea-paper';
  ideaPaper.visible = false;
  group.add(ideaPaper);

  // --- Спичбабл PO «Бу-бу-бу…» на созвоне с боссами ---
  const bubble = createSpeechBubble();
  bubble.setPosition(LAYOUT.office.x, LAYOUT.officeFloorY + 3.45, LAYOUT.office.z + 0.35);
  group.add(bubble.sprite);

  const pad = LAYOUT.repairPad;
  const baseY = REPAIR_PAD.size;
  const backlogX = LAYOUT.backlog.x;
  const backlogZ = LAYOUT.backlog.z;
  const ideaStart = new THREE.Vector3(EVENTS.ideaStart.x, EVENTS.ideaStart.y, EVENTS.ideaStart.z);
  const ideaEnd = new THREE.Vector3(backlogX, 2.05, backlogZ);
  const ideaCtrl = new THREE.Vector3(
    (ideaStart.x + ideaEnd.x) / 2,
    Math.max(ideaStart.y, ideaEnd.y) + EVENTS.ideaArcLift,
    (ideaStart.z + ideaEnd.z) / 2,
  );
  const ideaPos = new THREE.Vector3();

  // --- Состояние планировщика ---
  let timer = randomGap();
  let activeKind: EventKind | null = null;
  let activeTime = 0;
  let lastKind: EventKind | null = null;
  let sparkTimer = 0;
  let smokeTimer = 0;
  let ideaActive = false;
  let ideaTime = 0;
  let ideaSparkTimer = 0;
  let snowCurrent = 1;
  let pp20Timer: number = EVENTS.pp20SmokeFirst;

  const spawnPaper = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life = rand(2.4, 3.6)): void => {
    papers.spawn({
      x,
      y,
      z,
      vx,
      vy,
      vz,
      size: rand(0.3, 0.42),
      sizeY: 0.24,
      color: pickColor(EVENTS.colors.papers, PALETTE.cream),
      life,
      gravity: 5.4,
      drag: 0.55,
      bounce: 0.28,
      spin: 8,
      fade: 0.28,
      ground: 0.06,
    });
  };

  const spawnSpark = (
    x: number,
    y: number,
    z: number,
    speed: number,
    up: number,
    colors: readonly number[] = EVENTS.colors.sparks,
    gravity = 4.5,
    life = rand(0.45, 0.95),
  ): void => {
    const angle = rand(0, Math.PI * 2);
    sparks.spawn({
      x,
      y,
      z,
      vx: Math.cos(angle) * speed * rand(0.5, 1),
      vy: up * rand(0.5, 1.2),
      vz: Math.sin(angle) * speed * rand(0.5, 1),
      size: rand(0.14, 0.28),
      color: pickColor(colors, PALETTE.gold),
      life,
      gravity,
      drag: 0.7,
      spin: 6,
      fade: 0.3,
      ground: 0.05,
    });
  };

  const spawnSmoke = (x: number, y: number, z: number, scale = 1, vy = 1.5, life = rand(1.3, 2.1)): void => {
    smoke.spawn({
      x: x + rand(-0.2, 0.2),
      y,
      z: z + rand(-0.2, 0.2),
      vx: rand(-0.6, 0.6),
      vy: vy * rand(0.75, 1.2),
      vz: rand(-0.5, 0.7),
      size: rand(0.5, 0.85) * scale,
      color: pickColor(EVENTS.colors.smoke, 0x6a7690),
      life,
      gravity: 0,
      drag: 0.7,
      grow: rand(1.5, 2.1),
      spin: 1.4,
      fade: 0.55,
      ground: 0.02,
    });
  };

  // --- Запуск конкретных событий ---
  const startBacklogOverflow = (): void => {
    deps.audio?.paper();
    for (let i = 0; i < 34; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const radius = rand(0.1, 0.9);
      spawnPaper(
        backlogX + Math.cos(angle) * radius,
        1.5 + rand(0.1, 0.6),
        backlogZ + Math.sin(angle) * radius,
        Math.cos(angle) * rand(1.6, 4.4),
        rand(4.6, 8.2),
        Math.sin(angle) * rand(1.6, 4.4),
      );
    }
    for (let i = 0; i < 16; i += 1) spawnSpark(backlogX, 1.7, backlogZ, 3.2, 4.2, EVENTS.colors.papers, 4.0, rand(0.4, 0.8));
    deps.callbacks.onBacklogOverflow();
  };

  const startNozzle = (): void => {
    deps.audio?.nozzle();
    // Пламя вырывается из сопла и расходится по снегу.
    for (let i = 0; i < 64; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(3.4, 8.2);
      sparks.spawn({
        x: pad.x + Math.cos(angle) * 0.5,
        y: baseY + rand(0.4, 1.3),
        z: pad.z + Math.sin(angle) * 0.5,
        vx: Math.cos(angle) * speed,
        vy: rand(0.5, 3.2),
        vz: Math.sin(angle) * speed,
        size: rand(0.26, 0.5),
        color: pickColor(EVENTS.colors.flames, 0xffc14d),
        life: rand(0.45, 0.95),
        gravity: 3.6,
        drag: 1.2,
        spin: 6,
        fade: 0.35,
        ground: 0.05,
      });
    }
    for (let i = 0; i < 20; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const radius = rand(0.6, 2.8);
      spawnSmoke(pad.x + Math.cos(angle) * radius, baseY + rand(0.1, 0.7), pad.z + Math.sin(angle) * radius, 1.15, 1.0);
    }
  };

  const startMarketplace = (): void => {
    deps.audio?.spark();
    const mx = LAYOUT.marketplace.x;
    const mz = LAYOUT.marketplace.z;
    // Стартовый залп: дым и сноп искр с корпуса ракеты (она стала крупнее — выше и шире).
    for (let i = 0; i < 20; i += 1) {
      spawnSpark(mx + rand(-0.85, 0.85), rand(1.6, 4.6), mz + rand(-0.75, 0.75), rand(2.0, 4.8), rand(1.4, 4.2));
    }
    for (let i = 0; i < 7; i += 1) spawnSmoke(mx + rand(-0.65, 0.65), rand(1.0, 4.2), mz + rand(-0.5, 0.5), 1.05, 1.7);
  };

  const startIdea = (): void => {
    ideaActive = true;
    ideaTime = 0;
    ideaSparkTimer = 0;
    ideaPaper.visible = true;
    ideaPaper.position.copy(ideaStart);
  };

  const startEvent = (kind: EventKind): void => {
    activeKind = kind;
    activeTime = 0;
    sparkTimer = 0;
    smokeTimer = 0;
    if (kind === 'backlog') startBacklogOverflow();
    else if (kind === 'nozzle') startNozzle();
    else if (kind === 'marketplace') startMarketplace();
    else if (kind === 'idea') startIdea();
    else if (kind === 'bosses') {
      bubble.show(EVENTS.texts.bossMumble);
      deps.audio?.pop();
    } else if (kind === 'blizzard') deps.audio?.wind();
  };

  const pickNextKind = (): EventKind => {
    const total = EVENT_WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      let roll = Math.random() * total;
      for (const [kind, weight] of EVENT_WEIGHTS) {
        roll -= weight;
        if (roll <= 0) {
          if (kind !== lastKind || attempt === 3) return kind;
          break;
        }
      }
    }
    return 'backlog';
  };

  const updateIdea = (dt: number): void => {
    if (!ideaActive) return;
    ideaTime += dt;
    const u = Math.min(1, ideaTime / EVENTS.ideaSeconds);
    // Квадратичная кривая Безье: start → ctrl → end.
    const a = (1 - u) * (1 - u);
    const b = 2 * (1 - u) * u;
    const c = u * u;
    ideaPos.set(
      a * ideaStart.x + b * ideaCtrl.x + c * ideaEnd.x,
      a * ideaStart.y + b * ideaCtrl.y + c * ideaEnd.y,
      a * ideaStart.z + b * ideaCtrl.z + c * ideaEnd.z,
    );
    ideaPaper.position.copy(ideaPos);
    ideaPaper.rotation.set(ideaTime * 5.2, ideaTime * 3.7, Math.sin(ideaTime * 7) * 0.5);

    // Светящийся след за письмом.
    ideaSparkTimer += dt;
    while (ideaSparkTimer >= 0.035) {
      ideaSparkTimer -= 0.035;
      sparks.spawn({
        x: ideaPos.x + rand(-0.12, 0.12),
        y: ideaPos.y + rand(-0.12, 0.12),
        z: ideaPos.z + rand(-0.12, 0.12),
        vx: rand(-0.3, 0.3),
        vy: rand(-0.2, 0.3),
        vz: rand(-0.3, 0.3),
        size: rand(0.1, 0.17),
        color: pickColor([PALETTE.gold, PALETTE.warm, PALETTE.cyan], PALETTE.gold),
        life: rand(0.3, 0.55),
        gravity: 0.4,
        drag: 1.0,
        spin: 2,
        fade: 0.4,
        ground: -10,
      });
    }

    if (u >= 1) {
      ideaActive = false;
      ideaPaper.visible = false;
      for (let i = 0; i < 14; i += 1) spawnSpark(ideaEnd.x, ideaEnd.y, ideaEnd.z, 2.4, 3.4);
      deps.audio?.chime();
      deps.callbacks.onIdeaArrived();
    }
  };

  const tickActive = (dt: number, time: number): void => {
    if (activeKind === null) return;
    activeTime += dt;
    const kind = activeKind;

    if (kind === 'marketplace') {
      const mx = LAYOUT.marketplace.x;
      const mz = LAYOUT.marketplace.z;
      smokeTimer += dt;
      while (smokeTimer >= EVENTS.marketplaceSmokeEvery) {
        smokeTimer -= EVENTS.marketplaceSmokeEvery;
        spawnSmoke(mx + rand(-0.65, 0.65), rand(0.8, 4.4), mz + rand(-0.5, 0.5), rand(0.85, 1.2), 1.6);
      }
      sparkTimer += dt;
      while (sparkTimer >= EVENTS.marketplaceSparkEvery) {
        sparkTimer -= EVENTS.marketplaceSparkEvery;
        if (Math.random() < 0.22) deps.audio?.spark();
        const angle = rand(0, Math.PI * 2);
        const speed = rand(1.6, 4.4);
        sparks.spawn({
          x: mx + rand(-0.8, 0.8),
          y: rand(1.8, 4.8),
          z: mz + rand(-0.7, 0.7),
          vx: Math.cos(angle) * speed,
          vy: rand(1.6, 4.2),
          vz: Math.sin(angle) * speed,
          size: rand(0.2, 0.36),
          color: pickColor(EVENTS.colors.sparks, PALETTE.gold),
          life: rand(0.6, 1.1),
          gravity: 4.6,
          drag: 0.8,
          spin: 7,
          fade: 0.3,
          ground: 0.05,
        });
      }
    } else if (kind === 'nozzle') {
      // Короткий шлейф пламени у сопла в первые три четверти секунды.
      if (activeTime < 0.75) {
        smokeTimer += dt;
        while (smokeTimer >= 0.035) {
          smokeTimer -= 0.035;
          spawnSpark(pad.x + rand(-0.7, 0.7), baseY + rand(0.2, 1.0), pad.z + rand(-0.7, 0.7), rand(2.4, 4.8), rand(0.5, 2.2), EVENTS.colors.flames, 3.4, rand(0.35, 0.7));
        }
      }
    } else if (kind === 'bosses') {
      const dur = EVENTS.bossesSeconds;
      const fadeIn = Math.min(1, activeTime / 0.4);
      const fadeOut = Math.min(1, Math.max(0, (dur - activeTime) / 0.55));
      deps.office.setCall(Math.min(fadeIn, fadeOut), time);
    }

    if (activeTime >= EVENT_DURATIONS[kind]) {
      if (kind === 'bosses') {
        deps.office.setCall(0, time);
        bubble.hide();
      }
      activeKind = null;
      activeTime = 0;
    }
  };

  const clear = (): void => {
    sparks.clear();
    smoke.clear();
    papers.clear();
    ideaActive = false;
    ideaPaper.visible = false;
    bubble.hide();
    deps.office.setCall(0, 0);
    activeKind = null;
    activeTime = 0;
    lastKind = null;
    snowCurrent = 1;
    timer = randomGap();
  };

  /** PP20 дымит раз в 10 секунд — фоновая деталь диорамы, работает в любом режиме. */
  const tickPp20 = (dt: number): void => {
    pp20Timer -= dt;
    if (pp20Timer > 0) return;
    pp20Timer = EVENTS.pp20SmokeEvery;
    // Рассыпанный на кубики PP20 не дымит — дождётся сборки.
    if (deps.pp20 && deps.pp20.phase() !== 'intact') return;
    const p = LAYOUT.pp20Smoke;
    for (let i = 0; i < EVENTS.pp20SmokePuffs; i += 1) {
      spawnSmoke(
        p.x + rand(-0.35, 0.35),
        p.y + rand(-0.05, 0.25),
        p.z + rand(-0.25, 0.25),
        rand(0.65, 0.95),
        0.75,
        rand(2.4, 3.4),
      );
    }
  };

  const update = (dt: number, state: Readonly<GameState>, time: number): void => {
    if (state.mode === 'RESET') {
      // СБРОС: события очищаются (init.md §8.1, §9.1) и не запускаются до конца фазы.
      clear();
      tickPp20(dt);
      sparks.update(dt);
      smoke.update(dt);
      papers.update(dt);
      bubble.update(dt);
      return;
    }

    tickPp20(dt);

    const production = state.mode === 'MAKING' || state.mode === 'REPAIR';
    if (production) {
      const forced = deps.forceKind ?? null;
      if (forced && activeKind === null && !ideaActive) {
        lastKind = forced;
        startEvent(forced);
        timer = randomGap();
      } else if (!forced) {
        timer -= dt * state.speedMultiplier;
        if (timer <= 0 && activeKind === null && !ideaActive) {
          timer = randomGap();
          const kind = pickNextKind();
          lastKind = kind;
          startEvent(kind);
        }
      }
    }
    // В сюжетных фазах таймер на паузе; активные эффекты спокойно догорают.

    updateIdea(dt);
    tickActive(dt, time);

    // Метель: плавный набор и спад интенсивности снега.
    const target = activeKind === 'blizzard' ? EVENTS.blizzardBoost : 1;
    const ramp = Math.min(1, dt * (EVENTS.blizzardRamp > 0 ? 1 / EVENTS.blizzardRamp : 1));
    snowCurrent += (target - snowCurrent) * ramp;
    if (Math.abs(snowCurrent - target) < 0.002) snowCurrent = target;

    sparks.update(dt);
    smoke.update(dt);
    papers.update(dt);
    bubble.update(dt);
  };

  return {
    group,
    update,
    snowIntensity(): number {
      return snowCurrent;
    },
    clear,
    dispose(): void {
      sparks.dispose();
      smoke.dispose();
      papers.dispose();
      ideaPaper.removeFromParent();
      ideaGeo.dispose();
      ideaMat.dispose();
      bubble.dispose();
      group.removeFromParent();
    },
  };
}
