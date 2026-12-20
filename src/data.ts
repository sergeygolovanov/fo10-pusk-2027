/**
 * Все данные сцены: персонажи, палитра, тексты, тайминги, параметры эффектов.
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
  // небо и снег
  night: 0x0d1424,
  dusk: 0x1b2742,
  snow: 0xdfe8fb,
  snowShade: 0xb7c6e6,
  ice: 0x8fb4e8,
  // металл
  metalLight: 0xc9d3e6,
  metal: 0x8e9bb5,
  metalDark: 0x4c5772,
  metalDeep: 0x2c3448,
  // тёплые акценты
  warm: 0xffe2b8,
  cream: 0xf6ead2,
  gold: 0xf2c14e,
  orange: 0xf08a3c,
  red: 0xd6453f,
  redDark: 0x9c2e32,
  // холодные акценты
  cyan: 0x5cc8ff,
  blue: 0x3f7fa6,
  blueDark: 0x2b4f78,
  purple: 0x6b4aa0,
  pink: 0xeb7aa0,
  green: 0x3f9b5f,
  greenDark: 0x27663f,
  // кожа, волосы, дерево
  skin: 0xf2c9a0,
  blush: 0xf0a08f,
  hair: 0x5e3b26,
  ink: 0x1c2233,
  wood: 0x8a5a3b,
  woodDark: 0x5e3b26,
} as const;

/** Пользовательские тексты оверлея (init.md §8.4). */
export const TEXTS = {
  title: 'FO10 · С Новым 2027 годом',
  hint: 'Крути мышкой · Нажимай кнопки на пульте',
} as const;

/** Надписи на объектах диорамы (init.md §5, §10). Только здесь — в логике строк нет. */
export const DIORAMA_TEXTS = {
  poScreenTitle: 'БОЛЬШИЕ БОССЫ',
  poScreenSub: 'созвон идёт',
  backlog: 'BACKLOG',
  entrance: 'FO10 →',
  web2: 'web2',
  poster: 'Спринт 1 из 1',
  calendar: '31.12',
  burnDown: 'BURN-DOWN',
  pp20: 'PP20',
  tariff: 'tariff',
  marketplace: 'marketplace',
  fenceBrand: 'FO10 · 2027',
  fenceGain: '+15%',
  fenceDone: '100%',
  rocketName: 'UR',
  qaApproved: 'QA approved',
} as const;

export type Headgear = 'helmet' | 'headphones' | 'beret' | 'none';
export type HandItem = 'wrench' | 'none';

/** Конфиг воксельного чиби-человечка (init.md §3, §6). */
export interface ChibiConfig {
  readonly jacket: number;
  readonly pants: number;
  readonly shoes: number;
  readonly skin: number;
  readonly hair: number;
  readonly headgear: Headgear;
  readonly headgearColor: number;
  readonly item?: HandItem;
}

/** Герой стайлгайда (этап 0): разработчик в каске с гаечным ключом. */
export const STYLE_HERO: ChibiConfig = {
  jacket: 0xb4622f,
  pants: 0x2b3448,
  shoes: 0x1c2233,
  skin: 0xf2c9a0,
  hair: 0x5e3b26,
  headgear: 'helmet',
  headgearColor: 0xf0b13a,
  item: 'wrench',
};

/** Масштаб модели человечка: ~13,3 локальных вокселя × 0,26 ≈ 3,45 мир. единицы. */
export const CHARACTER_SCALE = 0.26;

/** Снегопад: объём вокруг сцены (init.md §13: ~2000 частиц). */
export const SNOW = {
  count: 2000,
  width: 46,
  depth: 44,
  height: 26,
  size: 0.21,
  opacity: 0.9,
  color: 0xdbe6ff,
} as const;

/** Bloom (UnrealBloomPass): лёгкое свечение гирлянды, искр и салюта (init.md §3). */
export const BLOOM = {
  strength: 0.28,
  radius: 0.32,
  threshold: 0.9,
} as const;
