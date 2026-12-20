/**
 * Текстовые таблички на CanvasTexture (init.md §12): вывески, экран PO, забор,
 * ярлыки на свалке. Ноль внешних шрифтов и картинок — всё рисуется кодом.
 */
import * as THREE from 'three';

export type CanvasDraw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

/** Создаёт CanvasTexture с заданным размером и функцией рисования. */
export function createCanvasTexture(width: number, height: number, draw: CanvasDraw): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context недоступен');
  draw(ctx, width, height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export interface LabelStyle {
  readonly width: number;
  readonly height: number;
  readonly background: string;
  readonly color: string;
  readonly fontSize?: number;
  readonly border?: string;
  readonly radius?: number;
  readonly bold?: boolean;
  /** Доп. рисование поверх фона и до текста (узор, рамка). */
  readonly decorate?: CanvasDraw;
  /** Доп. рисование после текста (паутинка, блик). */
  readonly overlay?: CanvasDraw;
}

/** Рисует текст по центру с автоматической подгонкой размера под ширину. */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  maxSize: number,
  color: string,
  bold = true,
): void {
  let size = maxSize;
  const family = 'system-ui, "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  do {
    ctx.font = `${bold ? '800' : '600'} ${size}px ${family}`;
    size -= 2;
  } while (ctx.measureText(text).width > width * 0.86 && size > 8);
  ctx.fillStyle = color;
  ctx.fillText(text, width / 2, height / 2 + 1);
}

/** Заготовка таблички: фон, рамка, текст по центру. */
export function drawLabel(ctx: CanvasRenderingContext2D, width: number, height: number, text: string, style: LabelStyle): void {
  const radius = style.radius ?? Math.min(width, height) * 0.14;
  ctx.clearRect(0, 0, width, height);
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, height - 4, radius);
  ctx.fillStyle = style.background;
  ctx.fill();
  if (style.border) {
    ctx.lineWidth = Math.max(3, height * 0.06);
    ctx.strokeStyle = style.border;
    ctx.stroke();
  }
  style.decorate?.(ctx, width, height);
  fitText(ctx, text, width, height, style.fontSize ?? height * 0.6, style.color, style.bold ?? true);
  style.overlay?.(ctx, width, height);
}

export interface LabelHandle {
  readonly mesh: THREE.Object3D;
  dispose(): void;
}

/** Плоская табличка-плоскость (смотрит в +Z) с прозрачностью по скруглённым углам. */
export function createLabelMesh(texture: THREE.CanvasTexture, width: number, height: number): LabelHandle {
  const geometry = new THREE.PlaneGeometry(width, height);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    dispose(): void {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

/** Круглая табличка-спрайт (всегда лицом к камере) — для ярлыков на свалке. */
export function createLabelSprite(texture: THREE.CanvasTexture, width: number, height: number): LabelHandle {
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    toneMapped: false,
    depthWrite: false,
  });
  const mesh = new THREE.Sprite(material);
  mesh.scale.set(width, height, 1);
  return {
    mesh,
    dispose(): void {
      mesh.removeFromParent();
      material.dispose();
      texture.dispose();
    },
  };
}
