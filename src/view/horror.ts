import * as THREE from 'three';
import { CELLAR, FRONT_DOOR, OBJECTS, STAIRCASE, type Area, type WorldObject } from '../data/world';
import { CONNECTIONS, openingCentre } from '../data/architecture';
import { POT_COLORS } from '../data/inhabitants';
import type { RoomState } from '../sim/deeds';
import type { InhabitantView, MonsterView } from '../sim/contract';
import { ballGeometry, boxGeometry, materials, mesh, RoomBuilder } from './kit';
import { roomMaterials as M } from './rooms';
import { HumanRig } from './rigs';
import { FK, bunFeet, carcass, facingTo, knob, local, panel, pull } from './furniture-kit';
import { MonsterRig } from './monster';
import { ball, box, Gaze, join, painted, taper } from './shapes';
import { quality } from './quality';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export { MonsterRig };

/** Merge a group's direct mesh children into one mesh per material (one draw call each), keeping their placement. */
export function bake(group: THREE.Group): void {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const meshes = group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh));
  for (const part of meshes) {
    part.updateMatrix();
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal'].includes(name)) geometry.deleteAttribute(name);
    geometry.applyMatrix4(part.matrix);
    const material = part.material as THREE.Material;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), geometry]);
    group.remove(part);
  }
  for (const [material, geometries] of byMaterial) {
    const merged = new THREE.Mesh(mergeGeometries(geometries)!, material);
    // Props do not cast shadows: the one shadow map is for furniture heights (the box puzzle) and the characters.
    merged.castShadow = false;
    group.add(merged);
  }
}

/**
 * Survival-horror visuals: the monster, the cursed inhabitants and who they become, the transformation, the sealed
 * front door, the cellar door, the vine-covered stair gate, the hiding-place furniture, and walls that close the
 * diorama rooms while seen through the player's eyes. Everything is read from snapshots; nothing here decides.
 */

/** Room state fields added by the horror simulation (optional so the view also runs on older snapshots). */
export type HorrorRooms = RoomState & {
  carriedFlower?: string | null;
  greenhouse: RoomState['greenhouse'] & { corn?: number; tomatoSick?: boolean };
  kitchen: RoomState['kitchen'] & { dish?: string[]; ingredients?: string[] };
  puzzle: RoomState['puzzle'] & { vinesCleared?: boolean; stairsOpen?: boolean };
};
export interface HorrorView {
  area: Area; time: number;
  player: { x: number; y: number; z: number; facing: number; clip: string; hidden?: string | null };
  rooms: HorrorRooms;
  monster?: MonsterView;
  inhabitants?: InhabitantView[];
  caught?: number | null;
  inspect?: { mode: string } | null;
}

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const glow = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const cone = new THREE.ConeGeometry(0.5, 1, 10);
const obj = (id: string): WorldObject => OBJECTS.find(o => o.id === id)!;
const lintels = CONNECTIONS.filter(k => k.height < 2.4).map(openingCentre);
const smooth = (n: number) => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t); };
const H = {
  void: new THREE.MeshBasicMaterial({ color: 0x050308 }),
  curse: glow(0xb067ff, 0.75), curseSoft: glow(0x9a4dff, 0.28), thorn: lambert(0x3d2a4f), vine: lambert(0x35503a), vineDark: lambert(0x253a2b),
  iron: lambert(0x2d3238), ironLight: lambert(0x4b535c), stone: lambert(0x9a948a), stoneDark: lambert(0x6e6a62), stairWood: lambert(0x7a5236),
  straw: lambert(0xe9c95a), hatStraw: lambert(0xd8b35c),
  ghost: new THREE.MeshLambertMaterial({ color: 0xdff4ff, emissive: 0x3d5f78, transparent: true, opacity: 0.62, depthWrite: false }),
  ghostEye: new THREE.MeshBasicMaterial({ color: 0x23324a, transparent: true, opacity: 0.85, depthWrite: false }),
  charm: glow(0xffd36b), charmSoft: glow(0xffc65a, 0.25),
  fabric: lambert(0x8e3b4c), fabricDark: lambert(0x6d2c3a), wardrobe: lambert(0x6b4a33), wardrobeDark: lambert(0x4e3524),
  pantry: lambert(0xb9894f), locker: lambert(0x6d8ea0), lockerDark: lambert(0x50707f), bush: lambert(0x2f7a3c), bushLight: lambert(0x4f9a4c),
  cornLeaf: lambert(0x6aa84f), corn: lambert(0xf2c838), night: new THREE.MeshBasicMaterial({ color: 0x232a4a }), ceiling: lambert(0x3a3240),
  diary: lambert(0xc0505a), petal: { red: lambert(0xe8413b), blue: lambert(0x4f78e0), yellow: lambert(0xffd23a) } as Record<string, THREE.Material>,
};
export const horrorMaterials = H;

/** Static furniture for the hiding places and other new kinds. Dynamic ones are drawn by HorrorProps (true = handled). */
export function buildHorrorFurniture(b: RoomBuilder, o: WorldObject): boolean {
  const { x, z, width: w, depth: d, height: h } = o;
  switch (o.kind) {
    case 'closet': {
      // A tall wardrobe whose slatted doors face the room (the hallway one faces south, the music one too).
      // A tall walnut wardrobe: plinth and cornice, louvred upper doors (the hiding view's slats), panelled lower doors.
      const f = local(b, x, z, 0), front = d / 2;
      carcass(f, w, h, d, H.wardrobe);
      for (const side of [-1, 1]) {
        const cx = side * w / 4, dw = w / 2 - .06;
        for (const sx of [-1, 1]) f.box(H.wardrobeDark, [cx + sx * (dw / 2 - .03), h * .58, front + .012], [.06, h * .72, .024]);
        f.box(H.wardrobeDark, [cx, h * .94, front + .012], [dw, .06, .024]);
        f.box(FK.shadow, [cx, .55 + 3 * .16, front - .01], [dw - .08, 7 * .16, .01]);
        for (let i = 0; i < 7; i++) f.box(H.wardrobeDark, [cx, 0.55 + i * 0.16, front + 0.008], [dw - .1, 0.05, 0.03]);
        panel(f, cx, .3, dw, .32, front, H.wardrobeDark, H.wardrobe);
        pull(f, side * .07, h * .52, front + .02, .02);
        f.box(FK.brass, [side * .07, h * .52, front + .035], [.025, .14, .02]);
      }
      f.box(H.wardrobeDark, [0, h / 2, front + 0.01], [0.025, h - 0.2, 0.03]);
      return true;
    }
    case 'curtain': {
      // A night window behind long heavy curtains: the right one hangs a little open.
      b.box(H.night, [x, 1.15, z - 0.07], [1.0, 1.0, 0.02]);
      b.box(materials.trim, [x, 1.15, z - 0.06], [0.05, 1.0, 0.03]);
      b.box(materials.trim, [x, 1.15, z - 0.06], [1.0, 0.05, 0.03]);
      b.box(materials.darkWood, [x, h + 0.02, z], [w + 0.2, 0.05, 0.05]);
      for (let i = 0; i < 6; i++) {
        const fx = x - w / 2 + 0.11 + i * 0.13 + (i > 2 ? 0.25 : 0);
        b.box(i % 2 ? H.fabricDark : H.fabric, [fx, h / 2, z + (i % 2) * 0.04], [0.15, h, 0.08]);
      }
      return true;
    }
    case 'cupboard': {
      // A housekeeper's cupboard: two tall panelled doors over a drawer, brass knobs, left a finger's gap apart.
      const f = local(b, x, z, 0), front = d / 2;
      carcass(f, w, h, d, H.wardrobe);
      for (const side of [-1, 1]) {
        panel(f, side * (w / 4 + .01), h * .6, w / 2 - .07, h * .58, front, H.wardrobeDark, H.wardrobe);
        knob(f, side * .07, h * .55, front + .02);
      }
      panel(f, 0, h * .2, w - .12, h * .14, front, H.wardrobeDark, H.wardrobe);
      pull(f, 0, h * .2, front + .02, .14);
      f.box(FK.shadow, [0, h * .6, front + .005], [.03, h * .58, .01]);
      return true;
    }
    case 'shelf':
      b.box(materials.wood, [x, h - 0.03, z], [w, 0.06, d]);
      b.box(materials.wood, [x, 0.3, z], [w, 0.05, d]);
      for (const side of [-1, 1]) b.box(materials.darkWood, [x + side * (w / 2 - 0.03), h / 2, z], [0.05, h, d]);
      // A framed photo of the gardener's family, and a small pot.
      b.box(materials.darkWood, [x + 0.3, h + 0.13, z - 0.05], [0.2, 0.24, 0.03]);
      b.box(H.night, [x + 0.3, h + 0.13, z - 0.03], [0.15, 0.18, 0.01]);
      b.box(H.hatStraw, [x + 0.27, h + 0.12, z - 0.02], [0.04, 0.05, 0.01]);
      b.box(H.petal.yellow, [x + 0.34, h + 0.1, z - 0.02], [0.03, 0.08, 0.01]);
      return true;
    case 'diary':
      b.box(H.diary, [x, h - 0.015, z], [w, 0.04, d]);
      b.box(M.paper, [x + 0.01, h - 0.012, z], [w - 0.04, 0.03, d - 0.02]);
      b.box(materials.gold, [x - w / 2 + 0.03, h + 0.008, z], [0.02, 0.005, d - 0.04]);
      return true;
    case 'chest':
      if (o.id !== 'storage-chest') return false;
      // A sea chest: planked sides, iron straps and corners, a hasp, rope handles, bun feet.
      const f = local(b, x, z, 0);
      f.box(materials.wood, [0, h / 2 - 0.01, 0], [w, h - 0.08, d]);
      for (let i = 1; i < 4; i++) f.box(materials.darkWood, [0, i * (h - .08) / 4, d / 2 + .004], [w - .02, .012, .01]);
      f.box(materials.darkWood, [0, h - 0.03, 0], [w + 0.03, 0.08, d + 0.03]);
      for (const dx of [-0.38, 0.38]) f.box(FK.iron, [dx, h / 2, d / 2 + 0.008], [0.06, h, 0.02]);
      for (const sx of [-1, 1]) f.box(FK.iron, [sx * (w / 2 - .03), h / 2, d / 2 + .01], [.07, h - .02, .02]);
      f.box(FK.brass, [0, h - 0.15, d / 2 + 0.018], [0.1, 0.12, 0.02]);
      for (const sx of [-1, 1]) f.shape(new THREE.TorusGeometry(.07, .015, 4, 10, Math.PI), FK.cream, [sx * (w / 2 + .01), h * .6, 0], [1, 1, 1], Math.PI / 2);
      bunFeet(f, w, d, .035);
      return true;
    case 'bush':
      for (const [dx, dy, dz, r, m] of [[-0.4, 0.45, 0, 0.45, H.bush], [0.35, 0.5, 0.05, 0.5, H.bush], [0, 0.85, -0.05, 0.5, H.bushLight], [-0.2, 1.1, 0.1, 0.35, H.bush], [0.3, 1.05, -0.1, 0.38, H.bushLight], [0.05, 0.35, 0.25, 0.4, H.bushLight]] as const) {
        b.shape(ballGeometry, m, [x + dx, dy, z + dz], [r, r * 0.9, r * 0.85]);
      }
      b.shape(cylinder, M.terracotta, [x, 0.15, z], [w * 0.8, 0.3, d * 0.8]);
      return true;
    case 'corn':
      b.shape(cylinder, M.soil, [x, 0.05, z], [w, 0.1, d]);
      for (const [dx, dz] of [[-0.2, -0.1], [0.18, -0.12], [0, 0.18]]) {
        b.box(H.cornLeaf, [x + dx, h / 2, z + dz], [0.05, h, 0.05]);
        for (let i = 0; i < 3; i++) b.box(H.cornLeaf, [x + dx + (i % 2 ? 0.14 : -0.14), 0.5 + i * 0.4, z + dz], [0.28, 0.03, 0.07], );
        b.box(H.straw, [x + dx, h + 0.06, z + dz], [0.04, 0.14, 0.04]);
      }
      return true;
    case 'pantry': {
      carcass(local(b, x, z, facingTo(-1, 0)), d, h, w, H.pantry);
      for (const dz of [-d / 4, d / 4 + .02]) panel(local(b, x - w / 2 + .005, z + dz, facingTo(-1, 0)), 0, h * .62, d / 2 - .12, h * .3, 0, materials.darkWood, H.pantry);
      // Its door faces the room (west), left a crack open.
      b.box(materials.darkWood, [x - w / 2 - 0.01, h / 2, z - d / 4], [0.02, h - 0.1, d / 2 - 0.04]);
      b.box(materials.darkWood, [x - w / 2 - 0.01, h / 2, z + d / 4 + 0.02], [0.02, h - 0.1, d / 2 - 0.08]);
      b.box(materials.gold, [x - w / 2 - 0.03, h * 0.5, z + 0.05], [0.03, 0.12, 0.03]);
      return true;
    }
    case 'locker':
      b.box(H.locker, [x, h / 2 + .04, z], [w, h - .08, d]);
      b.box(FK.iron, [x, .04, z], [w - .02, .08, d - .02]);
      b.box(H.lockerDark, [x, h + .01, z], [w + .02, .03, d + .02]);
      for (const y of [h * .3, h * .55]) b.box(H.lockerDark, [x + w / 2 + .004, y, z], [.008, .015, d * .7]);
      for (let i = 0; i < 4; i++) b.box(H.lockerDark, [x + w / 2 + 0.005, h * 0.72 + i * 0.05, z], [0.01, 0.02, d * 0.6]);
      b.box(H.lockerDark, [x + w / 2 + 0.006, h / 2, z - d / 2 + 0.06], [0.012, h - 0.1, 0.02]);
      b.box(M.steel, [x + w / 2 + 0.02, h * 0.48, z + d / 4], [0.03, 0.1, 0.03]);
      return true;
    case 'scarecrow': case 'ghost': case 'flower': case 'gate': case 'vine': case 'cellar': case 'letter':
      return true; // dynamic: HorrorProps / RoomProps
  }
  return false;
}

/** The chef's shroud has a soft, uneven edge. Fade the cloth into the air in vertex alpha. */
function veil() {
  const cloth = new THREE.CylinderGeometry(0.22, 0.33, 0.82, 24, 5, true);
  const position = cloth.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4);
  for (let i = 0; i < position.count; i++) {
    const t = 0.5 - position.getY(i) / 0.82;
    const angle = Math.atan2(position.getX(i), position.getZ(i));
    const fold = Math.sin(angle * 6 + t);
    position.setXYZ(i, position.getX(i) * (1 + fold * 0.09),
      position.getY(i) + 0.84 + t * t * (0.11 * fold + 0.06 * Math.sin(angle * 3)),
      position.getZ(i) - t * t * 0.14);
    colors.setXYZW(i, 0.57 + fold * 0.1, 0.8, 1, 1 - t * t);
  }
  cloth.setAttribute('color', colors);
  cloth.computeVertexNormals();
  return new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({
    vertexColors: true, transparent: true, depthWrite: false, emissive: 0x3d5f78,
  }));
}

export class GhostRig {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private gaze = new Gaze();
  private shroud = veil();
  private trail: THREE.Mesh;
  private eyes: THREE.Mesh;
  private mouth: THREE.Mesh;
  private hands: THREE.Mesh[] = [];
  readonly materials: THREE.Material[] = [];
  private lastTime = -1;

  constructor() {
    const skin = H.ghost.clone(), eye = H.ghostEye.clone();
    this.materials.push(skin, eye, this.shroud.material);
    this.root.add(this.body);
    this.body.add(this.head, this.shroud);
    this.head.position.y = 1.22;
    const hat = [taper(0xe6d8bb, 0, 0.34, -0.04, 0.151, 0.166, 0.14)];
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      hat.push(ball(0xe6d8bb, Math.sin(a) * 0.11, 0.424, Math.cos(a) * 0.11 - 0.04, 0.104, 0.091, 0.103));
    }
    const cap = skin.clone();
    cap.vertexColors = true;
    this.head.add(new THREE.Mesh(join(ball(0xdff4ff, 0, 0, 0, 0.31, 0.32, 0.28), ...hat), cap));
    this.eyes = new THREE.Mesh(join(...[-1, 1].map(side =>
      ball(0xffffff, side * 0.106, 0, 0.262, 0.043, 0.065, 0.019))), eye);
    this.eyes.position.y = 0.025;
    this.mouth = mesh(this.head, ballGeometry, eye, [0, -0.085, 0.27], [0.04, 0.041, 0.017]);
    this.head.add(this.eyes);
    for (const side of [-1, 1]) {
      this.hands.push(mesh(this.body, ballGeometry, skin, [side * 0.33, 0.98, 0.08], [0.087, 0.115, 0.082]));
    }
    this.materials.push(cap);
    const mist = H.ghost.clone();
    this.materials.push(mist);
    this.trail = new THREE.Mesh(join(
      ball(0xffffff, 0, 0.63, -0.23, 0.17, 0.19, 0.2),
      ball(0xffffff, 0.04, 0.54, -0.5, 0.095, 0.09, 0.16),
      ball(0xffffff, 0.08, 0.62, -0.73, 0.046, 0.046, 0.087)), mist);
    this.body.add(this.trail);
  }

  setGaze(target: THREE.Vector3 | null) { this.gaze.set(target); }

  pose(clip: string, time: number, fade = 1) {
    const dt = this.lastTime < 0 ? 0.1 : THREE.MathUtils.clamp(time - this.lastTime, 0, 0.1);
    this.lastTime = time;
    const sad = clip === 'sad', sniff = clip === 'sniff', taste = clip === 'taste';
    const bob = Math.sin(time * 2.1) * 0.08;
    this.body.position.y = bob - (sad ? 0.12 : 0);
    this.body.rotation.z = Math.sin(time * 1.3) * 0.06;
    this.gaze.apply(this.head, 1 - Math.exp(-dt * 7), sniff ? Math.sin(time * 4) * 0.25 : 0,
      sniff ? 0.35 : taste || sad ? 0.25 : 0, sad ? -0.12 : 0);
    this.shroud.rotation.y = 0.17 * Math.sin(time * 1.6);
    this.trail.rotation.y = 0.16 * Math.sin(time * 1.8);
    this.trail.position.y = -bob * 0.56;
    this.eyes.scale.y = sad || time % 3.9 < 0.12 ? 0.36 : 1;
    this.mouth.scale.y = taste ? 0.06 + Math.abs(Math.sin(time * 9)) * 0.03 : sad ? 0.014 : 0.04;
    for (let i = 0; i < 2; i++) {
      const hand = this.hands[i];
      hand.position.y = 0.98 + (taste || sniff ? 0.2 : 0) + Math.sin(time * 2.4 + i) * 0.04;
      hand.position.z = taste ? 0.25 : 0.08;
    }
    this.materials[0].opacity = 0.74 * fade;
    this.materials[1].opacity = 0.92 * fade;
    this.materials[2].opacity = 0.65 * fade;
    this.materials[3].opacity = 0.74 * fade;
    this.materials[4].opacity = 0.24 * fade;
  }
}

/** Sewn details and straw are part of the two moving pieces. */
export class ScarecrowRig {
  readonly root = new THREE.Group();
  private head = new THREE.Group();
  private frame = new THREE.Group();
  private cloth: THREE.MeshLambertMaterial;
  private sack: THREE.MeshLambertMaterial;

  constructor() {
    this.root.add(this.frame);
    this.frame.add(this.head);
    this.head.position.set(0, 1.42, 0);
    const straw = 0xe9c95a, hat = 0xd8b35c, thread = 0x4a3622;
    const coat = [
      taper(0x5a3826, 0, 0.04, 0, 0.23, 0.27, 0.08, 0.86),
      taper(0x3b2418, 0, 0.8, -0.04, 0.036, 0.045, 1.6),
      box(0x3b2418, 0, 1.3, -0.04, 1.05, 0.06, 0.06),
      taper(0x7d9c5a, 0, 1.115, 0, 0.211, 0.245, 0.5, 0.59),
      taper(0x5a3826, 0, 0.95, 0, 0.242, 0.247, 0.053, 0.61),
      box(0x23402f, 0, 0, 0, 0.122, 0.108, 0.025).rotateZ(0.08).translate(0.093, 1.095, 0.13),
    ];
    const face = [
      ball(0xd9c08a, 0, 0.17, 0.02, 0.212, 0.211, 0.19),
      taper(hat, 0, 0.324, 0, 0.329, 0.335, 0.033),
      taper(hat, 0, 0.398, 0, 0.17, 0.191, 0.139),
      taper(0x23402f, 0, 0.364, 0, 0.193, 0.2, 0.045),
      ball(0xb08a3e, 0, 0.165, 0.203, 0.024, 0.025, 0.017),
    ];
    for (const side of [-1, 1]) {
      coat.push(taper(0x7d9c5a, 0, 0, 0, 0.08, 0.108, 0.3).rotateZ(side * Math.PI / 2).translate(side * 0.32, 1.3, 0));
      for (let i = 0; i < 7; i++) {
        const angle = (i - 3) * 0.21;
        coat.push(taper(straw, 0, 0, 0, 0.005, 0.014, 0.17 + 0.025 * (i % 3))
          .rotateZ(side * (Math.PI / 2 + angle)).translate(side * 0.515, 1.3 + angle * 0.04, 0.012 * (i % 3)));
        face.push(taper(straw, 0, 0, 0, 0.004, 0.015, 0.14 + 0.02 * (i % 2))
          .rotateZ(side * (1.95 + angle)).translate(side * 0.194, 0.248, -0.09 + i * 0.032));
      }
      for (const slope of [-0.7, 0.7]) {
        face.push(box(thread, 0, 0, 0, 0.075, 0.015, 0.012).rotateZ(slope).translate(side * 0.078, 0.211, 0.191));
      }
      coat.push(taper(straw, side * 0.1, 0.824, 0.028, 0.029, 0.011, 0.146));
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.023, y = 0.09 + x * x * 3;
      const z = 0.02 + 0.19 * Math.sqrt(1 - (x / 0.212) ** 2 - ((y - 0.17) / 0.211) ** 2);
      face.push(box(thread, x, y, z, 0.026, 0.008, 0.012), box(thread, x, y, z, 0.008, 0.031, 0.013));
    }
    this.cloth = painted(this.frame, ...coat).material;
    this.sack = painted(this.head, ...face).material;
    this.cloth.transparent = this.sack.transparent = true;
  }

  pose(clip: string, time: number, flowerSide: number, fade = 1) {
    const tremble = clip === 'tremble' ? Math.sin(time * 40) * 0.03 : 0;
    const pitch = clip === 'still' ? 0.55 : clip === 'turn' ? 0.05 : 0;
    const yaw = clip === 'turn' ? flowerSide * 0.9 : 0;
    this.head.rotation.x += (pitch - this.head.rotation.x) * 0.06;
    this.head.rotation.y += (yaw - this.head.rotation.y) * 0.06;
    this.head.rotation.z = tremble * 2 + (clip === 'lift' ? Math.sin(time * 1.5) * 0.06 : 0);
    this.frame.rotation.z = tremble;
    this.cloth.opacity = this.sack.opacity = fade;
  }
}

function restoredRig(id: string): HumanRig {
  return id === 'gardener' ? new HumanRig(0x5f9a4c, 0x8b6a4a) : new HumanRig(0xf6f3ec, 0x6b3a2a);
}

/** One pool for both inhabitants. The same three draws cover ambient wisps and restoration. */
class TransformFx {
  readonly group = new THREE.Group();
  private column: THREE.Mesh;
  private ring: THREE.Mesh;
  private sparks: THREE.InstancedMesh;
  private matrix = new THREE.Matrix4();
  private tint = new THREE.Color();
  private count = 0;

  constructor() {
    const beam = new THREE.CylinderGeometry(0.38, 0.63, 2.65, 24, 8, true);
    const colors = new THREE.BufferAttribute(new Float32Array(beam.attributes.position.count * 4), 4);
    for (let i = 0; i < colors.count; i++) {
      const y = beam.attributes.position.getY(i) / 2.65 + 0.5;
      colors.setXYZW(i, 1, 0.83, 0.54, Math.sin(Math.PI * y) * (1 - y));
    }
    beam.setAttribute('color', colors);
    const light = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.column = mesh(this.group, beam, light, [0, 1.33, 0], [1, 1, 1]);
    this.ring = mesh(this.group, new THREE.RingGeometry(0.94, 1, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffe9a7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      [0, 0.045, 0], [1, 1, 1]);
    const mote = new THREE.OctahedronGeometry(1);
    this.sparks = new THREE.InstancedMesh(mote, new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }), 144);
    this.sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparks.setColorAt(0, this.tint);
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);
    this.group.visible = false;
  }

  begin() {
    this.count = 0;
    this.column.visible = this.ring.visible = false;
  }

  add(person: InhabitantView, time: number) {
    const changing = person.form === 'transforming';
    const p = changing ? person.transform : 0;
    const swell = smooth(p / 0.55);
    const fade = 1 - smooth((p - 0.7) / 0.3);
    const flash = Math.exp(-(((p - 0.6) / 0.075) ** 2));
    if (changing) {
      this.column.visible = true;
      this.column.position.set(person.x, 1.33, person.z);
      const width = 0.8 + 0.35 * swell + 0.6 * flash;
      this.column.scale.set(width, 1, width);
      (this.column.material as THREE.Material).opacity = (0.22 + 0.46 * swell + 0.9 * flash) * fade;
      this.ring.visible = p > 0.48;
      this.ring.position.set(person.x, 0.045, person.z);
      this.ring.scale.setScalar(0.25 + 1.35 * smooth((p - 0.48) / 0.4));
      (this.ring.material as THREE.Material).opacity = smooth((p - 0.48) / 0.12) * fade * 0.72;
    }
    const total = Math.round((changing ? 48 : 8) * quality().particleScale);
    for (let i = 0; i < total; i++) {
      const age = (i / total + time * (changing ? 0.69 : 0.24)) % 1;
      const a = i * 2.399 + time * (changing ? 4 : 1) + age * 3;
      const r = 0.51 + 0.13 * Math.sin(i * 2.4) + (changing ? 0.42 - 0.57 * swell + flash * 0.48 : 0);
      const s = (0.019 + i % 4 * 0.007) * Math.sin(age * Math.PI) * fade;
      this.matrix.makeScale(s, s * (i % 3 ? 1.5 : 3.6), s);
      this.matrix.setPosition(person.x + Math.cos(a) * r, 0.12 + age * (changing ? 2.48 : 1.67), person.z + Math.sin(a) * r);
      this.sparks.setMatrixAt(this.count, this.matrix);
      this.tint.setHex(changing ? (i % 3 ? 0xffb661 : 0xfff5d3) : 0x8fa6d8);
      this.sparks.setColorAt(this.count++, this.tint.multiplyScalar(changing ? 1 : 0.62));
    }
  }

  end() {
    this.group.visible = this.count > 0;
    this.sparks.count = this.count;
    if (!this.count) return;
    this.sparks.instanceMatrix.needsUpdate = true;
    this.sparks.instanceColor!.needsUpdate = true;
  }
}

/** Builds and animates everything above. One instance, owned by MansionView. */
export class HorrorProps {
  readonly monster = new MonsterRig();
  private ghost = new GhostRig();
  private scarecrow = new ScarecrowRig();
  private humans = new Map<string, HumanRig>();
  private fx = new TransformFx();
  private cellarDoor = new THREE.Group();
  private gateLeaves: THREE.Group[] = [];
  private vines = new THREE.Group();
  private seal = new THREE.Group();
  private charm = new THREE.Group();
  private letter = new THREE.Group();
  private opening = { cellar: 0, gate: 0, vines: 1 };
  private playerEyes = new THREE.Vector3();

  constructor(scene: THREE.Scene, groups: Map<Area, THREE.Group>) {
    scene.add(this.monster.root, this.ghost.root, this.scarecrow.root, this.fx.group);
    for (const id of ['gardener', 'chef']) { const rig = restoredRig(id); rig.root.visible = false; this.humans.set(id, rig); scene.add(rig.root); }
    // Cellar door: heavy, iron-banded, in the service passage's north wall, opening onto steps going down.
    const service = groups.get('service')!, hall = groups.get('hall')!, foyer = groups.get('foyer')!, cz = CELLAR.z;
    mesh(service, boxGeometry, H.void, [CELLAR.x, 1.0, cz - 0.12], [CELLAR.width, 2.0, 0.2]);
    for (let i = 0; i < 4; i++) mesh(service, boxGeometry, H.stoneDark, [CELLAR.x, 0.02 - i * 0.12, cz - 0.25 - i * 0.18], [CELLAR.width - 0.1, 0.05, 0.16]);
    for (const side of [-1, 1]) mesh(service, boxGeometry, materials.darkWood, [CELLAR.x + side * (CELLAR.width / 2 + 0.06), 1.0, cz + 0.05], [0.12, 2.0, 0.2]);
    mesh(service, boxGeometry, materials.darkWood, [CELLAR.x, 2.04, cz + 0.05], [CELLAR.width + 0.24, 0.1, 0.2]);
    this.cellarDoor.position.set(CELLAR.x - CELLAR.width / 2, 0, cz + 0.06);
    mesh(this.cellarDoor, boxGeometry, lambert(0x3e2c22), [CELLAR.width / 2, 0.99, 0], [CELLAR.width - 0.02, 1.98, 0.08]);
    for (const y of [0.35, 1.0, 1.65]) mesh(this.cellarDoor, boxGeometry, H.iron, [CELLAR.width / 2, y, 0.05], [CELLAR.width - 0.06, 0.08, 0.02]);
    mesh(this.cellarDoor, ringGeometryLike(), H.ironLight, [CELLAR.width - 0.18, 1.0, 0.08], [0.08, 0.08, 0.08]);
    service.add(this.cellarDoor);
    // The iron gate at the foot of the grand staircase (the staircase itself is part of the hall's architecture).
    const gz = STAIRCASE.gateZ, half = 1.7;
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.position.set(STAIRCASE.x + side * half, 0, gz);
      const out = -side * half / 2;
      for (let i = 0; i < 6; i++) mesh(leaf, boxGeometry, H.iron, [out + (i - 2.5) * (half / 6.4), 0.98, 0], [0.035, 1.92, 0.035]);
      for (const y of [0.12, 1.0, 1.88]) mesh(leaf, boxGeometry, H.iron, [out, y, 0], [half - 0.04, 0.05, 0.05]);
      for (let i = 0; i < 6; i++) mesh(leaf, cone, H.iron, [out + (i - 2.5) * (half / 6.4), 2.0, 0], [0.06, 0.12, 0.06]);
      if (side > 0) mesh(leaf, boxGeometry, H.iron, [-0.08, 1.0, 0.04], [0.14, 0.18, 0.08]);
      bake(leaf);
      hall.add(leaf); this.gateLeaves.push(leaf);
    }
    // Cursed vines over the gate: thick dark stems with purple thorns, glowing faintly.
    for (let i = 0; i < 9; i++) {
      const vx = STAIRCASE.x - half + 0.15 + i * (half * 2 - 0.3) / 8;
      const stem = mesh(this.vines, boxGeometry, H.vineDark, [vx, 0.95 + Math.sin(i * 1.7) * 0.15, gz + 0.16], [0.07, 1.95, 0.07]);
      stem.rotation.z = (i % 2 ? 1 : -1) * (0.25 + (i % 4) * 0.1);
    }
    for (let i = 0; i < 6; i++) { const cross = mesh(this.vines, boxGeometry, H.vineDark, [STAIRCASE.x, 0.3 + i * 0.33, gz + 0.18], [half * 2 - 0.1, 0.06, 0.06]); cross.rotation.z = Math.sin(i * 2.1) * 0.08; }
    for (let i = 0; i < 22; i++) mesh(this.vines, cone, i % 3 ? H.thorn : H.curse, [STAIRCASE.x - half + 0.1 + ((i * 0.37) % 1) * (half * 2 - 0.2), 0.2 + ((i * 0.61) % 1) * 1.8, gz + 0.24], [0.07, 0.14, 0.07]).rotation.set(1.2, 0, i);
    for (let i = 0; i < 7; i++) mesh(this.vines, ballGeometry, H.vineDark, [STAIRCASE.x - half + 0.2 + i * 0.5, 0.15 + (i % 3) * 0.06, gz + 0.24], [0.16, 0.12, 0.13]);
    bake(this.vines);
    hall.add(this.vines);
    // The seal on the inside of the front door: a slowly turning purple sigil, and a few vines.
    const fx = FRONT_DOOR.x, fz = FRONT_DOOR.z;
    this.seal.position.set(fx, 1.2, fz - 0.095); // on the door, behind the paper sign
    this.seal.rotation.y = Math.PI;
    mesh(this.seal, new THREE.RingGeometry(0.42, 0.47, 40), H.curse, [0, 0, 0], [1, 1, 1]);
    mesh(this.seal, new THREE.RingGeometry(0.25, 0.28, 6), H.curse, [0, 0, 0.002], [1, 1, 1]);
    // Six forked marks share the luminous ring's baked mesh.
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const mark = new THREE.Group();
      mark.rotation.z = -angle;
      mesh(mark, boxGeometry, H.curse, [0, 0.353, 0.002], [0.018, 0.14, 0.004]);
      for (const side of [-1, 1]) {
        mesh(mark, boxGeometry, H.curse, [side * 0.033, 0.344, 0.002], [0.015, 0.094, 0.004]).rotation.z = side * 0.79;
      }
      mesh(mark, boxGeometry, H.curse, [0, 0.392, 0.002], [0.035, 0.035, 0.004]).rotation.z = Math.PI / 4;
      mark.updateMatrix();
      for (const part of mark.children) part.applyMatrix4(mark.matrix);
      this.seal.add(...mark.children);
    }
    mesh(this.seal, new THREE.CircleGeometry(0.62, 32), H.curseSoft, [0, 0, -0.004], [1, 1, 1]);
    bake(this.seal);
    foyer.add(this.seal);
    // Its purple light pools on the floor, so the sealed door is felt even from the room camera.
    const pool = mesh(foyer, new THREE.CircleGeometry(1, 32), H.curseSoft, [fx, 0.02, fz - 0.9], [1.3, 1, 1]);
    pool.rotation.x = -Math.PI / 2;
    const doorVines = new THREE.Group();
    for (const [vx, tilt] of [[-0.55, 0.3], [0.5, -0.4], [-0.15, -0.2], [0.25, 0.5]]) {
      const vine = mesh(doorVines, boxGeometry, H.vineDark, [fx + vx, 0.5, fz - 0.15], [0.06, 0.95, 0.05]); vine.rotation.z = tilt;
    }
    bake(doorVines); foyer.add(doorVines);
    // A warm charm above the sitting-room door, on the hall side: the monster cannot pass it.
    this.charm.position.set(-5.5 + 0.1, 2.75, 0.4);
    this.charm.rotation.y = Math.PI / 2;
    mesh(this.charm, new THREE.CircleGeometry(0.34, 24), H.charmSoft, [0, 0, -0.005], [1, 1, 1]);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const ray = mesh(this.charm, boxGeometry, H.charm, [Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.01], [0.05, 0.16, 0.01]); ray.rotation.z = -a;
    }
    mesh(this.charm, ballGeometry, H.charm, [0, 0, 0.012], [0.06, 0.06, 0.01]);
    bake(this.charm);
    hall.add(this.charm);
    // Ken's letter lies in the safe now; the chef keeps the stairs key herself.
    const safe = obj('safe');
    mesh(this.letter, boxGeometry, M.paper, [0, 0, 0], [0.24, 0.006, 0.17]);
    mesh(this.letter, boxGeometry, lambert(0xd9473a), [0, 0.005, 0.02], [0.05, 0.004, 0.05]);
    this.letter.position.set(safe.x, 0.32, safe.z + 0.02);
    this.letter.rotation.y = 0.15;
    groups.get('dog')!.add(this.letter);
  }

  update(v: HorrorView, dt: number, shown: (area: Area | 'cellar') => boolean, firstPerson: boolean) {
    const { time, rooms } = v, puzzle = rooms.puzzle;
    void firstPerson;
    // Monster
    const m = v.monster, rig = this.monster;
    rig.root.visible = !!m && m.area !== 'cellar' && shown(m.area) && m.state !== 'resting' && m.state !== 'asleep';
    if (m) {
      rig.root.position.set(m.x, 0, m.z);
      rig.root.rotation.y = m.facing;
      // Duck under door lintels.
      let crouch = 0;
      for (const c of lintels) if (Math.hypot(m.x - c.x, m.z - c.z) < 0.8) crouch = 1;
      if (Math.abs(m.x - CELLAR.x) < 0.9 && m.z < CELLAR.z + 0.6) crouch = 1;
      rig.pose(m.clip, time, crouch);
      // Coming up out of the cellar: it rises from the steps.
      rig.root.position.y = m.z < CELLAR.z ? Math.max(-0.6, (m.z - CELLAR.z) * 0.9) : 0;
    }
    const cellarNear = !!m && Math.hypot(m.x - CELLAR.x, m.z - CELLAR.z) < 1.6 && m.state !== 'resting' && m.state !== 'asleep';
    this.opening.cellar += ((cellarNear ? 1 : 0) - this.opening.cellar) * Math.min(1, dt * 4);
    this.cellarDoor.rotation.y = -this.opening.cellar * 1.6;
    // Stair gate, vines, seal and charm
    this.opening.gate += ((puzzle.stairsOpen ? 1 : 0) - this.opening.gate) * Math.min(1, dt * 1.5);
    for (let i = 0; i < this.gateLeaves.length; i++) {
      this.gateLeaves[i].rotation.y = (i === 0 ? -1 : 1) * this.opening.gate * 1.7;
    }
    this.opening.vines += ((puzzle.vinesCleared ? 0 : 1) - this.opening.vines) * Math.min(1, dt * 1.2);
    this.vines.visible = this.opening.vines > 0.02;
    this.vines.scale.set(1, Math.max(0.02, this.opening.vines), 1);
    this.seal.rotation.z = time * 0.25;
    const pulse = 0.75 + Math.sin(time * 2.2) * 0.2;
    H.curse.opacity = pulse; H.curseSoft.opacity = 0.18 + Math.sin(time * 2.2) * 0.08;
    this.charm.scale.setScalar(1 + Math.sin(time * 1.7) * 0.04);
    this.letter.visible = puzzle.opened.includes('safe');
    // Inhabitants
    this.fx.begin();
    this.playerEyes.set(v.player.x, v.player.y + 1.4, v.player.z);
    if (v.inhabitants) for (const person of v.inhabitants) {
      const human = this.humans.get(person.id)!;
      const before = person.form === 'cursed' || (person.form === 'transforming' && person.transform < 0.6);
      const visible = shown(person.area);
      if (visible && person.form !== 'restored') this.fx.add(person, time);
      const glance = person.area === v.area && !v.player.hidden && Math.hypot(person.x - v.player.x, person.z - v.player.z) < 3.5;
      const vanish = person.form === 'transforming' ? 1 - smooth((person.transform - 0.4) / 0.2) : 1;
      const appear = person.form === 'transforming' ? smooth((person.transform - 0.6) / 0.25) : 1;
      if (person.id === 'gardener') {
        this.scarecrow.root.visible = visible && before;
        this.scarecrow.root.position.set(person.x, 0, person.z);
        this.scarecrow.root.rotation.y = person.facing;
        this.scarecrow.root.scale.setScalar(vanish);
        const flower = obj('flower-2');
        this.scarecrow.pose(person.clip, time, Math.sign(Math.sin(Math.atan2(flower.x - person.x, flower.z - person.z) - person.facing)) || 1, vanish);
      } else {
        this.ghost.root.visible = visible && before;
        this.ghost.root.position.set(person.x, 0, person.z);
        this.ghost.root.rotation.y = person.facing;
        this.ghost.root.scale.setScalar(vanish);
        this.ghost.setGaze(glance && person.clip === 'float' ? this.playerEyes : null);
        this.ghost.pose(person.clip, time, vanish);
      }
      human.root.visible = visible && !before;
      human.root.position.set(person.x, 0, person.z);
      human.root.rotation.y = person.facing;
      human.root.scale.setScalar(0.4 + appear * 0.6);
      human.setGlow(person.form === 'transforming' ? 0.8 * (1 - smooth((person.transform - 0.6) / 0.4)) : 0);
      human.setGaze(glance && (person.clip === 'idle' || person.clip === 'talk') ? this.playerEyes : null);
      human.pose(person.clip === 'float' || person.clip === 'still' ? 'idle' : person.clip, time, (time * 0.5) % 1);
    }
    this.fx.end();
  }
}

/** A small ring for the cellar-door pull (a thin torus). */
function ringGeometryLike(): THREE.BufferGeometry { return new THREE.TorusGeometry(1, 0.25, 5, 12); }

const centre = lambert(0xb5651d);
/** Pot flowers: a five-petal head in the pot's colour (index = pot). */
export function flowerHead(parent: THREE.Object3D, index: number): THREE.Group {
  const head = new THREE.Group();
  head.name = 'flower';
  const color = POT_COLORS[index] ?? 'yellow';
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    mesh(head, ballGeometry, H.petal[color], [Math.sin(a) * 0.055, 0, Math.cos(a) * 0.055], [0.045, 0.018, 0.045]);
  }
  mesh(head, ballGeometry, color === 'yellow' ? centre : H.petal.yellow, [0, 0.01, 0], [0.03, 0.02, 0.03]);
  bake(head);
  head.position.y = 0.29;
  parent.add(head);
  return head;
}


