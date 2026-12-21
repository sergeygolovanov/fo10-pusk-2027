/**
 * Болтовня персонажей за работой (вариант A): только в MAKING и REPAIR, раз в 8–14 с
 * случайный герой получает облачко с фразой своей роли (наборы — SAYINGS в data.ts).
 * В сюжетных фазах, финале и RESET персонажи молчат; тексты не повторяются подряд.
 */
import * as THREE from 'three';
import { SAYINGS, type RoleId } from './data';
import { createSpeechBubble, type SpeechBubble } from './effects';
import type { GameState } from './state';
import type { TeamMember } from './team';

export interface SayingsDeps {
  readonly members: readonly TeamMember[];
}

export interface SayingsView {
  readonly group: THREE.Group;
  update(dt: number, state: Readonly<GameState>): void;
  dispose(): void;
}

interface ActiveBubble {
  readonly bubble: SpeechBubble;
  memberIndex: number;
  life: number;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randomCooldown(): number {
  return rand(SAYINGS.cooldownMin, SAYINGS.cooldownMax);
}

export function createSayings(deps: SayingsDeps): SayingsView {
  const group = new THREE.Group();
  group.name = 'sayings';
  const { members } = deps;

  // Пул облачков: одновременно говорят максимум 1–2 персонажа.
  const pool: SpeechBubble[] = [];
  for (let i = 0; i < SAYINGS.maxActive; i += 1) {
    const bubble = createSpeechBubble();
    group.add(bubble.sprite);
    pool.push(bubble);
  }
  const active: ActiveBubble[] = [];
  const lastPhraseByRole = new Map<RoleId, string>();
  let lastSpeaker = -1;
  let timer = randomCooldown();

  const hideAll = (): void => {
    for (const item of active) item.bubble.hide();
    active.length = 0;
  };

  const pickPhrase = (role: RoleId): string => {
    const list: readonly string[] = SAYINGS.byRole[role];
    if (list.length === 0) return '';
    const last = lastPhraseByRole.get(role);
    let phrase = list[Math.floor(Math.random() * list.length)] ?? '';
    if (list.length > 1 && phrase === last) {
      // Не повторяем одну и ту же фразу роли два раза подряд.
      const index = (list.indexOf(phrase) + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
      phrase = list[index] ?? phrase;
    }
    lastPhraseByRole.set(role, phrase);
    return phrase;
  };

  const speak = (): void => {
    if (members.length === 0) return;
    const busyBubbles = new Set(active.map((item) => item.bubble));
    const freeBubble = pool.find((bubble) => !busyBubbles.has(bubble));
    if (!freeBubble) return;

    // Случайный персонаж, который ещё не говорит; по возможности — не тот же, кто прошлым.
    const busyMembers = new Set(active.map((item) => item.memberIndex));
    const candidates: number[] = [];
    for (let i = 0; i < members.length; i += 1) {
      if (!busyMembers.has(i) && i !== lastSpeaker) candidates.push(i);
    }
    if (candidates.length === 0) {
      for (let i = 0; i < members.length; i += 1) {
        if (!busyMembers.has(i)) candidates.push(i);
      }
    }
    if (candidates.length === 0) return;
    const memberIndex = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
    const member = members[memberIndex];
    if (!member) return;
    const phrase = pickPhrase(member.role);
    if (!phrase) return;

    freeBubble.show(phrase);
    freeBubble.setPosition(member.position.x, member.position.y + SAYINGS.aboveHead, member.position.z);
    freeBubble.update(0);
    active.push({ bubble: freeBubble, memberIndex, life: SAYINGS.bubbleSeconds });
    lastSpeaker = memberIndex;
  };

  const update = (dt: number, state: Readonly<GameState>): void => {
    const production = state.mode === 'MAKING' || state.mode === 'REPAIR';
    if (!production) {
      // В сюжетных сценах, финале и сбросе персонажи молчат; после возврата — снова пауза.
      if (active.length > 0) hideAll();
      timer = randomCooldown();
      return;
    }

    // Таймеры активных облачков и слежение за говорящими.
    for (let i = active.length - 1; i >= 0; i -= 1) {
      const item = active[i];
      if (!item) continue;
      item.life -= dt;
      if (item.life <= 0) {
        item.bubble.hide();
        active.splice(i, 1);
        continue;
      }
      const member = members[item.memberIndex];
      if (member) {
        item.bubble.setPosition(member.position.x, member.position.y + SAYINGS.aboveHead, member.position.z);
      }
    }

    timer -= dt;
    if (timer <= 0) {
      speak();
      timer = randomCooldown();
    }

    for (const bubble of pool) bubble.update(dt);
  };

  return {
    group,
    update,
    dispose(): void {
      hideAll();
      for (const bubble of pool) bubble.dispose();
      group.removeFromParent();
    },
  };
}
