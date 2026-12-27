import * as THREE from 'three';
import { AREAS, BALCONY, CONNECTIONS, FRONT_DOOR, ROOMS, STAIRCASE, type Area, type ConnectionDef, type Floor, type RoomDef, type Walls } from '../data/architecture';
import { ballGeometry, boxGeometry, materials, RoomBuilder } from './kit';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The mansion's architecture, built from the room and doorway data: floors, walls with real openings, wainscoting,
 * mouldings, door frames and arches, windows, plaques showing where each doorway leads, ceilings (seen only through
 * the eyes), and the grand staircase with its balcony. Static parts are batched into one draw per material per room.
 */

// ---------------------------------------------------------------- generated textures (no asset files)
function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}
const rnd = (() => { let seed = 7; return () => (seed = (seed * 16807) % 2147483647) / 2147483647; })();
const TEX = {
  marble: () => canvasTexture(256, (g, s) => {
    const h = s / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#2b2a2e' : '#e9e3d6'; g.fillRect(i * h, j * h, h, h); }
    g.globalAlpha = .18; g.strokeStyle = '#8a8478';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(rnd() * s, rnd() * s); g.bezierCurveTo(rnd() * s, rnd() * s, rnd() * s, rnd() * s, rnd() * s, rnd() * s); g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = '#b39b5a'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); g.strokeRect(h, h, 0.1, 0.1);
  }),
  parquet: () => canvasTexture(256, (g, s) => {
    g.fillStyle = '#6b4128'; g.fillRect(0, 0, s, s);
    const w = s / 8, l = s / 4;
    for (let y = -l; y < s + l; y += w) for (let x = -l; x < s + l; x += l * 2) {
      for (const [dx, a] of [[0, 1], [l, -1]] as const) {
        g.save(); g.translate(x + dx + (y / w % 2) * w, y); g.rotate(a * Math.PI / 4);
        const shade = 95 + Math.floor(rnd() * 40);
        g.fillStyle = `rgb(${shade + 40},${shade - 5},${shade - 45})`; g.fillRect(0, 0, l, w - 2);
        g.restore();
      }
    }
  }),
  carpet: () => canvasTexture(256, (g, s) => {
    g.fillStyle = '#6e1f2a'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#a8803a'; g.lineWidth = 3;
    for (const r of [s * .34, s * .22]) { g.beginPath(); g.moveTo(s / 2, s / 2 - r); g.lineTo(s / 2 + r, s / 2); g.lineTo(s / 2, s / 2 + r); g.lineTo(s / 2 - r, s / 2); g.closePath(); g.stroke(); }
    g.fillStyle = '#8b2c38'; for (const [x, y] of [[0, 0], [s, 0], [0, s], [s, s]]) { g.beginPath(); g.arc(x, y, s * .16, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(s / 2, s / 2, s * .05, 0, Math.PI * 2); g.fill();
  }),
  boards: () => canvasTexture(256, (g, s) => {
    const rows = 6, h = s / rows;
    for (let i = 0; i < rows; i++) {
      const shade = 110 + Math.floor(rnd() * 30);
      g.fillStyle = `rgb(${shade + 25},${shade},${shade - 30})`; g.fillRect(0, i * h, s, h - 2);
      g.fillStyle = '#3c2a1c'; g.fillRect((i * 97) % s, i * h, 2, h);
    }
  }),
  tile: () => canvasTexture(128, (g, s) => {
    const h = s / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#a24f32' : '#e6dcc6'; g.fillRect(i * h + 1, j * h + 1, h - 2, h - 2); }
  }),
  flagstone: () => canvasTexture(256, (g, s) => {
    g.fillStyle = '#4a4540'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      const shade = 120 + Math.floor(rnd() * 40);
      g.fillStyle = `rgb(${shade},${shade - 6},${shade - 14})`;
      const x = (i % 4) * s / 4 + ((i / 4 | 0) % 2) * s / 8, y = (i / 4 | 0) * s / 3.5;
      g.fillRect(x + 3, y + 3, s / 4 - 6 + rnd() * 6, s / 3.5 - 6);
    }
  }),
  brick: () => canvasTexture(256, (g, s) => {
    g.fillStyle = '#5a3326'; g.fillRect(0, 0, s, s);
    const w = s / 4, h = s / 8;
    for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
      const shade = 150 + Math.floor(rnd() * 40);
      g.fillStyle = `rgb(${shade},${shade * .45 | 0},${shade * .32 | 0})`;
      g.fillRect(col * w + (row % 2) * w / 2 + 2, row * h + 2, w - 4, h - 4);
    }
  }),
  damask: (base: string, motif: string) => () => canvasTexture(256, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    g.fillStyle = motif;
    for (const [cx, cy] of [[s / 2, s / 2], [0, 0], [s, 0], [0, s], [s, s]]) {
      g.beginPath(); g.ellipse(cx, cy, s * .09, s * .2, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(cx, cy, s * .2, s * .07, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillRect(s / 4 - 1, 0, 2, s); g.fillRect(s * 3 / 4 - 1, 0, 2, s);
  }),
  stone: () => canvasTexture(256, (g, s) => {
    g.fillStyle = '#5d5953'; g.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
      const shade = 125 + Math.floor(rnd() * 30);
      g.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      g.fillRect(col * s / 2 + (row % 2) * s / 4 + 3, row * s / 4 + 3, s / 2 - 6, s / 4 - 6);
    }
  }),
  whiteTile: () => canvasTexture(128, (g, s) => {
    g.fillStyle = '#b8b4a8'; g.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) { g.fillStyle = '#f1efe6'; g.fillRect(col * s / 2 + (row % 2) * s / 4 + 2, row * s / 4 + 2, s / 2 - 4, s / 4 - 4); }
  }),
};
const lambertTex = (texture: THREE.Texture, color = 0xffffff) => new THREE.MeshLambertMaterial({ map: texture, color });
/** Materials, built once (textures from canvases). Scale = metres per texture repeat. */
const M = (() => {
  const floor: Record<Floor, { material: THREE.Material; scale: number }> = {
    marble: { material: lambertTex(TEX.marble()), scale: 2 },
    parquet: { material: lambertTex(TEX.parquet()), scale: 1.6 },
    carpet: { material: lambertTex(TEX.carpet()), scale: 1.8 },
    boards: { material: lambertTex(TEX.boards()), scale: 2.2 },
    tile: { material: lambertTex(TEX.tile()), scale: .9 },
    flagstone: { material: lambertTex(TEX.flagstone()), scale: 2.4 },
    brick: { material: lambertTex(TEX.brick()), scale: 1.4 },
  };
  const plaster = new THREE.MeshLambertMaterial({ color: 0xe7dcc2 });
  const walls: Record<Walls, { upper: THREE.Material; lower: THREE.Material | null; scale: number; wainscot: number }> = {
    panelled: { upper: new THREE.MeshLambertMaterial({ color: 0xe3d3b0 }), lower: new THREE.MeshLambertMaterial({ color: 0x4a2c1c }), scale: 1, wainscot: 1.3 },
    'wallpaper-green': { upper: lambertTex(TEX.damask('#2f4a39', '#3f6149')()), lower: new THREE.MeshLambertMaterial({ color: 0x4a2c1c }), scale: 1.1, wainscot: 1 },
    'wallpaper-red': { upper: lambertTex(TEX.damask('#6a2430', '#83323f')()), lower: new THREE.MeshLambertMaterial({ color: 0x3d2418 }), scale: 1.1, wainscot: 1 },
    plaster: { upper: plaster, lower: new THREE.MeshLambertMaterial({ color: 0x8c8172 }), scale: 1, wainscot: .9 },
    stone: { upper: lambertTex(TEX.stone()), lower: null, scale: 1.6, wainscot: 0 },
    tile: { upper: plaster, lower: lambertTex(TEX.whiteTile()), scale: .6, wainscot: 1.5 },
    glass: { upper: new THREE.MeshLambertMaterial({ color: 0xb8d8c8, transparent: true, opacity: .22, depthWrite: false }), lower: new THREE.MeshLambertMaterial({ color: 0x8a5a44 }), scale: 1, wainscot: .6 },
  };
  return {
    floor, walls, plaster,
    ceiling: new THREE.MeshLambertMaterial({ color: 0xcfc3a6 }), ceilingService: new THREE.MeshLambertMaterial({ color: 0x9a9284 }),
    cap: new THREE.MeshLambertMaterial({ color: 0x2a211c }), trimDark: new THREE.MeshLambertMaterial({ color: 0x3a2216 }),
    trimLight: new THREE.MeshLambertMaterial({ color: 0xe9dcc0 }), trimService: new THREE.MeshLambertMaterial({ color: 0x6f6658 }),
    gold: new THREE.MeshLambertMaterial({ color: 0xc49a3a }), iron: new THREE.MeshLambertMaterial({ color: 0x2b2f33 }),
    night: new THREE.MeshBasicMaterial({ color: 0x223056 }), moon: new THREE.MeshBasicMaterial({ color: 0x9fb8ff, transparent: true, opacity: .1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    curtain: new THREE.MeshLambertMaterial({ color: 0x6d2231 }), curtainGreen: new THREE.MeshLambertMaterial({ color: 0x2f4a36 }),
    stair: new THREE.MeshLambertMaterial({ color: 0x5a3422 }), runner: new THREE.MeshLambertMaterial({ color: 0x7a1f2c }),
    void: new THREE.MeshBasicMaterial({ color: 0x07050a }), flame: new THREE.MeshBasicMaterial({ color: 0xffd27a }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
})();
export const archMaterials = M;

// ---------------------------------------------------------------- quads with world-space UVs, merged per material
class Quads {
  private data = new Map<THREE.Material, { p: number[]; n: number[]; uv: number[] }>();
  /** A wall rectangle in a vertical plane. axis 'x': along x at depth z = c, facing +z or -z; axis 'z': along z at x = c. */
  wall(material: THREE.Material, axis: 'x' | 'z', c: number, a0: number, a1: number, y0: number, y1: number, facing: 1 | -1, scale: number) {
    if (a1 - a0 < 1e-3 || y1 - y0 < 1e-3) return;
    const P = (a: number, y: number) => axis === 'x' ? [a, y, c] : [c, y, a];
    const n = axis === 'x' ? [0, 0, facing] : [facing, 0, 0];
    // Counter-clockwise as seen from the facing side.
    const flip = axis === 'x' ? facing < 0 : facing > 0;
    const [l, r] = flip ? [a1, a0] : [a0, a1];
    this.push(material, [P(l, y0), P(r, y0), P(r, y1), P(l, y1)], n, [[l / scale, y0 / scale], [r / scale, y0 / scale], [r / scale, y1 / scale], [l / scale, y1 / scale]]);
  }
  /** A horizontal rectangle (floor faces up, ceiling faces down). */
  flat(material: THREE.Material, x0: number, x1: number, z0: number, z1: number, y: number, up: boolean, scale: number) {
    const pts = up ? [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]] : [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
    this.push(material, pts, [0, up ? 1 : -1, 0], pts.map(p => [p[0] / scale, -p[2] / scale]));
  }
  /** A triangle fan in a vertical wall plane (arch spandrels). Points are [along, y]. */
  fan(material: THREE.Material, axis: 'x' | 'z', c: number, centre: [number, number], arc: [number, number][], facing: 1 | -1, scale: number) {
    const P = (a: number, y: number) => axis === 'x' ? [a, y, c] : [c, y, a];
    const n = axis === 'x' ? [0, 0, facing] : [facing, 0, 0];
    const d = this.bucket(material);
    for (let i = 0; i + 1 < arc.length; i++) {
      const tri = [centre, arc[i], arc[i + 1]];
      const area = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1]);
      void area;
      // Both windings: the spandrel must show from the room side whatever its orientation.
      for (const v of [...tri, tri[0], tri[2], tri[1]]) { d.p.push(...P(v[0], v[1])); d.n.push(...n); d.uv.push(v[0] / scale, v[1] / scale); }
    }
  }
  private bucket(material: THREE.Material) {
    let d = this.data.get(material);
    if (!d) { d = { p: [], n: [], uv: [] }; this.data.set(material, d); }
    return d;
  }
  private push(material: THREE.Material, pts: number[][], n: number[], uv: number[][]) {
    const d = this.bucket(material);
    for (const i of [0, 1, 2, 0, 2, 3]) { d.p.push(...pts[i]); d.n.push(...n); d.uv.push(...uv[i]); }
  }
  finish(group: THREE.Group, shadows = true) {
    for (const [material, d] of this.data) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = shadows;
      group.add(mesh);
    }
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
  const q = new Quads(), qe = new Quads(), b = new RoomBuilder(), be = new RoomBuilder();
  const plaques: THREE.BufferGeometry[] = [], pools: THREE.BufferGeometry[] = [];
  // Ornament (mouldings, frames, curtains, plaques) is drawn only for the room the player is in.
  const bo = new RoomBuilder(), bc = new RoomBuilder(), detail = new THREE.Group();
  detail.name = 'detail'; shell.add(detail);
  const style = M.walls[r.walls], H = r.ceiling, glassRoom = r.walls === 'glass';
  const trim = r.rank === 0 ? M.trimService : r.rank === 2 ? M.trimLight : M.trimDark;
  const floor = M.floor[r.floorMaterial];
  q.flat(floor.material, r.x1, r.x2, r.z1, r.z2, 0, true, floor.scale);
  // A thin dark base under the floor edge reads as wall thickness from above.
  b.box(M.cap, [(r.x1 + r.x2) / 2, -.06, (r.z1 + r.z2) / 2], [r.x2 - r.x1 + .3, .1, r.z2 - r.z1 + .3]);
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
          const mid = (cut.a0 + cut.a1) / 2, R = cut.arch, steps = 8;
          const arc = (from: number, to: number) => Array.from({ length: steps + 1 }, (_, i) => { const t = from + (to - from) * i / steps; return [mid + Math.cos(t) * R, spring + Math.sin(t) * R] as [number, number]; });
          target.fan(style.upper, line.axis, line.c, [cut.a0, cut.top], arc(Math.PI, Math.PI / 2), line.facing, style.scale);
          target.fan(style.upper, line.axis, line.c, [cut.a1, cut.top], arc(Math.PI / 2, 0), line.facing, style.scale);
        }
        a = cut.a1;
      }
      band(a, line.a1, y0, y1);
    };
    if (south) { build(q, 0, CUT); build(qe, CUT, H); } else build(q, 0, H);
    // Cap along the top of each wall; the cutaway wall gets its cap at the cut height.
    const along = (line.a0 + line.a1) / 2, len = line.a1 - line.a0;
    const capY = south ? CUT : H;
    const capPos = line.axis === 'x' ? [along, capY + .03, line.c - line.facing * .07] : [line.c - line.facing * .07, capY + .03, along];
    (south ? bc : b).box(M.cap, capPos, line.axis === 'x' ? [len + .16, .06, .3] : [.3, .06, len + .16]);
    // Baseboard, chair rail at the wainscot, and a crown moulding (not on the glass house or the cutaway wall's top).
    const strip = (builder: RoomBuilder, material: THREE.Material, y: number, h: number, depth: number, from = line.a0, to = line.a1) => {
      const mid = (from + to) / 2, l = to - from;
      if (l < .05) return;
      const out = line.c + line.facing * depth / 2;
      builder.box(material, line.axis === 'x' ? [mid, y, out] : [out, y, mid], line.axis === 'x' ? [l, h, depth] : [depth, h, l]);
    };
    let a = line.a0;
    for (const cut of cuts.filter(c => c.sill === 0)) { strip(bo, trim, .08, .16, .05, a, cut.a0); a = cut.a1; }
    strip(bo, trim, .08, .16, .05, a, line.a1);
    if (style.wainscot > 0 && !glassRoom) {
      let from = line.a0;
      const railTarget = south && style.wainscot > CUT - .05 ? be : bo;
      for (const cut of cuts) { strip(railTarget, trim, style.wainscot, .05, .04, from, cut.a0); from = cut.a1; }
      strip(railTarget, trim, style.wainscot, .05, .04, from, line.a1);
    }
    if (!glassRoom && r.rank > 0) strip(south ? be : bo, trim, H - .12, .2, .1);
    // Panelled grand rooms: pilasters every two metres.
    if (r.walls === 'panelled' && r.rank === 2 && !south) {
      for (let p = line.a0 + 1; p < line.a1 - .5; p += 2.2) {
        if (cuts.some(c => p > c.a0 - .35 && p < c.a1 + .35)) continue;
        const out = line.c + line.facing * .05;
        bo.box(M.trimDark, line.axis === 'x' ? [p, H / 2, out] : [out, H / 2, p], line.axis === 'x' ? [.26, H, .1] : [.1, H, .26]);
      }
    }
    // Glass house: iron mullions over the glass.
    if (glassRoom) {
      for (let p = line.a0; p <= line.a1 + 1e-6; p += 1.1) {
        const out = line.c + line.facing * .02, hh = south ? CUT : H;
        b.box(M.iron, line.axis === 'x' ? [p, hh / 2, out] : [out, hh / 2, p], line.axis === 'x' ? [.07, hh, .07] : [.07, hh, .07]);
      }
      strip(b, M.iron, 2.2, .06, .06); strip(b, M.iron, H - .05, .1, .1);
    }
    // Door frames (architraves) and arches, on this room's face.
    for (const cut of cuts) {
      const mid = (cut.a0 + cut.a1) / 2, out = line.c + line.facing * .06;
      const at = (p: number, y: number, d = out) => line.axis === 'x' ? [p, y, d] : [d, y, p];
      const size = (w: number, h: number, d: number) => line.axis === 'x' ? [w, h, d] : [d, h, w];
      const target = south ? be : bo;
      if (cut.front) {
        for (const e of [cut.a0 - .1, cut.a1 + .1]) { bo.box(M.trimDark, at(e, CUT / 2), size(.2, CUT, .16)); be.box(M.trimDark, at(e, (CUT + cut.top + .2) / 2), size(.2, cut.top + .2 - CUT, .16)); }
        be.box(M.trimDark, at(mid, cut.top + .14), size(cut.a1 - cut.a0 + .5, .2, .16));
        be.box(M.gold, at(mid, cut.top + .14, out - line.facing * .1), size(.4, .08, .02));
        // Outside the door: the dark porch beyond.
        q.wall(M.void, line.axis, line.c + .45, cut.a0, cut.a1, 0, CUT, line.facing, 1);
        qe.wall(M.void, line.axis, line.c + .45, cut.a0, cut.a1, CUT, cut.top, line.facing, 1);
      } else if (cut.door) {
        const frame = cut.door.style === 'service-door' ? M.trimService : r.rank === 0 ? M.trimService : M.trimDark;
        const spring = cut.arch !== undefined ? cut.top - cut.arch : cut.top;
        for (const e of [cut.a0, cut.a1]) {
          if (south && spring > CUT) bo.box(frame, at(e + (e === cut.a0 ? -.07 : .07), CUT / 2), size(.14, CUT, .12));
          else target.box(frame, at(e + (e === cut.a0 ? -.07 : .07), spring / 2), size(.14, spring, .12));
        }
        if (!south && cut.arch === undefined) target.box(frame, at(mid, cut.top + .07), size(cut.a1 - cut.a0 + .28, .14, .12));
        if (!south && cut.arch !== undefined) {
          const R = cut.arch;
          const arch = new THREE.TorusGeometry(R + .07, .08, 5, 16, Math.PI);
          bo.shape(arch, frame, at(mid, spring), [1, 1, 1.4], line.axis === 'x' ? 0 : Math.PI / 2);
          bo.box(M.gold, at(mid, spring + R + .1, out + line.facing * .03), size(.16, .22, .08));
          if (cut.door.style === 'grand-arch') for (const e of [cut.a0 - .3, cut.a1 + .3]) bo.box(M.trimLight, at(e, spring / 2, out + line.facing * .08), size(.3, spring, .24));
        }
        // A plaque above the doorway: a picture of the room it leads to.
        if (!south) {
          const other = cut.door.a === area ? cut.door.b : cut.door.a, index = AREAS.indexOf(other);
          const y = Math.min(cut.top + .45, H - .35), w = .4;
          plaques.push(plaque(line, mid, y, w, index));
        }
      } else {
        // Window: night glass, frame, sill, and (in family and grand rooms) curtains.
        const target2 = south ? be : bo, qq = south ? qe : q;
        const w = cut.a1 - cut.a0, mid2 = mid;
        qq.wall(M.night, line.axis, line.c + line.facing * .01, cut.a0, cut.a1, cut.sill, cut.top, line.facing, 1);
        target2.box(trim, at(mid2, cut.sill - .03), size(w + .2, .06, .16));
        target2.box(trim, at(mid2, cut.top + .03), size(w + .14, .06, .1));
        target2.box(trim, at(mid2, (cut.sill + cut.top) / 2), size(.05, cut.top - cut.sill, .06));
        target2.box(trim, at(mid2, (cut.sill + cut.top) * .55), size(w, .05, .06));
        if (r.rank > 0 && !glassRoom) for (const e of [cut.a0 - .12, cut.a1 + .12]) target2.box(r.walls === 'wallpaper-green' ? M.curtainGreen : M.curtain, at(e, (cut.top + .3) / 2, out + line.facing * .05), size(.32, cut.top + .3, .1));
        // Moonlight falling into the room (not through the cutaway wall).
        if (!south && !glassRoom) {
          const pool = new THREE.PlaneGeometry(w * 1.1, 1.9).rotateX(-Math.PI / 2);
          if (line.axis === 'z') pool.rotateY(Math.PI / 2);
          const inward = line.facing * 1.15;
          pools.push(pool.translate(line.axis === 'x' ? mid2 : line.c + inward, .015, line.axis === 'x' ? line.c + inward : mid2));
        }
      }
    }
  }
  // Ceiling (through the eyes only), with a centre rose in family and grand rooms.
  qe.flat(r.rank === 0 ? M.ceilingService : M.ceiling, r.x1, r.x2, r.z1, r.z2, H, false, 2);
  if (r.rank > 0) be.box(M.trimLight, [(r.x1 + r.x2) / 2, H - .04, (r.z1 + r.z2) / 2], [.8, .08, .8]);
  if (area === 'hall') buildStaircase(b, q);
  // Structure (caps, staircase, balcony) is drawn for the room and for neighbours seen through a north doorway.
  const structure = new THREE.Group(); structure.name = 'structure'; shell.add(structure);
  // The cap on top of the cutaway wall exists only in the room view (through the eyes that wall is whole).
  const cutaway = new THREE.Group(); cutaway.name = 'cutaway'; shell.add(cutaway); bc.finish(cutaway, false);
  q.finish(shell); b.finish(structure, false); bo.finish(detail, false); qe.finish(eyes, false); be.finish(eyes, false);
  if (plaques.length) detail.add(new THREE.Mesh(mergeGeometries(plaques)!, atlas.material));
  if (pools.length) { const moon = new THREE.Mesh(mergeGeometries(pools)!, M.moon); moon.renderOrder = 3; detail.add(moon); }
  eyes.visible = false;
  return { shell, eyes };
}

function plaque(line: WallLine, along: number, y: number, w: number, index: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(w, w);
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / atlas.count);
  const out = line.c + line.facing * .07;
  if (line.axis === 'x') { if (line.facing < 0) geometry.rotateY(Math.PI); return geometry.translate(along, y, out); }
  geometry.rotateY(line.facing > 0 ? Math.PI / 2 : -Math.PI / 2);
  return geometry.translate(out, y, along);
}

/** The grand staircase: a wide carpeted flight up to the balcony that runs round three sides of the hall. */
function buildStaircase(b: RoomBuilder, q: Quads) {
  const r = ROOMS.hall, s = STAIRCASE, steps = 20, depth = (s.bottom - s.top) / steps, rise = s.rise / steps, half = s.width / 2;
  for (let i = 0; i < steps; i++) {
    const top = rise * (i + 1), z = s.bottom - depth * (i + .5);
    b.box(M.stair, [s.x, top / 2, z], [s.width, top, depth]);
    b.box(M.runner, [s.x, top + .006, z], [s.width * .6, .012, depth * .98]);
  }
  // Stringers, balusters and handrails on both sides of the flight.
  for (const side of [-1, 1]) {
    const x = s.x + side * (half + .06);
    for (let i = 0; i <= steps; i += 2) {
      const z = s.bottom - depth * i, y = rise * i;
      b.box(M.trimDark, [x, y + .5, z], [.05, 1, .05]);
    }
    const len = Math.hypot(s.bottom - s.top, s.rise), angle = Math.atan2(s.rise, s.bottom - s.top);
    const rail = new THREE.Mesh(boxGeometry, M.trimDark);
    rail.scale.set(.1, .08, len); rail.position.set(x, s.rise / 2 + 1, (s.bottom + s.top) / 2); rail.rotation.x = angle;
    railMeshes.push(rail);
    b.box(M.trimDark, [x, .6, s.bottom + .1], [.24, 1.2, .24]);
    b.box(M.gold, [x, 1.26, s.bottom + .1], [.16, .12, .16]);
  }
  // Balcony: north landing and the two side galleries at the upper floor, on brackets, with a balustrade.
  const y = BALCONY.y, d = BALCONY.depth;
  const slab = (x0: number, x1: number, z0: number, z1: number) => {
    b.box(M.stair, [(x0 + x1) / 2, y - .12, (z0 + z1) / 2], [x1 - x0, .24, z1 - z0]);
    q.flat(M.floor.carpet.material, x0, x1, z0, z1, y + .005, true, M.floor.carpet.scale);
    q.flat(M.ceiling, x0, x1, z0, z1, y - .24, false, 2);
  };
  slab(r.x1, r.x2, r.z1, s.top);
  slab(r.x1, r.x1 + d, s.top, BALCONY.south);
  slab(r.x2 - d, r.x2, s.top, BALCONY.south);
  const balusters = (from: [number, number], to: [number, number]) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(2, Math.round(len / .3));
    for (let i = 0; i <= n; i++) { const t = i / n; b.box(M.trimLight, [from[0] + (to[0] - from[0]) * t, y + .45, from[1] + (to[1] - from[1]) * t], [.05, .9, .05]); }
    b.box(M.trimDark, [(from[0] + to[0]) / 2, y + .93, (from[1] + to[1]) / 2], [Math.abs(to[0] - from[0]) + .1, .08, Math.abs(to[1] - from[1]) + .1]);
  };
  balusters([r.x1 + d, s.top], [s.x - half, s.top]);
  balusters([s.x + half, s.top], [r.x2 - d, s.top]);
  balusters([r.x1 + d, s.top], [r.x1 + d, BALCONY.south]);
  balusters([r.x2 - d, s.top], [r.x2 - d, BALCONY.south]);
  balusters([r.x1, BALCONY.south], [r.x1 + d, BALCONY.south]);
  balusters([r.x2 - d, BALCONY.south], [r.x2, BALCONY.south]);
  // Upstairs doorways (dark: the first floor is not open yet): two off the landing, one off each side gallery.
  for (const x of [-3.2, 3.2]) { b.box(M.void, [x, y + 1.05, r.z1 + .1], [1.1, 2.1, .02]); b.box(M.trimDark, [x, y + 2.16, r.z1 + .12], [1.3, .12, .04]); }
  for (const [x, z] of [[r.x1 + .1, -6], [r.x2 - .1, -2.5]]) { b.box(M.void, [x, y + 1.05, z], [.02, 2.1, 1.1]); b.box(M.trimDark, [x, y + 2.16, z], [.04, .12, 1.3]); }
  // A great window over the landing, with moonlight.
  q.wall(M.night, 'x', r.z1 + .1, -1.4, 1.4, y + .9, y + 3.3, 1, 1);
  b.box(M.trimLight, [0, y + 2.1, r.z1 + .12], [.08, 2.4, .06]);
  b.box(M.trimLight, [0, y + 2.6, r.z1 + .12], [2.8, .06, .06]);
}
const railMeshes: THREE.Mesh[] = [];
/** Rails at an angle cannot be instanced boxes; they are merged and added to the hall shell here. */
export function addStairRails(group: THREE.Group) {
  const parts = railMeshes.map(rail => { rail.updateMatrix(); return (rail.geometry.index ? rail.geometry.toNonIndexed() : rail.geometry.clone()).applyMatrix4(rail.matrix); });
  group.add(new THREE.Mesh(mergeGeometries(parts.map(p => { p.deleteAttribute('uv'); return p; }))!, M.trimDark));
}

/** A chandelier: brass rings, candles and a soft glow (four draws). */
export function chandelier(x: number, y: number, z: number, size = 1): THREE.Group {
  const g = new THREE.Group(), m = new THREE.Matrix4();
  const strip = (geometry: THREE.BufferGeometry) => { const out = geometry.index ? geometry.toNonIndexed() : geometry; out.deleteAttribute('uv'); return out; };
  const brass: THREE.BufferGeometry[] = [
    strip(new THREE.TorusGeometry(.55 * size, .035 * size, 5, 20).rotateX(Math.PI / 2)),
    strip(new THREE.TorusGeometry(.3 * size, .03 * size, 5, 16).rotateX(Math.PI / 2).translate(0, .3 * size, 0)),
    strip(new THREE.BoxGeometry(.03, 3, .03).translate(0, 1.6 * size, 0)),
  ];
  g.add(new THREE.Mesh(mergeGeometries(brass)!, M.gold));
  const candles = new THREE.InstancedMesh(boxGeometry, materials.white, 8), flames = new THREE.InstancedMesh(ballGeometry, M.flame, 8);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, cx = Math.cos(a) * .55 * size, cz = Math.sin(a) * .55 * size;
    candles.setMatrixAt(i, m.makeScale(.05 * size, .18 * size, .05 * size).setPosition(cx, .1 * size, cz));
    flames.setMatrixAt(i, m.makeScale(.035 * size, .06 * size, .035 * size).setPosition(cx, .23 * size, cz));
  }
  g.add(candles, flames);
  const glowBall = new THREE.Mesh(ballGeometry, M.glow); glowBall.scale.setScalar(1.3 * size); glowBall.position.y = .15; g.add(glowBall);
  g.position.set(x, y, z);
  return g;
}
