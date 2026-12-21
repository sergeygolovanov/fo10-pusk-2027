/**
 * Качество графики и замер производительности (этап 11, init.md §13):
 * - автодетект устройства → пресет high / medium / low (снег, частицы, bloom, DPR, AA);
 * - dev-переопределение ?quality=high|medium|low;
 * - замер FPS и draw calls (?perf=1) и автоматическое понижение пресета,
 *   если устройство не тянет 60/40/30 FPS.
 * Пресеты и пороги — в data.ts (QUALITY).
 */
import { QUALITY } from './data';

export type QualityLevel = 'high' | 'medium' | 'low';

export interface QualityPreset {
  readonly level: QualityLevel;
  /** Сколько снежинок рисовать. */
  readonly snowCount: number;
  /** Множитель ёмкостей пулов частиц. */
  readonly particleScale: number;
  /** Включён ли bloom (EffectComposer). */
  readonly bloom: boolean;
  /** Потолок devicePixelRatio. */
  readonly pixelRatioCap: number;
  readonly antialias: boolean;
}

export function presetFor(level: QualityLevel): QualityPreset {
  return { level, ...QUALITY.levels[level] };
}

/** Грубый указатель и небольшой экран — телефон: там bloom и AA дороже всего. */
function isMobileLike(coarsePointer: boolean): boolean {
  const maxSide = Math.max(window.innerWidth, window.innerHeight);
  return coarsePointer && maxSide <= QUALITY.mobileMaxSide;
}

/** Автодетект: тип указателя, размер экрана, число ядер и памяти. */
export function detectQualityLevel(): QualityLevel {
  if (typeof window === 'undefined') return 'medium';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;

  if (isMobileLike(coarsePointer)) return 'low';
  if (coarsePointer) return 'medium';
  if (cores <= QUALITY.weakCores || memory <= QUALITY.weakMemoryGb) return 'medium';
  return 'high';
}

/** Dev-переопределение уровня: ?quality=low (в прод-сборку не попадает). */
function qualityFromParam(): QualityLevel | null {
  if (!import.meta.env.DEV) return null;
  const raw = new URLSearchParams(window.location.search).get('quality');
  return raw === 'high' || raw === 'medium' || raw === 'low' ? raw : null;
}

/** Пресет текущего устройства: читается при сборке сцены (до создания рендерера). */
export const QUALITY_PRESET: QualityPreset = presetFor(qualityFromParam() ?? detectQualityLevel());

export interface PerfMeterDeps {
  /** Начальный уровень (для решения о понижении). */
  readonly level: QualityLevel;
  /** Показывать оверлей с FPS и draw calls (dev, ?perf=1). */
  readonly overlay: boolean;
  /** Собрать цифры текущего кадра: draw calls и треугольники из renderer.info. */
  readonly sample: () => { calls: number; triangles: number };
  /** Устройство не тянет даже низкий пресет? Вызывается один раз для понижения. */
  readonly onDowngrade: (level: QualityLevel) => void;
}

export interface PerfMeter {
  /** Вызывать раз в кадр после рендера. */
  update(dt: number): void;
  dispose(): void;
}

/** Замер производительности: средний FPS за окно, draw calls и авто-понижение пресета. */
export function createPerfMeter(deps: PerfMeterDeps): PerfMeter {
  let frames = 0;
  let windowTime = 0;
  let slowTime = 0;
  let level = deps.level;
  let downgraded = false;
  const el = document.createElement('div');
  el.className = 'perf-meter';
  el.hidden = !deps.overlay;
  if (deps.overlay) document.body.appendChild(el);

  const update = (dt: number): void => {
    if (!(dt > 0)) return;
    frames += 1;
    windowTime += dt;
    if (windowTime < QUALITY.perfAvgSeconds) return;
    const fps = frames / windowTime;
    frames = 0;
    windowTime = 0;
    if (deps.overlay) {
      const { calls, triangles } = deps.sample();
      el.textContent = `${Math.round(fps)} FPS · ${calls} draw calls · ${Math.round(triangles / 1000)}k tris · ${level}`;
    }
    if (downgraded || level === 'low') return;
    if (fps < QUALITY.autoDowngradeFps) {
      slowTime += QUALITY.perfAvgSeconds;
      if (slowTime >= QUALITY.autoDowngradeSeconds) {
        downgraded = true;
        level = 'low';
        deps.onDowngrade(level);
      }
    } else {
      slowTime = 0;
    }
  };

  return {
    update,
    dispose(): void {
      el.remove();
    },
  };
}
