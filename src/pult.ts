/**
 * Пульт на переднем бортике диорамы (этап 5, init.md §8.1): три физические кнопки —
 * синяя «СБРОС», жёлтая «УСКОРИТЬСЯ» с лампочками ×1·×2·×4 и красная «УЛУЧШИТЬ»
 * (в шутку подписана «УЛУЧШИТЬ», но по-прежнему ломает ракету).
 * Raycast на pointerup (порог клика 5 px / 300 мс), hover с подсказкой, анимация
 * нажатия с пружинкой, горячие клавиши 1/2/3/0, двойной клик по пустому месту — «домой».
 * В СБРОСЕ все три кнопки неактивны.
 */
import * as THREE from 'three';
import { PULT, TIMINGS } from './data';
import { LAYOUT } from './diorama/layout';
import { createCanvasTexture, drawLabel, type LabelStyle } from './labels';
import type { GameState } from './state';

export type PultButton = 'reset' | 'speed' | 'break';

export interface PultCallbacks {
  /** СБРОС: всё на стартовые условия. */
  readonly reset: () => void;
  /** УСКОРИТЬ: множитель ×1 → ×2 → ×4. */
  readonly speed: () => void;
  /** УЛУЧШИТЬ (бывшая СЛОМАТЬ): поломка ракеты. */
  readonly break: () => void;
  /** Вернуть камеру «домой» (клавиша 0 или двойной клик по пустому месту). */
  readonly home: () => void;
}

export interface PultTarget {
  readonly camera: THREE.PerspectiveCamera;
  readonly domElement: HTMLElement;
}

export interface PultView {
  readonly group: THREE.Group;
  /** Анимация кнопок, лампочки ×1·×2·×4, подсветка и блокировка в СБРОСЕ. */
  update(dt: number, state: Readonly<GameState>): void;
  dispose(): void;
}

interface ButtonRuntime {
  readonly id: PultButton;
  readonly cap: THREE.Group;
  readonly capMat: THREE.MeshStandardMaterial;
  readonly baseColor: THREE.Color;
  readonly glowMat: THREE.MeshBasicMaterial;
  readonly glowColor: THREE.Color;
  pressTime: number;
  animating: boolean;
}

interface PointerDown {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly time: number;
  button: PultButton | null;
}

function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

/** Создаёт пульт: воксельная наклонная панель с кнопками и HTML-подсказкой при наведении. */
export function createPult(target: PultTarget, callbacks: PultCallbacks): PultView {
  const place = LAYOUT.pult;
  const { camera, domElement } = target;

  const group = new THREE.Group();
  group.name = 'pult';
  group.position.set(place.x, 0, place.z);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const tmpColor = new THREE.Color();

  // -------------------------------------------------------------------------
  // Корпус: постамент на переднем бортике и наклонная панель
  // -------------------------------------------------------------------------
  const stdMat = (color: number, roughness: number, metalness: number): THREE.MeshStandardMaterial =>
    track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));

  const pedestalMat = stdMat(PULT.colors.pedestal, 0.86, 0.25);
  const trimMat = stdMat(PULT.colors.trim, 0.6, 0.4);
  const plateMat = stdMat(PULT.colors.plate, 0.74, 0.28);
  const glowCyanMat = track(new THREE.MeshBasicMaterial({ color: PULT.colors.glowCyan, toneMapped: false }));
  const glowGoldMat = track(new THREE.MeshBasicMaterial({ color: PULT.colors.glowGold, toneMapped: false }));

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const geometry = track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // Постамент (в мировых осях группы, без наклона): три ступени-вокселя под наклонной панелью.
  // Верх ступеней подобран так, чтобы панель полностью лежала на них и не прятала
  // подписи под кнопками (раньше высокая коробка перекрывала нижнюю часть панели).
  const W = place.width;
  const steps: readonly (readonly [number, number, number, number, number])[] = [
    // [ширина, высота, глубина, центр Y, центр Z]
    [W + 0.5, 0.46, 0.62, 0.075, 0.32],
    [W + 0.34, 0.855, 0.62, 0.2725, -0.25],
    [W + 0.5, 1.27, 0.72, 0.48, -0.9],
  ];
  for (const [w, h, d, y, z] of steps) {
    addBox(group, w, h, d, 0, y, z, pedestalMat);
    // Боковые рёбра-накладки, чтобы ступени читались как воксельный постамент.
    addBox(group, 0.26, h, d + 0.04, -(w / 2 + 0.12), y, z, trimMat);
    addBox(group, 0.26, h, d + 0.04, w / 2 + 0.12, y, z, trimMat);
  }

  // Наклонная панель: локальные X — вправо, Y — вверх по склону, Z — наружу (к зрителю).
  const panel = new THREE.Group();
  panel.position.set(0, place.y, 0);
  panel.rotation.x = place.tilt;
  group.add(panel);

  const halfW = place.width / 2;
  const halfH = place.height / 2;
  addBox(panel, place.width, place.height, 0.3, 0, 0, -0.16, plateMat);
  addBox(panel, place.width + 0.16, 0.16, 0.38, 0, halfH, -0.14, trimMat);
  addBox(panel, place.width + 0.16, 0.16, 0.38, 0, -halfH, -0.14, trimMat);
  addBox(panel, 0.16, place.height + 0.16, 0.38, -halfW, 0, -0.14, trimMat);
  addBox(panel, 0.16, place.height + 0.16, 0.38, halfW, 0, -0.14, trimMat);
  // Светящаяся полоска и уголки-индикаторы у самого верха панели — выше подписей лампочек.
  addBox(panel, place.width - 0.9, 0.07, 0.08, 0, halfH - 0.09, 0.02, glowCyanMat);
  addBox(panel, 0.17, 0.17, 0.12, -(halfW - 0.42), halfH - 0.09, 0.04, glowGoldMat);
  addBox(panel, 0.17, 0.17, 0.12, halfW - 0.42, halfH - 0.09, 0.04, glowGoldMat);

  // -------------------------------------------------------------------------
  // Кнопки, подписи и лампочки
  // -------------------------------------------------------------------------
  const buttonX: Record<PultButton, number> = { reset: -2.65, speed: 0, break: 2.65 };
  const buttonY: Record<PultButton, number> = { reset: 0.18, speed: 0.06, break: 0.2 };
  const labelY: Record<PultButton, number> = { reset: -0.88, speed: -0.88, break: -0.88 };

  const hitMeshes: THREE.Mesh[] = [];
  const hitMat = track(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
  );
  const runtimes: Partial<Record<PultButton, ButtonRuntime>> = {};
  const labelMats: THREE.MeshBasicMaterial[] = [];

  const addCylinder = (
    parent: THREE.Object3D,
    radiusTop: number,
    radiusBottom: number,
    height: number,
    z: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const geometry = track(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 24));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.z = z;
    parent.add(mesh);
    return mesh;
  };

  const addHitDisk = (id: PultButton, radius: number, z: number): void => {
    const geometry = track(new THREE.CylinderGeometry(radius, radius, 0.08, 16));
    const mesh = new THREE.Mesh(geometry, hitMat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(buttonX[id], buttonY[id], z);
    mesh.userData.pultButton = id;
    panel.add(mesh);
    hitMeshes.push(mesh);
  };

  const addLabel = (id: PultButton, text: string): void => {
    const style = PULT.labelStyles[id];
    const width = 320;
    const height = 84;
    const texture = track(
      createCanvasTexture(width, height, (ctx, w, h) => {
        const labelStyle: LabelStyle = {
          width: w,
          height: h,
          background: style.background,
          color: style.color,
          border: style.border,
          fontSize: 58,
        };
        drawLabel(ctx, w, h, text, labelStyle);
      }),
    );
    const geometry = track(new THREE.PlaneGeometry(2.6, 0.68));
    const material = track(
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }),
    );
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(buttonX[id], labelY[id], 0.06);
    panel.add(mesh);
    labelMats.push(material);
  };

  const makeButton = (
    id: PultButton,
    capColor: number,
    rimColor: number,
    glowColor: number,
    dims: { rimTop: number; rimBottom: number; rimH: number; capTop: number; capBottom: number; capH: number; glowR: number },
  ): void => {
    const x = buttonX[id];
    const y = buttonY[id];
    const rimMat = stdMat(rimColor, 0.62, 0.35);
    const capMat = track(
      new THREE.MeshStandardMaterial({
        color: capColor,
        roughness: 0.36,
        metalness: 0.35,
        emissive: capColor,
        emissiveIntensity: 0,
      }),
    );
    const glowMat = track(new THREE.MeshBasicMaterial({ color: glowColor, toneMapped: false }));

    // Неподвижное основание-обод.
    const rim = new THREE.Group();
    rim.position.set(x, y, 0);
    panel.add(rim);
    addCylinder(rim, dims.rimTop, dims.rimBottom, dims.rimH, dims.rimH / 2, rimMat);

    // Подвижная шляпка кнопки.
    const cap = new THREE.Group();
    cap.position.set(x, y, 0);
    panel.add(cap);
    addCylinder(cap, dims.capTop, dims.capBottom, dims.capH, dims.rimH + dims.capH / 2 - 0.03, capMat);
    addCylinder(cap, dims.glowR, dims.glowR, 0.05, dims.rimH + dims.capH + 0.015, glowMat);

    runtimes[id] = {
      id,
      cap,
      capMat,
      baseColor: new THREE.Color(capColor),
      glowMat,
      glowColor: new THREE.Color(glowColor),
      pressTime: 0,
      animating: false,
    };
  };

  makeButton('reset', PULT.colors.reset, PULT.colors.resetRim, PULT.colors.glowCyan, {
    rimTop: 0.61,
    rimBottom: 0.66,
    rimH: 0.16,
    capTop: 0.5,
    capBottom: 0.55,
    capH: 0.24,
    glowR: 0.34,
  });
  addHitDisk('reset', 0.78, 0.45);
  addLabel('reset', PULT.labels.reset);

  makeButton('speed', PULT.colors.speed, PULT.colors.speedRim, PULT.colors.glowGold, {
    rimTop: 0.53,
    rimBottom: 0.58,
    rimH: 0.14,
    capTop: 0.42,
    capBottom: 0.47,
    capH: 0.22,
    glowR: 0.16,
  });
  addHitDisk('speed', 0.68, 0.42);
  addLabel('speed', PULT.labels.speed);

  makeButton('break', PULT.colors.break, PULT.colors.breakBase, 0xff9a8c, {
    rimTop: 0.72,
    rimBottom: 0.78,
    rimH: 0.16,
    capTop: 0.62,
    capBottom: 0.66,
    capH: 0.26,
    glowR: 0.42,
  });
  addHitDisk('break', 0.88, 0.48);
  addLabel('break', PULT.labels.break);

  // Лампочки ×1 · ×2 · ×4 над жёлтой кнопкой.
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const lampXs = [-0.46, 0, 0.46];
  lampXs.forEach((lx) => {
    const material = track(new THREE.MeshBasicMaterial({ color: PULT.colors.lampOff, toneMapped: false }));
    lampMats.push(material);
    addBox(panel, 0.24, 0.24, 0.14, lx, 0.74, 0.08, material);
  });
  const lampStripTexture = track(
    createCanvasTexture(352, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.font = '800 46px system-ui, "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe9a8';
      // Подписи выровнены по центрам лампочек (мир. x −0.46 / 0 / +0.46 при ширине полосы 2.2).
      const centers = [102, 176, 250];
      PULT.lampLabels.forEach((text, index) => {
        ctx.fillText(text, centers[index] ?? 0, h / 2 + 2);
      });
    }),
  );
  const lampStripGeo = track(new THREE.PlaneGeometry(2.2, 0.36));
  const lampStripMat = track(
    new THREE.MeshBasicMaterial({ map: lampStripTexture, transparent: true, toneMapped: false }),
  );
  const lampStrip = new THREE.Mesh(lampStripGeo, lampStripMat);
  lampStrip.position.set(0, 1.04, 0.06);
  panel.add(lampStrip);

  // -------------------------------------------------------------------------
  // Взаимодействие: raycast, подсказка, клавиатура
  // -------------------------------------------------------------------------
  const tip = document.createElement('div');
  tip.className = 'pult-tip';
  tip.hidden = true;
  document.body.appendChild(tip);

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerX = 0;
  let pointerY = 0;
  let hovered: PultButton | null = null;
  let down: PointerDown | null = null;
  let lastState: Readonly<GameState> | null = null;
  let prevMode: string | null = null;
  let prevSpeed = -1;

  const isDisabled = (): boolean => lastState?.mode === 'RESET';

  const pickButton = (event: PointerEvent): PultButton | null => {
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -(((event.clientY - rect.top) / rect.height) * 2 - 1),
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    const first = hits[0]?.object.userData.pultButton;
    return first === 'reset' || first === 'speed' || first === 'break' ? first : null;
  };

  const hintFor = (id: PultButton): string => {
    if (id === 'reset') return PULT.hints.reset;
    if (id === 'break') return PULT.hints.break;
    const list: readonly number[] = TIMINGS.speedMultipliers;
    const index = list.indexOf(lastState?.speedMultiplier ?? 1);
    const next = list[(index + 1) % list.length] ?? 2;
    return `${PULT.hints.speedPrefix}${next}`;
  };

  const refreshTip = (): void => {
    const show = hovered !== null && !isDisabled();
    if (!show || hovered === null) {
      if (!tip.hidden) tip.hidden = true;
      if (domElement.style.cursor !== '') domElement.style.cursor = '';
      return;
    }
    const text = hintFor(hovered);
    if (tip.textContent !== text) tip.textContent = text;
    tip.hidden = false;
    const margin = 8;
    const offset = 16;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const left = Math.min(pointerX + offset, window.innerWidth - width - margin);
    const top = Math.min(pointerY + offset + 4, window.innerHeight - height - margin);
    tip.style.left = `${Math.max(margin, left)}px`;
    tip.style.top = `${Math.max(margin, top)}px`;
    if (domElement.style.cursor !== 'pointer') domElement.style.cursor = 'pointer';
  };

  const trigger = (id: PultButton): void => {
    if (isDisabled()) return;
    const runtime = runtimes[id];
    if (runtime) {
      runtime.pressTime = 0;
      runtime.animating = true;
    }
    if (id === 'reset') callbacks.reset();
    else if (id === 'speed') callbacks.speed();
    else callbacks.break();
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    down = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      button: pickButton(event),
    };
  };

  const onPointerMove = (event: PointerEvent): void => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (down && event.pointerId === down.pointerId) {
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      if (moved > PULT.clickMaxMovePx) {
        // Камера поехала — это drag, а не клик по кнопке.
        down.button = null;
        hovered = null;
        refreshTip();
      }
      return;
    }
    hovered = event.pointerType === 'touch' ? null : pickButton(event);
    refreshTip();
  };

  const onPointerUp = (event: PointerEvent): void => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (down && event.pointerId === down.pointerId) {
      const elapsed = performance.now() - down.time;
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      const button = down.button;
      down = null;
      if (button && moved <= PULT.clickMaxMovePx && elapsed <= PULT.clickMaxMs) {
        trigger(button);
      }
    }
    hovered = event.pointerType === 'touch' ? null : pickButton(event);
    refreshTip();
  };

  const onPointerCancel = (): void => {
    down = null;
    hovered = null;
    refreshTip();
  };

  const onPointerLeave = (): void => {
    if (!down) {
      hovered = null;
      refreshTip();
    }
  };

  const onDoubleClick = (event: MouseEvent): void => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    const rect = domElement.getBoundingClientRect();
    pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -(((event.clientY - rect.top) / rect.height) * 2 - 1),
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length === 0) callbacks.home();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const origin = event.target;
    if (
      origin instanceof HTMLElement &&
      (origin.isContentEditable || origin.tagName === 'INPUT' || origin.tagName === 'TEXTAREA' || origin.tagName === 'SELECT')
    ) {
      return;
    }
    if (event.key === '1') {
      trigger('reset');
      event.preventDefault();
    } else if (event.key === '2') {
      trigger('speed');
      event.preventDefault();
    } else if (event.key === '3') {
      trigger('break');
      event.preventDefault();
    } else if (event.key === '0') {
      callbacks.home();
      event.preventDefault();
    }
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerCancel);
  domElement.addEventListener('pointerleave', onPointerLeave);
  domElement.addEventListener('dblclick', onDoubleClick);
  // true — наш обработчик раньше OrbitControls: keyboard-based preventDefault не мешает камере.
  window.addEventListener('keydown', onKeyDown);

  const update = (dt: number, state: Readonly<GameState>): void => {
    lastState = state;
    const disabled = state.mode === 'RESET';
    if (hovered !== null && disabled) hovered = null;
    if (state.mode !== prevMode || state.speedMultiplier !== prevSpeed) {
      prevMode = state.mode;
      prevSpeed = state.speedMultiplier;
      refreshTip();
    }

    // Лампочки ×1 · ×2 · ×4: горят по числу ступеней скорости; в СБРОСЕ гаснут.
    const list: readonly number[] = TIMINGS.speedMultipliers;
    const speedIndex = list.indexOf(state.speedMultiplier);
    const lit = disabled ? 0 : Math.max(0, speedIndex + 1);
    lampMats.forEach((material, index) => {
      material.color.setHex(index < lit ? PULT.colors.lampOn : PULT.colors.lampOff);
    });

    // Кнопки: анимация нажатия с пружинкой, подсветка при наведении, затемнение в СБРОСЕ.
    for (const id of ['reset', 'speed', 'break'] as const) {
      const runtime = runtimes[id];
      if (!runtime) continue;
      let depth = 0;
      let flash = 0;
      if (runtime.animating) {
        runtime.pressTime += dt;
        const k = runtime.pressTime / PULT.pressSeconds;
        if (k >= 1) {
          runtime.animating = false;
          runtime.pressTime = 0;
        } else if (k < 0.16) {
          depth = easeOutCubic(k / 0.16);
        } else {
          const u = (k - 0.16) / 0.84;
          depth = (1 - u) * (1 - u);
        }
        flash = k < 0.3 ? 1 : Math.max(0, 1 - (k - 0.3) / 0.45);
      }
      runtime.cap.position.z = -depth * PULT.pressDepth;
      const hoveredNow = hovered === id && !disabled;
      runtime.capMat.color.copy(runtime.baseColor).multiplyScalar(disabled ? 0.45 : 1);
      runtime.capMat.emissiveIntensity = Math.max(hoveredNow ? 0.35 : 0, flash * 0.9);
      const glowFactor = disabled ? 0.25 : hoveredNow ? 1.25 : 1;
      runtime.glowMat.color.copy(runtime.glowColor).multiplyScalar(glowFactor);
    }

    for (const material of labelMats) {
      tmpColor.setRGB(1, 1, 1).multiplyScalar(disabled ? 0.5 : 1);
      material.color.copy(tmpColor);
    }
  };

  return {
    group,
    update,
    dispose(): void {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
      domElement.removeEventListener('pointerleave', onPointerLeave);
      domElement.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('keydown', onKeyDown);
      domElement.style.cursor = '';
      tip.remove();
      for (const item of disposables) item.dispose();
      disposables.length = 0;
      group.removeFromParent();
    },
  };
}
