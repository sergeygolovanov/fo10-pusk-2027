/**
 * Персональная открытка по ссылке ?to=Имя (этап 11): имя из адресной строки
 * попадает в заставку и на картинку-открытку. Работает и в прод-сборке
 * (без сервера, по file://), поэтому читаем location.search напрямую.
 */
import { INTRO } from './data';

/** Имя получателя из ?to=… без HTML и лишних пробелов; null — обычная открытка. */
export function readRecipient(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('to');
  if (!raw) return null;
  // Управляющие символы и угловые скобки вычищаем: имя подставляется как текст.
  const cleaned = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, INTRO.personal.maxNameLength);
}
