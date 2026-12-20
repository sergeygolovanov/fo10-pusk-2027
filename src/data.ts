/**
 * Все данные сцены: персонажи, палитра, тексты, тайминги.
 * Источник правды по концепту — init.md (разделы 3, 6, 8, 9).
 * Магические числа и пользовательские строки в остальных модулях не хардкодим.
 */

export type RoleId = 'po' | 'lead' | 'analyst' | 'tester' | 'developer' | 'frontend';

export interface CharacterDef {
  readonly id: RoleId;
  /** Название роли для подписи «роль (имя)». */
  readonly role: string;
  readonly names: readonly string[];
  /** Основной цвет одежды (hex для Three.js). */
  readonly color: number;
  /** Акцент: каска, наушники, берет, галстук. */
  readonly accent: number;
}

/** 16 человек, 6 ролей (init.md §6). */
export const CHARACTERS: readonly CharacterDef[] = [
  { id: 'po', role: 'PO', names: ['Vladik'], color: 0x3b4a6b, accent: 0xe7c04a },
  { id: 'lead', role: 'Lead', names: ['Olesia'], color: 0x8a3b5c, accent: 0xf2d16b },
  {
    id: 'analyst',
    role: 'Аналитик',
    names: ['Egor', 'Elena', 'Leha', 'Sasha', 'Nadia', 'Ulia'],
    color: 0x3f7fa6,
    accent: 0x9ad1e8,
  },
  { id: 'tester', role: 'Тестер', names: ['Maria', 'Max', 'Eldar'], color: 0x4b8f5a, accent: 0xd7e3ea },
  {
    id: 'developer',
    role: 'Разработчик',
    names: ['Ivan', 'Sergey', 'Arch'],
    color: 0xb4622f,
    accent: 0xf0b13a,
  },
  { id: 'frontend', role: 'Фронтендер', names: ['Slav', 'Anton'], color: 0x6b4aa0, accent: 0xeb7aa0 },
];

/** Всего персонажей на сцене: 16. */
export const PERSON_COUNT = CHARACTERS.reduce((sum, c) => sum + c.names.length, 0);

/** Тайминги и пороги цикла (init.md §9.1), секунды при ×1. */
export const TIMINGS = {
  /** Изготовление: 0 → 100% (~2,2%/с). */
  makingSeconds: 45,
  /** Починка: 50 → 100% (~2,5%/с), не считая диагностики. */
  repairSeconds: 20,
  /** Диагностика в начале починки: прогресс стоит. */
  diagnosticsSeconds: 2,
  /** Сцена «Праздник» на 55%. Не ускоряется. */
  celebrateAt: 55,
  celebrateSeconds: 13,
  /** Сцена «Покраска забора» на 75%. Не ускоряется. */
  fenceAt: 75,
  fenceSeconds: 11,
  breakSeconds: 4,
  readySeconds: 2,
  /** Отсчёт, осечка, взлёт, салют и танцы. Не ускоряется. */
  launchSeconds: 17,
  /** Пауза после салюта перед автосбросом. */
  afterLaunchSeconds: 10,
  resetSeconds: 2.5,
  /** Поломка: −50% от текущего прогресса, но не ниже minProgress. */
  breakPenalty: 50,
  minProgress: 5,
  /** Множители кнопки «УСКОРИТЬ». */
  speedMultipliers: [1, 2, 4],
  /** Пауза между фоновыми событиями (init.md §7). */
  eventCooldown: [8, 12],
} as const;

/** Ограниченная палитра: тёплые и холодные акценты (init.md §3). */
export const PALETTE = {
  night: 0x0d1424,
  snow: 0xdfe8fb,
  warm: 0xffe2b8,
  gold: 0xf2c14e,
  red: 0xd6453f,
  green: 0x3f9b5f,
} as const;

/** Пользовательские тексты оверлея (init.md §8.4). */
export const TEXTS = {
  title: 'FO10 · С Новым 2027 годом',
  hint: 'Крути мышкой · Нажимай кнопки на пульте',
} as const;
