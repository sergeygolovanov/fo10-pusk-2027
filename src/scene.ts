/**
 * Рендерер, камера, свет и постобработка (init.md §3, §8.5, §12).
 * Свет: тёплое «зимнее солнце» + холодный заполняющий + небо/земля.
 * Камера: OrbitControls с демпфированием, плавный возврат «домой» и лёгкое
 * покачивание после 15 секунд простоя (если не включён prefers-reduced-motion).
 * Bloom: EffectComposer → RenderPass → UnrealBloomPass → OutputPass.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BLOOM, CAMERA, PALETTE } from './data';
import { presetFor, QUALITY_PRESET, type QualityLevel } from './quality';

export interface SceneView {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  /** Плавно вернуть камеру на домашнюю позицию (клавиша 0 / двойной клик по пустому месту). */
  resetHome(): void;
  /** render с опциональной тряской камеры (0..1) и отъездом камеры в финале (0..1). */
  render(dt: number, shake?: number, pullBack?: number): void;
  /** Сменить пресет качества на ходу (автопонижение на слабом устройстве). */
  setQuality(level: QualityLevel): void;
  /** Синхронно отрисовать кадр и вернуть canvas для скриншота (открытка). */
  capture(): HTMLCanvasElement;
  dispose(): void;
}

// Домашняя камера: кадрирует всю диораму 38×38 (вид «кукольный домик» с фронта-справа).
const HOME_POSITION = new THREE.Vector3(32, 25, 44);
const HOME_TARGET = new THREE.Vector3(0, 2.8, 0);

/** Плавный старт-финиш для возврата камеры. */
function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export function createScene(canvas: HTMLCanvasElement): SceneView {
  const width = window.innerWidth;
  const height = window.innerHeight;
  // Пресет качества (src/quality.ts): на мобильных — без bloom, меньший DPR и без AA.
  let preset = QUALITY_PRESET;
  const pixelRatioFor = (levelPreset: { pixelRatioCap: number }): number =>
    Math.min(window.devicePixelRatio, levelPreset.pixelRatioCap);
  let pixelRatio = pixelRatioFor(preset);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: preset.antialias,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.Fog(PALETTE.night, 56, 140);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 260);
  camera.position.copy(HOME_POSITION);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 8;
  controls.maxDistance = 105;
  controls.maxPolarAngle = Math.PI * 0.47; // нельзя уйти под пол
  controls.update();

  // Свет: холодное небо + тёплое солнце + холодный заполняющий с противоположной стороны.
  const hemi = new THREE.HemisphereLight(0xa9c4ff, 0x1a2035, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(PALETTE.warm, 2.4);
  sun.position.set(18, 30, 22);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x7fa8ff, 0.75);
  fill.position.set(-18, 12, -14);
  scene.add(fill);

  // Постобработка: лёгкий bloom на светящихся вокселях (гирлянда, искры, салют).
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  bloomPass.enabled = preset.bloom;

  const onResize = (): void => {
    const nextWidth = window.innerWidth;
    const nextHeight = window.innerHeight;
    renderer.setSize(nextWidth, nextHeight);
    composer.setSize(nextWidth, nextHeight);
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);

  /** Сменить пресет на ходу: bloom, размер точки рендера (снег и частицы задаёт main.ts). */
  const setQuality = (level: QualityLevel): void => {
    preset = presetFor(level);
    bloomPass.enabled = preset.bloom;
    pixelRatio = pixelRatioFor(preset);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(window.innerWidth, window.innerHeight);
  };

  /** Скриншот для открытки: кадр рисуется синхронно, чтобы буфер ещё был жив. */
  const capture = (): HTMLCanvasElement => {
    if (bloomPass.enabled) composer.render();
    else renderer.render(scene, camera);
    return renderer.domElement;
  };

  // --- Камера: возврат «домой» и покачивание после простоя ---
  let lastActive = performance.now();
  const markActive = (): void => {
    lastActive = performance.now();
  };
  const onControlStart = (): void => {
    markActive();
    homeTween = null;
  };
  const onControlEnd = markActive;
  controls.addEventListener('start', onControlStart);
  controls.addEventListener('end', onControlEnd);
  window.addEventListener('pointerdown', markActive, true);
  window.addEventListener('wheel', markActive, { capture: true, passive: true });
  window.addEventListener('keydown', markActive, true);

  interface HomeTween {
    time: number;
    readonly fromPosition: THREE.Vector3;
    readonly fromTarget: THREE.Vector3;
  }
  let homeTween: HomeTween | null = null;
  /** Текущий и применённый угол покачивания (рад вокруг оси Y через цель камеры). */
  let swayCurrent = 0;
  let swayApplied = 0;
  const swayAxis = new THREE.Vector3(0, 1, 0);
  /** Суммарный сдвиг камеры (отъезд + тряска) в прошлом кадре — снимаем в начале следующего. */
  const appliedDelta = new THREE.Vector3();
  /** Текущий отъезд камеры в финале (0 — дома, 1 — отъехали). */
  let pullCurrent = 0;

  const resetHome = (): void => {
    markActive();
    if (reducedMotion) {
      camera.position.copy(HOME_POSITION);
      appliedDelta.set(0, 0, 0);
      controls.target.copy(HOME_TARGET);
      camera.lookAt(HOME_TARGET);
      swayCurrent = 0;
      swayApplied = 0;
      homeTween = null;
      controls.update();
      return;
    }
    homeTween = {
      time: 0,
      fromPosition: camera.position.clone(),
      fromTarget: controls.target.clone(),
    };
  };

  const render = (dt: number, shake = 0, pullBack = 0): void => {
    // Снимаем прошлый сдвиг тряски/отъезда, чтобы он не накапливался в позиции камеры.
    if (appliedDelta.lengthSq() > 0) {
      camera.position.sub(appliedDelta);
      appliedDelta.set(0, 0, 0);
    }
    const now = performance.now();
    let swayDesired = 0;
    if (!reducedMotion && !homeTween) {
      const idleSeconds = (now - lastActive) / 1000 - CAMERA.idleDelaySeconds;
      if (idleSeconds > 0) {
        swayDesired = Math.sin(idleSeconds * CAMERA.swaySpeed) * CAMERA.swayAngle;
      }
    }
    // Плавно подводим покачивание и вращаем камеру вокруг цели на разницу углов.
    swayCurrent += (swayDesired - swayCurrent) * Math.min(1, dt * 1.8);
    const swayDelta = swayCurrent - swayApplied;
    if (Math.abs(swayDelta) > 1e-5) {
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(swayAxis, swayDelta);
      camera.position.copy(controls.target).add(offset);
      swayApplied = swayCurrent;
    }

    if (homeTween) {
      homeTween.time += dt;
      const k = smoothstep(homeTween.time / CAMERA.homeTweenSeconds);
      camera.position.lerpVectors(homeTween.fromPosition, HOME_POSITION, k);
      controls.target.lerpVectors(homeTween.fromTarget, HOME_TARGET, k);
      // Пока идёт возврат, покачивание сбрасываем.
      swayCurrent = 0;
      swayApplied = 0;
      if (homeTween.time >= CAMERA.homeTweenSeconds) homeTween = null;
    }

    controls.update();
    // Базовая позиция после OrbitControls: к ней временно добавляем отъезд и тряску.
    const basePos = camera.position.clone();

    // Отъезд камеры в финале (READY/LAUNCH): отодвигаем и чуть приподнимаем вид,
    // чтобы в кадр влезли небо, салют и надпись «HAPPY NEW YEAR 2027».
    if (reducedMotion) {
      pullCurrent = pullBack;
    } else {
      pullCurrent += (pullBack - pullCurrent) * Math.min(1, dt * 2.6);
      if (Math.abs(pullCurrent) < 0.001 && pullBack === 0) pullCurrent = 0;
    }
    if (pullCurrent > 0.0001) {
      const offset = basePos.clone().sub(controls.target);
      offset.multiplyScalar(1 + 0.17 * pullCurrent);
      offset.y += 1.5 * pullCurrent;
      camera.position.copy(controls.target).add(offset);
    }
    if (shake > 0.0005 && !reducedMotion) {
      camera.position.x += (Math.random() * 2 - 1) * shake;
      camera.position.y += (Math.random() * 2 - 1) * shake * 0.8;
      camera.position.z += (Math.random() * 2 - 1) * shake;
    }
    appliedDelta.copy(camera.position).sub(basePos);
    camera.lookAt(controls.target);
    // Без bloom (мобильный пресет) — прямой рендер: не тратим лишний проход композера.
    if (bloomPass.enabled) composer.render();
    else renderer.render(scene, camera);
  };

  return {
    scene,
    camera,
    renderer,
    controls,
    resetHome,
    render,
    setQuality,
    capture,
    dispose(): void {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', markActive, true);
      window.removeEventListener('wheel', markActive, true);
      window.removeEventListener('keydown', markActive, true);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
