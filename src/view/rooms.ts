import * as THREE from 'three';
import { FRONT_DOOR, OBJECTS, type Area, type WorldObject } from '../data/world';
import { AQUARIUM_DIGITS, BOOK_COLORS, type BookColor } from '../data/puzzles';
import type { HorrorRooms } from './horror';
import { bake, flowerHead, horrorMaterials } from './horror';
import { ballGeometry, boxGeometry, materials, mesh, type RoomBuilder } from './kit';
import { FK, bunFeet, carcass, chair, curvedLeg, facingTo, knob, local, panel, pull, table, top, turnedLeg } from './furniture-kit';

/** Furniture, state-driven objects and hand-held props of the study, aquarium, greenhouse, music room and kitchen. */
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const cone = new THREE.ConeGeometry(0.5, 1, 8);
const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const see = (color: number, opacity: number) => new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false });
export const roomMaterials = {
  glass: see(0xcdeef7, 0.18), water: see(0x6cc0ea, 0.26), greenWall: lambert(0xd8eedc),
  soil: lambert(0x6b4a2f), leaf: lambert(0x3f8f4a), leafLight: lambert(0x84c763), tomato: lambert(0xe23b2e), carrot: lambert(0xf08a24),
  terracotta: lambert(0xc8683f), steel: lambert(0xb8c2c8), black: lambert(0x2b2b33), ivory: lambert(0xf5f1e6), paper: lambert(0xfbfbf4),
  purple: lambert(0x8f6cc9), yellow: lambert(0xf5d04a), fish: lambert(0xff8a2a), juice: lambert(0xffa630), meal: lambert(0xd9893a),
  bread: lambert(0xd8a25a), flame: new THREE.MeshBasicMaterial({ color: 0xff7a2a }), radio: lambert(0xd9534f), cream: lambert(0xf3ead7),
  fridge: lambert(0xeef2f3), sand: lambert(0xe6cf8f), ink: lambert(0x33415c), sky: lambert(0x7cc8ee), steam: see(0xffffff, 0.55),
  drop: new THREE.MeshBasicMaterial({ color: 0x5fc2f0 }), dirty: lambert(0xa08660),
};
const M = roomMaterials;
const BOOK_MATERIALS: Record<BookColor, THREE.Material> = {
  red: lambert(0xd42a2a), blue: lambert(0x3f6fd1), green: M.leaf, yellow: M.yellow, purple: M.purple, cream: M.cream,
};
/** Seven-segment digits made of boxes: segments a-g as [z, y, horizontal]. */
const SEGMENTS: Record<string, [number, number, boolean]> = {
  a: [0, 1, true], b: [0.5, 0.5, false], c: [0.5, -0.5, false], d: [0, -1, true], e: [-0.5, -0.5, false], f: [-0.5, 0.5, false], g: [0, 0, true],
};
const DIGIT_SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
const obj = (id: string): WorldObject => OBJECTS.find(o => o.id === id)!;
const SOUP_COLORS: Record<string, number> = { tomato: 0xd8402e, carrot: 0xf08a24, corn: 0xf2cf45 };
const soups = new Map<string, THREE.Material>();
/** The colour of a soup is the mix of what is in it (tomato + carrot: orange-red; with corn: yellowish). */
function soupMaterial(dish: readonly string[]): THREE.Material {
  const key = [...dish].sort().join('+');
  if (!soups.has(key)) {
    const c = new THREE.Color(0, 0, 0);
    for (const item of dish) c.add(new THREE.Color(SOUP_COLORS[item] ?? 0xd9893a));
    c.multiplyScalar(1 / Math.max(1, dish.length));
    soups.set(key, new THREE.MeshLambertMaterial({ color: c }));
  }
  return soups.get(key)!;
}

/** Static parts for the newer kinds. Returns false for kinds this module does not draw. */
export function buildFurniture(b: RoomBuilder, o: WorldObject): boolean {
  const { x, z, width: w, depth: d, height: h, kind } = o;
  // Kitchen base units along the west wall: panelled doors facing the room (+x), a scrubbed-oak top.
  const counter = () => {
    const f = local(b, x, z, facingTo(1, 0));
    f.box(FK.cream, [0, .45, -.02], [d - .02, .78, w - .06]);
    f.box(FK.shadow, [0, .04, .02], [d - .04, .08, w - .06]);
    for (const s of [-1, 1]) { panel(f, s * d / 4, .46, d / 2 - .08, .62, w / 2 - .05, FK.cream, FK.enamel); knob(f, s * .06, .62, w / 2 - .02); }
    top(f, .9, d + .02, w + .04, .05, materials.wood, FK.walnut);
  };
  switch (kind) {
    case 'chair': {
      chair(local(b, x, z, o.facing ?? 0), Math.min(w, d), Math.min(w, d), h, o.area === 'kitchen' ? materials.wood : FK.velvet);
      return true;
    }
    case 'desk': {
      // A pedestal writing desk facing the room: drawers on the right, open knee space (a hiding place) on the left.
      const f = local(b, x, z, 0), ped = .5, px = w / 2 - ped / 2 - .02;
      top(f, h, w + .04, d + .04, .045, FK.walnut, FK.brassDark);
      f.box(FK.green, [-.1, h + .002, .02], [w * .55, .004, d * .6]);
      f.box(FK.walnut, [px, (h - .06) / 2 + .03, 0], [ped, h - .08, d - .04]);
      for (let i = 0; i < 3; i++) { panel(f, px, .14 + i * .2, ped - .06, .17, d / 2 - .02); pull(f, px, .14 + i * .2, d / 2 + .01, .1); }
      for (const sz of [-1, 1]) turnedLeg(f, -w / 2 + .06, sz * (d / 2 - .06), h - .05);
      f.box(FK.walnut, [-w / 4 + .02, h - .1, -d / 2 + .04], [w / 2 + .1, .1, .02]);
      f.box(FK.walnut, [-w / 2 + .06, h - .1, 0], [.03, .1, d - .12]);
      // A brass lamp with a green glass shade.
      const lx = w / 2 - .2, lz = -.15;
      f.shape(ballGeometry, FK.brass, [lx, h + .01, lz], [.08, .03, .08]);
      f.box(FK.brass, [lx, h + .17, lz], [.025, .32, .025]);
      f.shape(cone, roomMaterials.leaf, [lx, h + .36, lz], [.24, .12, .16]);
      return true;
    }
    case 'pencil':
      b.shape(cylinder, M.sky, [x, h - 0.12, z], [0.1, 0.16, 0.1]);
      for (const [i, m] of [M.tomato, M.yellow, M.leaf, materials.blue].entries()) b.box(m, [x - 0.03 + i * 0.02, h, z + (i % 2) * 0.02], [0.012, 0.12, 0.012]);
      return true;
    case 'bookshelf': {
      // Against the back wall, books facing the room: a glazed-less library case with sides proud of the books.
      const f = local(b, x, z, 0);
      f.box(FK.shadow, [0, h / 2, -d / 2 + .03], [w - .04, h, .03]);
      for (const s of [-1, 1]) f.box(FK.walnut, [s * (w / 2 - .02), h / 2 + .03, .03], [.05, h + .06, d + .06]);
      f.box(FK.walnut, [0, h + .05, .04], [w + .08, .07, d + .1]);
      f.box(FK.walnut, [0, h + .1, .05], [w + .12, .03, d + .14]);
      f.box(FK.brassDark, [0, h + .015, d / 2 + .065], [w - .06, .012, .01]);
      f.box(FK.shadow, [0, .05, .03], [w - .06, .1, d]);
      // The colours are puzzle data: the clue asks how many of them are red.
      for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) {
        const tall = 0.24 + ((i * 7 + row) % 3) * 0.04;
        b.box(BOOK_MATERIALS[BOOK_COLORS[row * 9 + i]], [x - w / 2 + 0.14 + i * 0.19, 0.18 + row * 0.4 + tall / 2, z + d / 2 + 0.01], [0.13, tall, 0.05]);
      }
      for (let row = 0; row < 5; row++) b.box(materials.wood, [x, 0.15 + row * 0.4, z + d / 2 + 0.02], [w, 0.03, 0.05]);
      return true;
    }
    case 'aquarium': {
      // A panelled walnut stand facing the room (-x), brass-capped corner posts and a hood rail around the tank.
      const f = local(b, x, z, facingTo(-1, 0));
      f.box(FK.walnut, [0, .36, 0], [d, .66, w]);
      f.box(FK.walnut, [0, .69, .01], [d + .04, .04, w + .04]);
      for (let i = 0; i < 3; i++) panel(f, (i - 1) * d / 3, .37, d / 3 - .08, .44, w / 2, FK.walnut);
      f.box(FK.shadow, [0, .04, .01], [d - .02, .08, w - .02]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(FK.brassDark, [sx * d / 2, 1.07, sz * w / 2], [.035, .76, .035]);
      b.box(M.sand, [x, 0.73, z], [w - 0.06, 0.05, d - 0.06]);
      for (const [px, pz, ph] of [[0.15, -0.9, 0.42], [-0.1, -0.7, 0.3], [0.12, 0.85, 0.5], [-0.15, 0.6, 0.34], [0.2, 0.1, 0.26]]) b.box(M.leaf, [x + px, 0.75 + ph / 2, z + pz], [0.05, ph, 0.05]);
      b.box(materials.trim, [x + 0.1, 0.8, z - 0.2], [0.18, 0.1, 0.14]);
      // Three numbers stand behind the fish, near the back glass, facing the front of the tank (left to right: -z to +z).
      AQUARIUM_DIGITS.forEach((digit, i) => {
        const dz = z + (i - 1) * 0.36, back = x + w / 2 - 0.1, size = 0.055;
        b.box(M.black, [back + 0.012, 0.86, dz], [0.02, 0.2, 0.15]);
        for (const segment of DIGIT_SEGMENTS[digit]) {
          const [sz, sy, flat] = SEGMENTS[segment];
          b.box(materials.white, [back, 0.86 + sy * size, dz + sz * size * 1.15], flat ? [0.006, 0.016, size * 1.1] : [0.006, size * 0.95, 0.016]);
        }
      });
      b.box(M.water, [x, 1.05, z], [w - 0.04, 0.6, d - 0.04]);
      b.box(M.glass, [x, 1.075, z], [w, 0.75, d]);
      for (const sx of [-1, 1]) b.box(materials.darkWood, [x + sx * w / 2, 1.465, z], [0.04, 0.03, d + 0.04]);
      for (const sz of [-1, 1]) b.box(materials.darkWood, [x, 1.465, z + sz * d / 2], [w + 0.04, 0.03, 0.04]);
      return true;
    }
    case 'bench':
      table(local(b, x, z, 0), w, d, h, { top: materials.wood, apron: .06, radius: .032 });
      return true;
    case 'cabinet': {
      const f = local(b, x, z, facingTo(-1, 0));
      carcass(f, d, h, w, FK.walnut);
      for (const s of [-1, 1]) { panel(f, s * d / 4, h * .5, d / 2 - .06, h - .3, w / 2, FK.walnut); knob(f, s * .05, h * .55, w / 2 + .02); }
      return true;
    }
    case 'tomato':
      b.shape(cylinder, M.terracotta, [x, 0.2, z], [0.7, 0.4, 0.7]);
      b.shape(cylinder, M.soil, [x, 0.405, z], [0.62, 0.02, 0.62]);
      b.box(materials.darkWood, [x - 0.2, 0.85, z], [0.035, 1.1, 0.035]);
      b.box(M.leaf, [x, 0.8, z], [0.06, 0.85, 0.06]);
      for (const [px, py, pz, r] of [[0.15, 0.75, 0.1, 0.22], [-0.12, 0.95, -0.1, 0.24], [0.08, 1.15, -0.05, 0.2], [-0.05, 0.6, 0.18, 0.18]]) b.shape(ballGeometry, M.leaf, [x + px, py, z + pz], [r, r * 0.75, r]);
      return true;
    case 'carrot':
      b.box(materials.wood, [x, 0.12, z], [w, 0.24, d]);
      b.box(M.soil, [x, 0.25, z], [w - 0.08, 0.04, d - 0.08]);
      return true;
    case 'pot':
      b.box(materials.wood, [x, h - 0.27, z], [w, 0.06, d]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(materials.darkWood, [x + sx * (w / 2 - 0.06), (h - 0.3) / 2, z + sz * (d / 2 - 0.06)], [0.06, h - 0.3, 0.06]);
      for (const oz of [-0.7, 0, 0.7]) { b.shape(cylinder, M.terracotta, [x, h - 0.11, z + oz], [0.32, 0.26, 0.32]); b.shape(cylinder, M.soil, [x, h + 0.025, z + oz], [0.27, 0.02, 0.27]); }
      return true;
    case 'scissors':
      b.box(M.steel, [x, h, z], [0.04, 0.012, 0.18]); b.box(M.steel, [x + 0.03, h, z], [0.04, 0.012, 0.18]);
      return true;
    case 'radio':
      b.box(materials.darkWood, [x, 0.35, z], [w, 0.7, d]);
      b.box(M.radio, [x, 0.83, z], [0.56, 0.26, 0.22]);
      for (const sx of [-1, 1]) b.shape(cylinder, M.black, [x + sx * 0.15, 0.83, z + 0.11], [0.16, 0.01, 0.16]);
      b.box(materials.gold, [x, 0.83, z + 0.115], [0.08, 0.06, 0.01]);
      b.box(M.steel, [x + 0.2, 1.12, z - 0.05], [0.015, 0.36, 0.015]);
      return true;
    case 'piano': {
      // An upright piano in ebony with a moulded lid, a raised front panel, brass candle sconces and pedals.
      const f = local(b, x, z, facingTo(-1, 0));
      f.box(M.black, [0, 1.24, -.12], [d + .06, .05, .52]);
      panel(f, 0, 1.0, d - .3, .36, .11, M.black);
      panel(f, 0, .36, d - .3, .4, .12, M.black);
      for (const s of [-1, 1]) { f.box(FK.brass, [s * (d / 2 - .12), 1.02, .16], [.02, .02, .12]); f.shape(cylinder, M.ivory, [s * (d / 2 - .12), 1.08, .22], [.03, .1, .03]); }
      for (const px of [-.08, 0, .08]) f.box(FK.brass, [px, .05, .2], [.04, .02, .12]);
      b.box(M.black, [x + 0.12, 0.6, z], [0.46, 1.2, d]);
      b.box(M.black, [x - 0.2, 0.7, z], [0.3, 0.1, d]);
      b.box(M.ivory, [x - 0.22, 0.765, z], [0.24, 0.03, d - 0.12]);
      for (let i = 0; i < 10; i++) if (i % 7 !== 2 && i % 7 !== 6) b.box(M.black, [x - 0.18, 0.79, z - d / 2 + 0.18 + i * 0.15], [0.14, 0.025, 0.05]);
      for (const sz of [-1, 1]) curvedLeg(local(b, x - 0.25, z + sz * (d / 2 - 0.05), facingTo(-1, 0)), 0, 0, .64, .045, 1, M.black);
      return true;
    }
    case 'stool':
      b.shape(cylinder, M.black, [x, h - 0.04, z], [0.38, 0.08, 0.38]);
      b.box(M.steel, [x, (h - 0.08) / 2, z], [0.05, h - 0.08, 0.05]);
      b.shape(cylinder, M.steel, [x, 0.02, z], [0.3, 0.03, 0.3]);
      return true;
    case 'guitar':
      for (const sx of [-1, 1]) b.box(materials.darkWood, [x + sx * 0.1, 0.12, z], [0.03, 0.24, 0.25]);
      return true;
    case 'drum':
      b.shape(cylinder, M.radio, [x, 0.45, z], [0.64, 0.42, 0.64]);
      b.shape(cylinder, M.ivory, [x, 0.67, z], [0.62, 0.02, 0.62]);
      b.shape(cylinder, materials.gold, [x, 0.25, z], [0.66, 0.03, 0.66]);
      for (const a of [0, 2.1, 4.2]) b.box(M.steel, [x + Math.cos(a) * 0.3, 0.12, z + Math.sin(a) * 0.3], [0.03, 0.24, 0.03]);
      return true;
    case 'fridge': {
      // A cream enamel ice-box refrigerator on short legs: rounded top, two doors with chrome latches.
      const f = local(b, x, z, facingTo(1, 0));
      f.box(M.fridge, [0, h / 2 + .05, 0], [d, h - .14, w]);
      f.box(M.fridge, [0, h - .04, 0], [d - .05, .08, w - .05]);
      f.box(FK.enamelDark, [0, h - .085, 0], [d + .01, .015, w + .01]);
      f.box(FK.enamelDark, [0, h * .66, w / 2 + .003], [d - .02, .015, .01]);
      for (const y of [h * .82, h * .4]) { f.box(FK.steel, [d / 2 - .12, y, w / 2 + .03], [.035, .16, .03]); f.box(FK.steel, [d / 2 - .12, y, w / 2 + .012], [.06, .04, .02]); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(FK.iron, [sx * (d / 2 - .06), .04, sz * (w / 2 - .06)], [.05, .08, .05]);
      return true;
    }
    case 'sink':
      counter();
      b.box(M.black, [x + 0.05, 0.891, z], [w - 0.35, 0.02, d - 0.4]);
      b.box(M.steel, [x - 0.3, 1.05, z], [0.05, 0.32, 0.05]);
      b.box(M.steel, [x - 0.2, 1.2, z], [0.22, 0.04, 0.04]);
      return true;
    case 'board':
      counter();
      b.box(materials.wood, [x + 0.05, 0.915, z], [0.45, 0.03, 0.62]);
      return true;
    case 'mixing-bowl':
      counter();
      b.shape(cylinder, M.ivory, [x + 0.05, 0.98, z], [0.42, 0.16, 0.42]);
      return true;
    case 'stove': {
      // A black iron kitchen range: oven doors with brass bars, a towel rail, hob rings and a warming shelf.
      const f = local(b, x, z, facingTo(1, 0));
      f.box(FK.iron, [0, .45, -.02], [d, .78, w - .04]);
      f.box(FK.ironLight, [0, .87, 0], [d + .04, .04, w + .02]);
      f.box(FK.shadow, [0, .04, 0], [d - .04, .08, w - .06]);
      for (const s of [-1, 1]) { panel(f, s * d / 4, .45, d / 2 - .08, .5, w / 2 - .04, FK.ironLight, FK.iron); f.box(FK.brass, [s * d / 4, .64, w / 2 + .01], [d / 2 - .2, .025, .025]); }
      f.box(FK.brass, [0, .78, w / 2 + .05], [d - .06, .02, .02]);
      for (const sx of [-1, 1]) f.box(FK.brass, [sx * (d / 2 - .04), .78, w / 2 + .03], [.02, .02, .05]);
      for (const oz of [-0.3, 0.3]) { b.shape(cylinder, FK.ironLight, [x + 0.05, 0.9, z + oz], [0.3, 0.02, 0.3]); b.shape(cylinder, FK.iron, [x + 0.05, 0.912, z + oz], [0.2, 0.01, 0.2]); }
      f.box(FK.iron, [0, 1.25, -w / 2 + .05], [d, .7, .06]);
      f.box(FK.ironLight, [0, 1.3, -w / 2 + .17], [d - .04, .03, .2]);
      return true;
    }
    case 'bread':
      b.shape(cylinder, materials.wood, [x, 0.79, z], [0.32, 0.08, 0.32]);
      for (const [px, pz] of [[-0.06, -0.04], [0.07, 0.03], [0, 0.08]]) b.shape(ballGeometry, M.bread, [x + px, 0.86, z + pz], [0.07, 0.05, 0.09]);
      return true;
    case 'clock': {
      // A tall hall clock with a square face; its hands (stopped) are drawn by PuzzleProps.
      const front = z + d / 2;
      b.box(materials.darkWood, [x, 0.06, z], [w, 0.12, d]);
      b.box(materials.darkWood, [x, 1.0, z - 0.02], [w - 0.12, 1.8, d - 0.06]);
      b.box(materials.darkWood, [x, 1.94, z], [w, 0.12, d]);
      b.box(M.cream, [x, 1.45, front - 0.015], [0.42, 0.42, 0.02]);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2, big = i % 3 === 0 ? 0.034 : 0.02;
        b.box(M.ink, [x + Math.sin(a) * 0.17, 1.45 + Math.cos(a) * 0.17, front - 0.002], [big, big, 0.01]);
      }
      b.box(M.glass, [x, 0.7, front - 0.01], [0.3, 0.7, 0.01]);
      b.box(materials.gold, [x, 0.55, front - 0.04], [0.02, 0.4, 0.02]);
      b.shape(cylinder, materials.gold, [x, 0.35, front - 0.04], [0.14, 0.02, 0.14]);
      return true;
    }
    case 'frontdoor':
      // The frame is part of the foyer's architecture; here only the worn mat inside the door.
      b.box(M.black, [x, 0.01, z - 0.4], [FRONT_DOOR.width + 0.2, 0.02, 0.5]);
      return true;
    case 'chest': {
      // Hollow, so what lies inside can be seen once the lid is up.
      const wall = 0.04, inner = h - 0.04;
      b.box(materials.darkWood, [x, 0.02, z], [w, 0.04, d]);
      for (const sx of [-1, 1]) b.box(materials.wood, [x + sx * (w / 2 - wall / 2), inner / 2, z], [wall, inner, d]);
      for (const sz of [-1, 1]) b.box(materials.wood, [x, inner / 2, z + sz * (d / 2 - wall / 2)], [w, inner, wall]);
      for (const dz of [-0.28, 0.28]) for (const sx of [-1, 1]) b.box(roomMaterials.steel, [x + sx * (w / 2 + 0.004), inner / 2, z + dz], [0.012, inner, 0.04]);
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.box(FK.brass, [x + sx * (w / 2 + .004), .06, z + sz * (d / 2 - .04)], [.012, .1, .08]);
      // A dial plate on the front, facing the room.
      b.box(materials.gold, [x - w / 2 - 0.006, h * 0.6, z], [0.012, 0.11, 0.24]);
      for (const dz of [-0.07, 0, 0.07]) b.box(M.ivory, [x - w / 2 - 0.016, h * 0.6, z + dz], [0.012, 0.07, 0.05]);
      return true;
    }
    case 'safe': {
      // Hollow steel box with a shelf; the door is drawn by PuzzleProps.
      const steelBox = lambert(0x3d4650), wall = 0.05;
      b.box(M.black, [x, h / 2, z - d / 2 + wall / 2], [w, h, wall]);
      for (const sx of [-1, 1]) b.box(steelBox, [x + sx * (w / 2 - wall / 2), h / 2, z], [wall, h, d]);
      b.box(steelBox, [x, h - wall / 2, z], [w, wall, d]);
      b.box(steelBox, [x, 0.04, z], [w, 0.08, d]);
      b.box(roomMaterials.steel, [x, 0.3, z], [w - 2 * wall, 0.02, d - 0.06]);
      // Cast-iron plinth, a brass maker's band and a moulded top edge.
      b.box(FK.iron, [x, h + .02, z], [w + .04, .04, d + .04]);
      for (const sx of [-1, 1]) b.box(FK.brassDark, [x + sx * (w / 2 + .002), h * .82, z], [.006, .03, d - .1]);
      bunFeet(local(b, x, z, 0), w, d, .035, FK.iron);
      return true;
    }
    case 'note':
      if (o.id === 'study-note') {
        // Pinned to the wall above the desk.
        b.box(M.paper, [x, h - 0.17, z - 0.01], [0.28, 0.34, 0.008]);
        for (let i = 0; i < 5; i++) b.box(M.ink, [x - 0.02 + (i % 2) * 0.02, h - 0.07 - i * 0.055, z - 0.004], [0.18 - (i % 3) * 0.03, 0.012, 0.004]);
        b.box(materials.gold, [x, h - 0.02, z - 0.002], [0.025, 0.025, 0.01]);
      }
      return true;
    case 'notebook': case 'textbook': case 'picture': case 'plate': case 'cup': case 'net': case 'sponge': case 'fishfood': case 'can': case 'basket':
      return true; // drawn by RoomProps from room state
  }
  return false;
}

type Hands = (index: number, out: THREE.Vector3) => THREE.Vector3;
export interface PropView {
  area: Area;
  player: { x: number; y: number; z: number; facing: number; clip: string };
  timeline: { verb: string; phase: string; progress: number; target: string | null } | null;
  time: number;
  rooms: HorrorRooms;
  npcs: { id: string; x: number; z: number; facing: number; clip: string; area: Area }[];
}
const smooth = (n: number) => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t); };

/** One group per thing whose look depends on state or on what the player is doing. */
export class RoomProps {
  private v = new THREE.Vector3();
  private w = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private e = new THREE.Euler();
  private tail = new THREE.Vector3();
  // study
  private notebookLines: THREE.InstancedMesh;
  private textbookOpen: THREE.Group;
  private textbookClosed: THREE.Mesh;
  private drawing: THREE.Group;
  private pinned: THREE.Group[] = [];
  private held = new THREE.Group();
  private heldPicture: THREE.Group;
  private heldBasket: THREE.Group;
  private heldMeal: THREE.Group;
  private heldPencil: THREE.Mesh;
  private book: THREE.Group;
  private bookPage: THREE.Mesh;
  // aquarium
  private fishBodies: THREE.InstancedMesh;
  private fishTails: THREE.InstancedMesh;
  private fishPrev: THREE.Vector3[] = [];
  private bubbles: THREE.InstancedMesh;
  private flakes: THREE.InstancedMesh;
  private dirtMaterial = new THREE.MeshBasicMaterial({ color: 0x748a3a, transparent: true, opacity: 0.5, depthWrite: false });
  private shelfNet: THREE.Group;
  private shelfSponge: THREE.Mesh;
  private shelfFood: THREE.Mesh;
  private net: THREE.Group;
  private sponge: THREE.Mesh;
  private foodCan: THREE.Mesh;
  // greenhouse
  private tomatoes: THREE.InstancedMesh;
  private overgrowth: THREE.Group;
  private carrots: THREE.InstancedMesh;
  private carrotTops: THREE.InstancedMesh;
  private potPlants: THREE.Group[] = [];
  private wilted!: THREE.Group;
  private cobs!: THREE.InstancedMesh;
  private heldFlower!: THREE.Group;
  private floorCan: THREE.Group;
  private can: THREE.Group;
  private drops: THREE.InstancedMesh;
  private scissors: THREE.Group;
  private homeBasket: THREE.Group;
  private pickedVeg: THREE.Mesh;
  // music
  private radioLight: THREE.Mesh;
  private notes: THREE.Group[] = [];
  private standGuitar: THREE.Group;
  private guitar: THREE.Group;
  private sticks: THREE.Group;
  // kitchen
  private boardVeg: THREE.Group;
  private boardSlices: THREE.InstancedMesh;
  private bowlMix: THREE.Mesh;
  private bowlBits: THREE.InstancedMesh;
  private pan: THREE.Group;
  private panFood: THREE.Mesh;
  private flames: THREE.InstancedMesh;
  private steam: THREE.InstancedMesh;
  private plate: THREE.Group;
  private plateMeal: THREE.Group;
  private plateDirt: THREE.Mesh;
  private cup: THREE.Group;
  private cupJuice: THREE.Mesh;
  private fridgeDoor: THREE.Group;
  private knife: THREE.Mesh;
  private spoon: THREE.Mesh;
  private sprays: THREE.InstancedMesh;

  constructor(groups: Map<Area, THREE.Group>, scene: THREE.Scene, private hands: Hands) {
    const g = (area: Area) => groups.get(area)!;
    scene.add(this.held);
    // Study: the notebook's lines appear one by one; the drawing is a small picture on white paper.
    const note = obj('notebook'), text = obj('textbook'), drawing = obj('drawing');
    mesh(g('study'), boxGeometry, M.paper, [note.x, note.height - 0.02, note.z], [note.width, 0.015, note.depth]);
    this.notebookLines = new THREE.InstancedMesh(boxGeometry, M.ink, 6);
    for (let i = 0; i < 6; i++) { this.m.makeScale(0.22, 0.004, 0.012).setPosition(note.x - 0.01, note.height - 0.005, note.z - 0.09 + i * 0.035); this.notebookLines.setMatrixAt(i, this.m); }
    this.notebookLines.count = 0; g('study').add(this.notebookLines);
    this.textbookClosed = mesh(g('study'), boxGeometry, materials.blue, [text.x, text.height - 0.03, text.z], [text.width, 0.05, text.depth]);
    this.textbookOpen = new THREE.Group();
    mesh(this.textbookOpen, boxGeometry, M.paper, [text.x, text.height - 0.04, text.z], [text.width * 1.9, 0.02, text.depth]);
    mesh(this.textbookOpen, boxGeometry, materials.blue, [text.x, text.height - 0.05, text.z], [text.width * 2, 0.012, text.depth + 0.02]);
    for (let i = 0; i < 4; i++) mesh(this.textbookOpen, boxGeometry, M.ink, [text.x - 0.25 + (i % 2) * 0.36, text.height - 0.028, text.z - 0.06 + Math.floor(i / 2) * 0.08], [0.2, 0.004, 0.012]);
    g('study').add(this.textbookOpen);
    this.drawing = this.makePicture(0);
    this.drawing.position.set(drawing.x, drawing.height - 0.02, drawing.z);
    g('study').add(this.drawing);
    for (let i = 0; i < 3; i++) {
      const frame = this.makePicture(i, true);
      frame.position.set(-1.6 + i * 1.6, 1.25, -9.9);
      frame.visible = false; this.pinned.push(frame); g('sitting').add(frame);
    }
    this.heldPicture = this.makePicture(1); this.heldPicture.rotation.x = -Math.PI / 2 + 0.25;
    this.heldBasket = this.makeBasket(); this.heldMeal = this.makePlate(true);
    this.heldPencil = mesh(this.held, boxGeometry, M.tomato, [0, 0, 0], [0.015, 0.015, 0.16]);
    this.book = new THREE.Group();
    // Blue: the study clue counts red books, so the book in the player's hands is never red.
    mesh(this.book, boxGeometry, BOOK_MATERIALS.blue, [0, 0, 0], [0.4, 0.02, 0.28]);
    mesh(this.book, boxGeometry, M.paper, [0, 0.015, 0], [0.38, 0.02, 0.26]);
    this.bookPage = mesh(this.book, boxGeometry, M.paper, [0, 0.03, 0], [0.18, 0.005, 0.25]);
    this.held.add(this.heldPicture, this.heldBasket, this.heldMeal, this.book);
    // Aquarium: goldfish, rising bubbles, glass dirt, tools on the cabinet.
    this.fishBodies = new THREE.InstancedMesh(ballGeometry, M.fish, 4);
    this.fishTails = new THREE.InstancedMesh(boxGeometry, M.fish, 4);
    for (const fish of [this.fishBodies, this.fishTails]) { fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage); fish.frustumCulled = false; g('aquarium').add(fish); }
    for (let i = 0; i < 4; i++) this.fishPrev.push(new THREE.Vector3(10.95, 1, 3.2));
    this.bubbles = this.instanced(materials.white, ballGeometry, 6, g('aquarium'));
    this.flakes = this.instanced(materials.gold, boxGeometry, 8, g('aquarium'));
    const tank = obj('aquarium');
    mesh(g('aquarium'), boxGeometry, this.dirtMaterial, [tank.x - tank.width / 2 - 0.006, 1.075, tank.z], [0.004, 0.72, tank.depth - 0.02]);
    mesh(g('aquarium'), boxGeometry, this.dirtMaterial, [tank.x, 1.075, tank.z + tank.depth / 2 + 0.006], [tank.width - 0.02, 0.72, 0.004]);
    const food = obj('fishfood'), net = obj('net'), sponge = obj('sponge');
    this.shelfFood = mesh(g('aquarium'), cylinder, materials.gold, [food.x, food.height - 0.08, food.z], [0.1, 0.16, 0.1]);
    this.shelfSponge = mesh(g('aquarium'), boxGeometry, M.yellow, [sponge.x, sponge.height - 0.03, sponge.z], [0.14, 0.05, 0.1]);
    this.shelfNet = this.makeNet(); this.shelfNet.position.set(net.x, net.height - 0.07, net.z); this.shelfNet.rotation.set(0, 0, Math.PI / 2 - 0.1); g('aquarium').add(this.shelfNet);
    this.net = this.makeNet(); this.sponge = mesh(this.held, boxGeometry, M.yellow, [0, 0, 0], [0.12, 0.08, 0.06]);
    this.foodCan = mesh(this.held, cylinder, materials.gold, [0, 0, 0], [0.09, 0.14, 0.09]);
    this.held.add(this.net);
    // Greenhouse
    const tom = obj('tomato'), car = obj('carrot'), pots = obj('pots'), canSpot = obj('can');
    this.tomatoes = this.instanced(M.tomato, ballGeometry, 3, g('greenhouse'));
    for (const [i, [px, py, pz]] of [[0.24, 0.8, 0.2], [-0.2, 1.0, 0.12], [0.15, 1.2, -0.18]].entries()) { this.m.makeScale(0.08, 0.075, 0.08).setPosition(tom.x + px, py, tom.z + pz); this.tomatoes.setMatrixAt(i, this.m); }
    this.overgrowth = new THREE.Group();
    for (const [px, py, pz, rz] of [[0.42, 1.05, 0.1, -0.7], [-0.35, 1.25, 0.25, 0.6], [0.3, 1.4, -0.3, -0.4]]) {
      const leaf = mesh(this.overgrowth, ballGeometry, M.leafLight, [tom.x + px, py, tom.z + pz], [0.26, 0.06, 0.12]); leaf.rotation.z = rz;
    }
    g('greenhouse').add(this.overgrowth);
    // Until the gardener is back, the tomato plant hangs brown and dry over its green leaves.
    this.wilted = new THREE.Group();
    const dry = new THREE.MeshLambertMaterial({ color: 0x8a7343 });
    for (const [px, py, pz, r] of [[0.15, 0.7, 0.1, 0.26], [-0.12, 0.88, -0.1, 0.28], [0.08, 1.05, -0.05, 0.24], [-0.05, 0.55, 0.18, 0.21]]) mesh(this.wilted, ballGeometry, dry, [tom.x + px, py, tom.z + pz], [r, r * 0.55, r]);
    const stem = mesh(this.wilted, boxGeometry, dry, [tom.x + 0.05, 0.95, tom.z], [0.07, 0.9, 0.07]); stem.rotation.z = -0.35;
    bake(this.wilted);
    g('greenhouse').add(this.wilted);
    const corn = obj('corn');
    this.cobs = this.instanced(horrorMaterials.corn, ballGeometry, 3, g('greenhouse'));
    for (const [i, [dx, dz]] of [[-0.2, -0.1], [0.18, -0.12], [0, 0.18]].entries()) { this.m.makeScale(0.06, 0.15, 0.06).setPosition(corn.x + dx + 0.07, 0.95 + i * 0.12, corn.z + dz + 0.04); this.cobs.setMatrixAt(i, this.m); }
    this.heldFlower = new THREE.Group();
    mesh(this.heldFlower, boxGeometry, M.leaf, [0, 0.12, 0], [0.02, 0.26, 0.02]);
    for (let i = 0; i < 3; i++) flowerHead(this.heldFlower, i).visible = false;
    this.held.add(this.heldFlower);
    this.carrots = this.instanced(M.carrot, cone, 3, g('greenhouse'));
    this.carrotTops = this.instanced(M.leafLight, cone, 3, g('greenhouse'));
    for (let i = 0; i < 3; i++) {
      const cz = car.z - 0.4 + i * 0.4;
      this.m.compose(this.v.set(car.x, 0.29, cz), this.q.setFromEuler(this.e.set(Math.PI, 0, 0)), this.s.set(0.1, 0.1, 0.1)); this.carrots.setMatrixAt(i, this.m);
      this.m.makeScale(0.12, 0.22, 0.12).setPosition(car.x, 0.42, cz); this.carrotTops.setMatrixAt(i, this.m);
    }
    for (const oz of [-0.7, 0, 0.7]) {
      const plant = new THREE.Group();
      plant.position.set(pots.x, pots.height + 0.03, pots.z + oz);
      mesh(plant, boxGeometry, M.leaf, [0, 0.12, 0], [0.025, 0.24, 0.025]);
      mesh(plant, ballGeometry, M.leafLight, [0.05, 0.17, 0], [0.07, 0.025, 0.035]);
      mesh(plant, ballGeometry, M.leafLight, [-0.05, 0.22, 0], [0.07, 0.025, 0.035]);
      bake(plant);
      flowerHead(plant, this.potPlants.length);
      plant.visible = false; this.potPlants.push(plant); g('greenhouse').add(plant);
    }
    this.floorCan = this.makeCan(); bake(this.floorCan); this.floorCan.position.set(canSpot.x, 0, canSpot.z); g('greenhouse').add(this.floorCan);
    this.can = this.makeCan(); this.held.add(this.can);
    this.drops = this.instanced(M.drop, boxGeometry, 10, this.held);
    this.scissors = new THREE.Group();
    for (const side of [-1, 1]) { const blade = mesh(this.scissors, boxGeometry, M.steel, [side * 0.02, 0, 0.05], [0.02, 0.012, 0.16]); blade.name = side < 0 ? 'a' : 'b'; }
    this.held.add(this.scissors);
    this.homeBasket = this.makeBasket(); this.homeBasket.position.set(obj('basket').x, 0, obj('basket').z); g('greenhouse').add(this.homeBasket);
    this.pickedVeg = mesh(this.held, ballGeometry, M.tomato, [0, 0, 0], [0.08, 0.075, 0.08]);
    // Music room
    const radio = obj('radio'), stand = obj('guitar');
    this.radioLight = mesh(g('music'), boxGeometry, materials.gold, [radio.x - 0.15, 0.99, radio.z + 0.06], [0.08, 0.04, 0.04]);
    for (let i = 0; i < 3; i++) { const n = this.makeNote(); g('music').add(n); this.notes.push(n); }
    this.standGuitar = this.makeGuitar(); this.standGuitar.position.set(stand.x, 0.5, stand.z); this.standGuitar.rotation.set(0.12, Math.PI / 2 - 0.5, 0); this.standGuitar.scale.setScalar(1.5); g('music').add(this.standGuitar);
    this.guitar = this.makeGuitar(); this.guitar.scale.setScalar(1.5); this.held.add(this.guitar);
    this.sticks = new THREE.Group();
    for (const side of [-1, 1]) { const stick = mesh(this.sticks, boxGeometry, materials.wood, [0, 0, 0], [0.02, 0.02, 0.3]); stick.name = side < 0 ? 'l' : 'r'; }
    this.held.add(this.sticks);
    // Kitchen
    const board = obj('board'), bowl = obj('mixing-bowl'), stove = obj('stove'), fridge = obj('fridge');
    this.boardVeg = new THREE.Group();
    mesh(this.boardVeg, ballGeometry, M.tomato, [board.x + 0.05, 0.98, board.z - 0.12], [0.08, 0.075, 0.08]);
    const carrot = mesh(this.boardVeg, cone, M.carrot, [board.x + 0.05, 0.96, board.z + 0.12], [0.07, 0.24, 0.07]); carrot.rotation.x = Math.PI / 2;
    g('kitchen').add(this.boardVeg);
    this.boardSlices = this.instanced(M.tomato, cylinder, 8, g('kitchen'));
    for (let i = 0; i < 8; i++) { this.m.makeScale(0.07, 0.015, 0.07).setPosition(board.x + 0.05 + (i % 2) * 0.09 - 0.04, 0.94, board.z - 0.2 + Math.floor(i / 2) * 0.12); this.boardSlices.setMatrixAt(i, this.m); }
    this.bowlMix = mesh(g('kitchen'), cylinder, M.cream, [bowl.x + 0.05, 1.065, bowl.z], [0.37, 0.02, 0.37]);
    this.bowlBits = this.instanced(M.carrot, boxGeometry, 6, g('kitchen'));
    this.pan = new THREE.Group();
    this.pan.position.set(stove.x + 0.05, 0.93, stove.z - 0.3);
    mesh(this.pan, cylinder, M.black, [0, 0.02, 0], [0.36, 0.04, 0.36]);
    mesh(this.pan, boxGeometry, M.black, [0.3, 0.03, 0], [0.25, 0.025, 0.04]);
    this.panFood = mesh(this.pan, cylinder, M.meal, [0, 0.05, 0], [0.28, 0.03, 0.28]);
    g('kitchen').add(this.pan);
    this.flames = this.instanced(M.flame, cone, 5, g('kitchen'));
    this.steam = this.instanced(M.steam, ballGeometry, 5, g('kitchen'));
    this.plate = this.makePlate(false); g('kitchen').add(this.plate);
    this.plateMeal = this.plate.getObjectByName('meal') as THREE.Group;
    this.plateDirt = this.plate.getObjectByName('dirt') as THREE.Mesh;
    this.cup = new THREE.Group();
    mesh(this.cup, cylinder, M.glass, [0, 0.06, 0], [0.08, 0.12, 0.08]);
    this.cupJuice = mesh(this.cup, cylinder, M.juice, [0, 0.05, 0], [0.07, 0.1, 0.07]);
    this.cup.position.set(obj('cup').x, 0.75, obj('cup').z);
    g('kitchen').add(this.cup);
    this.fridgeDoor = new THREE.Group();
    this.fridgeDoor.position.set(fridge.x + fridge.width / 2 + 0.02, 0, fridge.z + fridge.depth / 2);
    mesh(this.fridgeDoor, boxGeometry, M.fridge, [0, fridge.height / 2, -fridge.depth / 2], [0.04, fridge.height - 0.04, fridge.depth]);
    mesh(this.fridgeDoor, boxGeometry, materials.trim, [0.03, fridge.height * 0.5, -fridge.depth + 0.12], [0.03, 0.5, 0.04]);
    g('kitchen').add(this.fridgeDoor);
    this.knife = mesh(this.held, boxGeometry, M.steel, [0, 0, 0], [0.015, 0.05, 0.22]);
    this.spoon = mesh(this.held, boxGeometry, materials.wood, [0, 0, 0], [0.025, 0.3, 0.025]);
    this.sprays = this.instanced(M.drop, boxGeometry, 8, g('kitchen'));
  }

  private instanced(material: THREE.Material, geometry: THREE.BufferGeometry, count: number, parent: THREE.Object3D) {
    const result = new THREE.InstancedMesh(geometry, material, count);
    result.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    result.frustumCulled = false;
    parent.add(result);
    return result;
  }
  /** Three recognisable pictures: a sun over a house, a smiling dog face, a flower. Lies flat; upright when pinned. */
  private makePicture(design: number, upright = false): THREE.Group {
    const group = new THREE.Group(), face = new THREE.Group();
    group.add(face);
    if (upright) { face.rotation.x = Math.PI / 2; mesh(group, boxGeometry, materials.darkWood, [0, 0, -0.012], [0.48, 0.38, 0.015]); }
    mesh(face, boxGeometry, M.paper, [0, 0, 0], [0.42, 0.006, 0.32]);
    const dot = (material: THREE.Material, x: number, z: number, w: number, d: number) => mesh(face, boxGeometry, material, [x, 0.005, z], [w, 0.004, d]);
    const kind = design % 3;
    if (kind === 0) {
      dot(M.yellow, 0.12, -0.08, 0.08, 0.08); dot(M.tomato, -0.06, 0.02, 0.16, 0.06); dot(materials.blue, -0.06, 0.08, 0.12, 0.08); dot(M.leaf, 0, 0.14, 0.4, 0.03);
    } else if (kind === 1) {
      dot(M.carrot, 0, 0, 0.18, 0.16); dot(M.ink, -0.04, -0.03, 0.025, 0.025); dot(M.ink, 0.04, -0.03, 0.025, 0.025); dot(materials.darkWood, -0.1, -0.08, 0.05, 0.1); dot(materials.darkWood, 0.1, -0.08, 0.05, 0.1); dot(M.tomato, 0, 0.04, 0.06, 0.02);
    } else {
      dot(M.leaf, 0, 0.06, 0.02, 0.16); for (const [x, z] of [[0, -0.1], [-0.05, -0.05], [0.05, -0.05], [0, 0]]) dot(M.purple, x, z - 0.02, 0.05, 0.05); dot(M.yellow, 0, -0.07, 0.04, 0.04);
    }
    return group;
  }
  private makeBasket(): THREE.Group {
    const group = new THREE.Group();
    mesh(group, cylinder, materials.wood, [0, 0.12, 0], [0.42, 0.24, 0.32]);
    mesh(group, boxGeometry, materials.darkWood, [0, 0.3, 0], [0.03, 0.12, 0.3]);
    for (let i = 0; i < 6; i++) { const veg = mesh(group, ballGeometry, i % 2 ? M.carrot : M.tomato, [-0.1 + (i % 3) * 0.1, 0.26, -0.05 + Math.floor(i / 3) * 0.1], [0.06, 0.05, 0.06]); veg.name = `veg${i}`; }
    return group;
  }
  private makePlate(held: boolean): THREE.Group {
    const group = new THREE.Group();
    mesh(group, cylinder, M.paper, [0, 0.01, 0], [0.3, 0.02, 0.3]);
    const meal = new THREE.Group(); meal.name = 'meal';
    mesh(meal, ballGeometry, M.meal, [0, 0.04, 0], [0.11, 0.05, 0.11]);
    for (const [x, z, m, name] of [[-0.05, 0.04, M.tomato, 'tomato'], [0.05, -0.03, M.carrot, 'carrot'], [0.02, 0.06, horrorMaterials.corn, 'corn'], [-0.03, -0.05, M.leafLight, 'garden']] as const) {
      const bit = mesh(meal, boxGeometry, m, [x, 0.08, z], [0.04, 0.03, 0.04]); bit.name = name === 'garden' ? 'garden' : `bit-${name}`;
    }
    group.add(meal);
    if (!held) { const dirt = mesh(group, cylinder, M.dirty, [0.02, 0.022, 0.01], [0.14, 0.005, 0.1]); dirt.name = 'dirt'; }
    return group;
  }
  private makeNet(): THREE.Group {
    const group = new THREE.Group();
    mesh(group, boxGeometry, materials.wood, [0, 0, 0.2], [0.02, 0.02, 0.4]);
    mesh(group, new THREE.TorusGeometry(0.08, 0.008, 4, 12), M.steel, [0, 0, -0.06], [1, 1, 1]).rotation.x = Math.PI / 2;
    mesh(group, ballGeometry, materials.white, [0, -0.04, -0.06], [0.075, 0.05, 0.075]);
    const fish = mesh(group, ballGeometry, M.fish, [0, -0.02, -0.06], [0.045, 0.03, 0.025]); fish.name = 'fish';
    return group;
  }
  private makeCan(): THREE.Group {
    const group = new THREE.Group();
    mesh(group, cylinder, M.leaf, [0, 0.12, 0], [0.18, 0.22, 0.18]);
    const spout = mesh(group, boxGeometry, M.leaf, [0, 0.2, 0.15], [0.03, 0.03, 0.2]); spout.rotation.x = -0.5;
    mesh(group, boxGeometry, M.leaf, [0, 0.26, -0.06], [0.02, 0.1, 0.12]);
    return group;
  }
  private makeGuitar(): THREE.Group {
    const group = new THREE.Group();
    mesh(group, ballGeometry, materials.wood, [0, -0.12, 0], [0.16, 0.16, 0.05]);
    mesh(group, ballGeometry, materials.wood, [0, 0.04, 0], [0.12, 0.11, 0.05]);
    mesh(group, cylinder, M.black, [0, -0.08, 0.04], [0.06, 0.01, 0.06]).rotation.x = Math.PI / 2;
    mesh(group, boxGeometry, materials.darkWood, [0, 0.33, 0], [0.04, 0.42, 0.025]);
    mesh(group, boxGeometry, materials.darkWood, [0, 0.57, 0], [0.06, 0.08, 0.03]);
    return group;
  }
  private makeNote(): THREE.Group {
    const group = new THREE.Group();
    mesh(group, ballGeometry, M.purple, [-0.05, 0, 0], [0.06, 0.045, 0.03]);
    mesh(group, boxGeometry, M.purple, [0, 0.11, 0], [0.025, 0.22, 0.02]);
    mesh(group, boxGeometry, M.purple, [0.05, 0.2, 0], [0.11, 0.025, 0.02]);
    return group;
  }
  /** Place a held thing between both hands (or in the right hand), turned with the player. */
  private hold(item: THREE.Object3D, facing: number, both = true, lift = 0) {
    const right = this.hands(1, this.v);
    if (both) { this.hands(0, this.w); right.add(this.w).multiplyScalar(0.5); }
    item.position.set(right.x, right.y + lift, right.z);
    item.rotation.set(0, facing, 0);
    item.visible = true;
  }

  update(view: PropView) {
    const { player: p, timeline, time, rooms } = view;
    const clip = timeline && timeline.phase !== 'approach' ? p.clip : '';
    const progress = timeline?.progress ?? 0;
    this.held.children.forEach(child => { child.visible = false; });
    if (view.area === 'study' || view.area === 'sitting') this.updateStudy(view, clip, progress);
    if (view.area === 'aquarium') this.updateAquarium(view, clip, progress);
    if (view.area === 'greenhouse') this.updateGreenhouse(view, clip, progress);
    if (view.area === 'music') this.updateMusic(view, clip, time);
    if (view.area === 'kitchen') this.updateKitchen(view, clip, progress);
    // Carried things stay visible in the hands everywhere.
    if (!clip || /carry-walk|put|show|serve/.test(clip)) {
      if (rooms.carried === 'picture') this.hold(this.heldPicture, p.facing, true, 0.05);
      if (rooms.carried === 'basket') { this.hold(this.heldBasket, p.facing, true, -0.2); this.showVeg(this.heldBasket, rooms.greenhouse.basket); }
      if (rooms.carried === 'meal' || clip === 'carry-walk' || clip === 'put') { this.hold(this.heldMeal, p.facing, true, -0.02); this.showGarden(this.heldMeal, rooms.kitchen.mealGarden, rooms.kitchen.dish); }
    }
    if (clip === 'lift-basket') { this.hold(this.heldBasket, p.facing, true, -0.2); this.showVeg(this.heldBasket, rooms.greenhouse.basket); }
  }
  private showVeg(basket: THREE.Group, count: number) { for (let i = 0; i < 6; i++) basket.getObjectByName(`veg${i}`)!.visible = i < count; }
  /** A dish shows what went into it: a tomato, carrot or corn piece on top, and the soup's colour. */
  private showGarden(plate: THREE.Group, garden: boolean, dish?: readonly string[]) {
    plate.traverse(child => {
      if (child.name === 'garden') child.visible = garden && !dish?.length;
      if (child.name.startsWith('bit-')) child.visible = !!dish?.includes(child.name.slice(4));
    });
    const soup = plate.getObjectByName('meal')?.children[0] as THREE.Mesh | undefined;
    if (soup) soup.material = dish?.length ? soupMaterial(dish) : M.meal;
  }

  private updateStudy(view: PropView, clip: string, progress: number) {
    const { rooms, player: p, time } = view;
    // Written lines stay on the page; while writing, the newest line grows from left to right.
    const writing = clip === 'desk-write' || clip === 'desk-study';
    const total = rooms.study.lines, growing = writing ? Math.min(5, progress >= 0.3 ? total - 1 : total) : -1;
    const note = obj('notebook'), grow = smooth((progress - 0.2) / 0.6);
    this.notebookLines.count = Math.min(6, growing >= 0 ? growing + 1 : total);
    for (let i = 0; i < this.notebookLines.count; i++) {
      const f = i === growing ? Math.max(0.01, grow) : 1;
      this.m.makeScale(0.22 * f, 0.004, 0.012).setPosition(note.x - 0.01 - 0.11 * (1 - f), note.height - 0.005, note.z - 0.09 + i * 0.035);
      this.notebookLines.setMatrixAt(i, this.m);
    }
    this.notebookLines.instanceMatrix.needsUpdate = true;
    this.textbookOpen.visible = clip === 'desk-study'; this.textbookClosed.visible = !this.textbookOpen.visible;
    // The drawing appears while drawing, then stays on the desk until it is picked up.
    const drawingNow = clip === 'desk-draw';
    this.drawing.visible = rooms.study.picture === 'desk' || drawingNow;
    if (drawingNow) {
      this.drawing.scale.set(1, 1, Math.max(0.05, smooth((progress - 0.15) / 0.65)));
      if (progress < 0.2) this.redesign(this.drawing, rooms.study.drawings);
    } else this.drawing.scale.set(1, 1, 1);
    if (rooms.study.picture === 'desk' && !drawingNow) this.redesign(this.drawing, rooms.study.drawings - 1);
    this.redesign(this.heldPicture, rooms.study.drawings - 1);
    this.pinned.forEach((frame, i) => { frame.visible = i < rooms.study.pinned; });
    if (/desk-write|desk-draw|desk-study/.test(clip)) { this.hold(this.heldPencil, p.facing, false); this.heldPencil.material = clip === 'desk-draw' ? [M.tomato, materials.blue, M.leaf][Math.floor(time) % 3] : M.ink; this.heldPencil.rotation.x = 0.9; }
    if (clip === 'read-book') {
      this.hold(this.book, p.facing, true, 0.02);
      this.book.rotation.x = 0.5;
      const flip = (time * 0.5) % 1;
      this.bookPage.position.x = 0.1 - smooth(flip * 2) * 0.2; this.bookPage.position.y = 0.03 + Math.sin(Math.min(1, flip * 2) * Math.PI) * 0.12;
    }
    if (clip === 'show') this.hold(this.heldPicture, p.facing, true, 0.08);
  }
  private designShown = new WeakMap<THREE.Group, number>();
  /** Swap the picture's design (sun and house, dog, flower) by rebuilding its face once per change. */
  private redesign(group: THREE.Group, design: number) {
    const wanted = ((design % 3) + 3) % 3;
    if (this.designShown.get(group) === wanted) return;
    this.designShown.set(group, wanted);
    const fresh = this.makePicture(wanted);
    const face = group.children[0] as THREE.Group;
    face.clear(); (fresh.children[0] as THREE.Group).children.slice().forEach(child => face.add(child));
  }

  private updateAquarium(view: PropView, clip: string, progress: number) {
    const { rooms, time, player: p } = view;
    const tank = obj('aquarium'), cx = tank.x, cz = tank.z;
    const fed = time - rooms.aquarium.fedAt;
    const netHead = this.w;
    const netting = clip === 'net';
    if (netting) {
      this.hold(this.net, p.facing, true, 0.04);
      this.net.rotation.set(-0.5 + (progress < 0.45 ? smooth(progress / 0.3) * 0.9 : progress < 0.75 ? 1.4 : 0.6), p.facing + Math.PI, 0);
      this.net.updateMatrixWorld(true);
      this.net.getObjectByName('fish')!.visible = progress > 0.4 && progress < 0.8;
      this.net.getObjectByName('fish')!.getWorldPosition(netHead);
    }
    for (let i = 0; i < 4; i++) {
      const a = time * (0.45 + i * 0.08) + i * 1.7;
      const target = this.v.set(cx + Math.sin(a * 1.3 + i) * 0.24, 1.0 + Math.sin(a * 2 + i) * 0.14, cz + Math.cos(a) * 1.0);
      if (clip === 'peer') target.lerp(this.s.set(cx - tank.width / 2 + 0.1, 1.05 + i * 0.05, p.z + (i - 1.5) * 0.12), 0.75);
      if (fed < 6) target.lerp(this.s.set(cx - 0.12 + (i - 1.5) * 0.05, 1.28, cz - 0.3 + i * 0.15), Math.min(1, fed) * (1 - Math.max(0, fed - 5)));
      if (netting && i === 0 && progress > 0.3 && progress < 0.8) target.copy(netHead);
      const prev = this.fishPrev[i];
      const d = this.s.subVectors(target, prev);
      const heading = d.lengthSq() > 1e-6 ? Math.atan2(d.x, d.z) : 0;
      prev.lerp(target, 0.12);
      const hidden = netting && i === 0 && progress > 0.4 && progress < 0.8;
      this.m.compose(prev, this.q.setFromEuler(this.e.set(0, heading, 0)), this.s.set(hidden ? 0.001 : 0.045, 0.035, 0.08));
      this.fishBodies.setMatrixAt(i, this.m);
      const wag = Math.sin(time * 10 + i) * 0.4;
      this.tail.set(prev.x - Math.sin(heading) * 0.09, prev.y, prev.z - Math.cos(heading) * 0.09);
      this.m.compose(this.tail, this.q.setFromEuler(this.e.set(0, heading + wag, 0)), this.s.set(hidden ? 0.001 : 0.01, 0.05, 0.05));
      this.fishTails.setMatrixAt(i, this.m);
    }
    this.fishBodies.instanceMatrix.needsUpdate = true; this.fishTails.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 6; i++) {
      const rise = (time * 0.35 + i / 6) % 1;
      this.m.makeScale(0.015, 0.015, 0.015).setPosition(cx + 0.18 - (i % 2) * 0.05, 0.78 + rise * 0.55, cz - 0.15 + (i % 3) * 0.04);
      this.bubbles.setMatrixAt(i, this.m);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;
    this.flakes.visible = fed < 5 || clip === 'feed-fish';
    if (this.flakes.visible) {
      for (let i = 0; i < 8; i++) {
        const sink = clip === 'feed-fish' ? Math.max(0, (progress - 0.4) * 1.5) : Math.min(1, fed / 4);
        this.m.makeScale(0.02, 0.006, 0.02).setPosition(cx - 0.15 + (i % 4) * 0.06, 1.33 - sink * 0.15 - (i % 3) * 0.02, cz - 0.3 + Math.floor(i / 4) * 0.2 + (i % 3) * 0.05);
        this.flakes.setMatrixAt(i, this.m);
      }
      this.flakes.instanceMatrix.needsUpdate = true;
    }
    const wiping = clip === 'wipe';
    // Dirty glass hides what stands behind the fish; a little food dirt does not.
    this.dirtMaterial.opacity = Math.min(1, rooms.aquarium.dirt) * (wiping ? 1 - smooth((progress - 0.15) / 0.65) : 1);
    this.shelfFood.visible = clip !== 'feed-fish'; this.shelfSponge.visible = !wiping; this.shelfNet.visible = !netting;
    if (clip === 'feed-fish') { this.hold(this.foodCan, p.facing, false); this.foodCan.rotation.set(0, p.facing, progress > 0.35 && progress < 0.75 ? 1.9 : 0.3); }
    if (wiping) this.hold(this.sponge, p.facing, false);
  }

  private updateGreenhouse(view: PropView, clip: string, progress: number) {
    const { rooms, time, player: p, timeline } = view;
    const gh = rooms.greenhouse;
    this.tomatoes.count = gh.tomatoSick ? 0 : gh.tomato;
    this.wilted.visible = !!gh.tomatoSick;
    this.cobs.count = gh.corn ?? 3;
    const flower = rooms.carried as string === 'flower' ? rooms.carriedFlower : null;
    this.heldFlower.visible = !!flower;
    if (flower) {
      this.heldFlower.children.slice(1).forEach((head, i) => { head.visible = ['red', 'blue', 'yellow'][i] === flower; });
      this.hold(this.heldFlower, p.facing, false, 0.05);
      this.heldFlower.rotation.set(-0.3, p.facing, 0);
    }
    const picking = (clip === 'pick' || clip === 'pull-carrot') && progress > 0.45 && progress < 0.85;
    this.carrots.count = this.carrotTops.count = gh.carrot;
    this.overgrowth.visible = !gh.trimmed || (clip === 'snip' && progress < 0.5);
    if (clip === 'snip' && progress >= 0.5) {
      this.overgrowth.visible = progress < 0.85;
      this.overgrowth.children.forEach((leaf, i) => { leaf.position.y = [1.05, 1.25, 1.4][i] - smooth((progress - 0.5) / 0.35) * 0.9; });
    } else this.overgrowth.children.forEach((leaf, i) => { leaf.position.y = [1.05, 1.25, 1.4][i]; });
    // Plants in pots grow quickly from a seed to leaves (and to a flower once watered).
    this.potPlants.forEach((plant, i) => {
      const stage = gh.pots[i];
      plant.visible = stage > 0;
      const age = i === gh.growPot ? time - gh.growAt : 9;
      const grow = 0.1 + 0.9 * smooth(age / 1.6);
      plant.scale.setScalar(stage >= 2 ? grow * (stage === 3 ? 1.35 : 1) : 0.3);
      plant.getObjectByName('flower')!.visible = stage === 3;
      // The yellow bloom nods slightly, as if something in the room were watching it.
      plant.rotation.z = stage === 3 ? Math.sin(time * 1.3 + i) * 0.06 : 0;
    });
    const happy = time - gh.wateredAt < 2.5 ? Math.sin((time - gh.wateredAt) * 8) * 0.04 * (1 - (time - gh.wateredAt) / 2.5) : 0;
    this.overgrowth.scale.set(1, 1 + happy, 1);
    const watering = clip === 'water';
    this.floorCan.visible = !watering;
    this.drops.visible = watering && progress > 0.25 && progress < 0.8;
    if (watering) {
      this.hold(this.can, p.facing, false, -0.15);
      this.can.rotation.set(progress > 0.25 && progress < 0.8 ? 0.7 : 0.1, p.facing, 0);
      const sin = Math.sin(p.facing), cos = Math.cos(p.facing);
      for (let i = 0; i < 10; i++) {
        const fall = (time * 2.2 + i / 10) % 1;
        this.m.makeScale(0.018, 0.04, 0.018).setPosition(this.can.position.x + sin * (0.3 + fall * 0.12) + Math.sin(i * 3) * 0.03, this.can.position.y + 0.05 - fall * 0.7, this.can.position.z + cos * (0.3 + fall * 0.12) + Math.cos(i * 5) * 0.03);
        this.drops.setMatrixAt(i, this.m);
      }
      this.drops.instanceMatrix.needsUpdate = true;
    }
    if (clip === 'snip') {
      this.hold(this.scissors, p.facing, false);
      const open = Math.abs(Math.sin(time * 16)) * 0.4;
      this.scissors.getObjectByName('a')!.rotation.y = open; this.scissors.getObjectByName('b')!.rotation.y = -open;
    }
    if (picking) { this.hold(this.pickedVeg, p.facing, false); this.pickedVeg.material = timeline?.target === 'carrot' ? M.carrot : M.tomato; }
    this.homeBasket.visible = gh.basketHome && clip !== 'lift-basket';
    this.showVeg(this.homeBasket, gh.basket);
  }

  private updateMusic(view: PropView, clip: string, time: number) {
    const { rooms, player: p } = view;
    const on = rooms.music.radio;
    const radio = obj('radio');
    this.radioLight.material = on ? materials.gold : M.black;
    this.notes.forEach((note, i) => {
      const rise = (time * 0.4 + i / 3) % 1;
      note.visible = on;
      note.position.set(radio.x + Math.sin(time + i * 2) * 0.25 + rise * 0.6, 1.1 + rise * 1.1, radio.z + 0.2 + i * 0.15);
      note.scale.setScalar(rise < 0.15 ? rise / 0.15 : 1 - Math.max(0, rise - 0.8) * 5);
    });
    const strumming = clip === 'guitar';
    this.standGuitar.visible = !strumming;
    if (strumming) {
      this.hold(this.guitar, p.facing, true, -0.05);
      this.guitar.rotation.set(0, p.facing + Math.PI / 2, 1.1);
    }
    if (clip === 'drum') {
      this.sticks.visible = true;
      this.hands(0, this.v); this.hands(1, this.w);
      const l = this.sticks.getObjectByName('l')!, r = this.sticks.getObjectByName('r')!;
      l.position.copy(this.v); r.position.copy(this.w);
      l.rotation.set(0.6, p.facing, 0); r.rotation.set(0.6, p.facing, 0);
      l.translateZ(0.13); r.translateZ(0.13);
    }
  }

  private updateKitchen(view: PropView, clip: string, progress: number) {
    const { rooms, time, player: p } = view;
    const k = rooms.kitchen, bowl = obj('mixing-bowl'), stove = obj('stove');
    const chopping = clip === 'chop';
    const cutNow = chopping ? progress > 0.5 : k.veg === 'cut';
    this.boardVeg.visible = !cutNow;
    this.boardSlices.visible = cutNow;
    this.boardSlices.count = chopping ? Math.max(1, Math.floor(smooth((progress - 0.5) / 0.4) * 8)) : 8;
    this.boardSlices.material = k.garden ? M.carrot : M.tomato;
    // Washed vegetables shine; garden vegetables add more on the board.
    (this.boardVeg.children[0] as THREE.Mesh).material = k.veg === 'washed' ? materials.red : M.tomato;
    // The bowl fills and swirls while mixing.
    const stirring = clip === 'stir';
    this.bowlMix.visible = k.bowl === 'mixed' || stirring;
    this.bowlBits.visible = this.bowlMix.visible && (k.bowlVeg || (stirring && k.veg === 'cut'));
    if (this.bowlBits.visible) {
      for (let i = 0; i < 6; i++) {
        const a = (stirring ? time * 5 : 0) + i * 1.05;
        this.m.makeScale(0.03, 0.015, 0.03).setPosition(bowl.x + 0.05 + Math.cos(a) * 0.1, 1.08, bowl.z + Math.sin(a) * 0.1);
        this.bowlBits.setMatrixAt(i, this.m);
      }
      this.bowlBits.instanceMatrix.needsUpdate = true;
    }
    this.bowlMix.rotation.y = stirring ? time * 5 : 0;
    // Cooking: flames under the pan, food sizzling in it, steam rising.
    const cooking = clip === 'cook' && progress < 0.6;
    this.panFood.visible = cooking && progress > 0.15;
    this.panFood.scale.y = 1 + Math.abs(Math.sin(time * 20)) * 0.3;
    this.pan.position.y = 0.93 + (cooking ? Math.abs(Math.sin(time * 9)) * 0.015 : 0);
    this.flames.visible = this.steam.visible = cooking;
    if (cooking) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26;
        this.m.makeScale(0.05, 0.08 + Math.abs(Math.sin(time * 15 + i)) * 0.05, 0.05).setPosition(stove.x + 0.05 + Math.cos(a) * 0.11, 0.94, stove.z - 0.3 + Math.sin(a) * 0.11);
        this.flames.setMatrixAt(i, this.m);
        const rise = (time * 0.7 + i / 5) % 1;
        this.m.makeScale(0.06 + rise * 0.06, 0.06 + rise * 0.06, 0.06 + rise * 0.06).setPosition(stove.x + 0.05 + Math.sin(i * 2 + time) * 0.06, 1.05 + rise * 0.7, stove.z - 0.3);
        this.steam.setMatrixAt(i, this.m);
      }
      this.flames.instanceMatrix.needsUpdate = true; this.steam.instanceMatrix.needsUpdate = true;
    }
    // Plate on the table: bread only, a cooked meal, or crumbs; away when carried.
    const plate = obj('plate');
    this.plate.position.set(plate.x, 0.76, plate.z);
    this.plate.visible = k.plate !== 'carried' && !(clip === 'carry-walk' || clip === 'put');
    this.plateMeal.visible = k.plate === 'cooked' && !(clip === 'eat-seat' && progress > 0.75);
    if (clip === 'eat-seat' && k.plate === 'cooked') this.plateMeal.scale.setScalar(1 - smooth((progress - 0.15) / 0.6) * 0.8); else this.plateMeal.scale.setScalar(1);
    this.showGarden(this.plate, k.mealGarden, k.dish);
    this.plateDirt.visible = k.plate === 'dirty';
    const pickingUp = clip === 'reach' && !['open', 'drop'].includes(view.timeline?.verb ?? '') && progress > 0.4;
    if (clip === 'serve' || pickingUp) { this.hold(this.heldMeal, p.facing, true); this.showGarden(this.heldMeal, k.mealGarden, k.dish); this.plate.visible = false; }
    // The cup is lifted to drink; the juice level drops and refills.
    // Room groups sit at the origin, so a hand's world position places the cup directly.
    const drinking = clip === 'drink-seat' && progress > 0.25 && progress < 0.9;
    if (drinking) { this.hold(this.cup, p.facing, false, -0.05); this.cup.rotation.set(progress > 0.4 && progress < 0.8 ? -1.1 : 0, p.facing, 0); }
    else { this.cup.rotation.set(0, 0, 0); this.cup.position.set(obj('cup').x, 0.75, obj('cup').z); }
    this.cupJuice.scale.y = Math.max(0.02, k.juice * 0.1);
    this.cupJuice.position.y = 0.01 + k.juice * 0.05;
    // Fridge door swings open for a moment.
    const opened = time - k.fridgeAt;
    this.fridgeDoor.rotation.y += ((opened < 2.2 ? -1.6 : 0) - this.fridgeDoor.rotation.y) * 0.15;
    if (chopping) { this.hold(this.knife, p.facing, false); this.knife.rotation.x = -0.3; }
    if (stirring) { this.hold(this.spoon, p.facing, false, -0.1); this.spoon.rotation.set(0.3, p.facing, 0); }
    if (clip === 'cook' && progress < 0.6) { this.hold(this.spoon, p.facing, false, -0.08); this.spoon.rotation.set(0.9, p.facing, 0); }
    this.sprays.visible = clip === 'wash';
    if (clip === 'wash') {
      const sink = obj('sink');
      for (let i = 0; i < 8; i++) {
        const fall = (time * 2.5 + i / 8) % 1;
        this.m.makeScale(0.015, 0.05, 0.015).setPosition(sink.x - 0.2 + Math.sin(i * 7) * 0.02, 1.17 - fall * 0.28, sink.z + Math.cos(i * 3) * 0.02);
        this.sprays.setMatrixAt(i, this.m);
      }
      this.sprays.instanceMatrix.needsUpdate = true;
      if (k.plate === 'dirty') { this.hold(this.heldMeal, p.facing, true, -0.05); this.heldMeal.getObjectByName('meal')!.visible = false; }
      else { this.hold(this.pickedVeg, p.facing, false); this.pickedVeg.material = M.tomato; }
    } else this.heldMeal.getObjectByName('meal')!.visible = true;
  }
}
