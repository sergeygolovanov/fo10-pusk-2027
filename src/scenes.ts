/**
 * Сюжетные сцены (этап 7, init.md §9.4–9.5): праздник у ёлки и покраска забора.
 *
 * Праздник: ёлка вспыхивает переливами, по бокам сцены стоят хлопушки и стреляют
 * конфетти с мишурой, PO толкает тост — реплики по очереди в спичбабле и строкой на табло.
 * Покраска забора: по полотну волной проявляется яркая картина, lead командует
 * и в конце одобрительно кивает: «Принято!».
 */
import * as THREE from 'three';
import type { AudioEngine } from './audio';
import { FINALE, PALETTE, SCENES, TOAST_QUOTES } from './data';
import type { FenceHandle } from './diorama/fence';
import { TEAM_SPOTS } from './diorama/layout';
import type { TreeHandle } from './diorama/tree';
import { createSpeechBubble, createVoxelParticlePool } from './effects';
import type { CycleMode, GameState } from './state';
import { buildVoxelMesh, disposeVoxelMesh, type Voxel } from './voxel';

export interface SceneMember {
  readonly id: string;
  readonly position: THREE.Vector3;
}

export interface StoryScenesDeps {
  readonly fence: FenceHandle;
  readonly tree: TreeHandle;
  readonly members: readonly SceneMember[];
  /** Звук (этап 10): хлопушки, фанфары, тост (если звук включён). */
  readonly audio?: AudioEngine;
}

export interface StoryScenes {
  readonly group: THREE.Group;
  update(dt: number, state: Readonly<GameState>, time: number): void;
  dispose(): void;
}

/** Текущая реплика тоста PO в празднике (null — тост ещё не начался или уже закончился). */
export function celebrateQuoteAt(modeTime: number): string | null {
  const cfg = SCENES.celebrate;
  const local = modeTime - cfg.toastStart;
  if (local < 0) return null;
  const index = Math.floor(local / cfg.quoteSeconds);
  return TOAST_QUOTES[index] ?? null;
}

/** Строка статуса на табло для сцены покраски забора. */
export function fenceCaptionAt(modeTime: number): string {
  const cfg = SCENES.fence;
  if (modeTime >= cfg.commandStart && modeTime < cfg.commandEnd) return cfg.commandText;
  if (modeTime >= cfg.approveStart && modeTime < cfg.approveEnd) return cfg.approveText;
  if (modeTime >= cfg.paintStart && modeTime < cfg.paintStart + cfg.paintSeconds) return cfg.paintNote;
  return 'Работа стоит — красим забор';
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickColor(list: readonly number[], fallback: number): number {
  return list[Math.floor(Math.random() * list.length)] ?? fallback;
}

/** Две воксельные хлопушки по бокам сцены праздника (один воксельный меш). */
function buildPoppers(): THREE.Group {
  const size = 0.17;
  const list: Voxel[] = [];
  const po = TEAM_SPOTS.celebrate.po;
  const layers: readonly { readonly n: number; readonly color: number; readonly glow?: boolean }[] = [
    { n: 5, color: PALETTE.red },
    { n: 4, color: PALETTE.gold },
    { n: 3, color: PALETTE.red },
    { n: 2, color: PALETTE.gold },
    { n: 1, color: PALETTE.warm, glow: true },
  ];
  for (const side of [-1, 1] as const) {
    const cx = (po.x + side * SCENES.celebrate.popperOffsetX) / size;
    const cz = (po.z + SCENES.celebrate.popperOffsetZ) / size;
    layers.forEach((layer, gy) => {
      for (let dx = 0; dx < layer.n; dx += 1) {
        for (let dz = 0; dz < layer.n; dz += 1) {
          list.push({
            x: cx + dx - (layer.n - 1) / 2,
            y: gy + 0.5,
            z: cz + dz - (layer.n - 1) / 2,
            color: layer.color,
            glow: layer.glow ?? false,
          });
        }
      }
    });
  }
  return buildVoxelMesh(list, { voxelSize: size });
}

export function createStoryScenes(deps: StoryScenesDeps): StoryScenes {
  const group = new THREE.Group();
  group.name = 'story-scenes';

  // Хлопушки и пул конфетти/мишуры.
  const poppers = buildPoppers();
  poppers.name = 'poppers';
  poppers.visible = false;
  group.add(poppers);

  const festive = createVoxelParticlePool(
    SCENES.celebrate.confetti.capacity,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    'confetti',
  );
  group.add(festive.mesh);

  const bubble = createSpeechBubble();
  group.add(bubble.sprite);

  const poMember = deps.members.find((member) => member.id === 'po-0') ?? null;
  const leadMember = deps.members.find((member) => member.id === 'lead-0') ?? null;

  let lastMode: CycleMode | null = null;
  let burstIndex = 0;
  let lastQuoteText: string | null = null;

  const burstPoppers = (): void => {
    deps.audio?.popper();
    const cfg = SCENES.celebrate;
    const conf = cfg.confetti;
    const streamer = cfg.streamer;
    const po = TEAM_SPOTS.celebrate.po;
    for (const side of [-1, 1] as const) {
      const px = po.x + side * cfg.popperOffsetX;
      const pz = po.z + cfg.popperOffsetZ;
      const py = cfg.popperY;
      for (let i = 0; i < cfg.confettiPerBurst; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = rand(conf.speedMin, conf.speedMax);
        festive.spawn({
          x: px + rand(-0.2, 0.2),
          y: py,
          z: pz + rand(-0.2, 0.2),
          vx: Math.cos(angle) * speed * 0.7 + side * rand(0.2, 1.2),
          vy: rand(conf.upwardMin, conf.upwardMax),
          vz: Math.sin(angle) * speed * 0.7 + rand(0.1, 0.8),
          size: rand(0.15, 0.26),
          color: pickColor(conf.colors, PALETTE.gold),
          life: rand(conf.lifeMin, conf.lifeMax),
          gravity: conf.gravity,
          drag: conf.drag,
          spin: conf.spin,
          fade: 0.45,
          ground: 0.05,
        });
      }
      for (let i = 0; i < cfg.streamersPerBurst; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = rand(2.4, 4.8);
        festive.spawn({
          x: px + rand(-0.15, 0.15),
          y: py + 0.15,
          z: pz + rand(-0.15, 0.15),
          vx: Math.cos(angle) * speed + side * 0.4,
          vy: rand(4.2, 6.8),
          vz: Math.sin(angle) * speed + 0.5,
          size: rand(0.07, 0.1),
          sizeY: rand(streamer.length * 0.7, streamer.length * 1.2),
          color: pickColor(streamer.colors, PALETTE.warm),
          life: rand(2.0, 3.0),
          gravity: streamer.gravity,
          drag: streamer.drag,
          spin: streamer.spin,
          fade: 0.4,
          ground: 0.04,
        });
      }
    }
  };

  const updateCelebrate = (state: Readonly<GameState>, time: number): void => {
    const cfg = SCENES.celebrate;
    const t = state.modeTime;
    poppers.visible = true;
    deps.fence.setPainted(state.fencePainted);
    deps.tree.setFlash(0, time);

    // Вспышка ёлки: разгорается к приходу PO и гаснет к концу сцены.
    let flash = 0;
    if (t >= cfg.flashStart) {
      const rise = Math.min(1, (t - cfg.flashStart) / cfg.flashRamp);
      const fall = t >= cfg.flashEnd ? Math.max(0, 1 - (t - cfg.flashEnd) / 0.5) : 1;
      flash = rise * fall;
    }
    if (flash > 0.01) deps.tree.setFlash(flash, time);

    // Залпы хлопушек по расписанию.
    while (burstIndex < cfg.bursts.length && t >= (cfg.bursts[burstIndex] ?? Number.POSITIVE_INFINITY)) {
      burstIndex += 1;
      burstPoppers();
    }

    // Тост PO: облачко над головой, реплики по очереди.
    const quote = celebrateQuoteAt(t);
    if (quote !== lastQuoteText) {
      lastQuoteText = quote;
      if (quote) deps.audio?.toast();
    }
    if (quote && poMember) {
      bubble.setPosition(
        poMember.position.x,
        poMember.position.y + SCENES.bubble.aboveHead,
        poMember.position.z,
      );
      bubble.show(quote);
    } else {
      bubble.hide();
    }
  };

  const updateFence = (state: Readonly<GameState>, time: number): void => {
    const cfg = SCENES.fence;
    const t = state.modeTime;
    poppers.visible = false;
    deps.tree.setFlash(0, time);

    // Волна покраски забора слева направо.
    const progress = Math.min(1, Math.max(0, (t - cfg.paintStart) / cfg.paintSeconds));
    deps.fence.setPaintWave(progress, time);

    let text: string | null = null;
    if (t >= cfg.commandStart && t < cfg.commandEnd) text = cfg.commandText;
    else if (t >= cfg.approveStart && t < cfg.approveEnd) text = cfg.approveText;
    if (text && leadMember) {
      bubble.setPosition(
        leadMember.position.x,
        leadMember.position.y + SCENES.bubble.aboveHead,
        leadMember.position.z,
      );
      bubble.show(text);
    } else {
      bubble.hide();
    }
  };

  /** Финал: после взлёта хлопушки палят конфетти, ёлка мигает в такт танцам. */
  const updateLaunch = (state: Readonly<GameState>, time: number): void => {
    const t = state.modeTime;
    deps.fence.setPainted(state.fencePainted);
    const dancing = t >= FINALE.danceStart;
    poppers.visible = dancing;
    deps.tree.setFlash(dancing ? FINALE.treeFlashAmount : 0, time * FINALE.treeFlashSpeed);
    while (
      burstIndex < FINALE.popperBursts.length &&
      t >= (FINALE.popperBursts[burstIndex] ?? Number.POSITIVE_INFINITY)
    ) {
      burstIndex += 1;
      burstPoppers();
    }
    bubble.hide();
  };

  const update = (dt: number, state: Readonly<GameState>, time: number): void => {
    const mode = state.mode;
    if (mode !== lastMode) {
      lastMode = mode;
      burstIndex = 0;
      lastQuoteText = null;
      bubble.hide();
      if (mode === 'CELEBRATE') deps.audio?.fanfare();
      else if (mode === 'FENCE') deps.audio?.pop();
    }
    if (mode === 'CELEBRATE') {
      updateCelebrate(state, time);
    } else if (mode === 'FENCE') {
      updateFence(state, time);
    } else if (mode === 'LAUNCH') {
      updateLaunch(state, time);
    } else {
      poppers.visible = false;
      deps.tree.setFlash(0, time);
      deps.fence.setPainted(state.fencePainted);
      bubble.hide();
    }
    festive.update(dt);
    bubble.update(dt);
  };

  return {
    group,
    update,
    dispose(): void {
      festive.dispose();
      bubble.dispose();
      disposeVoxelMesh(poppers);
      poppers.removeFromParent();
      group.removeFromParent();
    },
  };
}
