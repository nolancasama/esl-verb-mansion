import * as THREE from 'three';
import { BALCONY, ROOMS, STAIRCASE } from '../data/architecture';
import { boxGeometry, type RoomBuilder } from './kit';
import { M } from './textures';

/** Local wall coordinates run along the wall (+X) and into the room (+Z). */
function wall(b: RoomBuilder, x: number, y: number, z: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (u: number, v: number, d: number) => [x + u * c + d * s, y + v, z - u * s + d * c];
  const strip = (m: THREE.Material, u: number, v: number, d: number, w: number, h: number, depth: number) =>
    b.box(m, at(u, v, d), [w, h, depth], yaw);
  return { at, strip };
}

// Radius and elevation in unit post space. Coincident heights give the turned edges a crisp lip.
function turned(profile: [number, number][], sides = 8) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
}
export const spindle = turned([[.82, 0], [.82, .14], [.56, .18], [.95, .28], [1, .39], [.56, .51], [.37, .78], [.77, .91], [.77, 1]], 6);
export const finial = turned([[.4, 0], [.86, .18], [1, .43], [.68, .71], [0, 1]]);
const shaft = turned([[1, 0], [1, .07], [.8, .09], [.74, .12], [.66, .89], [.76, .91], [.76, .94], [1, .98], [1, 1]], 16);
const arch = new THREE.TorusGeometry(1, .07, 5, 24, Math.PI);
const panel = new THREE.PlaneGeometry();
// A shallow raised field has one recessed edge and a sloped bevel on each side.
const raisedPanel = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 3, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), inner = Math.max(Math.abs(x), Math.abs(y)) < .4;
    p.setXYZ(i, Math.abs(x) < .4 ? Math.sign(x) * .43 : x, Math.abs(y) < .4 ? Math.sign(y) * .43 : y, inner ? 1 : 0);
  }
  g.computeVertexNormals();
  return g;
})();
const crystal = new THREE.OctahedronGeometry(1);
const runnerPanels = Array.from({ length: 4 }, (_, part) => {
  const mesh = panel.clone(), uv = mesh.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (part + uv.getY(i)) / 4);
  return mesh;
});
const glass = new THREE.MeshBasicMaterial({ color: 0xcbdcff });

export function turnedPost(b: RoomBuilder, x: number, y: number, z: number, height: number, radius: number) {
  b.shape(spindle, M.stair, [x, y, z], [radius, height, radius]);
}

export function column(b: RoomBuilder, x: number, y: number, z: number, height: number, radius: number) {
  const w = radius * 2;
  b.shape(shaft, M.trimLight, [x, y, z], [radius, height, radius]);
  for (const h of [.05, .95]) {
    b.box(M.trimLight, [x, y + height * h, z], [w, height * .1, w]);
    b.box(M.gold, [x, y + height * h, z], [w + .01, .036, w + .01]);
  }
  for (const h of [.12, .89]) b.shape(finial, M.gold, [x, y + height * h - .02, z], [radius * .81, .05, radius * .81]);
}

export function pilaster(b: RoomBuilder, x: number, y: number, z: number, yaw: number, height: number) {
  const { strip } = wall(b, x, y, z, yaw);
  strip(M.trimDark, 0, height / 2, .07, .28, height, .14);
  for (const u of [-.09, .09]) strip(M.stair, u, height / 2, .146, .034, height - .4, .02);
  for (const h of [.13, height - .13]) {
    strip(M.trimDark, 0, h, .1, .36, .26, .2);
    strip(M.gold, 0, h, .11, .38, .035, .22);
  }
}

export function doorFrame(b: RoomBuilder, x: number, y: number, z: number, yaw: number,
  width: number, height: number, arched: boolean, grand: boolean, service: boolean) {
  const { at, strip } = wall(b, x, y, z, yaw);
  const trim = service ? M.trimService : M.trimDark;
  const half = width / 2, spring = arched ? height - half : height;
  for (const side of [-1, 1]) {
    strip(trim, side * (half + .09), spring / 2, .05, .18, spring, .12);
    strip(M.stair, side * (half + .15), spring / 2, .116, .04, spring, .035);
    if (!service) strip(M.gold, side * (half + .035), spring / 2, .113, .02, spring, .02);
    strip(trim, side * (half + .1), .12, .075, .2, .24, .16);
    if (grand) {
      strip(M.trimLight, side * (half + .28), spring / 2, .1, .2, spring, .2);
      strip(M.gold, side * (half + .28), spring - .1, .11, .24, .055, .22);
    }
  }
  if (arched) {
    const r = half + .1;
    b.shape(arch, trim, at(0, spring, .06), [r, r, .94], yaw);
    b.shape(arch, M.gold, at(0, spring, .128), [r - .06, r - .06, .24], yaw);
    strip(M.gold, 0, height + .105, .115, .15, .27, .145);
    for (const side of [-1, 1]) strip(M.gold, side * (half + .09), spring, .08, .22, .07, .16);
  } else {
    strip(trim, 0, height + .09, .05, width + .36, .18, .12);
    strip(M.stair, 0, height + .18, .08, width + .44, .045, .17);
    if (!service) strip(M.gold, 0, height + .04, .12, width + .1, .025, .033);
  }
}

/** Both faces are finished so a swinging leaf reads correctly seen from either room. */
export function panelledDoor(b: RoomBuilder, width: number, height: number, material: THREE.Material) {
  const x = width / 2;
  b.box(material, [x, height / 2, 0], [width - .02, height, .06]);
  for (const side of [-1, 1]) {
    for (const y of [height * .28, height * .73]) {
      b.box(M.stair, [x, y, side * .033], [width - .22, height * .34, .018]);
      for (const dx of [-1, 1]) {
        b.box(M.trimDark, [x + dx * (x - .1), y, side * .044], [.035, height * .36, .03]);
        b.box(M.trimDark, [x, y + dx * height * .18, side * .044], [width - .17, .04, .03]);
      }
    }
    b.box(M.gold, [width - .09, height * .48, side * .048], [.054, .15, .04]);
    b.shape(finial, M.gold, [width - .09, height * .49, side * .06], [.036, .06, .036], 0, side * Math.PI / 2);
  }
}

const folds = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 14, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i);
    const pinch = Math.exp(-Math.pow((v + .16) * 6, 2));
    p.setXYZ(i, u * (1 - .45 * pinch), v, .065 * Math.cos(u * Math.PI * 10) + .16 * pinch);
  }
  g.computeVertexNormals();
  return g;
})();

export function curtain(b: RoomBuilder, x: number, y: number, z: number, yaw: number, width: number, height: number, green: boolean) {
  const { strip, at } = wall(b, x, y, z, yaw);
  b.shape(folds, green ? M.curtainGreen : M.curtain, at(0, height / 2, .15), [width, height, .48], yaw);
  strip(M.gold, 0, height * .34, .22, width * .62, .055, .09);
  strip(M.gold, 0, height * .34 - .09, .27, .04, .16, .05);
}

export function windowFrame(b: RoomBuilder, x: number, y: number, z: number, yaw: number,
  width: number, height: number, curtains: boolean, green: boolean) {
  const { strip, at } = wall(b, x, y, z, yaw);
  const trim = M.trimLight;
  strip(trim, 0, -.045, .085, width + .3, .09, .22);
  strip(M.trimDark, 0, -.12, .06, width + .17, .065, .13);
  strip(trim, 0, height + .045, .04, width + .18, .09, .1);
  for (const s of [-1, 1]) strip(trim, s * (width / 2 + .045), height / 2, .04, .09, height, .1);
  const cols = width > 2 ? 4 : 2, rows = height > 2 ? 4 : 2;
  for (let i = 1; i < cols; i++) strip(trim, width * (i / cols - .5), height / 2, .043, .044, height, .07);
  for (let i = 1; i < rows; i++) strip(trim, 0, height * i / rows, .043, width, .044, .07);
  if (curtains) {
    strip(M.gold, 0, height + .19, .15, width + .83, .05, .05);
    for (const side of [-1, 1]) {
      const [cx, cy, cz] = at(side * (width / 2 + .14), -y + .04, 0);
      curtain(b, cx, cy, cz, yaw, width > 2 ? .65 : .42, height + y + .15, green);
    }
  }
}

export function wainscot(b: RoomBuilder, x: number, z: number, yaw: number, width: number, height: number, grand: boolean, cutaway = false) {
  const { strip, at } = wall(b, x, 0, z, yaw);
  const wood = grand ? M.trimDark : M.trimService;
  strip(wood, 0, .09, .046, width, .18, .096);
  strip(grand ? M.stair : M.trimService, 0, .188, .053, width, .035, .11);
  if (height < .48) return;
  const n = Math.max(1, Math.round(width / 1.1)), spacing = width / n;
  const top = height - .16;
  if (grand && spacing > .35) {
    for (let i = 0; i < n; i++) {
      const u = (i + .5) * spacing - width / 2;
      b.shape(raisedPanel, M.stair, at(u, (top + .22) / 2, .012), [spacing - .12, top - .22, .04], yaw);
    }
  }
  if (!cutaway) {
    strip(wood, 0, height - .046, .048, width, .095, .1);
    strip(grand ? M.gold : wood, 0, height, .062, width, .025, .13);
  }
}

export function mouldings(b: RoomBuilder, x: number, z: number, yaw: number, width: number, height: number, service: boolean) {
  const { strip } = wall(b, x, 0, z, yaw);
  const m = service ? M.trimService : M.trimLight;
  strip(m, 0, height - .08, .1, width, .16, .2);
  strip(m, 0, height - .2, .052, width, .08, .104);
  if (!service) {
    strip(M.gold, 0, height - .145, .103, width, .025, .21);
    strip(M.trimDark, 0, height - .54, .035, width, .06, .07);
    strip(M.gold, 0, height - .51, .042, width, .022, .085);
  }
}

export function beam(b: RoomBuilder, x: number, y: number, z: number, yaw: number, length: number) {
  const { strip } = wall(b, x, y, z, yaw);
  strip(M.stair, 0, -.12, 0, length, .24, .21);
  strip(M.trimDark, 0, -.245, 0, length, .05, .26);
  for (const d of [-.095, .095]) strip(M.gold, 0, -.275, d, length, .018, .022);
}

export function portrait(b: RoomBuilder, x: number, y: number, z: number, yaw: number, width: number, height: number, index: number) {
  const { strip, at } = wall(b, x, y, z, yaw);
  strip(M.trimDark, 0, 0, .045, width + .19, height + .19, .09);
  b.shape(panel, M.portraits[index % M.portraits.length], at(0, 0, .098), [width, height, 1], yaw);
  for (const s of [-1, 1]) {
    strip(M.gold, s * (width / 2 + .03), 0, .112, .076, height + .15, .07);
    strip(M.gold, 0, s * (height / 2 + .03), .112, width, .076, .07);
    strip(M.stair, s * (width / 2 + .037), 0, .15, .034, height + .095, .014);
    strip(M.stair, 0, s * (height / 2 + .037), .15, width, .034, .014);
  }
}

export function fireplace(b: RoomBuilder, x: number, z: number, yaw: number, width: number, height: number, depth = 1) {
  const { strip } = wall(b, x, 0, z, yaw);
  strip(M.void, 0, height * .4, .1 * depth, width * .65, height * .8, .16 * depth);
  strip(M.trimLight, 0, height * .88, .19 * depth, width, height * .2, .35 * depth);
  strip(M.stair, 0, height, .21 * depth, width + .18, .085, .44 * depth);
  strip(M.trimLight, 0, .04, .34 * depth, width + .12, .08, .68 * depth);
  for (const s of [-1, 1]) {
    strip(M.trimLight, s * width * .41, height * .4, .21 * depth, width * .18, height * .8, .4 * depth);
    strip(M.gold, s * width * .41, height * .75, .21 * depth, width * .19, .045, .42 * depth);
  }
}

export function shelving(b: RoomBuilder, x: number, z: number, yaw: number, width: number, height: number, depth: number, count: number) {
  const { strip } = wall(b, x, 0, z, yaw);
  strip(M.trimDark, 0, height / 2, .02, width, height, .04);
  for (const s of [-1, 1]) strip(M.stair, s * (width / 2 - .03), height / 2, depth / 2, .06, height, depth);
  for (let i = 0; i <= count; i++) strip(M.stair, 0, height * i / count, depth / 2, width, .05, depth);
  strip(M.gold, 0, height - .065, depth, width, .025, .03);
}

function newel(b: RoomBuilder, x: number, y: number, z: number) {
  b.box(M.trimDark, [x, y + .5, z], [.18, 1, .18]);
  for (const h of [.1, .9]) {
    b.box(M.stair, [x, y + h, z], [.215, .19, .215]);
    b.box(M.gold, [x, y + h + .09, z], [.224, .038, .224]);
  }
  b.shape(finial, M.gold, [x, y + 1, z], [.105, .21, .105]);
}

export function banister(b: RoomBuilder, from: [number, number, number], to: [number, number, number]) {
  const [x, y, z] = from, dx = to[0] - x, dy = to[1] - y, dz = to[2] - z;
  const run = Math.hypot(dx, dz), length = Math.hypot(run, dy);
  const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, run);
  const n = Math.ceil(run / .34);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    turnedPost(b, x + dx * t, y + dy * t + .025, z + dz * t, .865, .052);
  }
  const mid = (height: number) => [x + dx / 2, y + dy / 2 + height, z + dz / 2];
  b.shape(boxGeometry, M.trimDark, mid(.05), [.12, .13, length], yaw, pitch);
  b.shape(boxGeometry, M.stair, mid(.91), [.134, .1, length], yaw, pitch);
  b.shape(boxGeometry, M.gold, mid(.86), [.14, .022, length], yaw, pitch);
}

export function staircase(b: RoomBuilder) {
  const s = STAIRCASE, r = ROOMS.hall, steps = 20, half = s.width / 2;
  const depth = (s.bottom - s.top) / steps, rise = s.rise / steps, runner = s.width * .6;
  for (let i = 0; i < steps; i++) {
    const y = rise * (i + 1), z = s.bottom - depth * (i + .5);
    b.box(M.stair, [s.x, y / 2, z], [s.width, y, depth]);
    b.box(M.trimDark, [s.x, y - .026, z + .016], [s.width, .052, depth + .032]);
    b.shape(runnerPanels[i % 2 * 2 + 1], M.runner, [s.x, y + .008, z + .016], [runner, depth + .032, 1], 0, -Math.PI / 2);
    b.shape(runnerPanels[i % 2 * 2], M.runner, [s.x, y - rise / 2, z + depth / 2 + .006], [runner, rise, 1]);
    b.box(M.gold, [s.x, y + .024, z - depth / 2 + .04], [runner + .15, .03, .03]);
    for (const side of [-1, 1]) {
      b.box(M.gold, [s.x + side * (runner / 2 + .075), y + .024, z - depth / 2 + .04], [.055, .044, .055]);
    }
  }
  const y = BALCONY.y, d = BALCONY.depth, end = BALCONY.south;
  const slab = (x0: number, x1: number, z0: number, z1: number) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, l = z1 - z0;
    b.box(M.stair, [x, y - .12, z], [w, .24, l]);
    b.shape(panel, M.ceiling, [x, y - .245, z], [w, l, 1], 0, Math.PI / 2);
    const carpet = panel.clone(), uv = carpet.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / 1.8, (uv.getY(i) * l - z1) / 1.8);
    b.shape(carpet, M.floor.carpet.material, [x, y + .006, z], [w, l, 1], 0, -Math.PI / 2);
  };
  slab(r.x1, r.x2, r.z1, s.top);
  slab(r.x1, r.x1 + d, s.top, end);
  slab(r.x2 - d, r.x2, s.top, end);
  for (const side of [-1, 1]) {
    const x = s.x + side * (half - .1), edge = side < 0 ? r.x1 : r.x2, inner = edge - side * d;
    newel(b, x, 0, s.bottom);
    newel(b, x, y, s.top);
    banister(b, [x, 0, s.bottom], [x, y, s.top]);
    banister(b, [x, y, s.top], [inner, y, s.top]);
    banister(b, [inner, y, s.top], [inner, y, end]);
    banister(b, [inner, y, end], [edge, y, end]);
    for (const z of [s.top, end]) newel(b, inner, y, z);
    b.box(M.gold, [inner, y - .15, (s.top + end) / 2], [.035, .036, end - s.top]);
    b.box(M.gold, [(inner + x) / 2, y - .15, s.top], [Math.abs(inner - x), .036, .035]);
    b.box(M.gold, [(inner + edge) / 2, y - .15, end], [d, .036, .035]);
  }
}

// A brass basket with two hoops, curved candle arms and graduated cut-glass pendants.
const hoop = new THREE.TorusGeometry(1, .044, 5, 24).rotateX(Math.PI / 2);
const arm = new THREE.TorusGeometry(1, .07, 5, 7, Math.PI / 2).rotateZ(Math.PI);
const chain = new THREE.BoxGeometry(.012, Math.hypot(.25, .54), .012).rotateZ(Math.atan2(.25, .54));
const candle = turned([[.8, 0], [1, .08], [.9, .93], [0, 1]], 6);
const flame = turned([[0, 0], [1, .25], [.7, .54], [0, 1]], 6);
export function chandelier(b: RoomBuilder, x: number, y: number, z: number, size: number, ceiling: number) {
  const centre = (v: number) => [x, y + v * size, z];
  const radial = (a: number, r: number, v: number) => [x + r * size * Math.cos(a), y + v * size, z - r * size * Math.sin(a)];
  const scale = (w: number, h: number) => [w * size, h * size, w * size];
  const drop = ceiling - y;
  b.box(M.gold, [x, y + drop / 2, z], [.045, drop, .045]);
  b.shape(finial, M.gold, [x, ceiling - .15, z], [.18, .2, .18]);
  b.shape(spindle, M.gold, centre(-.56), scale(.16, 1.1));
  b.shape(hoop, M.gold, centre(-.25), scale(.55, .68));
  b.shape(hoop, M.gold, centre(.29), scale(.3, .47));
  b.shape(crystal, glass, centre(-.65), scale(.1, .17));
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    b.shape(arm, M.gold, radial(a, .55, .15), scale(.4, .4), a);
    b.shape(chain, M.gold, radial(a, .425, .02), scale(1, 1), a);
    b.box(M.gold, radial(a, .21, .29), [.19 * size, .02 * size, .018 * size], a);
    b.shape(finial, M.gold, radial(a, .55, -.27), scale(.1, .09));
    b.shape(candle, M.trimLight, radial(a, .55, -.17), scale(.041, .17));
    b.shape(flame, M.flame, radial(a, .55, 0), scale(.032, .105));
    b.shape(crystal, glass, radial(a, .55, -.36), scale(.041, .115));
    b.shape(crystal, glass, radial(a, .3, .21), scale(.035, .09));
    for (let k = 0; k < 4; k++) {
      const t = (k + .5) * .25;
      b.shape(crystal, glass, radial(a, .3 + t * .25, .29 - t * .54), scale(.035, .075));
    }
  }
}
