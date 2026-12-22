/**
 * Болтовня персонажей (вариант A + реплика по клику):
 * — в MAKING и REPAIR раз в 5–9 с случайный герой получает облачко с фразой своей роли;
 * — по клику на персонажа он сразу говорит случайную фразу своей роли в любом режиме.
 * Наборы фраз — SAYINGS в data.ts; фразы роли не повторяются подряд.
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
  /** Заставить персонажа memberIndex сказать случайную фразу его роли (клик по персонажу). */
  say(memberIndex: number): void;
  /** Сказать конкретную реплику (реакция на снежок): облачко живёт свой срок в любом режиме. */
  sayLine(memberIndex: number, text: string): void;
  /**
   * Массовая реплика (ругань на чужаков, причитания при перегреве): герои получают облачка
   * с отдельными репликами из lines на seconds секунд; count не задан — все герои,
   * иначе случайная выборка из count человек. Обычные облачка на это время скрываются.
   */
  sayAll(lines: readonly string[], seconds: number, count?: number): void;
  update(dt: number, state: Readonly<GameState>): void;
  dispose(): void;
}

interface ActiveBubble {
  readonly bubble: SpeechBubble;
  memberIndex: number;
  life: number;
  /** Реплика по клику: доживает свой срок даже в сюжетных фазах. */
  readonly byClick: boolean;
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

  // Обычный пул облачков: одновременно говорят максимум 1–2 персонажа.
  const normalPool: SpeechBubble[] = [];
  for (let i = 0; i < SAYINGS.maxActive; i += 1) {
    const bubble = createSpeechBubble();
    group.add(bubble.sprite);
    normalPool.push(bubble);
  }
  // Пул для массовых реплик (ругань на чужаков, причитания при перегреве): облачко на каждого героя.
  const burstPool: SpeechBubble[] = [];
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

  /** Берёт свободное облачко из пула; если все заняты — освобождает самое короткое из этого пула. */
  const acquireBubble = (source: readonly SpeechBubble[]): SpeechBubble | null => {
    const busy = new Set(active.map((item) => item.bubble));
    const free = source.find((bubble) => !busy.has(bubble));
    if (free) return free;
    let victimIdx = -1;
    let minLife = Number.POSITIVE_INFINITY;
    active.forEach((item, index) => {
      if (!source.includes(item.bubble)) return;
      if (item.life < minLife) {
        minLife = item.life;
        victimIdx = index;
      }
    });
    const victim = victimIdx >= 0 ? active[victimIdx] : undefined;
    if (!victim) return null;
    victim.bubble.hide();
    active.splice(victimIdx, 1);
    return victim.bubble;
  };

  /** Показывает облачко с готовой репликой (реакция на снежок, ругань и т. п.). */
  const showBubble = (
    memberIndex: number,
    phrase: string,
    byClick: boolean,
    source: readonly SpeechBubble[] = normalPool,
    seconds: number = SAYINGS.bubbleSeconds,
  ): void => {
    const member = members[memberIndex];
    if (!member || !phrase) return;
    const bubble = acquireBubble(source);
    if (!bubble) return;
    bubble.show(phrase);
    bubble.setPosition(member.position.x, member.position.y + SAYINGS.aboveHead, member.position.z);
    bubble.update(0);
    active.push({ bubble, memberIndex, life: seconds, byClick });
    lastSpeaker = memberIndex;
  };

  const startBubble = (memberIndex: number, byClick: boolean): void => {
    const member = members[memberIndex];
    if (!member) return;
    const phrase = pickPhrase(member.role);
    if (!phrase) return;
    showBubble(memberIndex, phrase, byClick);
  };

  const speak = (): void => {
    if (members.length === 0) return;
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
    startBubble(memberIndex, false);
  };

  const update = (dt: number, state: Readonly<GameState>): void => {
    const production = state.mode === 'MAKING' || state.mode === 'REPAIR';
    if (!production) {
      // В сюжетных фазах автоболтовня молчит; реплики по клику доживают свой срок.
      for (let i = active.length - 1; i >= 0; i -= 1) {
        const item = active[i];
        if (item && !item.byClick) {
          item.bubble.hide();
          active.splice(i, 1);
        }
      }
      timer = randomCooldown();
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

    if (production) {
      // Пока висят массовые облачка (ругань на чужаков, обморок от ×4), автоболтовня ждёт.
      const massSpeaking = active.some((item) => burstPool.includes(item.bubble));
      if (massSpeaking) {
        timer = Math.max(timer, SAYINGS.cooldownMin);
      } else {
        timer -= dt;
        if (timer <= 0) {
          speak();
          timer = randomCooldown();
        }
      }
    }

    for (const bubble of normalPool) bubble.update(dt);
    for (const bubble of burstPool) bubble.update(dt);
  };

  return {
    group,
    say(memberIndex: number): void {
      startBubble(memberIndex, true);
    },
    sayLine(memberIndex: number, text: string): void {
      showBubble(memberIndex, text, true);
    },
    sayAll(lines: readonly string[], seconds: number, count?: number): void {
      if (lines.length === 0 || members.length === 0) return;
      // Массовая реплика перекрывает обычную болтовню, чтобы экран не был забит лишними облачками.
      hideAll();
      // Кого позвать: всех героев или случайную выборку из count человек.
      const indices = members.map((_, index) => index);
      const limit = count === undefined ? indices.length : Math.min(indices.length, Math.max(1, Math.floor(count)));
      for (let i = indices.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const a = indices[i] ?? 0;
        indices[i] = indices[j] ?? 0;
        indices[j] = a;
      }
      indices.length = limit;
      while (burstPool.length < limit) {
        const bubble = createSpeechBubble();
        group.add(bubble.sprite);
        burstPool.push(bubble);
      }
      // Перемешиваем реплики, чтобы соседи не повторялись.
      const phrases = [...lines];
      for (let i = phrases.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const a = phrases[i] ?? '';
        phrases[i] = phrases[j] ?? '';
        phrases[j] = a;
      }
      indices.forEach((memberIndex, k) => {
        const phrase = phrases[k % phrases.length] ?? '';
        showBubble(memberIndex, phrase, true, burstPool, seconds);
      });
    },
    update,
    dispose(): void {
      hideAll();
      for (const bubble of normalPool) bubble.dispose();
      for (const bubble of burstPool) bubble.dispose();
      group.removeFromParent();
    },
  };
}
