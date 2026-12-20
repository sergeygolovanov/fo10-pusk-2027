/**
 * Рендерер, камера, свет, управление камерой (init.md §8.5, §12).
 * Снег и bloom подключаются на следующих этапах.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PALETTE } from './data';

export interface SceneView {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  render(): void;
  dispose(): void;
}

const HOME_POSITION = new THREE.Vector3(20, 15, 24);
const HOME_TARGET = new THREE.Vector3(0, 4, 0);

export function createScene(canvas: HTMLCanvasElement): SceneView {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.Fog(PALETTE.night, 45, 90);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.copy(HOME_POSITION);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 12;
  controls.maxDistance = 55;
  controls.maxPolarAngle = Math.PI * 0.48; // нельзя уйти под пол
  controls.update();

  const hemi = new THREE.HemisphereLight(0xa9c4ff, 0x1a2035, 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(PALETTE.warm, 2.2);
  sun.position.set(18, 26, 12);
  scene.add(sun);

  const onResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    camera.aspect = width / height;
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
      renderer.render(scene, camera);
    },
    dispose(): void {
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
    },
  };
}
