/**
 * Кнопка «🔗 Ссылка»: копирует адрес открытки в буфер обмена (с ?to=Имя, если он есть).
 * Сначала Clipboard API (HTTPS/localhost), иначе — скрытая textarea и execCommand('copy').
 */
import { SHARE } from './data';
import { readRecipient } from './recipient';

export interface ShareDeps {
  /** Всплывающая фраза после попытки копирования. */
  readonly onToast?: (text: string) => void;
}

export interface Share {
  /** Скопировать ссылку; true — буфер обмена сработал. */
  copy(): Promise<boolean>;
}

/** Адрес открытки: текущий путь без хэша и dev-параметров; ?to=… сохраняется. */
export function shareUrl(): string {
  const url = new URL(window.location.href);
  url.hash = '';
  const recipient = readRecipient();
  url.search = recipient ? `?to=${encodeURIComponent(recipient)}` : '';
  return url.toString();
}

/** Запасной способ для старых браузеров и небезопасного контекста. */
function copyFallback(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.left = '-9999px';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

export function createShare(deps: ShareDeps = {}): Share {
  const copy = async (): Promise<boolean> => {
    const text = shareUrl();
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = copyFallback(text);
    const recipient = readRecipient();
    const message = ok
      ? recipient
        ? SHARE.toastCopiedTo.replace('{name}', recipient)
        : SHARE.toastCopied
      : SHARE.toastFailed;
    deps.onToast?.(message);
    return ok;
  };
  return { copy };
}
