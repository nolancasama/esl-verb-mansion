import * as THREE from 'three';
import { ballGeometry, boxGeometry, materials, type RoomBuilder } from './kit';
import { raisedPanel, spindle } from './archkit';

/**
 * Reusable cabinetmaking for furniture: turned legs, moulded tops, raised-panel doors, plinths, cornices and brass
 * hardware. Every piece is placed in a local frame (x across the front, z out of the front, y up from the floor) and
 * emitted into the room's RoomBuilder, so it merges into the room's few batched draws.
 */
const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
export const FK = {
  brass: lambert(0xb08a3e), brassDark: lambert(0x7a5a2a), walnut: materials.darkWood, oak: materials.wood,
  velvet: lambert(0x5e1a26), velvetDark: lambert(0x431219), green: lambert(0x23402f), cream: lambert(0xe6d8bb),
  enamel: lambert(0xe9e4d6), enamelDark: lambert(0xb9b2a0), iron: lambert(0x26282c), ironLight: lambert(0x45484e),
  marble: lambert(0xd9d3c6), steel: lambert(0xaab3b8), shadow: lambert(0x1a1210),
};
const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 12);
const bun = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
const cabriole = (() => {
  // A gently curved, tapering leg: wider knee, slim ankle, small pad foot.
  const g = new THREE.CylinderGeometry(1, 1, 1, 6, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + .5; // 0 foot .. 1 knee
    const r = t < .06 ? 1.15 : .55 + .45 * t * t;
    const bow = Math.sin(t * Math.PI) * .9;
    p.setXYZ(i, p.getX(i) * r, p.getY(i), p.getZ(i) * r + bow);
  }
  g.translate(0, .5, 0);
  g.computeVertexNormals();
  return g;
})();

export type Frame = ReturnType<typeof local>;

/** A builder in an object's own frame; `yaw` turns local +z (the front) towards the room. */
export function local(b: RoomBuilder, x: number, z: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (p: number[]) => [x + p[0] * c + p[2] * s, p[1], z - p[0] * s + p[2] * c];
  return {
    box: (m: THREE.Material, p: number[], size: number[]) => b.shape(boxGeometry, m, at(p), size, yaw),
    shape: (g: THREE.BufferGeometry, m: THREE.Material, p: number[], size: number[], turn = 0) => b.shape(g, m, at(p), size, yaw + turn),
  };
}

/** Yaw that points local +z along a world direction (dx, dz). */
export const facingTo = (dx: number, dz: number) => Math.atan2(dx, dz);

export function turnedLeg(f: Frame, x: number, z: number, height: number, radius = .035, m: THREE.Material = FK.walnut) {
  f.shape(spindle, m, [x, 0, z], [radius, height, radius]);
}

export function curvedLeg(f: Frame, x: number, z: number, height: number, radius: number, outward: number, m: THREE.Material = FK.walnut) {
  f.shape(cabriole, m, [x, 0, z], [radius, height, radius * outward], outward < 0 ? Math.PI : 0);
}

export function knob(f: Frame, x: number, y: number, z: number, r = .022) {
  f.shape(ballGeometry, FK.brass, [x, y, z + r * .6], [r, r, r * .8]);
}

export function pull(f: Frame, x: number, y: number, z: number, w = .12) {
  f.box(FK.brassDark, [x, y, z + .006], [w + .03, .035, .012]);
  f.box(FK.brass, [x, y - .004, z + .022], [w, .012, .02]);
}

/** A moulded top: the slab, a thin darker edge band under it, and a stepped lip. */
export function top(f: Frame, y: number, w: number, d: number, t = .045, m: THREE.Material = FK.oak, edge: THREE.Material = FK.walnut) {
  f.box(m, [0, y - t / 2, 0], [w, t, d]);
  f.box(edge, [0, y - t - .012, 0], [w - .04, .024, d - .04]);
}

/** Stiles, rails and a raised field: a cabinet door or panel facing +z at depth `zf`. */
export function panel(f: Frame, cx: number, cy: number, w: number, h: number, zf: number, m: THREE.Material = FK.walnut, field: THREE.Material = m) {
  const rail = Math.min(.07, w * .14);
  for (const s of [-1, 1]) f.box(m, [cx + s * (w / 2 - rail / 2), cy, zf + .012], [rail, h, .024]);
  for (const s of [-1, 1]) f.box(m, [cx, cy + s * (h / 2 - rail / 2), zf + .012], [w - rail * 2, rail, .024]);
  f.shape(raisedPanel, field, [cx, cy, zf + .004], [w - rail * 2 + .01, h - rail * 2 + .01, .018]);
}

/** A carcass on a plinth with a projecting cornice: wardrobes, cupboards, dressers, bookcases. */
export function carcass(f: Frame, w: number, h: number, d: number, m: THREE.Material = FK.walnut, cornice = true) {
  f.box(m, [0, h / 2, -.01], [w - .02, h - .02, d - .02]);
  f.box(FK.shadow, [0, .05, 0], [w - .02, .1, d - .03]);
  f.box(m, [0, .11, .005], [w + .02, .03, d + .01]);
  if (cornice) {
    f.box(m, [0, h - .03, .01], [w + .06, .06, d + .05]);
    f.box(m, [0, h + .015, .02], [w + .1, .035, d + .08]);
    f.box(FK.brassDark, [0, h - .07, d / 2 + .012], [w - .04, .012, .01]);
  }
}

/** Four turned legs, an apron and a moulded top: tables, desks, benches. */
export function table(f: Frame, w: number, d: number, h: number, opts: { top?: THREE.Material; legs?: THREE.Material; apron?: number; inset?: number; radius?: number } = {}) {
  const inset = opts.inset ?? .07, apron = opts.apron ?? .09, legs = opts.legs ?? FK.walnut;
  top(f, h, w, d, .045, opts.top ?? FK.oak);
  const ay = h - .045 - apron / 2 - .01;
  for (const s of [-1, 1]) f.box(legs, [0, ay, s * (d / 2 - inset)], [w - inset * 2, apron, .025]);
  for (const s of [-1, 1]) f.box(legs, [s * (w / 2 - inset), ay, 0], [.025, apron, d - inset * 2]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) turnedLeg(f, sx * (w / 2 - inset), sz * (d / 2 - inset), h - .05, opts.radius ?? .038, legs);
}

/** A dining or side chair: turned front legs, a padded seat, a shaped back with a top rail and splats. */
export function chair(f: Frame, w: number, d: number, seat: number, cushion: THREE.Material = FK.velvet, wood: THREE.Material = FK.walnut) {
  const back = -d / 2 + .05;
  for (const sx of [-1, 1]) turnedLeg(f, sx * (w / 2 - .06), d / 2 - .07, seat - .04, .03, wood);
  for (const sx of [-1, 1]) f.box(wood, [sx * (w / 2 - .06), (seat + .5) / 2, back], [.045, seat + .5, .045]);
  f.box(wood, [0, seat - .05, 0], [w - .04, .05, d - .04]);
  f.shape(cylinder, cushion, [0, seat - .005, .01], [w - .1, .055, d - .12]);
  f.box(wood, [0, seat + .47, back], [w - .02, .07, .05]);
  for (const sx of [-.09, 0, .09]) f.box(wood, [sx, seat + .22, back], [.035, .42, .025]);
  f.box(wood, [0, seat + .05, back], [w - .1, .04, .03]);
}

/** Small turned bun feet for chests, safes and cabinets. */
export function bunFeet(f: Frame, w: number, d: number, r = .04, m: THREE.Material = FK.walnut) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.shape(bun, m, [sx * (w / 2 - r * 1.2), 0, sz * (d / 2 - r * 1.2)], [r, r * 1.2, r]);
}

export { cylinder as furnitureCylinder };
