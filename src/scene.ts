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

// Домашняя камера: кадрирует всю диораму 32×32 (вид «кукольный домик» с фронта-справа).
const HOME_POSITION = new THREE.Vector3(27, 21, 37);
const HOME_TARGET = new THREE.Vector3(0, 2.8, -1.0);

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
  scene.fog = new THREE.Fog(PALETTE.night, 48, 120);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 220);
  camera.position.copy(HOME_POSITION);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 8;
  controls.maxDistance = 85;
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
