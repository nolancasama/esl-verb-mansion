import * as THREE from 'three';
import type { WorldObject } from '../data/world';
import { ballGeometry, boxGeometry, materials, type RoomBuilder } from './kit';
import { archMaterials as A } from './architecture';
import { finial, spindle, shelving } from './archkit';
import { horrorMaterials as H } from './horror';
import { roomMaterials as R } from './rooms';

/**
 * Furnishings of the redesigned mansion. Every piece is built in its own frame (front = local +z) and turned to the
 * object's `facing`, so a wardrobe or a clock can stand against any wall. Returns false for kinds it does not draw.
 */
const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const F = {
  velvet: lambert(0x6d2231), velvetDark: lambert(0x4c1621), green: lambert(0x2f4a36), stone: lambert(0xb9b2a4), stoneDark: lambert(0x7f786c),
  brass: lambert(0xc49a3a), iron: lambert(0x2b2f33), ember: new THREE.MeshBasicMaterial({ color: 0xff8a3a }), fire: new THREE.MeshBasicMaterial({ color: 0xffc85a }),
  ocean: lambert(0x3d6f96), land: lambert(0x8fae6a), crate: lambert(0xa0773f), crateDark: lambert(0x6e5130), glass: new THREE.MeshLambertMaterial({ color: 0xcfe6ee, transparent: true, opacity: .3, depthWrite: false }),
  marble: lambert(0xe6e1d6), plate: lambert(0xf2efe6), blueware: lambert(0x4f6fa8), jar: new THREE.MeshLambertMaterial({ color: 0x9fd0b8, transparent: true, opacity: .6, depthWrite: false }),
  bedding: lambert(0x8a6a4a), cushion: lambert(0xb8925a), book: [lambert(0x3f6fd1), lambert(0x3f8f4a), lambert(0xf5d04a), lambert(0x8f6cc9), lambert(0xf3ead7), lambert(0x5a3a2a)],
};
export const furnishingMaterials = F;
const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 12);
/** A padded roll lying along local x (sofa arms, crests, cushions). */
const roll = new THREE.CylinderGeometry(.5, .5, 1, 12).rotateZ(Math.PI / 2);

/** A builder in the object's own frame: x across its front, z out of its front, y up from the floor. */
function frame(b: RoomBuilder, o: WorldObject) {
  const f = o.facing ?? 0, c = Math.cos(f), s = Math.sin(f);
  const turned = Math.abs(s) > .5;
  const width = turned ? o.depth : o.width, depth = turned ? o.width : o.depth;
  const at = (x: number, y: number, z: number) => [o.x + x * c + z * s, y, o.z - x * s + z * c];
  return {
    width, depth, height: o.height,
    box: (m: THREE.Material, p: number[], size: number[]) => b.shape(boxGeometry, m, at(p[0], p[1], p[2]), size, f),
    shape: (g: THREE.BufferGeometry, m: THREE.Material, p: number[], size: number[], turn = 0) => b.shape(g, m, at(p[0], p[1], p[2]), size, f + turn),
  };
}

export function buildFurnishing(b: RoomBuilder, o: WorldObject): boolean {
  const k = frame(b, o), w = k.width, d = k.depth, h = k.height;
  switch (o.kind) {
    case 'column': case 'stairs': case 'bolted':
      return true; // drawn by the architecture and the door leaves
    case 'sofa': {
      // A Chesterfield: rolled arms, a buttoned back with a shaped crest, loose seat cushions, a walnut apron on turned feet.
      k.box(F.velvetDark, [0, .27, .02], [w - .06, .2, d - .1]);
      k.box(materials.darkWood, [0, .16, d / 2 - .06], [w - .1, .05, .03]);
      k.box(F.velvet, [0, .6, -d / 2 + .13], [w - .2, .46, .2]);
      k.shape(roll, F.velvet, [0, .84, -d / 2 + .13], [w - .24, .13, .13]);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.shape(ballGeometry, F.velvetDark, [(i - 1.5) * (w - .4) / 3.5 + (j ? (w - .4) / 7 : 0), .52 + j * .14, -d / 2 + .235], [.018, .018, .01]);
      for (const sx of [-1, 1]) {
        k.box(F.velvet, [sx * (w / 2 - .1), .45, .02], [.18, .32, d - .06]);
        k.shape(roll, F.velvet, [sx * (w / 2 - .1), .62, .02], [.12, .12, d - .04], Math.PI / 2);
      }
      for (let i = 0; i < 3; i++) k.shape(roll, F.cushion, [(i - 1) * (w - .38) / 3, .42, .1], [(w - .44) / 3, .09, .46]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.shape(spindle, materials.darkWood, [sx * (w / 2 - .1), 0, sz * (d / 2 - .1)], [.045, .17, .045]);
      return true;
    }
    case 'fireplace': {
      k.box(F.stone, [0, .55, -.05], [w, 1.1, d]);
      k.box(F.stoneDark, [0, 1.15, 0], [w + .2, .1, d + .14]);
      k.box(A.void, [0, .4, d / 2 - .02], [w * .55, .6, .04]);
      k.box(F.ember, [0, .14, d / 2 - .1], [w * .4, .06, .08]);
      for (let i = 0; i < 3; i++) k.shape(ballGeometry, F.fire, [(i - 1) * w * .12, .26 + (i % 2) * .06, d / 2 - .12], [.07, .12 + (i % 2) * .04, .05]);
      k.box(A.gold, [0, 1.6, -d / 2 + .05], [w * .7, .8, .04]);
      k.box(A.night, [0, 1.6, -d / 2 + .08], [w * .6, .7, .02]);
      for (const sx of [-.32, .32]) k.box(A.gold, [sx * w, 1.27, 0], [.06, .18, .06]);
      return true;
    }
    case 'globe':
      b.shape(ballGeometry, F.ocean, [o.x, .82, o.z], [.24, .24, .24]);
      b.shape(ballGeometry, F.land, [o.x + .05, .9, o.z + .08], [.12, .1, .14]);
      b.shape(ballGeometry, F.land, [o.x - .1, .74, o.z - .05], [.1, .08, .1]);
      b.shape(new THREE.TorusGeometry(.29, .015, 4, 20), A.gold, [o.x, .82, o.z], [1, 1, 1], .4);
      b.box(materials.darkWood, [o.x, .3, o.z], [.08, .6, .08]);
      for (const a of [0, 2.1, 4.2]) b.box(materials.darkWood, [o.x + Math.sin(a) * .16, .04, o.z + Math.cos(a) * .16], [.06, .08, .3]);
      return true;
    case 'crate':
      for (const [dx, dy, s] of [[0, 0, 1], [.05, 1, .8]] as const) {
        const size = o.width * s, y = dy ? o.height + size / 2 : size / 2;
        // Slatted packing crates with corner battens and a stencilled band (no letters or digits).
        b.box(F.crateDark, [o.x + dx, y, o.z], [size - .02, size - .02, size - .02]);
        for (let i = 0; i < 4; i++) b.box(F.crate, [o.x + dx, y - size / 2 + size * (i + .5) / 4, o.z], [size, size / 4 - .025, size]);
        for (const ex of [-1, 1]) for (const ez of [-1, 1]) b.box(F.crateDark, [o.x + dx + ex * size * .46, y, o.z + ez * size * .46], [size * .1, size + .01, size * .1]);
        b.box(F.crateDark, [o.x + dx, y + size * .08, o.z + size / 2 + .006], [size * .5, size * .07, .005]);
      }
      return true;
    case 'rack': {
      for (const y of [.05, .7, 1.35, 1.95]) k.box(materials.wood, [0, y, 0], [w, .05, d]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(materials.darkWood, [sx * (w / 2 - .03), h / 2, sz * (d / 2 - .03)], [.05, h, .05]);
      for (const [x, y, s] of [[-.35, .9, .3], [.2, .88, .26], [.4, 1.53, .22], [-.2, 1.5, .28], [.1, .22, .34]]) k.box(F.crate, [x, y, 0], [s, s, Math.min(s, d - .05)]);
      return true;
    }
    case 'oven': {
      k.box(F.iron, [0, h / 2, 0], [w, h, d]);
      k.box(materials.darkWood, [0, h + .02, 0], [w + .06, .05, d + .06]);
      for (const sx of [-.24, .24]) { k.box(lambert(0x3d4248), [sx * w, h * .45, d / 2 + .01], [w * .36, h * .45, .02]); k.box(A.gold, [sx * w, h * .72, d / 2 + .03], [w * .28, .03, .03]); }
      k.box(F.iron, [-w * .3, h + .5, -d / 2 + .15], [.18, 1, .18]);
      for (const sx of [-.2, .2]) b.shape(cylinder, lambert(0x4a4f55), [o.x + sx, h + .04, o.z], [.3, .03, .3]);
      return true;
    }
    case 'statue':
      b.box(F.stoneDark, [o.x, .45, o.z], [o.width, .9, o.depth]);
      b.box(F.stone, [o.x, .92, o.z], [o.width + .08, .06, o.depth + .08]);
      b.box(F.marble, [o.x, 1.2, o.z], [.22, .5, .16]);
      b.shape(ballGeometry, F.marble, [o.x, 1.56, o.z], [.12, .14, .12]);
      for (const sx of [-1, 1]) b.box(F.marble, [o.x + sx * .14, 1.32, o.z + .04], [.06, .3, .06]);
      b.box(F.marble, [o.x, 1.05, o.z], [.26, .25, .18]);
      return true;
    case 'alcove': {
      // A shallow niche in the wall with a heavy curtain drawn half across.
      k.box(A.void, [0, h / 2, -d / 2 + .02], [w - .1, h - .1, .04]);
      for (const sx of [-1, 1]) k.box(A.trimDark, [sx * (w / 2), h / 2, 0], [.12, h, d]);
      k.box(A.trimDark, [0, h, 0], [w + .12, .12, d]);
      for (let i = 0; i < 4; i++) k.box(i % 2 ? F.velvetDark : F.velvet, [-w / 2 + .14 + i * .12, h / 2 - .05, d / 2 - .06], [.14, h - .2, .06]);
      return true;
    }
    case 'dogbed':
      b.shape(cylinder, F.bedding, [o.x, .08, o.z], [o.width, .16, o.depth]);
      b.shape(cylinder, F.cushion, [o.x, .13, o.z], [o.width * .75, .1, o.depth * .7]);
      // Leads and coats on hooks above it, and a pair of garden boots.
      for (const dz of [-.35, 0, .35]) b.box(A.gold, [o.x - .7, 1.6, o.z + dz], [.06, .04, .04]);
      b.box(lambert(0x5d6b3a), [o.x - .7, 1.22, o.z - .35], [.06, .7, .34]);
      b.box(lambert(0x7a3b2a), [o.x - .7, 1.35, o.z + .35], [.04, .5, .04]);
      for (const dz of [.6, .75]) b.box(lambert(0x2f3a2a), [o.x + .1, .16, o.z + dz], [.26, .32, .12]);
      return true;
    case 'thicket': {
      const along = o.width >= o.depth;
      for (let i = 0; i < 7; i++) {
        const t = (i / 6 - .5) * (along ? o.width : o.depth) * .9;
        b.shape(boxGeometry, i % 2 ? H.vine : H.vineDark, along ? [o.x + t, 1.0, o.z] : [o.x, 1.0, o.z + t], [.07, 2.0, .07], (i % 2 ? .3 : -.3));
      }
      for (let i = 0; i < 10; i++) b.shape(new THREE.ConeGeometry(.5, 1, 6), i % 3 ? H.thorn : H.curse, [o.x + (along ? ((i * .37) % 1 - .5) * o.width : 0), .2 + ((i * .61) % 1) * 1.7, o.z + (along ? 0 : ((i * .37) % 1 - .5) * o.depth)], [.07, .14, .07]);
      return true;
    }
    case 'cabinet':
      if (o.id !== 'hall-cabinet') return false;
      // A glazed display case, with a recessed velvet back and a pair of brass pulls.
      shelving(b, o.x - d / 2, o.z, Math.PI / 2, w, h - .14, d - .04, 3);
      k.box(A.curtain, [0, h / 2, -d / 2 + .05], [w - .12, h - .26, .02]);
      k.box(A.trimDark, [0, .12, 0], [w, .24, d]);
      k.box(A.trimDark, [0, h - .07, 0], [w + .06, .14, d + .04]);
      for (const y of [.24, h - .14, h - .035]) k.box(A.gold, [0, y, d / 2], [w + .04, .025, .025]);
      for (const sx of [-1, 0, 1]) k.box(A.stair, [sx * (w / 2 - .036), h / 2, d / 2 - .028], [.07, h - .36, .05]);
      for (const sx of [-1, 1]) {
        k.shape(spindle, A.stair, [sx * (w / 2 - .06), .25, d / 2], [.048, h - .4, .048]);
        k.shape(finial, A.gold, [sx * .08, h * .51, d / 2], [.029, .085, .03]);
      }
      for (const [x, y] of [[-.2, .69], [.2, .69], [0, 1.37]] as const) {
        k.shape(finial, F.blueware, [x, y, -.05], [.11, .24, .11]);
        k.shape(cylinder, A.gold, [x, y + .17, -.05], [.11, .022, .11]);
      }
      k.box(F.glass, [0, h / 2, d / 2 - .045], [w - .1, h - .4, .012]);
      return true;
    case 'shelf':
      if (o.id === 'study-shelf') {
        // A tall bookcase. No red books here: the clue counts the red books in the study.
        k.box(materials.darkWood, [0, h / 2, -d / 2 + .03], [w, h, .06]);
        for (const sx of [-1, 1]) k.box(materials.darkWood, [sx * (w / 2 - .03), h / 2, 0], [.06, h, d]);
        for (let row = 0; row < 5; row++) {
          const y = .1 + row * (h - .2) / 5;
          k.box(materials.darkWood, [0, y, 0], [w - .06, .04, d]);
          for (let i = 0; i < 7; i++) k.box(F.book[(i + row * 3) % F.book.length], [-w / 2 + .17 + i * (w - .3) / 6.5, y + .2, -.03], [.1, .34 - (i % 3) * .04, d * .7]);
        }
        return true;
      }
      if (o.id === 'dresser') {
        k.box(materials.wood, [0, .45, 0], [w, .9, d]);
        k.box(materials.darkWood, [0, .92, 0], [w + .06, .05, d + .06]);
        k.box(materials.wood, [0, 1.5, -d / 2 + .06], [w, 1.1, .1]);
        for (const y of [1.25, 1.65]) k.box(materials.darkWood, [0, y, -d / 2 + .16], [w, .03, .2]);
        for (let i = 0; i < 6; i++) for (const y of [1.36, 1.76]) k.shape(ballGeometry, i % 2 ? F.blueware : F.plate, [-w / 2 + .2 + i * (w - .4) / 5, y, -d / 2 + .14], [.1, .1, .015]);
        return true;
      }
      if (o.id === 'specimen-case') {
        k.box(materials.darkWood, [0, h / 2, -d / 2 + .03], [w, h, .06]);
        for (const sx of [-1, 1]) k.box(materials.darkWood, [sx * (w / 2 - .03), h / 2, 0], [.06, h, d]);
        for (let row = 0; row < 4; row++) {
          const y = .15 + row * .45;
          k.box(materials.darkWood, [0, y, 0], [w - .06, .03, d]);
          for (let i = 0; i < 3; i++) k.shape(cylinder, F.jar, [-w / 3 + i * w / 3, y + .13, 0], [.14, .22, .14]);
        }
        k.box(F.glass, [0, h / 2, d / 2 - .02], [w - .08, h - .1, .02]);
        return true;
      }
      return false;
  }
  return false;
}

/** Wardrobes, cupboards and lockers that may face any wall (the hiding places). */
export function buildCloset(b: RoomBuilder, o: WorldObject): boolean {
  if (!['closet', 'cupboard', 'pantry', 'locker'].includes(o.kind)) return false;
  const k = frame(b, o), w = k.width, d = k.depth, h = k.height;
  if (o.id === 'coat-closet') {
    k.box(A.trimDark, [0, h / 2, -.02], [w, h, d - .04]);
    for (const y of [.08, h - .08]) {
      k.box(A.stair, [0, y, 0], [w + .06, .16, d + .04]);
      k.box(A.gold, [0, y, d / 2 + .02], [w + .06, .025, .025]);
    }
    for (const side of [-1, 1]) {
      k.shape(spindle, A.stair, [side * (w / 2 - .05), .16, d / 2], [.048, h - .32, .048]);
      k.box(A.stair, [side * w / 4, h / 2, d / 2 - .02], [w / 2 - .095, h - .33, .04]);
      for (let i = 0; i < 8; i++) k.box(A.trimDark, [side * w / 4, .76 + i * .12, d / 2], [w / 2 - .16, .06, .03]);
      k.box(A.trimDark, [side * w / 4, .44, d / 2], [w / 2 - .16, .35, .03]);
      k.shape(finial, A.gold, [side * .05, .96, d / 2 + .018], [.025, .11, .025]);
    }
    return true;
  }
  const body = o.kind === 'pantry' ? lambert(0xb9894f) : o.kind === 'locker' ? lambert(0x6d8ea0) : lambert(0x6b4a33);
  const dark = o.kind === 'locker' ? lambert(0x50707f) : lambert(0x4e3524);
  k.box(body, [0, h / 2, -.02], [w, h, d - .04]);
  k.box(dark, [0, h + .03, 0], [w + .08, .06, d + .06]);
  k.box(dark, [0, .06, 0], [w + .04, .12, d + .02]);
  if (o.kind === 'closet') {
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 7; i++) k.box(dark, [sx * w / 4, .55 + i * .16, d / 2 + .005], [w / 2 - .1, .05, .02]);
      k.box(materials.gold, [sx * .06, h * .52, d / 2 + .02], [.03, .12, .03]);
    }
    k.box(dark, [0, h / 2, d / 2 + .004], [.025, h - .1, .02]);
  } else if (o.kind === 'locker') {
    for (let i = 0; i < 4; i++) k.box(dark, [0, h * .72 + i * .05, d / 2 + .005], [w * .6, .02, .01]);
    k.box(R.steel, [w / 4, h * .48, d / 2 + .02], [.03, .1, .03]);
  } else {
    for (const sx of [-1, 1]) {
      k.box(dark, [sx * w / 4, h * .62, d / 2 + .01], [w / 2 - .12, h * .55, .02]);
      k.box(dark, [sx * w / 4, h * .18, d / 2 + .01], [w / 2 - .12, h * .22, .02]);
      k.box(materials.gold, [sx * .07, h * .55, d / 2 + .03], [.03, .03, .03]);
    }
    // A door left ajar: the hiding place shows.
    if (o.kind === 'pantry') k.box(A.void, [w / 2 - .06, h / 2, d / 2 + .005], [.05, h - .2, .01]);
  }
  return true;
}

/** The grandfather clock, facing the way the object faces. Its hands are drawn by PuzzleProps. */
export function buildClock(b: RoomBuilder, o: WorldObject): boolean {
  if (o.kind !== 'clock') return false;
  const k = frame(b, o), w = k.width, d = k.depth;
  const face = d * .35;
  k.box(A.stair, [0, 1, 0], [w * .86, 2, d * .7]);
  for (const y of [.09, .28, 1.17, 1.86, 1.96]) {
    k.box(A.trimDark, [0, y, 0], [w, y < .1 ? .18 : .08, d * .85]);
    k.box(A.gold, [0, y + .035, 0], [w + .01, .018, d * .87]);
  }
  for (const s of [-1, 1]) {
    k.shape(spindle, A.trimDark, [s * .217, .29, face], [.036, .86, .036]);
    k.shape(spindle, A.stair, [s * .217, 1.2, face], [.035, .64, .035]);
    k.shape(finial, A.gold, [s * .217, 1.78, face], [.034, .06, .034]);
  }
  k.box(A.void, [0, .72, face + .01], [w * .55, .78, .012]);
  k.box(A.gold, [0, .68, face + .025], [.02, .58, .015]);
  k.shape(ballGeometry, A.gold, [0, .46, face + .03], [.085, .085, .02]);
  k.shape(ballGeometry, R.ivory, [0, 1.45, face + .01], [.17, .17, .018]);
  k.shape(new THREE.TorusGeometry(.174, .009, 5, 32), A.gold, [0, 1.45, face + .019], [1, 1, 1]);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, size = i % 3 ? .013 : .021;
    k.box(R.ink, [Math.sin(a) * .145, 1.45 + Math.cos(a) * .145, face + .023], [size, size, .004]);
  }
  return true;
}
