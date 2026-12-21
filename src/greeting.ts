/**
 * Поздравление по дате (этап 12): до полуночи 1 января 2027 — «с наступающим»,
 * после — «с Новым». Логика читает локальное время браузера, поэтому одно и то же
 * статическое приложение само «переключается» в новогоднюю ночь без пересборки.
 */
import { HOLIDAY } from './data';

export interface Greeting {
  /** Заголовок HUD: «ФО10 · С наступающим 2027 Новым Годом». */
  readonly title: string;
  /** Строка под заголовком в заставке (?to=Имя): «С наступающим …!». */
  readonly personal: string;
  /** true — 2027 уже наступил. */
  readonly started: boolean;
}

const CUTOFF = new Date(HOLIDAY.startsAt).getTime();

export function greeting(now: number = Date.now()): Greeting {
  const started = now >= CUTOFF;
  return {
    title: `ФО10 · ${started ? HOLIDAY.after : HOLIDAY.before}`,
    personal: started ? HOLIDAY.personalAfter : HOLIDAY.personalBefore,
    started,
  };
}
