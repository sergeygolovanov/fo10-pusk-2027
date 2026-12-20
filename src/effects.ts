/**
 * Эффекты: снегопад, мягкие тени-«блоб», пул частиц и спичбаблы.
 * init.md §3, §12, §13. Частицы и спичбаблы добавляются на этапах 6–8.
 */
import * as THREE from 'three';
import { SNOW } from './data';

export interface Snow {
  readonly points: THREE.Points;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export interface BlobShadow {
  readonly mesh: THREE.Mesh;
  dispose(): void;
}

function makeRadialTexture(stops: readonly (readonly [number, string])[], size: number): THREE.CanvasTexture {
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
  const { count, width, depth, height, size, opacity, color } = SNOW;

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

  function update(dt: number, elapsed: number): void {
    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const phase = phases[i] ?? 0;
      let x = (positions[i3] ?? 0) + (Math.sin(elapsed * 0.7 + phase) * 0.35 + 0.25) * dt;
      let y = (positions[i3 + 1] ?? 0) - (speeds[i] ?? 1.5) * dt;
      let z = (positions[i3 + 2] ?? 0) + Math.cos(elapsed * 0.5 + phase) * 0.2 * dt;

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

  return { points, update, dispose };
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
