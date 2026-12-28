import * as THREE from 'three';
import type { Floor, Walls } from '../data/architecture';
import { onQualityChange, quality } from './quality';

type Brush = CanvasRenderingContext2D;
const size = 512;
const walnut = 0x3b2418, oak = 0x5a3826, brass = 0xb08a3e, cream = 0xe6d8bb;
const burgundy = 0x5e1a26, forest = 0x23402f;
const maps: THREE.CanvasTexture[] = [];
onQualityChange(({ anisotropy }) => {
  for (const map of maps) {
    map.anisotropy = anisotropy;
    map.needsUpdate = true;
  }
});

function canvas(width = size, height = size) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  return image.getContext('2d')!;
}

function texture(g: Brush, repeat = true) {
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = quality().anisotropy;
  maps.push(map);
  return map;
}

let seed = 7;
function random() {
  seed = seed * 16807 % 2147483647;
  return seed / 2147483647;
}

function fill(g: Brush, colour: string) {
  g.fillStyle = colour;
  g.fillRect(0, 0, size, size);
}

function oval(g: Brush, x: number, y: number, w: number, h: number, colour: string, angle = 0) {
  g.fillStyle = colour;
  g.beginPath();
  g.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
  g.fill();
}

function wear(g: Brush) {
  for (let i = 0; i < 48; i++) {
    const x = random() * size, y = random() * size, r = 5 + 42 * random();
    const stain = g.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, '#2b160d12');
    stain.addColorStop(1, '#2b160d00');
    g.fillStyle = stain;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 5600; i++) {
    g.fillStyle = i % 2 ? '#fff4cf30' : '#1c19192c';
    g.fillRect(random() * size, random() * size, 1 + random(), 1);
  }
}

function painted(draw: (g: Brush) => void) {
  const g = canvas();
  draw(g);
  wear(g);
  return g;
}

function surfaceMap(draw: (g: Brush) => void) {
  return new THREE.MeshLambertMaterial({ map: texture(painted(draw)), vertexColors: true });
}

// Long fibres bend around two knots. A neutral ground takes the timber stain from vertex colours.
function wood(g: Brush) {
  fill(g, '#eeeae5');
  for (let i = -12; i < size + 12; i += 2) {
    const phase = random() * 3;
    g.beginPath();
    for (let y = 0; y <= size; y += 4) {
      const knot = Math.exp(-((y - 180) ** 2) / 6500) * Math.tanh((i - 165) / 10);
      const curl = Math.exp(-((y - 387) ** 2) / 3000) * Math.tanh((i - 385) / 9);
      const x = i + 5 * Math.sin(y / 50 + i / 74) + 1.8 * Math.sin(y / 14 + phase) + 19 * knot + 14 * curl;
      g.lineTo(x, y);
    }
    g.strokeStyle = i % 6 ? '#56371d36' : '#fff9db';
    g.lineWidth = 0.45 + random() * 1.5;
    g.stroke();
  }
  for (const [x, y] of [[165, 180], [385, 387]]) {
    oval(g, x, y, 8, 24, '#9769499a');
    oval(g, x, y, 4, 13, '#401e0d8f');
  }
}

function weave(g: Brush) {
  for (let i = 0; i < size; i += 4) {
    g.fillStyle = '#ffffff26';
    g.fillRect(i, 0, 2, size);
    g.fillRect(0, i, size, 2);
    g.fillStyle = '#17080819';
    g.fillRect(i + 2, 0, 1, size);
    g.fillRect(0, i + 2, size, 1);
  }
}

function metal(g: Brush) {
  const sheen = g.createLinearGradient(0, 0, size, size / 2);
  for (const [at, colour] of [[0, '#b49d85'], [.2, '#fffde3'], [.4, '#b89e72'], [.48, '#fffbe8'], [.54, '#fffffc'], [.83, '#ccbea7'], [1, '#eedfc3']] as const) {
    sheen.addColorStop(at, colour);
  }
  g.fillStyle = sheen;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < size; i += 2) {
    g.fillStyle = i % 6 ? '#ffffff1b' : '#5a382621';
    g.fillRect(0, i, size, 1);
  }
}

function veins(g: Brush, count: number) {
  for (let i = 0; i < count; i++) {
    const start = random() * size, direction = random() * 1.8 - .9;
    const ink = i % 2 ? '#42383938' : '#fffaf647';
    g.beginPath();
    let x = start;
    for (let y = 0; y <= size; y += 8) {
      x += direction * 8 + random() * 13 - 6.5;
      g.lineTo(x, y);
      if (random() < .1) {
        g.lineTo(x + 48, y + 28);
        g.moveTo(x, y);
      }
    }
    g.strokeStyle = ink;
    g.lineWidth = 2 + random() * 5;
    g.stroke();
    g.strokeStyle = i % 2 ? '#33282c3b' : '#fffaeb66';
    g.lineWidth = .9;
    g.stroke();
  }
}

function marble(g: Brush) {
  fill(g, '#b08a3e');
  for (let y = 0; y < size; y += 256) for (let x = 0; x < size; x += 256) {
    g.fillStyle = x === y ? '#f4ebd7' : '#504751';
    g.fillRect(x + 1, y + 1, 254, 254);
    g.strokeStyle = x === y ? '#c9b69b' : '#987961';
    g.strokeRect(x + 6, y + 6, 244, 244);
    g.save();
    g.translate(x + 128, y + 128);
    g.rotate(Math.PI / 4);
    g.fillStyle = x === y ? '#dfcea9' : '#b08a3e';
    g.fillRect(-7, -7, 14, 14);
    g.restore();
  }
  veins(g, 23);
}

function masonry(g: Brush, colours: string[], cols: number, rows: number, stagger = true) {
  fill(g, '#524339');
  const w = size / cols, h = size / rows;
  for (let row = 0; row < rows; row++) for (let col = -1; col < cols; col++) {
    const x = (col + (stagger ? row % 2 / 2 : 0)) * w, y = row * h;
    const index = stagger ? row * cols + col : row + col;
    g.fillStyle = colours[(index + colours.length) % colours.length];
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
    g.fillStyle = '#ffedbb54';
    g.fillRect(x + 2, y + 2, w - 4, 2);
    g.fillStyle = '#23140f3d';
    g.fillRect(x + 2, y + h - 5, w - 4, 3);
    if (col < 0 && x + w > 0) g.drawImage(g.canvas, 0, y, w / 2, h, size - w / 2, y, w / 2, h);
  }
}

function planks(g: Brush, parquet: boolean) {
  fill(g, '#41281e');
  const board = canvas();
  wood(board);
  const plank = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = random() < .5 ? '#9f6642' : '#b77950';
    g.fillRect(x + 1, y + 1, w - 2, h - 2);
    g.globalCompositeOperation = 'multiply';
    g.save();
    g.translate(x + w / 2, y + h / 2);
    if (w > h) g.rotate(Math.PI / 2);
    const across = Math.min(w, h) - 2, along = Math.max(w, h) - 2;
    g.drawImage(board.canvas, -across / 2, -along / 2, across, along);
    g.restore();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#f3cd922b';
    g.fillRect(x + 2, y + 2, w - 4, 2);
  };
  if (parquet) {
    // A two-board herringbone repeat, laid on a square grid.
    for (let x = -64; x < size; x += 64) for (let y = -64; y < size; y += 64) {
      const cell = (x + y) / 64 % 4;
      if (cell === 0) plank(x, y, 128, 64);
      if (Math.abs(cell) === 2) plank(x, y, 64, 128);
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const seam = (i * 193) % size;
      if (seam) plank(i * 64, 0, 64, seam);
      plank(i * 64, seam, 64, size - seam);
    }
  }
}

// Mirrored acanthus leaves around a central palmette, also used in the carpet.
function palmette(g: Brush, x: number, y: number, scale: number, ink: string) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = ink;
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(0, 96);
    g.bezierCurveTo(9, 39, 28, 61, 57, 38);
    g.bezierCurveTo(85, 17, 54, -14, 47, 18);
    g.bezierCurveTo(49, -31, 113, -8, 84, 45);
    g.bezierCurveTo(58, 81, 25, 38, 0, 96);
    g.fill();
    g.beginPath();
    g.moveTo(0, 52);
    g.bezierCurveTo(44, 6, 11, -41, 65, -58);
    g.bezierCurveTo(50, -32, 71, -31, 36, -5);
    g.bezierCurveTo(20, 14, 26, 34, 0, 52);
    g.fill();
    oval(g, 75, -41, 6, 16, ink, .58);
    oval(g, 40, 89, 9, 25, ink, .87);
    oval(g, 15, -68, 6, 25, ink, .2);
    g.restore();
  }
  oval(g, 0, -6, 12, 33, ink);
  oval(g, 0, -105, 9, 21, ink);
  g.restore();
}

function damask(g: Brush, ground: string, pattern: string) {
  fill(g, ground);
  for (const x of [0, 256, 512]) for (const y of [0, 256, 512]) {
    palmette(g, x, y, 1, pattern);
    palmette(g, x + 128, y + 128, .9, pattern);
  }
  weave(g);
}

function carpet(g: Brush, runner: boolean) {
  fill(g, '#5e1a26');
  const gold = '#d8b475';
  g.strokeStyle = gold;
  for (const edge of [10, 16, 63, 70]) {
    g.lineWidth = edge === 16 ? 4 : 2;
    if (runner) {
      for (const x of [edge, size - edge]) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, size);
        g.stroke();
      }
    } else g.strokeRect(edge, edge, size - edge * 2, size - edge * 2);
  }
  for (let i = 0; i < (runner ? 2 : 4); i++) {
    for (let y = 32; y < size; y += 64) {
      oval(g, 40, y, 15, 15, '#b08a3e');
      oval(g, 40, y, 11, 11, '#5e1a26');
      oval(g, 40, y, 4, 6, '#e6d8bb');
      oval(g, 40, y + 32, 7, 17, gold, .6);
    }
    g.translate(size, runner ? size : 0);
    g.rotate(runner ? Math.PI : Math.PI / 2);
  }
  g.strokeStyle = '#b08a3e';
  g.lineWidth = 3;
  for (const r of [110, 157]) {
    g.beginPath();
    g.arc(256, 256, r, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate(256, 256);
    g.rotate(i * Math.PI / 4);
    palmette(g, 0, -121, .46, gold);
    oval(g, 0, -56, 14, 29, '#b08a3e');
    g.restore();
  }
  oval(g, 256, 256, 32, 32, gold);
  oval(g, 256, 256, 26, 26, '#5a3826');
  oval(g, 256, 256, 10, 10, '#e6d8bb');
  weave(g);
}

function portrait(g: Brush, sitter: number) {
  const field = g.createRadialGradient(200, 160, 14, 265, 250, 300);
  field.addColorStop(0, ['#ba8857', '#778467', '#90806f'][sitter]);
  field.addColorStop(1, '#231719');
  g.fillStyle = field;
  g.fillRect(0, 0, size, size);
  const hair = ['#2c1612', '#945337', '#403833'][sitter];
  const suit = ['#23402f', '#5e1a26', '#1a1e2a'][sitter];
  const skin = ['#ca855b', '#e7bc88', '#b56643'][sitter];
  if (sitter === 1) {
    g.translate(size, 0);
    g.scale(-1, 1);
  }
  // A dark silhouette with a ruffled collar, illuminated from one side.
  oval(g, 285, 199, 100, 119, hair);
  if (sitter === 1) oval(g, 353, 138, 65, 61, hair);
  oval(g, 266, 474, 188, 161, suit, .12);
  oval(g, 248, 286, 45, 69, '#8d4e3a');
  oval(g, 226, 197, 62, 85, skin, -.12);
  oval(g, 270, 185, 31, 73, '#734333', -.18);
  oval(g, 298, 143, 52, 81, hair, -.8);
  oval(g, 245, 119, 67, 34, hair, -.5);
  oval(g, 175, 212, 18, 12, skin, -.4);
  oval(g, 207, 191, 16, 5, '#573126', -.12);
  oval(g, 202, 193, 5, 5, '#1d1719');
  oval(g, 194, 236, 12, 3, '#883527', .12);
  oval(g, 267, 214, 12, 17, skin);
  oval(g, 265, 233, 6, 10, '#b08a3e');
  if (sitter === 2) oval(g, 205, 234, 34, 9, hair, .32);
  for (let i = 0; i < 12; i++) {
    const x = 170 + i * 14;
    oval(g, x, 330 - (x - 245) ** 2 / 310, 12, 29, '#e6d8bb', (x - 242) / 95);
  }
  oval(g, 234, 359, 22, 24, '#b08a3e');
  oval(g, 234, 359, 11, 16, '#391d20');
  for (let i = 0; i < 1450; i++) {
    oval(g, random() * size, random() * size, 1 + random() * 4, 1 + random() * 10,
      i % 2 ? '#24142212' : '#efd4a50c', -.7);
  }
}

const tiles = [
  painted(wood), painted(metal), painted(g => { fill(g, '#eee9df'); weave(g); }),
  painted(g => { fill(g, '#f2eee6'); veins(g, 10); }), painted(g => carpet(g, true)),
  ...[0, 1, 2].map(i => painted(g => portrait(g, i))),
];
const gutter = 12;
const atlas = canvas(size * 4, size * 2);
tiles.forEach(({ canvas: image }, i) => {
  const x = i % 4 * size, y = i < 4 ? size : 0, inner = size - gutter * 2;
  // Extend the edge texels into a gutter for mip filtering.
  atlas.drawImage(image, x, y, size, size);
  atlas.drawImage(image, x + gutter, y + gutter, inner, inner);
  for (const edge of [0, size - 1]) {
    const offset = edge ? size - gutter : 0;
    atlas.drawImage(image, edge, 0, 1, size, x + offset, y + gutter, gutter, inner);
    atlas.drawImage(image, 0, edge, size, 1, x + gutter, y + offset, inner, gutter);
  }
});
export const atlasMaterial = new THREE.MeshLambertMaterial({ map: texture(atlas, false), vertexColors: true });
export function atlasUV(tile: number, u: number, v: number): [number, number] {
  const offset = gutter / size, span = 1 - 2 * offset;
  return [(tile % 4 + offset + u * span) / 4, (Math.floor(tile / 4) + offset + v * span) / 2];
}

const surfaces = new Map<THREE.Material, { tile: number; tint: THREE.Color }>();
const mapsByTile = tiles.map(g => texture(g, false));
function swatch(tile: number, tint = 0xffffff) {
  const material = new THREE.MeshLambertMaterial({ color: tint, map: mapsByTile[tile] });
  surfaces.set(material, { tile, tint: material.color });
  return material;
}
export function surface(material: THREE.Material, timber = false) {
  if (timber && material instanceof THREE.MeshLambertMaterial) return { tile: 0, tint: material.color };
  return surfaces.get(material);
}

function night() {
  const g = canvas();
  const sky = g.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, '#0b0d18');
  sky.addColorStop(.5, '#425d99');
  sky.addColorStop(1, '#8fa6d8');
  g.fillStyle = sky;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) oval(g, random() * size, random() * size, 1.2, 1.2, '#fffaffab');
  return new THREE.MeshBasicMaterial({ map: texture(g, false) });
}

export const M = (() => {
  const floor: Record<Floor, { material: THREE.Material; scale: number }> = {
    marble: { material: surfaceMap(marble), scale: 2 },
    parquet: { material: surfaceMap(g => planks(g, true)), scale: 1.6 },
    carpet: { material: surfaceMap(g => carpet(g, false)), scale: 1.8 },
    boards: { material: surfaceMap(g => planks(g, false)), scale: 2.2 },
    tile: { material: surfaceMap(g => masonry(g, ['#c38464', '#e6d8bb'], 2, 2, false)), scale: .9 },
    flagstone: { material: surfaceMap(g => masonry(g, ['#b6a28c', '#8d8177', '#ac9e89'], 4, 4)), scale: 2.4 },
    brick: { material: surfaceMap(g => masonry(g, ['#ac6850', '#90503e', '#a56248'], 4, 8)), scale: 1.4 },
  };
  const plain = (color: number) => new THREE.MeshLambertMaterial({ color, vertexColors: true });
  const plaster = plain(cream);
  const lower = new THREE.MeshLambertMaterial({ color: oak, map: texture(tiles[0]), vertexColors: true });
  const walls: Record<Walls, { upper: THREE.Material; lower: THREE.Material | null; scale: number; wainscot: number }> = {
    panelled: { upper: plaster, lower, scale: 1, wainscot: 1.3 },
    'wallpaper-green': { upper: surfaceMap(g => damask(g, '#23402f', '#466448')), lower, scale: 1.1, wainscot: 1 },
    'wallpaper-red': { upper: surfaceMap(g => damask(g, '#5e1a26', '#993e49')), lower, scale: 1.1, wainscot: 1 },
    plaster: { upper: plaster, lower: plain(0x8c8172), scale: 1, wainscot: .9 },
    stone: { upper: surfaceMap(g => masonry(g, ['#91897a', '#8e8278', '#a0988f'], 2, 4)), lower: null, scale: 1.6, wainscot: 0 },
    tile: { upper: plaster, lower: surfaceMap(g => masonry(g, ['#ede2d1', '#f1ede1'], 2, 4)), scale: .6, wainscot: 1.5 },
    glass: { upper: new THREE.MeshLambertMaterial({ color: 0xb8d8c8, transparent: true, opacity: .22, depthWrite: false, vertexColors: true }), lower: plain(0x8a5a44), scale: 1, wainscot: .6 },
  };
  return {
    floor, walls, plaster,
    ceiling: swatch(3, cream), ceilingService: swatch(3, 0x9a9284),
    cap: swatch(0, walnut), trimDark: swatch(0, walnut), trimLight: swatch(3, cream), trimService: swatch(0, 0x6f6658),
    gold: swatch(1, brass), iron: swatch(1, 0x2b2f33),
    night: night(), moon: new THREE.MeshBasicMaterial({ color: 0x8fa6d8, transparent: true, opacity: .14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    curtain: swatch(2, burgundy), curtainGreen: swatch(2, forest),
    stair: swatch(0, oak), runner: swatch(4), portraits: [swatch(5), swatch(6), swatch(7)],
    void: new THREE.MeshBasicMaterial({ color: 0x0b0d18 }), flame: new THREE.MeshBasicMaterial({ color: 0xffd27a }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffb661, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
})();
