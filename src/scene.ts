/**
 * Рендерер, камера, свет и постобработка (init.md §3, §8.5, §12).
 * Свет: тёплое «зимнее солнце» + холодный заполняющий + небо/земля.
 * Bloom: EffectComposer → RenderPass → UnrealBloomPass → OutputPass.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BLOOM, PALETTE } from './data';

export interface SceneView {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  render(): void;
  dispose(): void;
}

// Домашняя камера этапа 0 — кадрирует витрину стайлгайда. На этапе 1 кадр расширится до всей диорамы.
const HOME_POSITION = new THREE.Vector3(8.8, 6.0, 12.2);
const HOME_TARGET = new THREE.Vector3(0, 2.0, -0.2);

export function createScene(canvas: HTMLCanvasElement): SceneView {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const pixelRatio = Math.min(window.devicePixelRatio, 2);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.Fog(PALETTE.night, 24, 70);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
  camera.position.copy(HOME_POSITION);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 6;
  controls.maxDistance = 30;
  controls.maxPolarAngle = Math.PI * 0.48; // нельзя уйти под пол
  controls.update();

  // Свет: холодное небо + тёплое солнце + холодный заполняющий с противоположной стороны.
  const hemi = new THREE.HemisphereLight(0xa9c4ff, 0x1a2035, 0.8);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(PALETTE.warm, 2.2);
  sun.position.set(10, 20, 14);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x7fa8ff, 0.7);
  fill.position.set(-12, 8, -10);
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

  const onResize = (): void => {
    const nextWidth = window.innerWidth;
    const nextHeight = window.innerHeight;
    renderer.setSize(nextWidth, nextHeight);
    composer.setSize(nextWidth, nextHeight);
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);

  return {
    scene,
    camera,
    renderer,
    controls,
    render(): void {
      controls.update();
      composer.render();
    },
    dispose(): void {
      window.removeEventListener('resize', onResize);
      controls.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
