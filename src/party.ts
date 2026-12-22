/**
 * Пасхалка «Все бухать!» (init.md §19): настойчивые клики по Эльдару или по пивному
 * бочонку поднимают команду — все бегут к бочонку слева от офиса PO, пьют пиво
 * и празднуют, а потом возвращаются к работе. Работает в MAKING/REPAIR.
 */
import type { AudioEngine } from './audio';
import { PARTY } from './data';
import type { GameState } from './state';
import type { Team, TeamMember } from './team';

export interface PartyDeps {
  readonly members: readonly TeamMember[];
  readonly team: Pick<Team, 'startParty' | 'isParty'>;
  readonly getState: () => Readonly<GameState>;
  /** Реплика конкретного героя в облачке (sayings.sayLine). */
  readonly sayLine: (memberIndex: number, text: string) => void;
  readonly onToast?: (text: string) => void;
  readonly audio?: AudioEngine;
}

export interface PartyView {
  /** Клик по герою: если это Эльдар — копим настойчивость; true — пир только что начался. */
  pokeMember(memberIndex: number): boolean;
  /** Клик по бочонку: тоже копит настойчивость; true — пир только что начался. */
  pokeKeg(): boolean;
  update(dt: number, state: Readonly<GameState>): void;
}

/** Перемешанный список 0..n-1 (детерминированности не нужно, только без повторов). */
function shuffled(n: number): number[] {
  const list = Array.from({ length: n }, (_, index) => index);
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = list[i] ?? 0;
    list[i] = list[j] ?? 0;
    list[j] = a;
  }
  return list;
}

export function createParty(deps: PartyDeps): PartyView {
  const heraldIndex = Math.max(
    0,
    deps.members.findIndex((member) => member.name === PARTY.heraldName),
  );
  /** Времена кликов (performance.now) в пределах окна. */
  let pokes: number[] = [];
  let wasParty = false;
  let sayTimer = 0;
  let clinkTimer = 0;
  let speakerOrder: number[] = [];
  let speakerCursor = 0;
  let lineOrder: string[] = [];
  let lineCursor = 0;

  const start = (): void => {
    deps.team.startParty(PARTY.seconds);
    pokes = [];
    deps.sayLine(heraldIndex, PARTY.shout);
    deps.onToast?.(PARTY.toastStart);
    deps.audio?.clink();
    deps.audio?.beerTap();
    sayTimer = PARTY.sayingsDelay;
    clinkTimer = PARTY.clinkEvery;
    speakerOrder = shuffled(deps.members.length);
    speakerCursor = 0;
    const lines: string[] = [...PARTY.sayings];
    for (let i = lines.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = lines[i] ?? '';
      lines[i] = lines[j] ?? '';
      lines[j] = a;
    }
    lineOrder = lines;
    lineCursor = 0;
  };

  const poke = (): boolean => {
    if (deps.team.isParty()) return false;
    const state = deps.getState();
    if (state.mode !== 'MAKING' && state.mode !== 'REPAIR') return false;
    const now = performance.now();
    const windowMs = PARTY.clickWindowSeconds * 1000;
    pokes = pokes.filter((time) => now - time <= windowMs);
    pokes.push(now);
    if (pokes.length < PARTY.clicks) return false;
    start();
    return true;
  };

  return {
    pokeMember(memberIndex: number): boolean {
      if (memberIndex !== heraldIndex) return false;
      return poke();
    },
    pokeKeg(): boolean {
      return poke();
    },
    update(dt: number, state: Readonly<GameState>): void {
      const active = deps.team.isParty();
      if (active) {
        wasParty = true;
        sayTimer -= dt;
        if (sayTimer <= 0 && speakerOrder.length > 0 && lineOrder.length > 0) {
          sayTimer = PARTY.sayingEvery;
          const memberIndex = speakerOrder[speakerCursor % speakerOrder.length] ?? 0;
          speakerCursor += 1;
          const line = lineOrder[lineCursor % lineOrder.length] ?? '';
          lineCursor += 1;
          deps.sayLine(memberIndex, line);
        }
        clinkTimer -= dt;
        if (clinkTimer <= 0) {
          clinkTimer = PARTY.clinkEvery * (0.8 + Math.random() * 0.5);
          deps.audio?.clink();
        }
        return;
      }
      if (wasParty) {
        wasParty = false;
        // Пир закончился сам; если его прервала смена фазы — просто молчим.
        if (state.mode === 'MAKING' || state.mode === 'REPAIR') {
          deps.onToast?.(PARTY.toastEnd);
          deps.audio?.pop();
        }
      }
    },
  };
}
