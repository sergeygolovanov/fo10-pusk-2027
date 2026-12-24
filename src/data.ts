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

/** 17 человек, 6 ролей (init.md §6). */
export const CHARACTERS: readonly CharacterDef[] = [
  { id: 'po', role: 'PO', names: ['Влад'], color: 0x3b4a6b, accent: 0xe7c04a },
  { id: 'lead', role: 'Lead', names: ['Олеся'], color: 0x8a3b5c, accent: 0xf2d16b },
  {
    id: 'analyst',
    role: 'Аналитик',
    names: ['Егор', 'Алёна', 'Лёша', 'Саша', 'Надя', 'Юля', 'Азат'],
    color: 0x3f7fa6,
    accent: 0x9ad1e8,
  },
  { id: 'tester', role: 'Тестер', names: ['Маша', 'Макс', 'Эльдар'], color: 0x4b8f5a, accent: 0xd7e3ea },
  {
    id: 'developer',
    role: 'Разработчик',
    names: ['Иван', 'Сергей', 'Арц'],
    color: 0xb4622f,
    accent: 0xf0b13a,
  },
  { id: 'frontend', role: 'Фронтендер', names: ['Слава', 'Антон'], color: 0x6b4aa0, accent: 0xeb7aa0 },
];

/** Всего персонажей на сцене: 17. */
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
  /** Поломка: минус 50 процентных пунктов (не ниже minProgress): 100% → 50%, 20% → 5%. */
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
  brand: 'ФО10',
  hint: 'Крути мышкой · Нажимай кнопки на пульте · Клик по снегу — снежок',
} as const;

/**
 * Поздравление по дате: до наступления 2027 года — «с наступающим», после — «с Новым».
 * Момент переключения — локальная полночь 1 января 2027; тексты меняются сами,
 * пересобирать и передеплоивать ничего не нужно.
 */
export const HOLIDAY = {
  /** Когда поздравление меняется (локальное время браузера). */
  startsAt: '2027-01-01T00:00:00',
  /** До наступления года. */
  before: 'С наступающим 2027 Новым Годом',
  /** После наступления. */
  after: 'С Новым 2027 годом',
  /** Личная строка в заставке (?to=Имя) — та же логика. */
  personalBefore: 'С наступающим 2027 Новым Годом!',
  personalAfter: 'С Новым 2027 годом!',
} as const;

/**
 * Заставка при каждом запуске: сцена на фоне размыта, поверх проявляется вступление
 * в духе «Звёздных войн». Тайминги — секунды от открытия страницы.
 */
export const INTRO = {
  galaxy: 'Давным-давно, в далёкой-далёкой галактике, где-то между спринтом и дедлайном…',
  paragraphs: [
    'Жила-была команда ФО10. Как и положено порядочной команде, она мечтала о ракете — большой, красивой и непременно к Новому году. Идей в бэклоге было больше, чем дней до праздника: аналитики носили их стопками, разработчики героически чинили, тестеры находили баги даже там, где их не было, а фронтендеры пилили фронт. Зачем нужны кнопки «Ускориться» и «Улучшить», никто толком не помнил — но на всякий случай нажимали все.',
    'Впереди — праздник у ёлки, мандарины и оливье. Осталось совсем немногое: успеть до полуночи.',
    'И только один человек в кабинете с надписью «Большие боссы» твёрдо верил: запуск состоится.',
    'P.S. Всё это — добрая дружеская шутка, сделанная с любовью к команде. С праздниками и наступающим 2027 Новым Годом! Пусть ракета летит, баги не кусаются, а «Улучшить» нажимается вовремя.',
  ],
  /** Мелкая приписка внизу заставки (после P.S.) с шуточным дисклеймером. */
  pps: 'PPS в процессе создания ни один "помошник" не пострадал.. Все совпадения случайны, имена вымышлены, место действия придумано.',
  galaxyDelay: 0.3,
  galaxyAnimSeconds: 2.5,
  paragraphsDelay: 2.85,
  paragraphStagger: 1.35,
  paragraphAnimSeconds: 0.95,
  /** Через сколько секунд заставка сама закрывается, если её не пропустили. */
  dismissSeconds: 14.6,
  /** Длительность плавного исчезновения перед удалением из DOM. */
  leaveSeconds: 0.55,
  skipLabel: 'Пропустить →',
  skipHint: 'клик или любая клавиша',
  ariaLabel: 'Заставка',
  /**
   * Персональная открытка по ссылке ?to=Имя: строка-приветствие в заставке.
   * Имя подставляется текстом (никакого HTML), длиннее maxNameLength обрезается.
   */
  personal: {
    /** Имя подставляется перед этой строкой: «Сергей, эта открытка — твоя!» */
    lineSuffix: ', эта открытка — твоя!',
    maxNameLength: 24,
  },
  /** Заставка при prefers-reduced-motion: показывается сразу и закрывается раньше. */
  reducedDismissSeconds: 6.5,
} as const;

/**
 * Болтовня персонажей за работой (вариант A): только в MAKING и REPAIR, раз в 5–9 с
 * случайный герой получает облачко с фразой своей роли. Наборы фраз — по ролям.
 */
export const SAYINGS = {
  cooldownMin: 5,
  cooldownMax: 9,
  /** Сколько секунд висит облачко над персонажем. */
  bubbleSeconds: 2.9,
  /** Максимум одновременно видимых облачков. */
  maxActive: 2,
  /** Высота облачка над ногами персонажа (как у сюжетных реплик). */
  aboveHead: 3.55,
  byRole: {
    po: [
      'Созвон идёт — значит, всё под контролем',
      'Давайте зафиксируем',
      'Я только что с синка',
      'Согласовано с большими боссами',
      'Я в эту команду верю!',
      'Главное — успеть',
      'BO-14841 заменил проект 4499 на 3849',
      'Где графики?',
      'Не сметь меня фотографировать!!',
      'Без фотографий!',
    ],
    lead: [
      'Так, все ускоряемся!',
      'Ещё раз перепроверим — и точно запустим',
      'Ещё больше осознанности и мы победим',
      'Дедлайн — 31 декабря, он не переносится',
      'Ракета сама себя не соберёт',
      'Все на созвон',
      'Не тормозим!',
      'Принято!',
      'Пу Пу Пу…',
      '10 минут по ПСИ…',
      'У них нет конфет с коньяком в форме бутылки коньяка?',
    ],
    analyst: [
      'Идея уже в бэклоге. Почти в спринте',
      'Я ещё одну вводную принёс',
      'А давайте уточним требования?',
      'В бэклоге опять закончились места',
      'Пользователь просил иначе',
      'Это не баг, это новая вводная',
      'Лютая дичь!',
      'Эта ### работать не будет',
      'Маша нашла баг. Заведи в сфере на них)',
      'Дион svladik Эпики q1',
      'Абсолютно вся команда крутых у нас 😊',
      'А кто у нас в стриме с карточкой фл интегрирован?',
      'Новых обращений по комиссии УНЭП не было?',
      'За деньги да!',
      'Сейчас все будет!',
      'Позовите Лешу!',
      'Все на ПСИ!',
    ],
    tester: [
      'Девопы опять все сломали!',
      'Сломал. Не благодарите',
      'А так можно было?',
      'Опять сфера @#$%!!!',
      'Всё работает — странно',
      'Нашёл баг в том, что не баг',
      'Херня какая-то',
      'Извольте, это не работает',
      'Слапогузов где ?',
      'Что за ###?',
      'Ну Миша... ну ### твою!!',
      'Какого ### они нам все сломали?',
      'Ни ### не работает!',
      'На ифт ок баннеры, на сборке которая на пром смотрит тоже ок',
      'Пока ждем когда починят ПСИ',
      'От души, дорогой🤝🏻 От себя скажу: по х*йне не беспокойте, а так пишите без проблем',
      'Сапроводы опять все сломали',
      'Девопы снова все уронили',
      'По братски, не ломайте, а то я опять буду тестить',
    ],
    developer: [
      'Сфера @#$%!!!',
      'Помошник @#$%!!!',
      'У меня локально всё работает',
      'Дерьмище…',
      'Это не баг, это фича',
      'Ещё немного — и взлетит',
      'Кто это опять трогал?',
      'На выходных всё сделаем',
      'Как описали, так и сделали',
      'Кусок ###на!!',
      'Сейчас все как ####нет!',
      'А мы то при чем ?',
      'Зовите Молянова!',
    ],
    frontend: [
      'Кнопка на два пикселя левее — так задумано',
      'Этот оттенок синего мне не нравится',
      'Ракета? Мы думали, marketplace',
      'Почти pixel perfect',
      'Надо бы скруглить углы',
      'Главное — чтобы красиво летело',
      'Сука',
      'Лента почему не влезает…',
      'Где баннеры?',
    ],
  },
} as const;

/**
 * Счётчики на табло (init.md §8.2): «Идей» растёт за каждое письмо аналитиков
 * (+1 идея за каждые stepPercent прогресса), при переполнении ящика BACKLOG
 * сбрасывается в 0. «Дней до НГ» — константа-шутка.
 */
export const IDEAS = {
  stepPercent: 4,
  backlogCapacity: 24,
} as const;

/** LED-табло процесса (init.md §8.2, §9.3): размеры CanvasTexture, цвета, тексты и этапы. */
export const BOARD = {
  textureWidth: 1024,
  textureHeight: 512,
  /** Как часто перерисовывать CanvasTexture (сек): прогресс и мигание. */
  redrawInterval: 0.08,
  font: 'system-ui, "Segoe UI", Arial, sans-serif',
  colors: {
    background: '#071426',
    panel: '#0c1e36',
    scanline: 'rgba(120,180,255,0.05)',
    border: '#2f5a80',
    barBack: '#142b48',
    barEdge: '#3a6890',
    text: '#eef4ff',
    dim: '#8195b5',
    done: '#7ee08a',
    active: '#ffd166',
    percent: '#ffffff',
  },
  /** Заголовок, цвет и строка-статус для каждого режима цикла. */
  modes: {
    MAKING: { title: 'ИЗГОТОВЛЕНИЕ', color: '#7ee08a', note: 'Сборка идёт полным ходом' },
    CELEBRATE: { title: 'ПРАЗДНИК 🎄', color: '#ff9ecb', note: 'Работа стоит — тост PO' },
    FENCE: { title: 'ПОКРАСКА ЗАБОРА', color: '#c39bff', note: 'Работа стоит — красим забор' },
    BREAK: { title: 'ПОЛОМКА', color: '#ff5d5d', note: 'Авария на площадке!' },
    REPAIR: { title: 'ПОЧИНКА', color: '#ffd166', note: 'Чиним ракету' },
    READY: { title: 'ГОТОВО', color: '#5fe3d3', note: '100% — можно запускать' },
    LAUNCH: { title: 'ЗАПУСК', color: '#ffd166', note: 'С Новым 2027 годом!' },
    RESET: { title: 'СБРОС', color: '#a9b3c9', note: 'Возврат на старт…' },
  },
  /** Этапы изготовления по абсолютному прогрессу (init.md §9.3). */
  stagesMaking: [
    { label: 'Каркас', from: 0 },
    { label: 'Обшивка', from: 20 },
    { label: 'Двигатели', from: 45 },
    { label: 'Покраска', from: 65 },
    { label: 'Приёмка', from: 85 },
  ],
  /** Этапы починки: сначала диагностика (по modeTime), дальше по прогрессу. */
  diagnosticLabel: 'Диагностика',
  stagesRepair: [
    { label: 'Сварка и замена деталей', from: 0 },
    { label: 'Покраска', from: 65 },
    { label: 'Приёмка', from: 85 },
  ],
  counters: {
    ideas: 'Идей',
    testsFailed: 'Тестов упало',
    daysLeft: 'До НГ: 11 дн.',
    snowballs: 'Снежков',
    hits: 'Попаданий',
    mandarins: 'Мандаринов утащено',
  },
  pauseLabel: 'пауза',
  speedBadge: '×',
  speedSign: {
    text: 'УСКОРЯЕМСЯ',
    width: 384,
    height: 128,
    offColor: '#3a4459',
    onColor: '#ffd166',
    ink: '#1c2233',
  },
} as const;

/**
 * Граффити на обратной стороне табло: видно, если облететь диораму сзади.
 * Надписи разного цвета, размера и наклона, как баллончиком по железу.
 * x/y — центр текста в пикселях CanvasTexture 1024×512, angle — наклон в радианах.
 */
export const BOARD_GRAFFITI = {
  width: 1024,
  height: 512,
  background: '#1b2334',
  font: 'system-ui, "Segoe UI", Arial, sans-serif',
  texts: [
    {
      text: 'Тут был Ваня!',
      color: '#ff5d8f',
      outline: '#4a0d25',
      size: 68,
      x: 300,
      y: 95,
      angle: -0.08,
      style: 'italic',
      weight: 900,
      drip: true,
    },
    {
      text: 'был Миша тут',
      color: '#7ee08a',
      outline: '#123a1e',
      size: 44,
      x: 792,
      y: 104,
      angle: 0.06,
      style: 'normal',
      weight: 900,
      drip: false,
    },
    {
      text: 'Черенок Стаса правит миром',
      color: '#ffd166',
      outline: '#4a3200',
      size: 56,
      x: 512,
      y: 246,
      angle: -0.02,
      style: 'italic',
      weight: 900,
      drip: false,
    },
    {
      text: 'Спартак чемпион',
      color: '#ff5d5d',
      outline: '#ffffff',
      size: 50,
      x: 260,
      y: 388,
      angle: 0.04,
      style: 'normal',
      weight: 900,
      drip: true,
    },
    {
      text: 'Сфера - тормоз',
      color: '#5cc8ff',
      outline: '#0b3350',
      size: 50,
      x: 765,
      y: 392,
      angle: -0.05,
      style: 'italic',
      weight: 900,
      drip: true,
    },
  ] as const,
  /** Каракули: звёздочки и стрелки (x/y — центр, size — радиус или длина). */
  doodles: [
    { kind: 'star', x: 120, y: 196, size: 22, color: '#ff5d8f', angle: 0.35 },
    { kind: 'star', x: 950, y: 315, size: 17, color: '#7ee08a', angle: -0.2 },
    { kind: 'arrow', x: 548, y: 334, size: 50, color: '#ffd166', angle: -0.26 },
    { kind: 'arrow', x: 604, y: 176, size: 32, color: '#5cc8ff', angle: 0.12 },
  ] as const,
} as const;

/** Надписи на объектах диорамы (init.md §5, §10). Только здесь — в логике строк нет. */
export const DIORAMA_TEXTS = {
  poScreenTitle: 'БОЛЬШИЕ БОССЫ',
  poScreenSub: 'созвон идёт',
  backlog: 'BACKLOG',
  entrance: 'ФО10 →',
  web2: 'web2',
  poster: 'Спринт 1 из 1',
  calendar: '31.12',
  burnDown: 'BURN-DOWN',
  pp20: 'PP20',
  tariff: 'tariff',
  marketplace: 'marketplace',
  marketButton: 'БАХ!',
  teamPlate: 'ФО10',
  soundButton: 'ЗВУК',
  fenceBrand: 'ФО10 · 2027',
  fenceGain: '+15%',
  fenceDone: '100%',
  rocketName: 'UR',
  qaApproved: 'QA approved',
} as const;

export type Headgear = 'helmet' | 'headphones' | 'beret' | 'none';
/** Причёска персонажа: короткая по умолчанию, у девочек — длинные волосы, хвост, пучок или косички. */
export type Hairstyle = 'short' | 'long' | 'ponytail' | 'bun' | 'pigtails';
export type HandItem =
  | 'wrench'
  | 'hammer'
  | 'pickaxe'
  | 'letter'
  | 'tablet'
  | 'torch'
  | 'device'
  | 'brush'
  | 'roller'
  | 'mug'
  | 'none';

/** Конфиг воксельного чиби-человечка (init.md §3, §6). */
export interface ChibiConfig {
  readonly jacket: number;
  readonly pants: number;
  readonly shoes: number;
  readonly skin: number;
  readonly hair: number;
  readonly headgear: Headgear;
  readonly headgearColor: number;
  /** Фирменный акцент роли: галстук, шарф, лямка, экран планшета, краска. */
  readonly accent: number;
  readonly item?: HandItem;
  /** PO: рубашка с галстуком. */
  readonly tie?: boolean;
  /** Lead: шарф-акцент. */
  readonly scarf?: boolean;
  /** Аналитик: сумка для писем через плечо. */
  readonly bag?: boolean;
  /** Разработчик: светоотражающие полосы на жилете. */
  readonly vest?: boolean;
  /** Фронтендер: фартук. */
  readonly apron?: boolean;
  /** Девочка: причёска, реснички, более мягкий контур губ и юбка-туника. */
  readonly girl?: boolean;
  /** Борода и усы (Лёша, Иван, Арц). */
  readonly beard?: boolean;
  /** Причёска (по умолчанию короткая). */
  readonly hairstyle?: Hairstyle;
}

/** Индивидуальная кастомизация персонажей по имени (сверх внешности роли). */
export type PersonStyle = Partial<Pick<ChibiConfig, 'girl' | 'beard' | 'hair' | 'hairstyle'>>;

/**
 * Кастомные черты (ключи — русские имена персонажей):
 * девочки — Олеся, Маша, Алёна, Надя, Юля; бородатые — Лёша, Иван, Арц;
 * Азат — темноволосый аналитик.
 */
export const PERSON_STYLES: Readonly<Record<string, PersonStyle>> = {
  Олеся: { girl: true, hairstyle: 'long', hair: 0x8a4e2a },
  Маша: { girl: true, hairstyle: 'ponytail', hair: 0xd7a84b },
  Алёна: { girl: true, hairstyle: 'long', hair: 0x9a5f36 },
  Надя: { girl: true, hairstyle: 'bun', hair: 0x2c2233 },
  Юля: { girl: true, hairstyle: 'pigtails', hair: 0xb5532c },
  Лёша: { beard: true, hair: 0x5e3b26 },
  Иван: { beard: true, hair: 0x4a3324 },
  Арц: { beard: true, hair: 0x5e3b26 },
  Азат: { hair: 0x2c2233 },
};

/** Внешность ролей: цвета, головные уборы, аксессуары (init.md §6). */
export const ROLE_LOOKS: Record<RoleId, ChibiConfig> = {
  po: {
    jacket: 0x3b4a6b,
    // PO (Влад) — в белых штанах.
    pants: PALETTE.snow,
    shoes: PALETTE.ink,
    skin: PALETTE.skin,
    hair: 0x4a3324,
    headgear: 'none',
    headgearColor: 0x4a3324,
    accent: 0xe7c04a,
    item: 'none',
    tie: true,
  },
  lead: {
    jacket: 0x8a3b5c,
    pants: 0x2b2f47,
    shoes: PALETTE.ink,
    skin: PALETTE.skin,
    hair: 0x7a4b2a,
    headgear: 'none',
    headgearColor: 0x7a4b2a,
    accent: 0xf2d16b,
    item: 'tablet',
    scarf: true,
  },
  analyst: {
    jacket: 0x3f7fa6,
    pants: 0x2c3448,
    shoes: PALETTE.ink,
    skin: PALETTE.skin,
    hair: 0x5e3b26,
    headgear: 'none',
    headgearColor: 0x5e3b26,
    accent: 0x9ad1e8,
    item: 'letter',
    bag: true,
  },
  tester: {
    jacket: 0x4b8f5a,
    pants: 0x2a3540,
    shoes: PALETTE.ink,
    skin: PALETTE.skin,
    hair: 0x3b2a20,
    headgear: 'headphones',
    headgearColor: 0xd7e3ea,
    accent: 0x5cc8ff,
    item: 'hammer',
  },
  developer: {
    jacket: 0xb4622f,
    pants: 0x2b3448,
    shoes: PALETTE.ink,
    skin: PALETTE.skin,
    hair: 0x5e3b26,
    headgear: 'helmet',
    headgearColor: 0xf0b13a,
    accent: 0xf0b13a,
    item: 'wrench',
    vest: true,
  },
  frontend: {
    jacket: 0x6b4aa0,
    pants: 0x33294a,
    shoes: PALETTE.ink,
    skin: PALETTE.skin,
    hair: 0x2c2233,
    headgear: 'beret',
    headgearColor: 0xeb7aa0,
    accent: 0xeb7aa0,
    item: 'brush',
    apron: true,
  },
};

/** Предметы в руках по порядку персонажей внутри роли (init.md §6). */
export const ROLE_ITEMS: Record<RoleId, readonly HandItem[]> = {
  po: ['none'],
  lead: ['tablet'],
  analyst: ['letter'],
  tester: ['hammer', 'pickaxe', 'device'],
  developer: ['wrench', 'torch', 'wrench'],
  frontend: ['brush', 'roller'],
};

/** Конфиг одного из 17 персонажей: кто это и как выглядит. */
export interface TeammateConfig {
  readonly id: string;
  readonly role: RoleId;
  readonly name: string;
  /** Подпись «роль (имя)» — только для карточки и hover (init.md §6). */
  readonly label: string;
  readonly look: ChibiConfig;
}

/** Все 17 персонажей команды из CHARACTERS, ROLE_LOOKS и PERSON_STYLES. */
export const TEAMMATES: readonly TeammateConfig[] = CHARACTERS.flatMap((def) =>
  def.names.map((name, index) => ({
    id: `${def.id}-${index}`,
    role: def.id,
    name,
    label: `${def.role} (${name})`,
    look: {
      ...ROLE_LOOKS[def.id],
      ...PERSON_STYLES[name],
      item: ROLE_ITEMS[def.id][index] ?? ROLE_LOOKS[def.id].item ?? 'none',
    },
  })),
);

/** Скорости и тайминги поведения персонажей (мир. ед./с, секунды). */
export const TEAM_TUNING = {
  /** Обычная походка и бег с письмом. */
  walkSpeed: 1.7,
  runSpeed: 3.8,
  leadSpeed: 2.6,
  /** Скорость перебежек в сюжетных сценах (праздник, забор, запуск). */
  sceneRunSpeed: 4.9,
  /** Бег на пир к бочонку («Все бухать!») — быстрее, чтобы успеть выпить за отведённое время. */
  partyRunSpeed: 6.8,
  /** Тестеры бегут ломать ракету при поломке — быстрее обычного, чтобы успеть за BREAK. */
  testerBreakSpeed: 6.8,
  /** PO опаздывает к ёлке и потому бежит быстрее всех. */
  poSceneSpeed: 6.2,
  /** PO возвращается в будку не спеша. */
  poWalkSpeed: 2.4,
  /** Подъём/спуск PO по лестнице в офис. */
  climbSpeed: 3.0,
  /** Медленная походка фронтендеров вдоль ракеты. */
  frontendSpeed: 0.95,
  /** Плавность поворота (рад/с). */
  turnSpeed: 9,
  /** Паузы работы на точках (сек), разброс по индексу. */
  workMin: 1.6,
  workMax: 2.8,
  /** Задержка перед рывком в сюжетных сценах (сек). */
  celebrateStagger: 0.07,
  fenceStagger: 0.07,
} as const;

/** Масштаб модели человечка: ~13,3 локальных вокселя × 0,26 ≈ 3,45 мир. единицы. */
export const CHARACTER_SCALE = 0.26;

/** Камера (init.md §8.5): плавный возврат «домой» и лёгкое покачивание после простоя. */
export const CAMERA = {
  /** Сколько секунд без действий должно пройти до покачивания. */
  idleDelaySeconds: 15,
  /** Частота и амплитуда (рад) лёгкого покачивания. */
  swaySpeed: 0.55,
  swayAngle: 0.035,
  /** Длительность плавного возврата камеры «домой» (сек). */
  homeTweenSeconds: 0.9,
} as const;

/** Пульт на переднем бортике диорамы (init.md §8.1): подписи, подсказки, цвета, пороги клика. */
export const PULT = {
  /** Клик засчитывается, только если указатель сдвинулся не больше чем на 5 px и прошло меньше 300 мс. */
  clickMaxMovePx: 5,
  clickMaxMs: 300,
  /** Ход кнопки при нажатии (мир. ед., ~2 вокселя) и длительность пружинки (сек). */
  pressDepth: 0.24,
  pressSeconds: 0.34,
  labels: {
    reset: 'СБРОС',
    speed: 'УСКОРИТЬСЯ',
    // Шутка: кнопка подписана «УЛУЧШИТЬ», но, как и раньше, ломает ракету.
    break: 'УЛУЧШИТЬ',
  },
  hints: {
    reset: 'Сбросить всё на старт',
    speedPrefix: 'Ускориться ×',
    break: 'Улучшить ракету',
  },
  lampLabels: ['×1', '×2', '×4'] as const,
  colors: {
    plate: 0x2c3448,
    trim: 0x4c5772,
    pedestal: 0x1c2233,
    reset: 0x3f86d8,
    resetRim: 0x1b3f66,
    speed: 0xf2b53a,
    speedRim: 0x5c4714,
    breakBase: 0x4c5772,
    break: 0xd6453f,
    lampOn: 0xffd166,
    lampOff: 0x3a4459,
    glowCyan: PALETTE.cyan,
    glowGold: PALETTE.gold,
  },
  /** Цвета табличек-подписей под кнопками. */
  labelStyles: {
    reset: { background: '#0f2f55', border: '#5cc8ff', color: '#eaf4ff' },
    speed: { background: '#43350c', border: '#f2c14e', color: '#fff3c4' },
    break: { background: '#471418', border: '#ff6b5e', color: '#ffe4e0' },
  },
} as const;

/** Тост PO в празднике (init.md §9.4): реплики по очереди, дублируются на табло. */
export const TOAST_QUOTES = [
  'С наступающим! В этом году мы…',
  '…и главное — мы это сделали!',
  'Запуск — по плану!',
] as const;

/**
 * Сюжетные сцены (этап 7, init.md §9.4–9.5): тайминги праздника у ёлки и покраски забора,
 * вспышка ёлки, хлопушки, конфетти и мишура, реплики lead.
 */
export const SCENES = {
  celebrate: {
    /** Когда вспыхивает ёлка и стреляют хлопушки (к приходу PO), сек от начала сцены. */
    flashStart: 4.2,
    flashRamp: 0.55,
    flashEnd: 12.4,
    /** Тост PO: первая реплика и длительность каждой. */
    toastStart: 4.75,
    quoteSeconds: 2.55,
    /** Моменты залпов хлопушек (сек от начала сцены). */
    bursts: [4.25, 6.2, 8.15, 10.1] as const,
    /** Точки хлопушек по бокам сцены относительно PO: смещение по X и Z. */
    popperOffsetX: 3.6,
    popperOffsetZ: -0.55,
    popperY: 1.15,
    confettiPerBurst: 28,
    streamersPerBurst: 6,
    /** Мишура и конфетти (пул частиц). */
    confetti: {
      capacity: 220,
      colors: [0xf2c14e, 0xd6453f, 0x5cc8ff, 0xeb7aa0, 0x3f9b5f, 0x6b4aa0, 0xf08a3c, 0xffe2b8] as const,
      gravity: 4.2,
      drag: 1.05,
      spin: 9,
      lifeMin: 1.9,
      lifeMax: 3.1,
      speedMin: 3.4,
      speedMax: 7.4,
      upwardMin: 2.6,
      upwardMax: 6.2,
    },
    streamer: {
      colors: [0xffe08a, 0xff9ecb, 0x8fe6ff, 0xfff1c2] as const,
      size: 0.11,
      length: 7.5,
      gravity: 3.0,
      drag: 0.85,
      spin: 4.5,
    },
    /** Вспышка гирлянды ёлки: палитра переливов и яркость. */
    treeFlash: {
      palette: [0xf2c14e, 0xd6453f, 0x5cc8ff, 0xeb7aa0, 0x3f9b5f, 0x6b4aa0, 0xf08a3c, 0xffe2b8] as const,
      cycleSpeed: 7,
      brightnessMin: 1.15,
      brightnessMax: 1.85,
      pulseSpeed: 8,
    },
  },
  fence: {
    /** Волна покраски забора: старт и длительность (сек от начала сцены). */
    paintStart: 1.8,
    paintSeconds: 6.2,
    /** Реплики lead: команда в начале и «Принято!» после покраски. */
    commandStart: 0.2,
    commandEnd: 2.6,
    commandText: 'Так, все быстро красим забор!',
    approveStart: 8.7,
    approveEnd: 10.9,
    approveText: 'Принято!',
    paintNote: 'По забору волной проступает картина…',
    /** Спичбабл: размеры спрайта в мир. единицах и высота над головой персонажа. */
  },
  bubble: {
    width: 6.2,
    height: 2.71,
    aboveHead: 3.55,
    popSeconds: 0.22,
  },
} as const;

/**
 * Финал: запуск (этап 8, init.md §9.6). Времена — секунды от начала LAUNCH (реальное время).
 * Сценарий: отсчёт 3·2·1 → осечка 1,5 с → взлёт с пламенем и дымом → салют, конфетти,
 * снегопад усиливается, надпись «С НОВЫМ 2027 ГОДОМ!», все танцуют, ёлка мигает в такт.
 */
export const FINALE = {
  countdownStart: 0.2,
  digitSeconds: 0.9,
  digits: ['3', '2', '1'] as const,
  misfireStart: 2.9,
  liftStart: 4.4,
  /** Высота ракеты: lift(t) = liftSpeed0·t + ½·liftAccel·t². */
  liftSpeed0: 1.15,
  liftAccel: 1.5,
  liftSmokeSeconds: 5.5,
  fireworkStart: 5.1,
  fireworkEnd: 24.6,
  fireworkFirstGap: [0.25, 0.45] as const,
  fireworkGap: [0.5, 0.9] as const,
  fireworkSparseAfter: 13.2,
  fireworkSparseGap: [0.95, 1.55] as const,
  fireworkBurst: 34,
  fireworkColors: [0xf2c14e, 0xffe2b8, 0xeb7aa0, 0x5cc8ff, 0x3f9b5f, 0xf08a3c, 0x6b4aa0, 0xd6453f] as const,
  /** Небесные точки салюта: x, y, z (мир. ед.). */
  fireworkSky: { minX: -10, maxX: 12, minY: 14.5, maxY: 21.5, minZ: -9, maxZ: 7 },
  /** Воксельная надпись «С НОВЫМ 2027 ГОДОМ!» в небе. */
  lettersText: 'С НОВЫМ 2027 ГОДОМ!',
  lettersIn: 5.9,
  lettersPop: 0.55,
  lettersVoxel: 0.34,
  lettersPosition: { x: -1.2, y: 17.1, z: 2.0 },
  lettersYaw: 0.63,
  lettersPalette: { happy: 0xf2c14e, new: 0xffe2b8, year: 0xeb7aa0, number: 0x5cc8ff },
  /** Крупные воксельные цифры отсчёта над ракетой. */
  digitsVoxel: 0.66,
  digitsY: 17.4,
  digitsYaw: 0.42,
  digitsColors: [0xf2c14e, 0xffe2b8, 0xff8a3c] as const,
  liftoffSmokeEvery: 0.045,
  liftoffFlameEvery: 0.028,
  liftoffFlameBurst: 46,
  misfirePuffs: 7,
  confettiStart: 5.2,
  confettiEnd: 23.4,
  confettiEvery: 0.06,
  confettiPerTick: 2,
  /** Танцы и мигание ёлки в такт. */
  danceStart: 5.0,
  treeFlashSpeed: 1.25,
  treeFlashAmount: 0.85,
  /** Залпы хлопушек в финале (сек от начала LAUNCH). */
  popperBursts: [4.9, 7.6, 10.3, 13.0, 15.7, 18.4, 21.1, 23.8] as const,
  /** Лёгкая тряска камеры при осечке и взлёте. */
  shake: { liftoffMax: 0.36, liftoffSeconds: 3.2, misfire: 0.13 },
  /** Во сколько раз усиливается снегопад после взлёта. */
  snowBoost: 2.1,
  capacities: { sparks: 360, smoke: 96, confetti: 220 },
  colors: {
    flame: [0xfff1a8, 0xffc14d, 0xff8a3c, 0xff6a3d] as const,
    smoke: [0x6a7690, 0x525d75, 0x828da6] as const,
  },
} as const;

/**
 * Поломка и починка (этап 6, init.md §9.1, §9.2): тайминги и параметры искр, дыма,
 * летящих запчастей, падающих чужаков, тряски ракеты, диагностики и сварки.
 * Времена сценария BREAK — в «производственных» секундах (ускоряются множителем).
 */
export const HAVOC = {
  /** Точки на корпусе ракеты относительно центра площадки (мир. ед.). */
  rocket: {
    engineRadius: 1.05,
    engineY: 1.0,
    hullRadius: 2.0,
    hullY: 5.2,
    topY: 12.6,
    /**
     * Точки сварки при починке: угол вокруг площадки, высота, радиус корпуса.
     * Все — в видимой фронтальной полусфере, рядом с разработчиками (они одни чинят ракету).
     */
    weld: [
      { angle: 0.5, y: 3.6, radius: 2.0 },
      { angle: 0.85, y: 4.3, radius: 2.1 },
      { angle: 1.25, y: 5.0, radius: 2.15 },
      { angle: 1.8, y: 4.4, radius: 2.15 },
      { angle: 2.35, y: 5.6, radius: 2.1 },
    ],
  },
  /** Вариант «тестер бьёт молотком»: момент удара и точка на корпусе со стороны тестера. */
  testerStrike: {
    time: 0.34,
    angle: 1.15,
    y: 3.7,
    radius: 1.95,
    secondsBurst: 1.35,
    tailBurst: 2.35,
  },
  /** Вариант «сверху падают чужаки». */
  strangers: {
    count: 3,
    spawnDelay: 0.22,
    stagger: 0.2,
    startY: 17.5,
    hitY: 8.4,
    spreadX: 0.75,
    spreadZ: 0.55,
    gravity: 22,
    initialVy: -2,
    bounceVy: 3.8,
    bounceOut: 3.2,
    bounceForward: 1.2,
    landY: 0.55,
    vanishAfter: 0.42,
    /** Сколько секунд горит облачко с руганью, когда чужаки начинают падать. */
    curseSeconds: 3.4,
    /** Реплики-ругательства: по одной на каждого героя (без повторов). */
    curses: [
      '@#$4##!!!',
      '@#%$!!!',
      'Да что за @#$%!!!',
      'Опять ##@$% чужаки!!!',
      'Кто их пустил?! @#$%!',
      'Опять этот ФО1 все разрушает! @#$%!!!',
      'Твою ж @#$4##!!!',
      'Ёлки-палки, @#$%!!!',
      'Е### копать!!',
      '§$%&/@#!!!',
      'Чтоб вас @#$%!!!',
      'Да ёлки-иголки, @#$4##!!!',
      'Уберите это @#$%!!!',
      'Вот же @#$%&*!!!',
      'Кто там @#$% кидается?!',
      'Где Молянов, @#$%!!!',
      'Срочно всё @#$% обратно!!!',
      'Да вы издеваетесь, @#$%!!!',
      'Опять @#$%&* инцидент!!!',
      'Мама, @#$4##!!!',
      'За что нам это @#$%!!!',
      'Зовите сопроводов, @#$%!!!',
      'Да что за @#$%&*!!!',
      'Опять сфера @#$%!!!',
    ] as const,
    /** Масштаб чужака (крупнее читается с домашней камеры). */
    scale: 1.25,
    bodyCapacity: 32,
    eyeCapacity: 8,
    /** Локальные боксы чужака: [x, y, z, w, h, d, цвет]. */
    parts: [
      [0, 0.42, 0, 0.66, 0.5, 0.56, 0],
      [0, 0.88, 0.03, 0.74, 0.5, 0.62, 0],
      [-0.24, 1.22, 0, 0.13, 0.3, 0.13, 1],
      [0.24, 1.22, 0, 0.13, 0.3, 0.13, 1],
      [-0.44, 0.5, 0.05, 0.2, 0.42, 0.22, 0],
      [0.44, 0.5, 0.05, 0.2, 0.42, 0.22, 0],
      [-0.18, 0.06, 0.02, 0.24, 0.16, 0.3, 1],
      [0.18, 0.06, 0.02, 0.24, 0.16, 0.3, 1],
    ],
    /** Локальные глаза (светятся): [x, y, z, w, h, d]. */
    eyes: [
      [-0.17, 0.93, 0.35, 0.2, 0.17, 0.08],
      [0.17, 0.93, 0.35, 0.2, 0.17, 0.08],
    ],
  },
  bursts: {
    testerSparks: 44,
    testerDebris: 22,
    tailSparks: 14,
    strangerSparks: 20,
    strangerDebris: 12,
    crashSparks: 36,
    crashDebris: 18,
    weldSparksMin: 3,
    weldSparksMax: 5,
    engineSmokeEvery: 0.075,
    hullSparksEvery: 0.2,
    weldEvery: 0.075,
    /** Скорости разлёта искр и запчастей. */
    sparkSpeed: 6.6,
    debrisSpeed: 5.6,
    smokeEveryImpact: 6,
  },
  sparks: { capacity: 200, gravity: 16, drag: 1.3, bounce: 0.32 },
  smoke: { capacity: 84, rise: 2.3, drag: 0.55, grow: 3.2 },
  debris: { capacity: 56, gravity: 21, bounce: 0.42 },
  scan: { radius: 2.05, fromY: 0.9, toY: 8.2, cycles: 2, tube: 0.06 },
  shake: { x: 0.075, z: 0.055, rot: 0.035 },
  flash: { life: 0.36, fromScale: 2.6, toScale: 6.4, opacity: 0.9 },
  colors: {
    sparks: [0xfff1a8, 0xffc14d, 0xff8a3c, 0xff6a3d] as const,
    weldSparks: [0xd8f6ff, 0x8fe6ff, 0xffe08a, 0xffffff] as const,
    debris: [
      PALETTE.metalLight,
      PALETTE.metal,
      PALETTE.red,
      PALETTE.gold,
      PALETTE.cyan,
      PALETTE.cream,
      PALETTE.metalDark,
    ] as const,
    smoke: [0x6a7690, 0x525d75, 0x828da6] as const,
    strangers: [0x5b3f9e, 0x4f3d92, 0x6b4ab0] as const,
    strangerHorn: 0x2c3448,
    strangerEye: 0xffd166,
    flash: 0xffd27a,
    scan: PALETTE.cyan,
  },
} as const;

/**
 * Фоновые события (этап 9, init.md §7): тайминги, цвета и параметры частиц.
 * События идут только в MAKING/REPAIR, не чаще раза в 8–12 с (TIMINGS.eventCooldown),
 * не меняют прогресс и ставятся на паузу в сюжетных фазах.
 */
export const EVENTS = {
  blizzardSeconds: 4.6,
  blizzardRamp: 0.7,
  blizzardBoost: 1.5,
  bossesSeconds: 5.2,
  bossesBlinkSpeed: 6,
  marketplaceSeconds: 3.6,
  marketplaceSparkEvery: 0.07,
  marketplaceSmokeEvery: 0.13,
  nozzleSeconds: 1.1,
  ideaSeconds: 1.75,
  /** Откуда вылетает письмо «Идея прилетела» (район стола аналитиков) и высота дуги. */
  ideaStart: { x: -13.4, y: 4.4, z: -2.4 },
  ideaArcLift: 6.5,
  /** PP20 дымит раз в 10 секунд (лёгкий дымок из «головы» монстра). */
  pp20SmokeEvery: 10,
  pp20SmokeFirst: 2.5,
  pp20SmokePuffs: 4,
  capacities: { sparks: 180, papers: 96, smoke: 64, misc: 140 },
  colors: {
    flames: [0xfff1a8, 0xffc14d, 0xff8a3c, 0xff6a3d] as const,
    sparks: [0xffd166, 0xff8a3c, 0xfff1a8] as const,
    papers: [0xf6ead2, 0xffe2b8, 0xdfe8fb, 0xffc2d6, 0x9ad1e8] as const,
    smoke: [0x6a7690, 0x525d75, 0x828da6] as const,
    stars: [0xfff4c2, 0xffd166, 0x9ad1e8, 0xffffff] as const,
    bubbles: [0x9ad1e8, 0x5cc8ff, 0xeaf6ff] as const,
  },
  texts: {
    bossMumble: 'Бу-бу-бу…',
  },
} as const;

/**
 * Клики по сцене и пасхалки (этап 9, init.md §8.3, §10): пороги клика, подсказки hover,
 * всплывающие фразы, карточка персонажа и шуточные тикеты BACKLOG.
 */
export const CLICKS = {
  /** Клик по объекту засчитывается при сдвиге ≤ 5 px и времени ≤ 300 мс (как на пульте). */
  clickMaxMovePx: 5,
  clickMaxMs: 300,
  /** Сколько секунд висит карточка персонажа / BACKLOG. */
  cardSeconds: 6,
  /** Сколько секунд живёт всплывающая фраза. */
  toastSeconds: 1.9,
  /** Пасхалка: двойной клик по ёлке — подпрыгивает. */
  jumpSeconds: 0.75,
  jumpHeight: 1.15,
  /** Клик по персонажу: короткий радостный подскок (сек, высота в мир. единицах). */
  heroJumpSeconds: 0.55,
  heroJumpHeight: 0.85,
  /** Перелив гирлянды от клика по ёлке и лёгкое мерцание при наведении. */
  treePulseSeconds: 1.6,
  treePulseStrength: 0.95,
  treeHoverPulseSeconds: 0.24,
  treeHoverStrength: 0.4,
  /** Звёздный дождь по клику на луну (координаты луны в мире). */
  moonPosition: { x: -48, y: 17, z: -46 },
  moonRainCount: 46,
  /** Пузырьки кулера по клику. */
  bubblesCount: 12,
  /** Кнопка звука над офисом: подсказки и всплывающие фразы. */
  sound: {
    hoverOn: 'Выключить звук',
    hoverOff: 'Включить звук',
    toastOn: 'Звук включён 🔊',
    toastOff: 'Звук выключен 🔇',
  },
  /** Кнопка «БАХ!» у marketplace: рассыпать ракету на кубики / собрать обратно. */
  market: {
    hoverCollapse: 'Развалить marketplace',
    hoverCollect: 'Собрать marketplace',
    hoverBusy: 'Marketplace собирается…',
    toastCollapse: 'Бабах! Marketplace рассыпался 💥',
    toastCollect: 'Собираем marketplace по кубикам ✨',
  },
  /** Клик по PP20: монстр рассыпается на кубики и собирается через 5–8 секунд. */
  pp20: {
    hoverCollapse: 'Развалить PP20',
    hoverCollect: 'Собрать PP20',
    hoverBusy: 'PP20 собирается…',
    toastCollapse: [
      'Зовите Эльдара! 💥',
      'Ну всё, сломали…',
      'Оно само! Честное слово.',
      'Так и было задумано. Наверное.',
      'PP20 снова развалился. Классика.',
    ],
    toastCollect: ['Собираем PP20 по кубикам ✨', 'Дима уже чинит 🧰', 'Обратно в кучку…'],
  },
  /** Клик по tariff: луноход рассыпается на кубики и собирается через 5–8 секунд. */
  tariff: {
    hoverCollapse: 'Развалить tariff',
    hoverCollect: 'Собрать tariff',
    hoverBusy: 'tariff собирается…',
    toastCollapse: [
      'Зовите Молянова! Луноход развалился 💥',
      'Всё сломали… даже луноход.',
      'Колёса отдельно, корпус отдельно.',
      'Это был тестовый запуск!',
    ],
    toastCollect: ['Собираем tariff по кубикам ✨', 'Эльдар прикрутил колёса 🧰'],
  },
  hover: {
    backlogPrefix: 'Ящик BACKLOG · идей: ',
    tree: 'Ёлка',
    rocket: 'Ракета «UR»',
    fence: 'Забор с показателями',
    web2: 'Табличка «web2»',
    cooler: 'Кулер с водой',
  },
  tips: {
    tree: 'Гирлянда переливается ✨',
    treeJump: 'Ёлка подпрыгнула! 🎄',
    moon: 'Звёздный дождь ✨',
    web2: 'Мы это пережили',
    rocket: 'Собери меня до 100%',
    cooler: 'Бульк!',
    ticketPrefix: '🎫 ',
  },
  /** Фразы забора по клику — чередуются. */
  fencePhrases: [
    'Показатели за квартал: всё растёт',
    'Забор красим, когда приезжают большие боссы',
  ] as const,
  card: {
    busyLabel: 'Сейчас: ',
    jokeLabel: 'Шутка роли: ',
    backlogTitle: 'Ящик BACKLOG',
    ideasLabel: 'Идей в ящике: ',
    ticketsLabel: 'Тикеты на сегодня:',
    close: '×',
  },
  /** Шуточные тикеты, из которых по клику на BACKLOG выбираются 5 случайных. */
  tickets: [
    'Починить всё до пятницы',
    'Ускориться и подождать',
    'Сделать красиво, как в прошлом году',
    'Добавить на пульт кнопку «Ускориться»',
    'Перенести запуск на 31 декабря',
    'Забор: покрасить до приезда больших боссов',
    'Созвон про созвоны',
    'QA: убедиться, что ракета — это ракета',
    'Перепроверить тост PO на добрые шутки',
    'Разобрать BACKLOG (шутка)',
    'Подкрутить лампочки ×1 · ×2 · ×4',
    'Найти кота, если он всё-таки появится',
  ] as const,
} as const;

/** Карточка персонажа (init.md §8.3): чем занят в каждой фазе и шутка роли. */
export const TEAM_CARDS = {
  busy: {
    po: {
      MAKING: 'Созвон с большими боссами',
      CELEBRATE: 'Толкает тост у ёлки',
      FENCE: 'Присматривает за забором',
      BREAK: 'На созвоне — даже не заметил',
      REPAIR: 'Созвон с большими боссами',
      READY: 'Замер и смотрит на ракету',
      LAUNCH: 'Танцует и принимает поздравления',
      RESET: 'Возвращается в офис по лестнице',
    },
    lead: {
      MAKING: 'Патрулирует сцену и всех торопит',
      CELEBRATE: 'Слушает тост и подпевает',
      FENCE: 'Командует: «Так, все быстро красим забор!»',
      BREAK: 'Оценивает масштаб бедствия',
      REPAIR: 'Следит, чтобы чинили быстрее',
      READY: 'Замерла перед стартом',
      LAUNCH: 'Танцует лучше всех',
      RESET: 'Возвращается на пост',
    },
    analyst: {
      MAKING: 'Носит идеи в ящик BACKLOG',
      CELEBRATE: 'Подпевает тосту',
      FENCE: 'Красит забор кисточкой',
      BREAK: 'Прячется за ящиком BACKLOG',
      REPAIR: 'Помогает с диагностикой',
      READY: 'Любуется ракетой',
      LAUNCH: 'Танцует и машет письмами',
      RESET: 'Бежит за новыми вводными',
    },
    tester: {
      MAKING: 'Постукивает по ракете — на всякий случай',
      CELEBRATE: 'Ждёт, когда можно будет что-нибудь сломать',
      FENCE: 'Красит забор и проверяет на прочность',
      BREAK: 'Ликует: наконец-то есть работа',
      REPAIR: 'Готовит следующий удар молотком',
      READY: 'Замер в предвкушении',
      LAUNCH: 'Танцует и вскидывает руки',
      RESET: 'Возвращается на кольцо у ракеты',
    },
    developer: {
      MAKING: 'Варит и собирает ракету',
      CELEBRATE: 'Слушает тост с умным видом',
      FENCE: 'Красит забор валиком',
      BREAK: 'Хватается за голову',
      REPAIR: 'Варит, меняет детали и красит',
      READY: 'Замер и молится, чтобы взлетела',
      LAUNCH: 'Танцует от счастья',
      RESET: 'Возвращается к ракете',
    },
    frontend: {
      MAKING: 'Подкрашивает ракету и поправляет пиксели',
      CELEBRATE: 'Оценивает цвет гирлянды',
      FENCE: 'Красит забор, ровняя края',
      BREAK: 'Ищет, где красиво упало',
      REPAIR: 'Подкрашивает сколы',
      READY: 'Замер и любуется ракетой',
      LAUNCH: 'Танцует на переднем плане',
      RESET: 'Возвращается к ракете',
    },
  },
  /** Шутки роли: при каждом открытии карточки выбирается случайная из набора. */
  jokes: {
    po: [
      'Созвон идёт — значит, всё под контролем.',
      'Я только что с синка, всё под контролем.',
      'Согласовано с большими боссами — почти.',
      'Сейчас всё зафиксируем и полетим.',
      'Главное — чтобы до полуночи успеть.',
    ],
    lead: [
      'Ещё раз перепроверим — и точно запустим.',
      'Ещё больше осознанности — и мы победим.',
      'Дедлайн 31 декабря не переносится. Даже если очень просить.',
      'Ракета сама себя не соберёт.',
      'Не тормозим — до полуночи недалеко.',
    ],
    analyst: [
      'Идея уже в бэклоге. Почти в спринте.',
      'Пользователь просил иначе — это уже вводная.',
      'В бэклоге опять закончились места.',
      'Это не баг, это новая вводная.',
      'А давайте уточним требования? Нет? Ну ладно.',
    ],
    tester: [
      'Это не баг, а незадокументированная особенность.',
      'У меня воспроизвелось с первого раза.',
      'Сломал. Не благодарите.',
      'Всё работает — странно.',
      'Нашёл баг в том, что не баг.',
    ],
    developer: [
      'У меня локально всё работает.',
      'Это не баг, это фича.',
      'Ещё немного — и взлетит.',
      'Кто это опять трогал?',
      'На выходных всё сделаем.',
    ],
    frontend: [
      'Кнопка стала на два пикселя левее — так и задумано.',
      'Этот оттенок синего мне не нравится.',
      'Почти pixel perfect.',
      'Надо бы скруглить углы.',
      'Главное — чтобы красиво летело.',
    ],
  },
} as const;

/**
 * Рассыпание воксельных сооружений на кубики (marketplace, PP20, tariff):
 * общая физика полёта, отскоков и сборки обратно.
 */
export const COLLAPSE = {
  gravity: 14,
  bounce: 0.42,
  /** Длительность сборки кубиков обратно (сек) и разброс задержек по высоте. */
  assembleSeconds: 1.35,
  cubeStagger: 0.4,
  /** Границы снежной площадки, дальше которых кубики не улетают. */
  bound: 17.8,
  /** Скорость разлёта кубиков. */
  burstOut: [0.8, 2.8] as const,
  burstUp: [1.2, 4.0] as const,
} as const;

/** Кнопка «БАХ!» у ракеты «marketplace»: рассыпает её на кубики, через 5–10 секунд они слетаются обратно. */
export const MARKETPLACE = {
  reassembleMin: 5,
  reassembleMax: 10,
} as const;

/** Клик по PP20 или tariff: рассыпаются на кубики и собираются обратно через 5–8 секунд. */
export const SCRAP_COLLAPSE = {
  reassembleMin: 5,
  reassembleMax: 8,
} as const;

/**
 * Звук и музыка (этап 10, init.md §11): всё синтезируется WebAudio, аудиофайлов нет.
 * Фоновая чиптюн-мелодия — «Jingle Bells» (public domain) в своей аранжировке:
 * ноты [название, доля в битах] для мелодии и баса (формат: [нота | null, beats]).
 */
export const AUDIO = {
  masterGain: 0.55,
  sfxGain: 0.62,
  musicGain: 0.14,
  tempoBpm: 112,
  musicStartDelay: 0.08,
  /** На сколько секунд вперёд планировать ноты мелодии. */
  lookahead: 0.22,
  melody: [
    ['E4', 1],
    ['E4', 1],
    ['E4', 2],
    ['E4', 1],
    ['E4', 1],
    ['E4', 2],
    ['E4', 1],
    ['G4', 1],
    ['C4', 1.5],
    ['D4', 0.5],
    ['E4', 4],
    ['F4', 1],
    ['F4', 1],
    ['F4', 1.5],
    ['F4', 0.5],
    ['F4', 1],
    ['E4', 1],
    ['E4', 1],
    ['E4', 1],
    ['E4', 1],
    ['D4', 1],
    ['D4', 1],
    ['E4', 1],
    ['D4', 2],
    ['G4', 2],
  ] as const,
  bass: [
    ['C3', 1],
    ['C3', 1],
    ['C3', 1],
    ['G2', 1],
    ['C3', 1],
    ['C3', 1],
    ['C3', 1],
    ['G2', 1],
    ['C3', 1],
    ['E3', 1],
    ['F3', 1],
    ['G3', 1],
    ['C3', 1],
    ['C3', 1],
    ['G3', 1],
    ['G3', 1],
    ['F3', 1],
    ['F3', 1],
    ['C3', 1],
    ['C3', 1],
    ['F3', 1],
    ['C3', 1],
    ['G3', 1],
    ['G3', 1],
    ['C3', 1],
    ['G3', 1],
    ['G3', 1],
    ['C3', 1],
    ['G3', 1],
    ['G3', 1],
    ['C3', 1],
    ['C3', 1],
  ] as const,
} as const;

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

/**
 * Качество графики (этап 11, init.md §13): пресеты для «ноутбука», встроенной графики
 * и мобильных. Уровень определяется автоматически (src/quality.ts) и может быть
 * зафиксирован dev-параметром ?quality=high|medium|low.
 */
export const QUALITY = {
  levels: {
    /** Ноутбук/десктоп: полный снег, все частицы, bloom, DPR до 2. */
    high: { snowCount: 2000, particleScale: 1, bloom: true, pixelRatioCap: 2, antialias: true },
    /** Встроенная графика и планшеты: меньше снега и частиц, DPR до 1.5. */
    medium: { snowCount: 1300, particleScale: 0.72, bloom: true, pixelRatioCap: 1.5, antialias: true },
    /** Мобильные: без bloom и сглаживания, DPR до 1.25, лёгкий снег и частицы. */
    low: { snowCount: 700, particleScale: 0.5, bloom: false, pixelRatioCap: 1.25, antialias: false },
  },
  /** Экран уже этого при грубом указателе — мобильный пресет. */
  mobileMaxSide: 900,
  /** Мало ядер или памяти — средний пресет даже на десктопе. */
  weakCores: 4,
  weakMemoryGb: 4,
  /** Автопонижение: средний FPS ниже порога дольше autoDowngradeSeconds → низкий пресет. */
  autoDowngradeFps: 28,
  autoDowngradeSeconds: 4,
  /** Окно усреднения FPS в замере производительности (?perf=1). */
  perfAvgSeconds: 1,
} as const;

/** Следы персонажей на снегу (пасхалка этапа 11): пул инстансов с затуханием. */
export const FOOTPRINTS = {
  capacity: 220,
  /** Через какое расстояние шага остаётся новый след. */
  step: 0.66,
  /** Половина расстояния между следами левой и правой ноги. */
  side: 0.19,
  size: 0.3,
  /** Сколько секунд след тает. */
  life: 7.5,
  /** Цвет следа (тень на снегу). */
  color: 0x7d92bd,
  opacity: 0.58,
} as const;

/**
 * Кот-тимлид (пасхалка, init.md §10): ходит по снегу, спит у ракеты
 * и иногда ворует мандарин у ёлки. Клик — «мур».
 */
export const CAT = {
  /** Размер вокселя кота в мир. единицах. */
  voxelSize: 0.1,
  walkSpeed: 1.35,
  runSpeed: 2.5,
  /** Точки прогулки по свободному снегу (XZ). */
  path: [
    { x: 2.4, z: 10.6 },
    { x: 10.4, z: 3.4 },
    { x: 12.2, z: -6.2 },
    { x: 4.2, z: -8.4 },
    { x: -3.6, z: 8.2 },
    { x: -9.6, z: 16.0 },
    { x: 1.2, z: 15.6 },
    { x: 8.0, z: 12.0 },
  ] as const,
  /** Где кот спит — у подножия площадки ракеты. */
  sleepSpot: { x: -1.4, z: 2.9 },
  /** Куда кот идёт за мандарином и куда его уносит. */
  stealSpot: { x: 6.6, z: 0.6 },
  hideSpot: { x: -5.2, z: 13.4 },
  restSecondsMin: 2.2,
  restSecondsMax: 4.6,
  sleepEveryMin: 22,
  sleepEveryMax: 36,
  sleepSeconds: 7,
  stealEveryMin: 28,
  stealEveryMax: 44,
  /** Высота облачка над котом. */
  bubbleAbove: 1.7,
  hover: 'Кот-тимлид',
  /** Окрас: рыжий тимлид с кремовым брюшком. */
  colors: {
    fur: 0xf0a15a,
    furDark: 0xcf7735,
    belly: 0xf6ead2,
    nose: 0xeb7aa0,
    eye: 0x1c2233,
    mandarin: 0xf08a3c,
    leaf: 0x3f9b5f,
  },
  sayings: ['Мур!', 'Мяу.', 'Мррр…', 'Мур-мур-мур', 'Пустите на созвон'],
  stealToast: 'Кот-тимлид утащил мандарин 🍊',
  sleepToast: 'Кот-тимлид спит на работе. Как все.',
} as const;

/** Перетаскиваемый мандарин у ёлки: перетащили — катится по снегу. */
export const MANDARIN = {
  voxelSize: 0.16,
  /** Стартовая точка (XZ) перед ёлкой. */
  start: { x: 6.1, z: 1.7 },
  grabRadius: 0.8,
  /** Высота центра мандарина над снегом (воксельная сфера 5×5×5). */
  height: 0.34,
  /** Трение при катании. */
  friction: 2.2,
  stopSpeed: 0.14,
  /** Потолок скорости броска — чтобы мандарин не улетал через всю диораму. */
  maxSpeed: 11,
  /** Границы катания внутри основания. */
  bounds: { minX: -17.4, maxX: 17.4, minZ: -15.6, maxZ: 17.2 },
  hover: 'Мандарин',
  toastGrab: 'Мандарин. Тянуть мышкой — покатится 🍊',
  toastRoll: 'Мандарин укатился 🍊',
} as const;

/**
 * Снежок зрителя (этап 12): клик по пустому снегу — с экрана летит снежок по дуге.
 * На плюхе летит крошка, ближний герой уворачивается и возмущается, кот удирает,
 * мандарин откатывается. Снежок задевает и самих героев в полёте.
 */
export const SNOWBALL = {
  /** Сколько снежков может быть в полёте одновременно. */
  maxActive: 3,
  radius: 0.16,
  /** Скорость полёта: из неё считается время полёта до цели. */
  speed: 26,
  gravity: 16,
  minFlightSeconds: 0.32,
  maxFlightSeconds: 1.1,
  /** Пауза между бросками, секунды. */
  cooldown: 0.28,
  /** Попадание в героя: радиус в плане и по высоте. */
  hitRadius: 0.72,
  hitHeight: 1.2,
  /** Радиус реакции героя на плюх рядом с ним. */
  reactRadius: 2.6,
  /** Сколько секунд герой уворачивается («Ой!»). */
  reactSeconds: 1.2,
  /** Радиус, в котором кот пугается, и расстояние, на которое отбегает. */
  catScareRadius: 3.4,
  catFleeDistance: 6,
  /** Радиус, в котором мандарин получает пинок, и его скорость. */
  mandarinKickRadius: 1.2,
  mandarinKickSpeed: 5,
  /** Крошка при плюхе. */
  splatParticles: 14,
  splatCapacity: 72,
  /** Фразы героя, в которого попали или рядом с которым плюхнулось. */
  says: [
    'Кто это сделал?!',
    'Снежок! За что?!',
    'Это так тестируют прочность?',
    'В ответку!',
    'У нас вообще-то спринт!',
    'Снежки — только после релиза',
    'Минус снежок, плюс инцидент',
    'Шутки у вас, конечно…',
  ] as const,
  catSays: 'Мяу!',
  /** Ответка команды: столько попаданий за окно — и начинается снежная перестрелка. */
  retaliateAfter: 5,
  retaliateWindowSeconds: 20,
  retaliateSeconds: 8,
  retaliateInterval: 0.9,
  /** «Снежок» в экран, когда ответный снежок долетел до зрителя. */
  screenSplatSeconds: 0.9,
  retaliatePhrases: [
    'Снежков в ответку! ❄️',
    'Команда перешла в наступление',
    'Тестеры вышли на позиции!',
    'Кто кидал — того и снежки',
  ] as const,
} as const;

/**
 * Снеговик-авария (этап 12): три клика по снеговику — он превращается в огромный ком,
 * катится через двор, цепляя всё на пути, и врезается в ракету. Прогресс откатывается
 * к минимуму, начинается поломка и починка «с нуля», все ругаются.
 */
export const AVALANCHE = {
  /** Сколько кликов по снеговику нужно, чтобы он сорвался с места. */
  pokes: 3,
  /** Клики должны уложиться в окно, секунды. */
  pokeWindowSeconds: 6,
  hover: 'Снеговик',
  /** Тексты на 1-й и 2-й клик (последний клик запускает ком). */
  pokePhrases: [
    'Снеговик: «Не трогай!» ⛄',
    'Снеговик: «Я предупреждал…»',
  ] as const,
  /** Сколько секунд ком катится до ракеты. */
  rollSeconds: 2.6,
  /** Радиус кома в начале и в конце прокатки. */
  startRadius: 0.9,
  endRadius: 2.0,
  /** Радиус, в котором ком задевает героев, кота и мандарин. */
  sweepRadius: 2.2,
  /** Сколько комков снега налипает на шар по пути. */
  chunks: 9,
  /** Скорость струй снега за комом. */
  sprayEverySeconds: 0.06,
  /** Тряска камеры при ударе (амплитуда мира) и сколько секунд затухает. */
  shakeAmplitude: 0.32,
  shakeSeconds: 0.7,
  /** Через сколько секунд снеговик «отряхнётся» и встанет на место. */
  restoreSeconds: 6,
  toastRoll: 'Снеговик покатился! Лови его с дороги! ⛄',
  toastCrash: 'Снеговик врезался в ракету! Всё сначала… 💥',
  toastRestore: 'Снеговик отряхнулся и встал обратно ⛄',
  /** Ругательства команды после аварии. */
  cries: [
    'Кто трогал снеговика?!',
    'Снеговик! Серьёзно?!',
    'Опять всё с нуля…',
    'Я только собрал!',
    'У нас же был план!',
    'Это не баг, это снеговик',
  ] as const,
} as const;

/**
 * Гостевые достижения (этап 12): счётчики снежков, попаданий и украденных мандаринов
 * показываются на LED-табло, а каждые GUEST.snowModeEvery попаданий включают «Снежный режим».
 */
export const GUEST = {
  snowModeEvery: 10,
  snowModeSeconds: 15,
  /** Множитель снегопада в «Снежном режиме». */
  snowModeSnowBoost: 2.6,
  toastSnowMode: 'Снежный режим! ❄️ Снегопад усилился',
} as const;

/**
 * Снежный ком (этап 12): лежит на снегу, катается мышкой и растёт от прокатки.
 * Когда ком достаточно большой — клик запуливает его в ракету («БАХ!»).
 */
export const SNOW_ROLL = {
  start: { x: 8.6, z: 16.0 },
  minRadius: 0.5,
  maxRadius: 1.4,
  /** Прирост радиуса на каждый мир. юнит прокатки. */
  growPerUnit: 0.11,
  /** Радиус, с которого ком можно запуливать. */
  readyRadius: 1.15,
  /** Высота центра кома на снегу. */
  height: 0.5,
  flightSeconds: 0.55,
  /** Через сколько секунд после «БАХ!» появляется новый ком. */
  resetSeconds: 2.4,
  hover: 'Снежный ком',
  hoverReady: 'Снежный ком готов — клик, чтобы запулить',
  toastHint: 'Покати ком мышкой — он вырастет',
  toastReady: 'Ком готов! Клик — запулить в ракету',
  toastHit: 'БАХ! Ком в ракете 🎯',
} as const;

/**
 * «УЛУЧШИТЬ» три раза подряд → «Деплой в прод» (пасхалка этапа 11):
 * ломается всё сразу — ракета, marketplace, PP20 и tariff, тестеры ликуют.
 */
export const DEPLOY = {
  presses: 3,
  /** Нажатия должны уложиться в это окно, секунды. */
  windowSeconds: 12,
  cheerSeconds: 4.5,
  toast: [
    'Деплой в прод! 🚀 Сломалось всё сразу — как и планировали',
    'Деплой в прод в пятницу. Классика',
    'Деплой в прод! Тестеры ликуют, остальные ищут откат',
  ] as const,
} as const;

/** Konami-код (↑↑↓↓←→←→BA): вся команда танцует 10 секунд. */
export const KONAMI = {
  sequence: ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'] as const,
  danceSeconds: 10,
  toast: 'Konami-код! Вся команда танцует 🕺',
} as const;

/**
 * Перегрев на «УСКОРИТЬСЯ ×4»: если держать ×4 в производстве holdSeconds подряд,
 * команда падает, дёргается и причитает, а через collapseSeconds встаёт и работает дальше.
 */
export const OVERHEAT = {
  /** Какое ускорение считается перегревом. */
  speed: 4,
  /** Сколько секунд подряд нужно держать ×4. */
  holdSeconds: 3,
  /** Сколько секунд команда лежит и дёргается. */
  collapseSeconds: 7,
  /** Сколько секунд висит облачко с причитаниями. */
  lineSeconds: 4.2,
  /** Сколько облачков с причитаниями показывать одновременно (случайно от 4 до 5). */
  linesMin: 4,
  linesMax: 5,
  /** Пауза после перегрева, прежде чем счёт пойдёт заново. */
  cooldownSeconds: 8,
  /** Причитания: по одной реплике на каждого героя (без повторов). */
  lines: [
    'Мне нужно в отпуск…',
    'Я на больничный!',
    'Когда же пятница…',
    'Хочу выходные!',
    'Четыре икса — это слишком',
    'Я так не работаю',
    'Вызовите HR',
    'У меня переработка',
    'Мозг расплавился',
    'Дайте мне отпуск, срочно',
    'Не будите, я в отпуске',
    'Выключите ускорение!',
    '×4 — это преступление',
    'Всё, я устал',
    'Мне бы поспать',
    'Я на удалёнку, навсегда',
    'Куда бежать…',
    'Уволюсь в пятницу',
  ] as const,
  toasts: [
    'Перегрев! Команда упала и требует отпуск',
    'Скорость ×4 слишком долго — все легли',
    'Перегрев: команда дёргается и просит выходные',
  ] as const,
} as const;

/**
 * Пасхалка «Все бухать!»: настойчивые клики по Эльдару или по пивному бочонку
 * поднимают команду — все бегут к бочонку у ворот «ФО10 →», пьют пиво и празднуют,
 * а потом возвращаются к работе. Работает в MAKING/REPAIR.
 */
export const PARTY = {
  /** Сколько кликов нужно и за какое окно (секунды). */
  clicks: 4,
  clickWindowSeconds: 6,
  /** Сколько секунд длится пир у бочонка. */
  seconds: 12,
  /** Задержка перед рывком к бочонку у каждого героя (секунды). */
  startDelay: 0.2,
  startStagger: 0.5,
  /** Кто объявляет начало пира и что говорит. */
  heraldName: 'Эльдар',
  shout: 'Все бухать!',
  toastStart: 'Эльдар: «Все бухать!» — команда рванула к бочонку 🍺',
  toastEnd: 'Пиво закончилось — пора обратно к ракете',
  /** Бочонок и подсказки при клике. */
  keg: {
    hover: 'Пивной бочонок 🍺',
    toasts: [
      'Пшшш! Из крана пахнет пивом…',
      'Бочонок заманчиво булькает',
      'Ещё пару кликов — и команда придёт 🍺',
      'Пенка уже пошла!',
    ] as const,
  },
  /** Реплики героев у бочонка: перемешиваются и раздаются по очереди. */
  sayings: [
    'За ФО10! 🍺',
    'За запуск в срок!',
    'Ну наконец-то перерыв!',
    'Ещё по одной — и чинить!',
    'Пивной тимбилдинг!',
    'Главное — не за ракетой!',
    'Эльдар, ты гений!',
    'За тестеров!',
    'За аналитиков и их письма!',
    'За «Больших боссов»!',
    'Пенистое!',
    'За здоровье команды!',
    'Кто последний — тот на дежурство!',
    'С наступающим!',
    'Ещё кружку — и в бой!',
    'А ракета подождёт!',
    'Хорошо-то как!',
  ] as const,
  /** Пауза после крика Эльдара, прежде чем пойдут реплики у бочонка (сек). */
  sayingsDelay: 1.7,
  /** Как часто герои говорят у бочонка (сек). */
  sayingEvery: 0.72,
  /** Интервал звона кружек во время пира (сек). */
  clinkEvery: 2.2,
  /** Фонтан пены из крана во время пира: интервал и число частиц. */
  foamEvery: 0.35,
  foamCount: 4,
} as const;

/** Кнопка «🔗 Ссылка»: копирует адрес открытки (с ?to=Имя, если он есть) в буфер обмена. */
export const SHARE = {
  label: '🔗 Ссылка',
  ariaLabel: 'Скопировать ссылку на открытку',
  toastCopied: 'Ссылка скопирована — можно отправлять!',
  /** {name} заменяется на имя из ?to=… */
  toastCopiedTo: 'Ссылка для {name} скопирована — можно отправлять!',
  toastFailed: 'Не удалось скопировать — скопируйте адрес из строки браузера',
} as const;

/** Кнопка «📸 Открытка»: PNG-скриншот сцены с подписью «ФО10 · 2027». */
export const POSTCARD = {
  label: '📸 Открытка',
  ariaLabel: 'Сохранить открытку картинкой',
  title: 'ФО10 · 2027',
  subtitle: 'Пуск 2027 · интерактивная воксельная открытка',
  forPrefix: 'Для: ',
  fileName: 'fo10-pusk-2027.png',
  toast: 'Открытка сохранена 📸',
  /** Высота плашки с подписью под сценой, px. */
  bandHeight: 104,
  pad: 26,
  background: '#0d1424',
  accent: '#f2c14e',
  muted: '#a9b6d3',
} as const;
