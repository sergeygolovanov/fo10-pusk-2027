/**
 * Основание диорамы: плинтус, тёмный срез, снежная шапка, сугробы по краям,
 * ремонтная площадка под ракету и ночное небо (луна + звёзды). init.md §5.
 */
import * as THREE from 'three';
import { PALETTE } from '../data';
import { createCanvasTexture } from '../labels';
import type { Voxel } from '../voxel';
import type { Kit } from './kit';
import { HALF, LAYOUT, REPAIR_PAD, SIZE } from './layout';

const SNOW_TOP = 0.4;
const BASE_HEIGHT = 1.1;
const PLINTH_HEIGHT = 0.35;
const MOUND_SIZE = 0.55;
const STAR_COUNT = 260;

/** Подиум: снежный верх ровно на y = 0, тёмный срез и плинтус снизу. */
export function buildBase(kit: Kit): void {
  const { matte, box } = kit;
  const top = -(SNOW_TOP + BASE_HEIGHT + PLINTH_HEIGHT);
  box(matte(PALETTE.metalDeep, 0.9), SIZE + 1.4, PLINTH_HEIGHT, SIZE + 1.4, 0, top + PLINTH_HEIGHT / 2, 0);
  box(
    matte(PALETTE.dusk, 0.96),
    SIZE + 0.8,
    BASE_HEIGHT,
    SIZE + 0.8,
    0,
    -(SNOW_TOP + BASE_HEIGHT / 2),
    0,
  );
  box(matte(PALETTE.snow, 0.96), SIZE, SNOW_TOP, SIZE, 0, -SNOW_TOP / 2, 0);

  // Сугробы по периметру: воксельные комья, один InstancedMesh.
  const lumps: Voxel[] = [];
  const addLump = (gx: number, gz: number, layers: number): void => {
    for (let layer = 0; layer < layers; layer += 1) {
      lumps.push({
        x: gx,
        y: layer + 0.5,
        z: gz,
        color: layer === layers - 1 ? PALETTE.snow : PALETTE.snowShade,
      });
    }
  };

  const edge = Math.round((HALF - 0.6) / MOUND_SIZE); // 33
  // Передний край — с просветом под вход (КПП в правом переднем углу) и под пульт.
  const gateGap = Math.round(11.6 / MOUND_SIZE);
  const pultMin = Math.round((LAYOUT.pult.x - LAYOUT.pult.width / 2 - 0.5) / MOUND_SIZE);
  const pultMax = Math.round((LAYOUT.pult.x + LAYOUT.pult.width / 2 + 0.5) / MOUND_SIZE);
  for (let gx = -edge; gx <= edge; gx += 1) {
    if (gx >= gateGap && gx <= edge) continue;
    if (gx >= pultMin && gx <= pultMax) continue;
    addLump(gx, edge, (gx * 7 + 13) % 5 < 2 ? 2 : 1);
  }
  // Левый и правый края.
  for (let gz = -edge + 4; gz <= edge - 4; gz += 2) {
    addLump(-edge, gz, (gz * 5 + 9) % 4 === 0 ? 2 : 1);
    const zWorld = gz * MOUND_SIZE;
    if (zWorld > 10.8 && zWorld < 16.8) continue; // дорожка от входа
    addLump(edge, gz, (gz * 3 + 5) % 4 === 0 ? 2 : 1);
  }
  kit.voxels(lumps, MOUND_SIZE);
}

/** A. Ремонтная площадка: круглая платформа с предупреждающим кольцом и огнями по краю. */
export function buildRepairPad(kit: Kit): void {
  const radius = REPAIR_PAD.radius / REPAIR_PAD.size;
  const voxels: Voxel[] = [];

  for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx += 1) {
    for (let dz = -Math.ceil(radius); dz <= Math.ceil(radius); dz += 1) {
      const distance = Math.sqrt(dx * dx + dz * dz);
      if (distance > radius) continue;
      let color: number;
      if (distance > radius - 1.25) {
        const sector = Math.floor((Math.atan2(dz, dx) / (Math.PI * 2)) * 16 + 16) & 1;
        color = sector === 0 ? PALETTE.gold : PALETTE.ink;
      } else {
        color = (dx + dz) & 1 ? PALETTE.metalDark : 0x3a4560;
      }
      voxels.push({ x: dx, y: 0.5, z: dz, color });
    }
  }

  // Огни по краю площадки: чередуются тёплый и холодный.
  const lampRadius = radius + 1.2;
  for (let k = 0; k < 10; k += 1) {
    const angle = (k / 10) * Math.PI * 2 + Math.PI / 10;
    voxels.push({
      x: Math.round(Math.cos(angle) * lampRadius),
      y: 0.5,
      z: Math.round(Math.sin(angle) * lampRadius),
      color: k % 2 === 0 ? PALETTE.gold : PALETTE.cyan,
      glow: true,
    });
  }

  kit.voxels(voxels, REPAIR_PAD.size, LAYOUT.repairPad.x, 0, LAYOUT.repairPad.z);
}

/** J. Ночное небо: луна-спрайт и вращаемое звёздное поле. */
export function buildSky(kit: Kit): void {
  const moonTexture = createCanvasTexture(256, 256, (ctx, w, h) => {
    const half = w / 2;
    const glow = ctx.createRadialGradient(half * 0.85, half * 0.8, half * 0.1, half, half, half);
    glow.addColorStop(0, 'rgba(255,248,228,1)');
    glow.addColorStop(0.62, 'rgba(244,227,184,0.95)');
    glow.addColorStop(0.72, 'rgba(244,227,184,0.28)');
    glow.addColorStop(1, 'rgba(244,227,184,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(196,176,136,0.4)';
    const craters: readonly (readonly [number, number, number])[] = [
      [0.4, 0.36, 0.09],
      [0.58, 0.55, 0.06],
      [0.36, 0.6, 0.05],
      [0.62, 0.34, 0.04],
    ];
    for (const [cx, cy, r] of craters) {
      ctx.beginPath();
      ctx.arc(cx * w, cy * h, r * w, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const moonMaterial = new THREE.SpriteMaterial({
    map: moonTexture,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const moon = new THREE.Sprite(moonMaterial);
  moon.name = 'moon';
  moon.position.set(-48, 17, -46);
  moon.scale.set(8, 8, 1);
  kit.track(() => {
    moon.removeFromParent();
    moonTexture.dispose();
    moonMaterial.dispose();
  });
  kit.group.add(moon);

  // Звёзды: квадратные точки в тон вокселям, не боятся тумана.
  const positions = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.15 + Math.random() * 0.85);
    const radius = 58 + Math.random() * 28;
    const i3 = i * 3;
    positions[i3] = Math.sin(phi) * Math.cos(theta) * radius;
    positions[i3 + 1] = Math.cos(phi) * radius;
    positions[i3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xdfe8ff,
    size: 0.55,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const stars = new THREE.Points(geometry, material);
  stars.name = 'stars';
  stars.frustumCulled = false;
  kit.track(() => {
    stars.removeFromParent();
    geometry.dispose();
    material.dispose();
  });
  kit.group.add(stars);
}
