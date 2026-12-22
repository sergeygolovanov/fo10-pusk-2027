/**
 * Звук (этап 10, init.md §11): синтез через WebAudio — SFX и короткая чиптюн-мелодия
 * («Jingle Bells», public domain, своя аранжировка), без аудиофайлов.
 * По умолчанию выключен (автоплей заблокирован браузерами); включается кнопкой «🔊 Звук»,
 * AudioContext создаётся и возобновляется по этому пользовательскому жесту.
 */
import { AUDIO } from './data';
import type { GameState } from './state';

export interface AudioEngine {
  readonly enabled: boolean;
  /** Включить/выключить звук; возвращает новое состояние. */
  toggle(): boolean;
  /** Подписка на переключение звука (кнопка в HUD и кнопка на крыше офиса синхронизированы). */
  subscribe(listener: (enabled: boolean) => void): () => void;
  /** Вызывать раз в кадр: планирует ноты фоновой мелодии (в финале мелодия уступает аккорду). */
  update(dt: number, state: Readonly<GameState>): void;
  // --- SFX: пульт и поломка ---
  buttonClick(): void;
  speedSiren(): void;
  hammer(): void;
  weld(): void;
  crash(): void;
  // --- Сцены и финал ---
  popper(): void;
  toast(): void;
  fanfare(): void;
  countdownBeep(): void;
  misfire(): void;
  launchRoar(): void;
  chord(): void;
  firework(): void;
  // --- Фоновые события и пасхалки ---
  spark(): void;
  nozzle(): void;
  wind(): void;
  chime(): void;
  paper(): void;
  bubble(): void;
  pop(): void;
  boing(): void;
  sparkle(): void;
  /** Кот-тимлид: урчание при клике. */
  purr(): void;
  /** «Деплой в прод»: сирена и грохот. */
  deploy(): void;
  /** Снежок зрителя: свист броска и «плюх» о снег. */
  snowballThrow(): void;
  snowSplat(): void;
  /** Пасхалка «Все бухать!»: стук пивных кружек и шипение крана. */
  clink(): void;
  beerTap(): void;
  dispose(): void;
}

type MusicStep = readonly [note: string | null, beats: number];

const NOTE_SEMITONE: Record<string, number> = {
  C: 0,
  'C#': 1,
  D: 2,
  'D#': 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  'G#': 8,
  A: 9,
  'A#': 10,
  B: 11,
};

/** Частота ноты в формате «E4», «C#5» (A4 = 440 Гц). */
function noteToFreq(note: string): number {
  const match = /^([A-G]#?)(-?\d)$/.exec(note);
  if (!match) return 440;
  const name = match[1] ?? 'A';
  const octave = Number(match[2] ?? '4');
  const midi = 12 * (octave + 1) + (NOTE_SEMITONE[name] ?? 9);
  return 440 * 2 ** ((midi - 69) / 12);
}

interface ToneOptions {
  readonly freq: number;
  readonly freqEnd?: number;
  readonly type?: OscillatorType;
  /** Задержка от текущего момента, секунды. */
  readonly at?: number;
  readonly dur: number;
  readonly gain: number;
  readonly attack?: number;
  readonly bus?: GainNode | null;
}

interface NoiseOptions {
  readonly at?: number;
  readonly dur: number;
  readonly gain: number;
  readonly filter?: BiquadFilterType;
  readonly freq?: number;
  readonly freqEnd?: number;
  readonly q?: number;
  readonly attack?: number;
  readonly bus?: GainNode | null;
}

const LOW_GAIN = 0.0001;

export function createAudio(): AudioEngine {
  let enabled = false;
  const listeners = new Set<(enabled: boolean) => void>();
  const notify = (): void => {
    for (const listener of listeners) listener(enabled);
  };
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let sfxBus: GainNode | null = null;
  let musicBus: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;

  const melody = AUDIO.melody as readonly MusicStep[];
  const bass = AUDIO.bass as readonly MusicStep[];
  const beatSeconds = 60 / AUDIO.tempoBpm;
  let melodyIndex = 0;
  let bassIndex = 0;
  let melodyNext = 0;
  let bassNext = 0;
  let musicPaused = false;

  const ensure = (): AudioContext | null => {
    if (ctx) return ctx;
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
    master = ctx.createGain();
    master.gain.value = AUDIO.masterGain;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = AUDIO.sfxGain;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = AUDIO.musicGain;
    musicBus.connect(master);

    // Секунда белого шума для всех шумовых SFX (выстрелы, сварка, салют, ветер).
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return ctx;
  };

  /** Активный контекст, если звук включён и разбужен жестом пользователя. */
  const ready = (): AudioContext | null => (enabled && ctx && ctx.state === 'running' ? ctx : null);

  const tone = (c: AudioContext, opts: ToneOptions): void => {
    const bus = opts.bus === undefined ? sfxBus : opts.bus;
    if (!bus) return;
    const t0 = c.currentTime + Math.max(0, opts.at ?? 0);
    const dur = Math.max(0.02, opts.dur);
    const osc = c.createOscillator();
    osc.type = opts.type ?? 'square';
    osc.frequency.setValueAtTime(Math.max(20, opts.freq), t0);
    if (opts.freqEnd !== undefined) {
      osc.frequency.linearRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + dur);
    }
    const g = c.createGain();
    const attack = opts.attack ?? 0.006;
    g.gain.setValueAtTime(LOW_GAIN, t0);
    g.gain.linearRampToValueAtTime(Math.max(LOW_GAIN, opts.gain), t0 + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(LOW_GAIN, t0 + dur);
    osc.connect(g);
    g.connect(bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  };

  const noise = (c: AudioContext, opts: NoiseOptions): void => {
    const bus = opts.bus === undefined ? sfxBus : opts.bus;
    if (!bus || !noiseBuffer) return;
    const t0 = c.currentTime + Math.max(0, opts.at ?? 0);
    const dur = Math.max(0.02, opts.dur);
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = opts.filter ?? 'lowpass';
    const freq = opts.freq ?? 1000;
    filter.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + dur);
    }
    filter.Q.value = opts.q ?? 0.8;
    const g = c.createGain();
    const attack = opts.attack ?? 0.005;
    g.gain.setValueAtTime(LOW_GAIN, t0);
    g.gain.linearRampToValueAtTime(Math.max(LOW_GAIN, opts.gain), t0 + Math.min(attack, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(LOW_GAIN, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.start(t0);
    src.stop(t0 + dur + 0.04);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      g.disconnect();
    };
  };

  // -------------------------------------------------------------------------
  // Фоновая чиптюн-мелодия (loop) с опережающим планированием
  // -------------------------------------------------------------------------
  const scheduleMusic = (c: AudioContext, state: Readonly<GameState>): void => {
    // В финале мелодия уступает место нарастающему аккорду и салюту.
    if (state.mode === 'LAUNCH') {
      musicPaused = true;
      return;
    }
    const now = c.currentTime;
    if (musicPaused) {
      musicPaused = false;
      melodyIndex = 0;
      bassIndex = 0;
      melodyNext = now + AUDIO.musicStartDelay;
      bassNext = now + AUDIO.musicStartDelay;
    }
    // После паузы вкладки не догоняем пропущенные ноты.
    if (melodyNext < now - 0.4) melodyNext = now + 0.05;
    if (bassNext < now - 0.4) bassNext = now + 0.05;
    const bus = musicBus;
    if (!bus) return;

    let guard = 0;
    while (melodyNext < now + AUDIO.lookahead && guard < 64) {
      guard += 1;
      const step = melody[melodyIndex % melody.length];
      if (!step) break;
      const [note, beats] = step;
      const dur = beats * beatSeconds;
      if (note) {
        tone(c, {
          freq: noteToFreq(note),
          type: 'square',
          at: melodyNext - now,
          dur: dur * 0.86,
          gain: 0.16,
          attack: 0.008,
          bus,
        });
      }
      melodyNext += dur;
      melodyIndex = (melodyIndex + 1) % melody.length;
    }
    guard = 0;
    while (bassNext < now + AUDIO.lookahead && guard < 64) {
      guard += 1;
      const step = bass[bassIndex % bass.length];
      if (!step) break;
      const [note, beats] = step;
      const dur = beats * beatSeconds;
      if (note) {
        tone(c, {
          freq: noteToFreq(note),
          type: 'triangle',
          at: bassNext - now,
          dur: dur * 0.9,
          gain: 0.2,
          attack: 0.01,
          bus,
        });
      }
      bassNext += dur;
      bassIndex = (bassIndex + 1) % bass.length;
    }
  };

  const toggle = (): boolean => {
    if (!enabled) {
      const c = ensure();
      if (!c) return false;
      enabled = true;
      void c.resume().catch(() => undefined);
      musicPaused = false;
      melodyIndex = 0;
      bassIndex = 0;
      melodyNext = c.currentTime + AUDIO.musicStartDelay;
      bassNext = c.currentTime + AUDIO.musicStartDelay;
      notify();
      return true;
    }
    enabled = false;
    if (ctx) void ctx.suspend().catch(() => undefined);
    notify();
    return false;
  };

  return {
    get enabled(): boolean {
      return enabled;
    },
    toggle,
    subscribe(listener: (enabled: boolean) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(_dt: number, state: Readonly<GameState>): void {
      const c = ready();
      if (!c) return;
      scheduleMusic(c, state);
    },

    // --- SFX ---
    buttonClick(): void {
      const c = ready();
      if (!c) return;
      tone(c, { freq: 920, freqEnd: 620, type: 'square', dur: 0.07, gain: 0.16 });
      noise(c, { dur: 0.03, gain: 0.07, filter: 'highpass', freq: 2600 });
    },
    speedSiren(): void {
      const c = ready();
      if (!c) return;
      tone(c, { freq: 520, freqEnd: 980, type: 'sawtooth', dur: 0.24, gain: 0.09 });
      tone(c, { freq: 980, freqEnd: 520, type: 'sawtooth', at: 0.24, dur: 0.24, gain: 0.09 });
      tone(c, { freq: 520, freqEnd: 980, type: 'sawtooth', at: 0.48, dur: 0.24, gain: 0.09 });
    },
    hammer(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.07, gain: 0.26, filter: 'bandpass', freq: 2200, q: 1.4 });
      tone(c, { freq: 320, freqEnd: 140, type: 'square', dur: 0.16, gain: 0.18 });
      tone(c, { freq: 1900, freqEnd: 1500, type: 'triangle', dur: 0.22, gain: 0.07 });
    },
    weld(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.16, gain: 0.09, filter: 'highpass', freq: 3500, attack: 0.01 });
      tone(c, {
        freq: 1400 + Math.random() * 900,
        freqEnd: 2600,
        type: 'sawtooth',
        dur: 0.06,
        gain: 0.035,
      });
    },
    crash(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.55, gain: 0.3, filter: 'lowpass', freq: 1400, freqEnd: 220 });
      tone(c, { freq: 180, freqEnd: 52, type: 'sawtooth', dur: 0.45, gain: 0.22 });
      tone(c, { freq: 90, freqEnd: 45, type: 'square', dur: 0.4, gain: 0.12, at: 0.05 });
    },
    popper(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.14, gain: 0.22, filter: 'highpass', freq: 900 });
      tone(c, { freq: 1300, freqEnd: 240, type: 'square', dur: 0.11, gain: 0.1 });
    },
    toast(): void {
      const c = ready();
      if (!c) return;
      tone(c, { freq: 659.25, type: 'triangle', dur: 0.14, gain: 0.1 });
      tone(c, { freq: 880, type: 'triangle', at: 0.11, dur: 0.18, gain: 0.1 });
    },
    fanfare(): void {
      const c = ready();
      if (!c) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, index) => {
        tone(c, {
          freq,
          type: 'square',
          at: index * 0.12,
          dur: index === notes.length - 1 ? 0.4 : 0.11,
          gain: 0.1,
        });
      });
    },
    countdownBeep(): void {
      const c = ready();
      if (!c) return;
      tone(c, { freq: 660, type: 'square', dur: 0.16, gain: 0.16 });
    },
    misfire(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.42, gain: 0.24, filter: 'lowpass', freq: 420, freqEnd: 160, attack: 0.02 });
      tone(c, { freq: 130, freqEnd: 65, type: 'sawtooth', dur: 0.34, gain: 0.18 });
    },
    launchRoar(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 1.9, gain: 0.34, filter: 'lowpass', freq: 240, freqEnd: 1500, attack: 0.25 });
      tone(c, { freq: 48, freqEnd: 120, type: 'sawtooth', dur: 1.6, gain: 0.16, attack: 0.2 });
    },
    chord(): void {
      const c = ready();
      if (!c) return;
      for (const freq of [261.63, 329.63, 392.0, 523.25, 659.25]) {
        tone(c, { freq, type: 'triangle', dur: 1.8, gain: 0.09, attack: 0.08 });
        tone(c, { freq: freq * 2, type: 'square', dur: 1.5, gain: 0.025, attack: 0.1 });
      }
    },
    firework(): void {
      const c = ready();
      if (!c) return;
      const at = Math.random() * 0.05;
      noise(c, { at, dur: 0.36, gain: 0.16, filter: 'highpass', freq: 700 });
      noise(c, { at, dur: 0.2, gain: 0.16, filter: 'lowpass', freq: 240 });
      tone(c, { at, freq: 140, freqEnd: 55, type: 'sine', dur: 0.25, gain: 0.14 });
      noise(c, { at: at + 0.12, dur: 0.45, gain: 0.06, filter: 'highpass', freq: 3200 });
    },
    spark(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.06, gain: 0.09, filter: 'highpass', freq: 4200 });
      tone(c, { freq: 2200, freqEnd: 1100, type: 'square', dur: 0.05, gain: 0.05 });
    },
    nozzle(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.65, gain: 0.2, filter: 'bandpass', freq: 480, freqEnd: 2200, q: 0.9, attack: 0.04 });
      tone(c, { freq: 140, freqEnd: 70, type: 'sawtooth', dur: 0.5, gain: 0.12 });
    },
    wind(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 1.5, gain: 0.1, filter: 'bandpass', freq: 320, freqEnd: 900, q: 0.7, attack: 0.35 });
    },
    chime(): void {
      const c = ready();
      if (!c) return;
      [880, 1108.73, 1318.51].forEach((freq, index) => {
        tone(c, { freq, type: 'triangle', at: index * 0.08, dur: 0.22, gain: 0.09 });
      });
    },
    paper(): void {
      const c = ready();
      if (!c) return;
      noise(c, { dur: 0.16, gain: 0.12, filter: 'bandpass', freq: 2400, q: 1.1 });
      noise(c, { at: 0.07, dur: 0.12, gain: 0.07, filter: 'bandpass', freq: 1800, q: 1.1 });
    },
    bubble(): void {
      const c = ready();
      if (!c) return;
      tone(c, { freq: 260, freqEnd: 560, type: 'sine', dur: 0.12, gain: 0.16 });
      tone(c, { freq: 420, freqEnd: 860, type: 'sine', at: 0.09, dur: 0.11, gain: 0.13 });
    },
    pop(): void {
      const c = ready();
      if (!c) return;
      tone(c, { freq: 520, freqEnd: 900, type: 'sine', dur: 0.07, gain: 0.13 });
    },
    boing(): void {
      const c = ready();
      if (!c) return;
      tone(c, { freq: 180, freqEnd: 560, type: 'sine', dur: 0.12, gain: 0.16 });
      tone(c, { freq: 560, freqEnd: 300, type: 'sine', at: 0.12, dur: 0.2, gain: 0.12 });
    },
    sparkle(): void {
      const c = ready();
      if (!c) return;
      [1046.5, 1318.51, 1567.98, 2093].forEach((freq, index) => {
        tone(c, { freq, type: 'triangle', at: index * 0.05, dur: 0.12, gain: 0.07 });
      });
    },
    purr(): void {
      const c = ready();
      if (!c) return;
      // Низкое урчание: быстрые короткие тоны вместо трели.
      for (let i = 0; i < 11; i += 1) {
        tone(c, {
          freq: 72 + (i % 2) * 20,
          freqEnd: 64 + (i % 2) * 20,
          type: 'sawtooth',
          at: i * 0.07,
          dur: 0.075,
          gain: 0.055,
        });
      }
      noise(c, { dur: 0.55, gain: 0.03, filter: 'lowpass', freq: 340, attack: 0.12 });
    },
    deploy(): void {
      const c = ready();
      if (!c) return;
      // Сирена «прод упал» и грохот обвала.
      tone(c, { freq: 760, freqEnd: 380, type: 'sawtooth', dur: 0.45, gain: 0.12 });
      tone(c, { freq: 760, freqEnd: 380, type: 'sawtooth', at: 0.45, dur: 0.45, gain: 0.12 });
      noise(c, { at: 0.9, dur: 0.8, gain: 0.3, filter: 'lowpass', freq: 1600, freqEnd: 180 });
      tone(c, { at: 0.9, freq: 160, freqEnd: 45, type: 'sawtooth', dur: 0.6, gain: 0.2 });
    },
    snowballThrow(): void {
      const c = ready();
      if (!c) return;
      // Короткий свист уходящего снежка.
      noise(c, { dur: 0.18, gain: 0.07, filter: 'bandpass', freq: 900, freqEnd: 2200, q: 1.2, attack: 0.02 });
      tone(c, { freq: 640, freqEnd: 300, type: 'sine', dur: 0.14, gain: 0.05 });
    },
    snowSplat(): void {
      const c = ready();
      if (!c) return;
      // Мягкий «плюх» снега.
      noise(c, { dur: 0.16, gain: 0.2, filter: 'lowpass', freq: 1400, freqEnd: 320 });
      tone(c, { freq: 240, freqEnd: 110, type: 'triangle', dur: 0.1, gain: 0.08 });
    },
    clink(): void {
      const c = ready();
      if (!c) return;
      // Стук пивных кружек: два коротких стеклянных «дзынь».
      tone(c, { freq: 1180, type: 'triangle', dur: 0.18, gain: 0.1 });
      tone(c, { freq: 1560, type: 'triangle', at: 0.04, dur: 0.24, gain: 0.08 });
    },
    beerTap(): void {
      const c = ready();
      if (!c) return;
      // Шипение крана и бульканье пены.
      noise(c, { dur: 0.22, gain: 0.08, filter: 'bandpass', freq: 1200, freqEnd: 2600, q: 0.8, attack: 0.03 });
      tone(c, { freq: 300, freqEnd: 520, type: 'sine', dur: 0.12, gain: 0.06 });
    },
    dispose(): void {
      enabled = false;
      if (ctx) {
        void ctx.close().catch(() => undefined);
        ctx = null;
      }
      master = null;
      sfxBus = null;
      musicBus = null;
      noiseBuffer = null;
    },
  };
}
