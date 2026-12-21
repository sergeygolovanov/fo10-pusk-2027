/**
 * Эффекты: снегопад, мягкие тени-«блоб», пул частиц и спичбаблы.
 * init.md §3, §12, §13. Частицы и спичбаблы добавляются на этапах 6–8.
 */
import * as THREE from 'three';
import { SCENES, SNOW } from './data';
import { QUALITY_PRESET } from './quality';

export interface Snow {
  readonly points: THREE.Points;
  /** intensity > 1 — усиленный снегопад (метель и финал). */
  update(dt: number, elapsed: number, intensity?: number): void;
  /** Сколько снежинок рисовать (автопонижение качества): остальные прячутся drawRange. */
  setCount(count: number): void;
  dispose(): void;
}

export interface BlobShadow {
  readonly mesh: THREE.Mesh;
  dispose(): void;
}

/** Экспортируется, чтобы искры/дым/вспышки переиспользовали тот же мягкий радиальный спрайт. */
export function makeRadialTexture(stops: readonly (readonly [number, string])[], size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context недоступен');

  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    gradient.addColorStop(offset, color);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Мягкая круглая снежинка для PointsMaterial. */
function createSnowflakeTexture(): THREE.CanvasTexture {
  return makeRadialTexture(
    [
      [0, 'rgba(255,255,255,1)'],
      [0.4, 'rgba(255,255,255,0.9)'],
      [1, 'rgba(255,255,255,0)'],
    ],
    32,
  );
}

/** Снегопад: один THREE.Points на SNOW.count частиц, падение с лёгким ветром и зацикливанием. */
export function createSnow(): Snow {
  const { width, depth, height, size, opacity, color } = SNOW;
  // Объём снега зависит от пресета качества (init.md §13): на мобильных — меньше частиц.
  const count = Math.max(120, Math.round(QUALITY_PRESET.snowCount));

  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    positions[i3] = (Math.random() - 0.5) * width;
    positions[i3 + 1] = Math.random() * height;
    positions[i3 + 2] = (Math.random() - 0.5) * depth;
    speeds[i] = 1.1 + Math.random() * 1.7;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3);
  geometry.setAttribute('position', positionAttribute);

  const texture = createSnowflakeTexture();
  const material = new THREE.PointsMaterial({
    map: texture,
    color,
    size,
    opacity,
    transparent: true,
    depthWrite: false,
    sizeAttenuation: true,
    alphaTest: 0.01,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'snow';
  points.frustumCulled = false;

  const halfWidth = width / 2;
  const halfDepth = depth / 2;

  /** intensity > 1 — усиленный снегопад (метель фонового события и финала). */
  function update(dt: number, elapsed: number, intensity = 1): void {
    const wind = 1 + (intensity - 1) * 0.6;
    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const phase = phases[i] ?? 0;
      let x = (positions[i3] ?? 0) + (Math.sin(elapsed * 0.7 + phase) * 0.35 + 0.25) * dt * wind;
      let y = (positions[i3 + 1] ?? 0) - (speeds[i] ?? 1.5) * dt * intensity;
      let z = (positions[i3 + 2] ?? 0) + Math.cos(elapsed * 0.5 + phase) * 0.2 * dt * wind;

      if (y < 0) y += height;
      if (x > halfWidth) x -= width;
      else if (x < -halfWidth) x += width;
      if (z > halfDepth) z -= depth;
      else if (z < -halfDepth) z += depth;

      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
    }
    positionAttribute.needsUpdate = true;
  }

  function dispose(): void {
    points.removeFromParent();
    geometry.dispose();
    material.dispose();
    texture.dispose();
  }

  function setCount(next: number): void {
    geometry.setDrawRange(0, Math.min(count, Math.max(0, Math.round(next))));
  }

  return { points, update, setCount, dispose };
}

/** Тёмный размытый «блоб» под персонажем — мягкая тень без shadow map (init.md §3). */
export function createBlobShadow(radius = 1.4, opacity = 0.42): BlobShadow {
  const texture = makeRadialTexture(
    [
      [0, `rgba(5,10,24,${opacity})`],
      [0.55, `rgba(5,10,24,${opacity * 0.55})`],
      [1, 'rgba(5,10,24,0)'],
    ],
    64,
  );
  const geometry = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;

  return {
    mesh,
    dispose(): void {
      mesh.removeFromParent();
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

export interface BlobShadowBatch {
  readonly mesh: THREE.InstancedMesh;
  /** Ставит тень номер index на снег в точку (x, y, z) с масштабом scale. */
  set(index: number, x: number, y: number, z: number, scale?: number): void;
  /** Прячет тень (нулевой масштаб). */
  hide(index: number): void;
  dispose(): void;
}

export interface VoxelParticleOptions {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx?: number;
  readonly vy?: number;
  readonly vz?: number;
  /** Стартовый размер кубика в мир. единицах. */
  readonly size: number;
  /** Вытянутость по вертикали (мишура — длинные полоски); по умолчанию 1. */
  readonly sizeY?: number;
  readonly color: number;
  readonly life: number;
  /** Ускорение свободного падения (мир. ед./с²); 0 — невесомость (дым). */
  readonly gravity?: number;
  /** Торможение среды (доля скорости в секунду). */
  readonly drag?: number;
  /** Доля сохранения скорости при ударе о снег; 0 — без отскока. */
  readonly bounce?: number;
  /** Конечный масштаб относительно стартового (дым растёт). */
  readonly grow?: number;
  /** Скорость кувыркания (рад/с). */
  readonly spin?: number;
  /** Доля жизни, за которую частица плавно тает в конце (по умолчанию 0.25). */
  readonly fade?: number;
  /** Высота «пола» для отскока (по умолчанию 0.05). */
  readonly ground?: number;
}

export interface VoxelParticlePool {
  readonly mesh: THREE.InstancedMesh;
  /** Занять свободный слот; false — пул переполнен. */
  spawn(options: VoxelParticleOptions): boolean;
  update(dt: number): void;
  clear(): void;
  dispose(): void;
}

// Общая геометрия кубика для всех пулов частиц (не освобождается per-pool).
const PARTICLE_BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * Пул воксельных частиц одним InstancedMesh (1 draw call): искры, дым, запчасти.
 * Цвет задаётся на частицу (instanceColor), форма — кубик в духе диорамы.
 */
export function createVoxelParticlePool(
  capacityRaw: number,
  material: THREE.Material,
  name = 'voxel-particles',
): VoxelParticlePool {
  // Ёмкость пула масштабируется пресетом качества: на мобильных частиц меньше (init.md §13).
  const capacity = Math.max(12, Math.round(capacityRaw * QUALITY_PRESET.particleScale));
  const mesh = new THREE.InstancedMesh(PARTICLE_BOX, material, capacity);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = capacity;

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const color = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < capacity; i += 1) {
    mesh.setMatrixAt(i, zero);
    mesh.setColorAt(i, white); // буфер instanceColor создаётся сразу, до первого рендера
  }

  interface Slot {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    size: number;
    sizeY: number;
    age: number;
    life: number;
    gravity: number;
    drag: number;
    bounce: number;
    grow: number;
    rx: number;
    ry: number;
    rz: number;
    spinX: number;
    spinY: number;
    spinZ: number;
    fade: number;
    ground: number;
  }

  const fresh = (): Slot => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0.1,
    sizeY: 1,
    age: 0,
    life: 1,
    gravity: 0,
    drag: 0,
    bounce: 0,
    grow: 1,
    rx: 0,
    ry: 0,
    rz: 0,
    spinX: 0,
    spinY: 0,
    spinZ: 0,
    fade: 0.25,
    ground: 0.05,
  });
  const slots: Slot[] = Array.from({ length: capacity }, fresh);
  let cursor = 0;
  let wasActive = false;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  let anyActive = false;

  function spawn(options: VoxelParticleOptions): boolean {
    let index = -1;
    for (let step = 0; step < capacity; step += 1) {
      const candidate = (cursor + step) % capacity;
      if (!slots[candidate]?.active) {
        index = candidate;
        cursor = (candidate + 1) % capacity;
        break;
      }
    }
    if (index < 0) return false;
    const slot = slots[index];
    if (!slot) return false;
    slot.active = true;
    slot.x = options.x;
    slot.y = options.y;
    slot.z = options.z;
    slot.vx = options.vx ?? 0;
    slot.vy = options.vy ?? 0;
    slot.vz = options.vz ?? 0;
    slot.size = options.size;
    slot.sizeY = options.sizeY ?? 1;
    slot.age = 0;
    slot.life = options.life;
    slot.gravity = options.gravity ?? 0;
    slot.drag = options.drag ?? 0;
    slot.bounce = options.bounce ?? 0;
    slot.grow = options.grow ?? 1;
    const spin = options.spin ?? 0;
    slot.rx = Math.random() * Math.PI * 2;
    slot.ry = Math.random() * Math.PI * 2;
    slot.rz = Math.random() * Math.PI * 2;
    slot.spinX = (Math.random() * 2 - 1) * spin;
    slot.spinY = (Math.random() * 2 - 1) * spin;
    slot.spinZ = (Math.random() * 2 - 1) * spin;
    slot.fade = options.fade ?? 0.25;
    slot.ground = options.ground ?? 0.05;
    color.setHex(options.color);
    mesh.setColorAt(index, color);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    anyActive = true;
    return true;
  }

  function update(dt: number): void {
    if (!(dt > 0)) return;
    anyActive = false;
    for (let i = 0; i < capacity; i += 1) {
      const slot = slots[i];
      if (!slot || !slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.active = false;
        mesh.setMatrixAt(i, zero);
        continue;
      }
      if (slot.gravity !== 0) slot.vy -= slot.gravity * dt;
      if (slot.drag > 0) {
        const damp = Math.max(0, 1 - slot.drag * dt);
        slot.vx *= damp;
        slot.vy *= damp;
        slot.vz *= damp;
      }
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      if (slot.bounce > 0) {
        const floor = slot.ground + slot.size * 0.4;
        if (slot.y < floor && slot.vy < 0) {
          slot.y = floor;
          slot.vy = -slot.vy * slot.bounce;
          slot.vx *= 0.72;
          slot.vz *= 0.72;
          if (slot.vy < 0.35) slot.vy = 0;
        }
      }
      slot.rx += slot.spinX * dt;
      slot.ry += slot.spinY * dt;
      slot.rz += slot.spinZ * dt;

      const t = slot.age / slot.life;
      const remain = slot.life - slot.age;
      const fadeFactor = slot.fade > 0 ? Math.min(1, remain / (slot.life * slot.fade)) : 1;
      const size = slot.size * (1 + (slot.grow - 1) * t) * fadeFactor;
      if (size <= 0.001) {
        mesh.setMatrixAt(i, zero);
        continue;
      }
      position.set(slot.x, slot.y, slot.z);
      euler.set(slot.rx, slot.ry, slot.rz);
      quaternion.setFromEuler(euler);
      scale.set(size, size * slot.sizeY, size);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
      anyActive = true;
    }
    if (anyActive || wasActive) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    wasActive = anyActive;
  }

  return {
    mesh,
    spawn,
    update,
    clear(): void {
      for (let i = 0; i < capacity; i += 1) {
        const slot = slots[i];
        if (slot) slot.active = false;
        mesh.setMatrixAt(i, zero);
      }
      mesh.instanceMatrix.needsUpdate = true;
      anyActive = false;
      wasActive = false;
    },
    dispose(): void {
      mesh.removeFromParent();
      mesh.dispose();
      material.dispose();
    },
  };
}

/** Пачка blob-теней одним InstancedMesh: все 16 персонажей — один draw call. */
export function createBlobShadowBatch(count: number, radius = 1.45, opacity = 0.42): BlobShadowBatch {
  const texture = makeRadialTexture(
    [
      [0, `rgba(5,10,24,${opacity})`],
      [0.55, `rgba(5,10,24,${opacity * 0.55})`],
      [1, 'rgba(5,10,24,0)'],
    ],
    64,
  );
  const geometry = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = 'blob-shadows';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scaleVector = new THREE.Vector3();
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

  const write = (index: number, x: number, y: number, z: number, scale: number): void => {
    position.set(x, y, z);
    scaleVector.set(scale, scale, scale);
    matrix.compose(position, quaternion, scaleVector);
    mesh.setMatrixAt(index, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  };

  for (let i = 0; i < count; i += 1) write(i, 0, 0, 0, 0);

  return {
    mesh,
    set(index, x, y, z, scale = 1): void {
      write(index, x, y, z, scale);
    },
    hide(index): void {
      write(index, 0, 0, 0, 0);
    },
    dispose(): void {
      mesh.removeFromParent();
      mesh.dispose();
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

export interface SpeechBubble {
  readonly sprite: THREE.Sprite;
  /** Показать облачко с текстом (CanvasTexture перерисовывается только при смене текста). */
  show(text: string): void;
  hide(): void;
  setPosition(x: number, y: number, z: number): void;
  update(dt: number): void;
  dispose(): void;
}

const BUBBLE_CANVAS_W = 512;
const BUBBLE_CANVAS_H = 224;
const BUBBLE_FONT = 'system-ui, "Segoe UI", Arial, sans-serif';

function wrapBubbleLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Рисует облачко-спичбабл с хвостиком и переносом текста (init.md §9.4–9.5). */
function drawSpeechBubble(ctx: CanvasRenderingContext2D, text: string): void {
  const w = BUBBLE_CANVAS_W;
  const h = BUBBLE_CANVAS_H;
  ctx.clearRect(0, 0, w, h);

  // Хвостик снизу по центру (сначала, затем облачко перекроет его верх).
  ctx.beginPath();
  ctx.moveTo(226, 162);
  ctx.lineTo(256, 212);
  ctx.lineTo(286, 162);
  ctx.closePath();
  ctx.fillStyle = '#fff7e6';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2c3448';
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(12, 8, w - 24, 162, 28);
  ctx.fillStyle = '#fff7e6';
  ctx.fill();
  ctx.stroke();
  // Стык хвостика с облачком прячем.
  ctx.fillStyle = '#fff7e6';
  ctx.fillRect(232, 156, 48, 16);

  if (!text) return;

  let fontSize = 38;
  let lines: string[] = [];
  for (const candidate of [38, 34, 30, 27]) {
    fontSize = candidate;
    ctx.font = `800 ${fontSize}px ${BUBBLE_FONT}`;
    lines = wrapBubbleLines(ctx, text, w - 88);
    if (lines.length <= 3) break;
  }
  ctx.fillStyle = '#1c2233';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineHeight = fontSize * 1.18;
  const totalHeight = lineHeight * lines.length;
  const startY = 8 + 81 - totalHeight / 2 + lineHeight / 2;
  lines.forEach((line, index) => {
    ctx.fillText(line, w / 2, startY + index * lineHeight);
  });
}

/** Спичбабл-спрайт над персонажем: появляется с лёгким «пружинным» масштабом. */
export function createSpeechBubble(): SpeechBubble {
  const canvas = document.createElement('canvas');
  canvas.width = BUBBLE_CANVAS_W;
  canvas.height = BUBBLE_CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context недоступен для спичбабла');
  drawSpeechBubble(ctx, '');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.name = 'speech-bubble';
  sprite.renderOrder = 30;
  sprite.center.set(0.5, 0.02);
  sprite.scale.set(SCENES.bubble.width, SCENES.bubble.height, 1);
  sprite.visible = false;

  let currentText = '';
  let pop = 1;

  const show = (text: string): void => {
    if (text !== currentText) {
      currentText = text;
      drawSpeechBubble(ctx, text);
      texture.needsUpdate = true;
    }
    if (!sprite.visible) {
      pop = 0;
      sprite.visible = true;
    }
  };

  const update = (dt: number): void => {
    if (!sprite.visible || pop >= 1) return;
    pop = Math.min(1, pop + dt / SCENES.bubble.popSeconds);
    const c = pop;
    const ease = 1 - (1 - c) ** 3;
    const scale = 0.62 + 0.38 * ease + 0.07 * Math.sin(c * Math.PI);
    sprite.scale.set(SCENES.bubble.width * scale, SCENES.bubble.height * scale, 1);
  };

  return {
    sprite,
    show,
    hide(): void {
      sprite.visible = false;
    },
    setPosition(x: number, y: number, z: number): void {
      sprite.position.set(x, y, z);
    },
    update,
    dispose(): void {
      sprite.removeFromParent();
      texture.dispose();
      material.dispose();
    },
  };
}
