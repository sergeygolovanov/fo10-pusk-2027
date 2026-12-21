/**
 * Кнопка «📸 Открытка» (этап 11): синхронно рисует кадр сцены, добавляет плашку
 * с подписью «ФО10 · 2027» и сохраняет PNG. Внешние ассеты не нужны — всё Canvas 2D.
 */
import { POSTCARD } from './data';

export interface PostcardDeps {
  /** Отрисовать и вернуть canvas сцены (scene.capture). */
  readonly capture: () => HTMLCanvasElement;
  /** Имя получателя из ссылки ?to=Имя (если есть). */
  readonly recipient?: () => string | null;
  /** Всплывающая фраза после сохранения. */
  readonly onSaved?: (text: string) => void;
}

export interface Postcard {
  save(): void;
  dispose(): void;
}

const FONT_STACK = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';

export function createPostcard(deps: PostcardDeps): Postcard {
  let url: string | null = null;

  const download = (href: string): void => {
    const link = document.createElement('a');
    link.href = href;
    link.download = POSTCARD.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const save = (): void => {
    const source = deps.capture();
    const pad = POSTCARD.pad;
    const band = POSTCARD.bandHeight;
    const width = source.width + pad * 2;
    // Снизу — поля и плашка с подписью, чтобы субтитр не упирался в край картинки.
    const height = source.height + pad * 2 + band;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context недоступен для открытки');

    ctx.fillStyle = POSTCARD.background;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, pad, pad, source.width, source.height);

    const titleSize = Math.max(30, Math.round(height * 0.032));
    const baseY = source.height + pad;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = POSTCARD.accent;
    ctx.font = `800 ${titleSize}px ${FONT_STACK}`;
    ctx.fillText(POSTCARD.title, pad, baseY + band * 0.34);

    ctx.fillStyle = POSTCARD.muted;
    ctx.font = `500 ${Math.round(titleSize * 0.52)}px ${FONT_STACK}`;
    ctx.fillText(POSTCARD.subtitle, pad, baseY + band * 0.74);

    const name = deps.recipient?.();
    if (name) {
      ctx.textAlign = 'right';
      ctx.fillStyle = POSTCARD.accent;
      ctx.font = `700 ${Math.round(titleSize * 0.62)}px ${FONT_STACK}`;
      ctx.fillText(`${POSTCARD.forPrefix}${name}`, width - pad, baseY + band * 0.5);
    }

    if (url) URL.revokeObjectURL(url);
    url = null;
    const done = (): void => deps.onSaved?.(POSTCARD.toast);
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) return;
        url = URL.createObjectURL(blob);
        download(url);
        done();
      }, 'image/png');
      return;
    }
    // Старые браузеры: data URL вместо blob.
    download(canvas.toDataURL('image/png'));
    done();
  };

  return {
    save,
    dispose(): void {
      if (url) URL.revokeObjectURL(url);
      url = null;
    },
  };
}
