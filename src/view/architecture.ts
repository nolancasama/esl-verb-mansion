import * as THREE from 'three';
import { AREAS, CONNECTIONS, FRONT_DOOR, ROOMS, type Area, type ConnectionDef, type RoomDef } from '../data/architecture';
import { OBJECTS } from '../data/world';
import { RoomBuilder } from './kit';
import { M } from './textures';
import { lighting } from '../data/lighting';
import * as kit from './archkit';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The mansion's architecture, built from the room and doorway data: floors, walls with real openings, wainscoting,
 * mouldings, door frames and arches, windows, plaques showing where each doorway leads, ceilings (seen only through
 * the eyes), and the grand staircase with its balcony. Static parts are batched into one draw per material per room.
 */

export const archMaterials = M;

const plane = new THREE.PlaneGeometry();
class Quads extends RoomBuilder {
  wall(material: THREE.Material, axis: 'x' | 'z', c: number, a0: number, a1: number, y0: number, y1: number, facing: 1 | -1, scale: number) {
    if (a1 - a0 < .001 || y1 - y0 < .001) return;
    const w = a1 - a0, h = y1 - y0, mid = (a0 + a1) / 2;
    const yaw = axis === 'x' ? (facing === 1 ? 0 : Math.PI) : facing * Math.PI / 2;
    const panel = new THREE.PlaneGeometry(1, 1, Math.ceil(w / .95), Math.ceil(h / .74));
    const uv = panel.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (a0 + uv.getX(i) * w) / scale, (y0 + uv.getY(i) * h) / scale);
    this.shape(panel, material, axis === 'x' ? [mid, y0 + h / 2, c] : [c, y0 + h / 2, mid], [w, h, 1], yaw);
  }

  flat(material: THREE.Material, x0: number, x1: number, z0: number, z1: number, y: number, up: boolean, scale: number) {
    const w = x1 - x0, d = z1 - z0;
    const panel = new THREE.PlaneGeometry(1, 1, Math.ceil(w / .53), Math.ceil(d / .53));
    const uv = panel.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / scale, (uv.getY(i) * d - z1) / scale);
    this.shape(panel, material, [(x0 + x1) / 2, y, (z0 + z1) / 2], [w, d, 1], 0, up ? -Math.PI / 2 : Math.PI / 2);
  }

  fan(material: THREE.Material, axis: 'x' | 'z', c: number, centre: [number, number], arc: [number, number][], facing: 1 | -1, scale: number) {
    const g = new THREE.BufferGeometry(), points = [centre, ...arc];
    const forward = axis === 'x' ? facing > 0 : facing < 0;
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([a, y]) => axis === 'x' ? [a, y, c] : [c, y, a]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap(([a, y]) => [a / scale, y / scale]), 2));
    const indices: number[] = [];
    for (let i = 1; i < arc.length; i++) indices.push(0, forward ? i : i + 1, forward ? i + 1 : i);
    g.setIndex(indices);
    this.shape(g, material, [0, 0, 0], [1, 1, 1]);
  }
}

// ---------------------------------------------------------------- plaques: where a doorway leads, as a picture
const ICONS: Record<Area, string> = {
  foyer: '🚪', hall: '🕯️', gallery: '🖼️', service: '🧺', sitting: '🛋️', study: '📖', dog: '🐾', storage: '📦',
  kitchen: '🍳', greenhouse: '🌱', aquarium: '🐟', music: '🎵',
};
const atlas = (() => {
  const cell = 64, canvas = document.createElement('canvas');
  canvas.width = cell * AREAS.length; canvas.height = cell;
  const g = canvas.getContext('2d')!;
  AREAS.forEach((area, i) => {
    g.fillStyle = '#efe4c8'; g.fillRect(i * cell + 2, 2, cell - 4, cell - 4);
    g.strokeStyle = '#a07a2c'; g.lineWidth = 4; g.strokeRect(i * cell + 4, 4, cell - 8, cell - 8);
    g.font = `${cell * .56}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ICONS[area], i * cell + cell / 2, cell / 2 + 3);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { material: new THREE.MeshBasicMaterial({ map: texture }), count: AREAS.length };
})();

// ---------------------------------------------------------------- the builder
type Side = 'north' | 'south' | 'east' | 'west';
interface WallLine { side: Side; axis: 'x' | 'z'; c: number; a0: number; a1: number; facing: 1 | -1 }
function wallLines(r: RoomDef): WallLine[] {
  const t = .08;
  return [
    { side: 'north', axis: 'x', c: r.z1 + t, a0: r.x1, a1: r.x2, facing: 1 },
    { side: 'south', axis: 'x', c: r.z2 - t, a0: r.x1, a1: r.x2, facing: -1 },
    { side: 'west', axis: 'z', c: r.x1 + t, a0: r.z1, a1: r.z2, facing: 1 },
    { side: 'east', axis: 'z', c: r.x2 - t, a0: r.z1, a1: r.z2, facing: -1 },
  ];
}
function onSide(k: ConnectionDef, r: RoomDef, side: Side): boolean {
  if (side === 'north') return k.axis === 'x' && Math.abs(k.line - r.z1) < 1e-6;
  if (side === 'south') return k.axis === 'x' && Math.abs(k.line - r.z2) < 1e-6;
  if (side === 'west') return k.axis === 'z' && Math.abs(k.line - r.x1) < 1e-6;
  return k.axis === 'z' && Math.abs(k.line - r.x2) < 1e-6;
}
const ARCHED = new Set(['arch', 'grand-arch']);
/** Height of the cutaway wall nearest the camera (room view). */
export const CUT = 1.05;

export interface RoomShell { shell: THREE.Group; eyes: THREE.Group }
/** Build one room's architecture. `shell` is always drawn with the room; `eyes` only through the player's eyes. */
export function buildRoom(area: Area): RoomShell {
  const r = ROOMS[area], shell = new THREE.Group(), eyes = new THREE.Group();
  shell.name = `shell-${area}`; eyes.name = `eyes-${area}`;
  const q = new Quads(r), be = new Quads(r);
  const plaques: THREE.BufferGeometry[] = [], pools: THREE.BufferGeometry[] = [];
  // Ornament (mouldings, frames, curtains, plaques) is drawn only for the room the player is in.
  const bo = new RoomBuilder(r), bc = new RoomBuilder(r), detail = new THREE.Group();
  detail.name = 'detail'; shell.add(detail);
  const style = M.walls[r.walls], H = r.ceiling, glassRoom = r.walls === 'glass';
  const floor = M.floor[r.floorMaterial];
  q.flat(floor.material, r.x1, r.x2, r.z1, r.z2, 0, true, floor.scale);
  // A thin dark base under the floor edge reads as wall thickness from above.
  q.box(M.cap, [(r.x1 + r.x2) / 2, -.06, (r.z1 + r.z2) / 2], [r.x2 - r.x1 + .3, .1, r.z2 - r.z1 + .3]);
  for (const line of wallLines(r)) {
    const south = line.side === 'south';
    const openings = CONNECTIONS.filter(k => (k.a === area || k.b === area) && onSide(k, r, line.side));
    const windows = (r.windows ?? []).filter(w => w.side === line.side);
    // Spans along the wall: [a0, a1, kind]
    const front = area === 'foyer' && line.side === 'south';
    const cuts: { a0: number; a1: number; top: number; sill: number; arch?: number; door?: ConnectionDef; front?: boolean }[] = [
      ...openings.map(k => ({ a0: k.at - k.width / 2, a1: k.at + k.width / 2, top: k.height, sill: 0, arch: ARCHED.has(k.style) ? k.width / 2 : undefined, door: k })),
      ...windows.map(w => ({ a0: w.at - w.width / 2, a1: w.at + w.width / 2, top: Math.min(H - .5, 2.6), sill: .85 })),
      // The front door: an opening in the front wall (its leaves and seal are drawn by the puzzle and horror props).
      ...(front ? [{ a0: FRONT_DOOR.x - FRONT_DOOR.width / 2, a1: FRONT_DOOR.x + FRONT_DOOR.width / 2, top: 2.2, sill: 0, front: true }] : []),
    ].sort((m, n) => m.a0 - n.a0);
    const build = (target: Quads, y0: number, y1: number) => {
      // Solid wall between the cuts, and above/below each cut, split into wainscot and upper parts.
      const band = (a0: number, a1: number, lo: number, hi: number) => {
        const w = Math.min(Math.max(style.wainscot, lo), hi);
        if (style.lower && w > lo) target.wall(style.lower, line.axis, line.c, a0, a1, lo, w, line.facing, style.scale);
        target.wall(style.upper, line.axis, line.c, a0, a1, Math.max(lo, w), hi, line.facing, style.scale);
      };
      let a = line.a0;
      for (const cut of cuts) {
        band(a, cut.a0, y0, y1);
        const spring = cut.arch !== undefined ? cut.top - cut.arch : cut.top;
        if (y1 > spring) band(cut.a0, cut.a1, Math.max(y0, cut.arch !== undefined ? cut.top : spring), y1);
        if (cut.sill > y0) band(cut.a0, cut.a1, y0, Math.min(cut.sill, y1));
        if (cut.arch !== undefined && y1 > spring && y0 < cut.top) {
          // Spandrels between the semicircle and the square opening.
          const mid = (cut.a0 + cut.a1) / 2, R = cut.arch, steps = 12;
          const arc = (from: number, to: number) => Array.from({ length: steps + 1 }, (_, i) => { const t = from + (to - from) * i / steps; return [mid + Math.cos(t) * R, spring + Math.sin(t) * R] as [number, number]; });
          target.fan(style.upper, line.axis, line.c, [cut.a0, cut.top], arc(Math.PI, Math.PI / 2), line.facing, style.scale);
          target.fan(style.upper, line.axis, line.c, [cut.a1, cut.top], arc(Math.PI / 2, 0), line.facing, style.scale);
        }
        a = cut.a1;
      }
      band(a, line.a1, y0, y1);
    };
    if (south) { build(q, 0, CUT); build(be, CUT, H); } else build(q, 0, H);
    // Cap along the top of each wall; the cutaway wall gets its cap at the cut height.
    const along = (line.a0 + line.a1) / 2, len = line.a1 - line.a0;
    const capY = south ? CUT : H;
    const capPos = line.axis === 'x' ? [along, capY + .03, line.c - line.facing * .07] : [line.c - line.facing * .07, capY + .03, along];
    (south ? bc : q).box(M.cap, capPos, line.axis === 'x' ? [len + .16, .06, .3] : [.3, .06, len + .16]);
    const yaw = line.axis === 'x' ? (line.facing === 1 ? 0 : Math.PI) : line.facing * Math.PI / 2;
    const at = (p: number, inset = 0): [number, number] => line.axis === 'x'
      ? [p, line.c + line.facing * inset] : [line.c + line.facing * inset, p];
    const panels = (from: number, to: number, height: number) => {
      if (to - from < .05 || glassRoom) return;
      const [x, z] = at((from + to) / 2);
      kit.wainscot(bo, x, z, yaw, to - from, south ? Math.min(CUT, height) : height, r.rank > 0, south && height > CUT);
      if (south && height > CUT) {
        be.box(M.trimDark, [x, height - .046, z - .05], [to - from, .095, .1]);
        be.box(M.gold, [x, height, z - .062], [to - from, .025, .13]);
      }
    };
    let start = line.a0;
    for (const cut of cuts) {
      panels(start, cut.a0, style.wainscot);
      if (cut.sill) panels(cut.a0, cut.a1, Math.min(cut.sill, style.wainscot));
      start = cut.a1;
    }
    panels(start, line.a1, style.wainscot);
    if (!glassRoom) kit.mouldings(south ? be : bo, ...at(along), yaw, len, H, r.rank === 0);
    if (area === 'hall' && line.side === 'north') {
      for (const p of [-1.95, 1.95]) kit.pilaster(bo, p, 0, line.c, 0, H);
    }
    if (r.walls === 'panelled' && r.rank === 2 && !south && !(area === 'hall' && line.side === 'north')) {
      for (let p = line.a0 + 1; p < line.a1 - .5; p += 2.2) {
        if (cuts.some(c => p > c.a0 - .45 && p < c.a1 + .45)) continue;
        // Keep the upper openings and paintings clear of full-height pilasters.
        if (area === 'hall' && (Math.abs(p + 7.65) < 1 || Math.abs(p + 1.45) < .9 ||
          Math.abs(p + (line.side === 'east' ? 2.5 : 6)) < .9)) continue;
        const [x, z] = at(p);
        kit.pilaster(bo, x, 0, z, yaw, H);
      }
    }
    if (glassRoom) {
      for (let p = line.a0; p <= line.a1 + 1e-6; p += 1.1) {
        const [x, z] = at(p, .02);
        q.box(M.iron, [x, capY / 2, z], [.07, capY, .07]);
        if (south) be.box(M.iron, [x, (H + CUT) / 2, z], [.07, H - CUT, .07]);
      }
      const [x, z] = at(along);
      for (const y of [2.2, H - .05]) (south ? be : q).box(M.iron, [x, y, z], [len, .07, .07], yaw);
    }
    for (const cut of cuts) {
      const mid = (cut.a0 + cut.a1) / 2, w = cut.a1 - cut.a0;
      const [x, z] = at(mid);
      const target = south ? be : bo;
      if (cut.front || cut.door) {
        const service = cut.door?.style === 'service-door' || r.rank === 0;
        kit.doorFrame(target, x, 0, z, yaw, w, cut.top, !!cut.arch, cut.front || cut.door?.style === 'grand-arch', service);
        if (south) {
          for (const p of [cut.a0 - .09, cut.a1 + .09]) {
            const [px, pz] = at(p, .055);
            bc.box(M.trimDark, [px, CUT / 2, pz], [.18, CUT, .12]);
            bc.box(M.gold, [px, CUT - .035, pz], [.2, .045, .13]);
          }
        }
        if (cut.front) {
          q.wall(M.void, line.axis, line.c + .45, cut.a0, cut.a1, 0, CUT, line.facing, 1);
          be.wall(M.void, line.axis, line.c + .45, cut.a0, cut.a1, CUT, cut.top, line.facing, 1);
        } else if (cut.door && !south) {
          const other = cut.door.a === area ? cut.door.b : cut.door.a;
          plaques.push(plaque(line, mid, Math.min(cut.top + .45, H - .35), .4, AREAS.indexOf(other)));
        }
      } else {
        const height = cut.top - cut.sill;
        const [wx, wz] = at(mid, .01);
        target.shape(plane, M.night, [wx, cut.sill + height / 2, wz], [w, height, 1], yaw);
        kit.windowFrame(target, x, cut.sill, z, yaw, w, height, r.rank > 0 && !glassRoom, r.walls === 'wallpaper-green');
        if (!south && !glassRoom) {
          const [px, pz] = at(mid, 1.15);
          pools.push(new THREE.PlaneGeometry(w * 1.1, 1.9).rotateX(-Math.PI / 2).rotateY(yaw).translate(px, .015, pz));
        }
      }
    }
  }
  const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
  be.shape(plane, r.rank === 0 ? M.ceilingService : M.ceiling, [cx, H, cz], [r.x2 - r.x1, r.z2 - r.z1, 1], 0, Math.PI / 2);
  if (r.rank > 0) be.box(M.trimLight, [cx, H - .04, cz], [.8, .08, .8]);
  for (const object of OBJECTS) {
    if (object.area === area && object.kind === 'column') {
      kit.column(bo, object.x, 0, object.z, object.height, object.width / 2);
    }
  }
  for (const light of lighting[area].practicals) {
    if (light.chandelier) kit.chandelier(light.eyesOnly ? be : bo, ...light.position, area === 'hall' ? 1.3 : area === 'gallery' ? .7 : 1, H);
  }
  if (area === 'study') kit.fireplace(bo, -12.2, r.z1 + .08, 0, 1.24, 1.12, .5);
  if (area === 'hall' || area === 'foyer') grandRooms(r, bo, be);
  if (area === 'hall') detail.add(moonbeam());
  const cutaway = new THREE.Group();
  cutaway.name = 'cutaway';
  shell.add(cutaway);
  bc.finish(cutaway, false);
  q.finish(shell, false);
  bo.finish(detail, false);
  be.finish(eyes, false);
  if (plaques.length) detail.add(new THREE.Mesh(mergeGeometries(plaques)!, atlas.material));
  if (pools.length) {
    const moon = new THREE.Mesh(mergeGeometries(pools)!, M.moon);
    moon.renderOrder = 3;
    detail.add(moon);
  }
  eyes.visible = false;
  return { shell, eyes };
}

function plaque(line: WallLine, along: number, y: number, w: number, index: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(w, w);
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / atlas.count);
  const out = line.c + line.facing * .16;
  if (line.axis === 'x') { if (line.facing < 0) geometry.rotateY(Math.PI); return geometry.translate(along, y, out); }
  geometry.rotateY(line.facing > 0 ? Math.PI / 2 : -Math.PI / 2);
  return geometry.translate(out, y, along);
}


/** A brass-edged band of dark stone follows the perimeter, with mitred corners. */
function inlay(r: RoomDef, b: RoomBuilder) {
  const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
  const w = r.x2 - r.x1 - .52, d = r.z2 - r.z1 - .52;
  for (const side of [-1, 1]) {
    for (const [offset, width, material] of [[0, .035, M.gold], [.125, .2, M.iron], [.25, .035, M.gold]] as const) {
      b.shape(plane, material, [cx, .003, cz + side * (d / 2 - offset)], [w - 2 * offset + width, width, 1], 0, -Math.PI / 2);
      b.shape(plane, material, [cx + side * (w / 2 - offset), .003, cz], [width, d - 2 * offset - width, 1], 0, -Math.PI / 2);
    }
    for (const end of [-1, 1]) {
      b.shape(plane, M.gold, [cx + side * (w / 2 - .125), .004, cz + end * (d / 2 - .125)], [.15, .15, 1], Math.PI / 4, -Math.PI / 2);
    }
  }
}

function grandRooms(r: RoomDef, b: RoomBuilder, ceiling: RoomBuilder) {
  inlay(r, b);
  const hall = r.id === 'hall', depth = r.z2 - r.z1, width = r.x2 - r.x1, cz = (r.z1 + r.z2) / 2;
  for (let i = 1; i < 4; i++) kit.beam(ceiling, r.x1 + width * i / 4, r.ceiling, cz, Math.PI / 2, depth);
  for (let i = 1; i < (hall ? 6 : 3); i++) kit.beam(ceiling, 0, r.ceiling, r.z1 + depth * i / (hall ? 6 : 3), 0, width);
  if (!hall) {
    for (const side of [-1, 1]) kit.portrait(b, side * 2.58, 3.38, r.z1 + .08, 0, 1.04, 1.55, side > 0 ? 1 : 2);
    return;
  }
  kit.staircase(b);
  const back = r.z1 + .08;
  for (const x of [-3.2, 3.2]) upperDoor(b, x, back, 0);
  upperDoor(b, r.x1 + .08, -6, Math.PI / 2);
  upperDoor(b, r.x2 - .08, -2.5, -Math.PI / 2);
  b.shape(plane, M.night, [0, 6.1, back + .01], [2.8, 2.4, 1]);
  kit.windowFrame(b, 0, 4.9, back, 0, 2.8, 2.4, false, false);
  for (const side of [-1, 1]) {
    kit.curtain(b, side * 1.56, 4.05, back, 0, .65, 3.42, false);
    kit.portrait(b, side * 2.48, 2.46, back, 0, .95, 1.35, side > 0 ? 1 : 0);
    kit.portrait(b, side * 5.42, 2.55, -1.45, -side * Math.PI / 2, 1.17, 1.66, side > 0 ? 0 : 2);
    kit.portrait(b, side * 5.42, 6.24, -7.65, -side * Math.PI / 2, 1.42, 1.95, side > 0 ? 2 : 1);
  }
  b.box(M.gold, [0, 7.48, back + .15], [3.8, .055, .05]);
}

function upperDoor(b: RoomBuilder, x: number, z: number, yaw: number) {
  b.shape(plane, M.void, [x + Math.sin(yaw) * .01, 5.05, z + Math.cos(yaw) * .01], [1.1, 2.1, 1], yaw);
  kit.doorFrame(b, x, 4, z, yaw, 1.1, 2.1, false, false, false);
}

/** A soft-edged shaft, falling across the upper flight. Alpha fades into the stair treads. */
function moonbeam() {
  const g = new THREE.PlaneGeometry(1, 1, 8, 3);
  const { position, uv } = g.attributes;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4);
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    position.setXYZ(i, (u - .5) * (4.6 - v * 1.8), 2.4 + v * 4.8, -5.8 - v * 4.99);
    colors.setXYZW(i, 1, 1, 1, Math.sin(Math.PI * u) * v);
  }
  g.setAttribute('color', colors);
  const beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    color: 0x8fa6d8, vertexColors: true, transparent: true, opacity: .21,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  beam.name = 'window light';
  return beam;
}
