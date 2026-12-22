/**
 * Объекты диорамы (init.md §5) — этап 1. Сборка из модулей src/diorama/*:
 * основание, площадка под ракету, ёлка, забор, офис PO, свалка, BACKLOG,
 * кофе-поинт, КПП, угол «web2», снеговик, реквизит и небо.
 *
 * Ракета — этап 2 (rocket.ts), табло — этап 4 (board.ts), пульт — этап 5 (pult.ts).
 */
import * as THREE from 'three';
import { buildBase, buildRepairPad, buildSky } from './diorama/base';
import { buildBeerKeg, buildClutter } from './diorama/clutter';
import type { CollapseHandle } from './diorama/collapse';
import { buildFence, type FenceHandle } from './diorama/fence';
import { createKit } from './diorama/kit';
import { LAYOUT, SIZE } from './diorama/layout';
import { buildOffice, type OfficeHandle } from './diorama/office';
import {
  buildMarketButton,
  buildMarketplace,
  buildScrap,
  buildTariff,
  type MarketplaceHandle,
} from './diorama/scrap';
import { buildTree, type TreeHandle } from './diorama/tree';
import {
  buildBacklog,
  buildCoffee,
  buildEntrance,
  buildSnowman,
  buildTeamPlate,
  buildWeb2,
  type SnowmanHandle,
} from './diorama/workshop';

export { LAYOUT, SIZE };

export interface Diorama {
  readonly group: THREE.Group;
  /** Забор с показателями: setPainted(true) — яркая картина, setPaintWave() — волна покраски. */
  readonly fence: FenceHandle;
  /** Ёлка: вспышка гирлянды в празднике, переливы по клику и подпрыгивание. */
  readonly tree: TreeHandle;
  /** Офис PO: экран светится на созвоне с большими боссами. */
  readonly office: OfficeHandle;
  /** Ракета «marketplace»: кнопка «БАХ!» рассыпает её на кубики, потом собирает обратно. */
  readonly marketplace: MarketplaceHandle;
  /** Монстр «PP20»: клик по нему рассыпает его на кубики, через 5–8 с собирается обратно. */
  readonly pp20: CollapseHandle;
  /** Луноход «tariff»: клик по нему рассыпает его на кубики, через 5–8 с собирается обратно. */
  readonly tariff: CollapseHandle;
  /** Снеговик: прячется, когда превращается в снежный ком, и возвращается после аварии. */
  readonly snowman: SnowmanHandle;
  dispose(): void;
}

export function createDiorama(): Diorama {
  const group = new THREE.Group();
  group.name = 'diorama';

  const disposers: (() => void)[] = [];
  const kit = createKit(group, disposers);

  buildBase(kit);
  buildRepairPad(kit);
  buildSky(kit);
  const fence = buildFence(kit);
  const office = buildOffice(kit);
  const tree = buildTree(kit);
  const pp20 = buildScrap(kit);
  const marketplace = buildMarketplace(kit);
  buildMarketButton(kit);
  const tariff = buildTariff(kit);
  buildBacklog(kit);
  buildCoffee(kit);
  buildEntrance(kit);
  buildWeb2(kit);
  buildTeamPlate(kit);
  const snowman = buildSnowman(kit);
  buildClutter(kit);
  buildBeerKeg(kit);

  return {
    group,
    fence,
    tree,
    office,
    marketplace,
    pp20,
    tariff,
    snowman,
    dispose(): void {
      for (const dispose of disposers) dispose();
      disposers.length = 0;
      kit.disposeMaterials();
      group.removeFromParent();
    },
  };
}
