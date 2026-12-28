import * as THREE from 'three';
import { CELLAR, type Area } from '../data/architecture';
import { ballGeometry, materials, type RoomBuilder } from './kit';
import { FK, local } from './furniture-kit';

/**
 * Environmental storytelling: a few details per room with a believable purpose, merged into the room's static furniture.
 * Decor rule: nothing here is countable by a puzzle (no chairs, books, fish, clock hands or digits) and nothing is a
 * pickable object, so decoration stays visibly secondary to what students can use.
 */
const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const S = {
  paper: lambert(0xeae2cc), paperOld: lambert(0xd8c8a0), crayonRed: lambert(0xc8483c), crayonBlue: lambert(0x3f6fb8),
  crayonYellow: lambert(0xe8bf3a), crayonGreen: lambert(0x4f8a44), ink: lambert(0x2c2a33), scratch: lambert(0x1c1410),
  pipe: lambert(0x5b4a3a), copper: lambert(0x9a5a34), soil: lambert(0x4a3524), sack: lambert(0x9c8662), steel: lambert(0x7d8790),
};
const rod = new THREE.CylinderGeometry(.5, .5, 1, 8);
const pipeAlongX = new THREE.CylinderGeometry(.5, .5, 1, 8).rotateZ(Math.PI / 2);
const wheel = new THREE.TorusGeometry(.5, .08, 5, 14);

export function buildStory(b: RoomBuilder, area: Area): void {
  switch (area) {
    case 'sitting': {
      // Hana and Ken's crayon drawings pinned on the east wall: the family, a house, the dog, a sun.
      const f = local(b, -5.53, 4.2, -Math.PI / 2);
      const sheet = (x: number, y: number, draw: (px: number, py: number) => void) => {
        f.box(S.paper, [x, y, .005], [.3, .22, .006]);
        f.box(FK.brass, [x, y + .1, .012], [.02, .02, .01]);
        draw(x, y);
      };
      sheet(-.45, 1.45, (x, y) => {
        f.box(S.crayonRed, [x - .05, y - .02, .01], [.09, .08, .004]);
        f.shape(new THREE.ConeGeometry(.07, .06, 3), S.crayonRed, [x - .05, y + .05, .01], [1, 1, .06]);
        f.shape(ballGeometry, S.crayonYellow, [x + .09, y + .06, .01], [.03, .03, .004]);
        f.box(S.crayonGreen, [x, y - .08, .01], [.26, .02, .004]);
      });
      sheet(0, 1.55, (x, y) => {
        for (const [dx, h, m] of [[-.08, .12, S.crayonBlue], [-.02, .13, S.crayonRed], [.04, .08, S.crayonYellow], [.09, .07, S.crayonBlue]] as const) {
          f.box(m, [x + dx, y - .04 + h / 2 - .04, .01], [.025, h, .004]);
          f.shape(ballGeometry, m, [x + dx, y - .04 + h - .02, .01], [.018, .018, .004]);
        }
      });
      sheet(.42, 1.4, (x, y) => {
        f.box(S.ink, [x, y - .02, .01], [.12, .05, .004]);
        f.shape(ballGeometry, S.ink, [x + .07, y + .02, .01], [.03, .025, .004]);
        f.box(S.ink, [x - .08, y + .02, .01], [.015, .05, .004]);
      });
      return;
    }
    case 'service': {
      // Something has scratched at the cellar door's frame; the house's hidden machinery runs along the north wall.
      const f = local(b, CELLAR.x + CELLAR.width / 2 + .3, -13.97, 0);
      for (let i = 0; i < 3; i++) f.shape(rod, S.scratch, [i * .05, 1.25 - i * .02, .004], [.012, .42, .004], 0);
      for (let i = 0; i < 3; i++) f.shape(rod, S.scratch, [.02 + i * .05, .62, .004], [.01, .28, .004], 0);
      const pipes = local(b, 0, -13.86, 0);
      for (const y of [2.55, 2.72]) pipes.shape(pipeAlongX, y > 2.6 ? S.copper : S.pipe, [0, y, 0], [10.8, .07, .07]);
      for (const x of [-4.6, -1.8, 1.4, 4.4]) for (const y of [2.55, 2.72]) pipes.box(FK.iron, [x, y, -.02], [.04, .1, .08]);
      pipes.shape(rod, S.pipe, [CELLAR.x - .9, 1.6, 0], [.07, 1.95, .07]);
      pipes.shape(wheel, FK.brassDark, [CELLAR.x - .9, 1.35, .09], [.13, .13, .13]);
      pipes.shape(ballGeometry, FK.iron, [CELLAR.x - .9, 1.35, .05], [.05, .05, .05]);
      return;
    }
    case 'greenhouse': {
      // The gardener's tools, left where he stopped: a rake and a spade against the glass, a slumped sack of soil.
      const f = local(b, 13.25, -24.65, 0);
      f.shape(rod, materials.wood, [-.05, .78, 0], [.035, 1.55, .035]);
      f.box(S.steel, [-.05, .05, .02], [.32, .04, .05]);
      f.shape(rod, materials.wood, [.12, .7, .05], [.035, 1.2, .035]);
      f.box(S.steel, [.12, .12, .07], [.17, .24, .02]);
      f.shape(ballGeometry, S.sack, [-.1, .2, .25], [.2, .2, .17]);
      f.shape(ballGeometry, S.soil, [-.1, .33, .3], [.12, .05, .1]);
      return;
    }
    case 'music': {
      // Unfinished sheet music on the piano's desk.
      const f = local(b, 13.12, -8.3, -Math.PI / 2);
      for (const dx of [-.13, .13]) {
        f.box(S.paperOld, [dx, 1.08, .01], [.24, .3, .006]);
        for (let i = 0; i < 5; i++) f.box(S.ink, [dx, 1.18 - i * .05, .015], [.2, .006, .002]);
      }
      return;
    }
  }
}
