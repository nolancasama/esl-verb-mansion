import * as THREE from 'three';
import { CELLAR, FRONT_DOOR, OBJECTS, STAIRCASE, type Area, type WorldObject } from '../data/world';
import { CONNECTIONS, openingCentre } from '../data/architecture';
import { POT_COLORS } from '../data/inhabitants';
import type { RoomState } from '../sim/deeds';
import type { InhabitantView, MonsterView } from '../sim/contract';
import { ballGeometry, boxGeometry, materials, mesh, RoomBuilder } from './kit';
import { roomMaterials as M } from './rooms';
import { HumanRig } from './rigs';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
const disc = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const obj = (id: string): WorldObject => OBJECTS.find(o => o.id === id)!;
const smooth = (n: number) => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t); };
const H = {
  cloak: lambert(0x1e1828), cloakDark: lambert(0x120e19), limb: lambert(0x3a2f4a), void: new THREE.MeshBasicMaterial({ color: 0x050308 }),
  eye: glow(0xffc444), eyeHalo: glow(0xffb03a, 0.32), aura: new THREE.MeshBasicMaterial({ color: 0x0c0812, transparent: true, opacity: 0.42, depthWrite: false }),
  curse: glow(0xb067ff, 0.75), curseSoft: glow(0x9a4dff, 0.28), thorn: lambert(0x3d2a4f), vine: lambert(0x35503a), vineDark: lambert(0x253a2b),
  iron: lambert(0x2d3238), ironLight: lambert(0x4b535c), stone: lambert(0x9a948a), stoneDark: lambert(0x6e6a62), stairWood: lambert(0x7a5236),
  burlap: lambert(0xd9c08a), straw: lambert(0xe9c95a), hatStraw: lambert(0xd8b35c), patch: lambert(0x7d9c5a), stitch: lambert(0x4a3622),
  ghost: new THREE.MeshLambertMaterial({ color: 0xdff4ff, emissive: 0x3d5f78, transparent: true, opacity: 0.62, depthWrite: false }),
  ghostEye: new THREE.MeshBasicMaterial({ color: 0x23324a, transparent: true, opacity: 0.85, depthWrite: false }),
  light: new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  spark: new THREE.MeshBasicMaterial({ color: 0xfff6d0 }), sparkGold: new THREE.MeshBasicMaterial({ color: 0xffcf4a }),
  charm: glow(0xffd36b), charmSoft: glow(0xffc65a, 0.25), white: lambert(0xf6f3ec), apron: lambert(0xffffff), scarf: lambert(0xd9473a),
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
      b.box(H.wardrobe, [x, h / 2, z - 0.02], [w, h, d - 0.04]);
      b.box(H.wardrobeDark, [x, h + 0.03, z], [w + 0.08, 0.06, d + 0.06]);
      const front = z + d / 2;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) b.box(H.wardrobeDark, [x + side * w / 4, 0.55 + i * 0.16, front + 0.005], [w / 2 - 0.1, 0.05, 0.02]);
        b.box(materials.gold, [x + side * 0.06, h * 0.52, front + 0.02], [0.03, 0.12, 0.03]);
      }
      b.box(H.wardrobeDark, [x, h / 2, front + 0.004], [0.025, h - 0.1, 0.02]);
      b.box(H.wardrobeDark, [x, 0.06, z], [w + 0.04, 0.12, d + 0.02]);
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
      b.box(H.wardrobe, [x, h / 2, z], [w, h, d]);
      b.box(H.wardrobeDark, [x, h + 0.025, z], [w + 0.06, 0.05, d + 0.04]);
      const front = z + d / 2;
      for (const side of [-1, 1]) {
        b.box(H.wardrobeDark, [x + side * w / 4, h * 0.62, front + 0.01], [w / 2 - 0.12, h * 0.55, 0.02]);
        b.box(H.wardrobeDark, [x + side * w / 4, h * 0.18, front + 0.01], [w / 2 - 0.12, h * 0.22, 0.02]);
        b.box(materials.gold, [x + side * 0.07, h * 0.55, front + 0.03], [0.03, 0.03, 0.03]);
      }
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
      b.box(materials.wood, [x, h / 2 - 0.03, z], [w, h - 0.06, d]);
      b.box(materials.darkWood, [x, h - 0.03, z], [w + 0.03, 0.08, d + 0.03]);
      for (const dx of [-0.38, 0.38]) b.box(M.steel, [x + dx, h / 2, z + d / 2 + 0.005], [0.06, h, 0.02]);
      b.box(materials.gold, [x, h - 0.15, z + d / 2 + 0.015], [0.1, 0.1, 0.02]);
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
      b.box(H.pantry, [x, h / 2, z], [w, h, d]);
      b.box(materials.darkWood, [x, h + 0.025, z], [w + 0.05, 0.05, d + 0.05]);
      // Its door faces the room (west), left a crack open.
      b.box(materials.darkWood, [x - w / 2 - 0.01, h / 2, z - d / 4], [0.02, h - 0.1, d / 2 - 0.04]);
      b.box(materials.darkWood, [x - w / 2 - 0.01, h / 2, z + d / 4 + 0.02], [0.02, h - 0.1, d / 2 - 0.08]);
      b.box(materials.gold, [x - w / 2 - 0.03, h * 0.5, z + 0.05], [0.03, 0.12, 0.03]);
      return true;
    }
    case 'locker':
      b.box(H.locker, [x, h / 2, z], [w, h, d]);
      for (let i = 0; i < 4; i++) b.box(H.lockerDark, [x + w / 2 + 0.005, h * 0.72 + i * 0.05, z], [0.01, 0.02, d * 0.6]);
      b.box(H.lockerDark, [x + w / 2 + 0.006, h / 2, z - d / 2 + 0.06], [0.012, h - 0.1, 0.02]);
      b.box(M.steel, [x + w / 2 + 0.02, h * 0.48, z + d / 4], [0.03, 0.1, 0.03]);
      return true;
    case 'scarecrow': case 'ghost': case 'flower': case 'gate': case 'vine': case 'cellar': case 'letter':
      return true; // dynamic: HorrorProps / RoomProps
  }
  return false;
}

/** The monster: a tall, stooped shadow in a ragged cloak with long arms and two warm glowing eyes. Original design. */
export class MonsterRig {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private hem = new THREE.Group();
  private face = new THREE.Group();
  private arms: { upper: THREE.Group; lower: THREE.Group }[] = [];
  private eyes: THREE.Mesh[] = [];
  private halos: THREE.Mesh[] = [];
  private aura: THREE.Mesh;
  private stoop = 0;
  private alert = 0;
  constructor() {
    this.root.add(this.body);
    this.aura = mesh(this.root, disc, H.aura, [0, 0.03, 0], [0.62, 1, 0.55]);
    this.aura.renderOrder = 1;
    mesh(this.body, cone, H.cloak, [0, 0.82, 0], [0.95, 1.5, 0.8]);
    mesh(this.body, boxGeometry, H.cloak, [0, 1.55, -0.02], [0.62, 0.5, 0.42]);
    mesh(this.body, ballGeometry, H.cloakDark, [0, 1.42, 0.05], [0.36, 0.42, 0.3]);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const shred = mesh(this.hem, boxGeometry, i % 2 ? H.cloakDark : H.cloak, [Math.sin(a) * 0.4, 0.14, Math.cos(a) * 0.34], [0.16, 0.36, 0.05]);
      shred.rotation.set(Math.sin(i * 2.3) * 0.25, a, 0);
    }
    this.body.add(this.hem);
    this.head.position.set(0, 1.86, 0.1);
    this.body.add(this.head);
    mesh(this.head, boxGeometry, H.cloak, [0, 0.04, -0.02], [0.46, 0.5, 0.46]);
    mesh(this.head, cone, H.cloak, [0, 0.36, -0.08], [0.4, 0.3, 0.4]).rotation.x = -0.35;
    mesh(this.head, boxGeometry, H.void, [0, 0, 0.21], [0.34, 0.36, 0.06]);
    for (const side of [-1, 1]) {

      const upper = new THREE.Group(), lower = new THREE.Group();
      upper.position.set(side * 0.36, 1.68, 0.02);
      mesh(upper, boxGeometry, H.cloak, [0, -0.26, 0], [0.13, 0.55, 0.13]);
      lower.position.set(0, -0.52, 0);
      mesh(lower, boxGeometry, H.limb, [0, -0.27, 0], [0.08, 0.55, 0.08]);
      for (const f of [-1, 0, 1]) mesh(lower, boxGeometry, H.limb, [f * 0.035, -0.62, 0.02], [0.025, 0.16, 0.025]).rotation.x = -0.2;
      bake(lower);
      upper.add(lower); this.body.add(upper);
      this.arms.push({ upper, lower });
    }
    // Both eyes are one mesh, and both halos another: they flare together.
    const pair = (sx: number, sy: number, sz: number, z: number) => mergeGeometries([-1, 1].map(side => ballGeometry.clone().scale(sx, sy, sz).translate(side * 0.085, 0, z)))!;
    const eyes = new THREE.Mesh(pair(.045, .032, .02, .25), H.eye), halos = new THREE.Mesh(pair(.09, .07, .01, .24), H.eyeHalo);
    eyes.position.y = halos.position.y = 0.03; halos.renderOrder = 2;
    this.face.add(eyes, halos); this.eyes.push(eyes); this.halos.push(halos);
    this.head.add(this.face);
    // Static parts merge into one draw per material; arms, hem, head and eyes still move.
    bake(this.body); bake(this.head); bake(this.hem);
    // Its dark aura on the floor is its shadow; it casts none (shadow draws are budgeted for the furniture and the player).
  }
  /** `crouch` 0..1 ducks under a door lintel. */
  pose(clip: string, time: number, crouch: number) {
    const walking = /walk|chase|search/.test(clip);
    const speed = clip === 'chase' ? 9 : 5;
    const sway = Math.sin(time * speed);
    this.alert += ((clip === 'alert' || clip === 'chase' || clip === 'grab' ? 1 : 0) - this.alert) * 0.15;
    const lean = clip === 'chase' ? 0.32 : clip === 'sniff' ? 0.55 : clip === 'grab' ? 0.25 : clip === 'alert' ? -0.12 : 0.1;
    this.stoop += (Math.max(crouch * 0.45, 0) - this.stoop) * 0.2;
    this.body.rotation.set(lean + this.stoop, 0, walking ? sway * 0.05 : Math.sin(time * 1.3) * 0.02);
    this.body.position.y = (walking ? Math.abs(sway) * 0.05 : Math.sin(time * 1.6) * 0.02) - this.stoop * 0.25 + (clip === 'alert' ? 0.12 : 0);
    this.body.scale.y = 1 - this.stoop * 0.35;
    this.head.rotation.set(clip === 'sniff' ? 0.3 + Math.sin(time * 10) * 0.08 : 0,
      clip === 'look' || clip === 'search' ? Math.sin(time * 1.4) * 0.8 : clip === 'listen' ? 0.4 : 0,
      clip === 'listen' ? 0.35 : 0);
    this.hem.rotation.set(Math.sin(time * (walking ? 7 : 2)) * (walking ? 0.12 : 0.04), Math.sin(time * (walking ? 5 : 1.5)) * 0.12, 0);
    this.hem.scale.y = 1 + Math.sin(time * (walking ? 9 : 2.5)) * 0.06;
    this.arms.forEach(({ upper, lower }, i) => {
      const side = i ? 1 : -1;
      let swing = walking ? Math.sin(time * speed + i * Math.PI) * 0.35 : Math.sin(time * 1.2 + i) * 0.06, out = 0.12, bend = -0.25;
      if (clip === 'chase') { swing = -0.7 + Math.sin(time * speed + i * Math.PI) * 0.2; bend = -0.1; }
      if (clip === 'alert') { swing = -2.3; out = 0.65; bend = -0.5; }
      if (clip === 'grab') { swing = -1.45 + Math.sin(time * 6) * 0.05; out = 0.05; bend = -0.15; }
      if (clip === 'sniff') { swing = -0.35; bend = -0.6; }
      upper.rotation.set(swing, 0, side * out);
      lower.rotation.set(bend, 0, 0);
    });
    const flare = 1 + this.alert * 0.6 + Math.max(0, Math.sin(time * 3)) * 0.08;
    this.eyes.forEach(eye => eye.scale.set(flare, clip === 'alert' ? 1.4 : 1, 1));
    (H.eye.color as THREE.Color).setRGB(1, 0.77 - this.alert * 0.4, 0.27 - this.alert * 0.15);
    this.halos.forEach(halo => halo.scale.set(flare, flare, 1));
  }
}

/** The chef's cursed form: a small floating ghost who still wears a wisp of a cook's hat. */
export class GhostRig {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private mouth: THREE.Mesh;
  private hands: THREE.Mesh[] = [];
  readonly materials: THREE.Material[] = [];
  constructor() {
    const skin = H.ghost.clone(), eye = H.ghostEye.clone();
    this.materials.push(skin, eye);
    this.root.add(this.body);
    mesh(this.body, ballGeometry, skin, [0, 1.15, 0], [0.32, 0.36, 0.3]);
    const tail = mesh(this.body, cone, skin, [0, 0.7, -0.02], [0.52, 0.65, 0.46]);
    tail.rotation.x = Math.PI;
    mesh(this.body, cylinder, skin, [0, 1.55, -0.02], [0.24, 0.16, 0.24]);
    mesh(this.body, ballGeometry, skin, [0, 1.68, -0.02], [0.2, 0.13, 0.2]);
    for (const side of [-1, 1]) {
      this.eyes.push(mesh(this.body, ballGeometry, eye, [side * 0.1, 1.2, 0.27], [0.05, 0.075, 0.02]));
      this.hands.push(mesh(this.body, ballGeometry, skin, [side * 0.36, 0.98, 0.08], [0.09, 0.09, 0.09]));
    }
    this.mouth = mesh(this.body, ballGeometry, eye, [0, 1.05, 0.28], [0.045, 0.04, 0.02]);
  }
  pose(clip: string, time: number, fade = 1) {
    const bob = Math.sin(time * 2.1) * 0.08;
    const sad = clip === 'sad', sniff = clip === 'sniff', taste = clip === 'taste';
    this.body.position.y = bob + (sad ? -0.12 : 0);
    this.body.rotation.set(sniff ? 0.35 : taste ? 0.25 : sad ? 0.25 : 0, sniff ? Math.sin(time * 4) * 0.25 : 0, Math.sin(time * 1.3) * 0.06);
    this.eyes.forEach(e => { e.scale.y = sad ? 0.03 : 0.075; e.position.y = sad ? 1.18 : 1.2; });
    this.mouth.scale.set(taste ? 0.06 : 0.045, taste ? 0.06 + Math.abs(Math.sin(time * 9)) * 0.03 : sad ? 0.015 : 0.04, 0.02);
    this.hands.forEach((h, i) => { h.position.y = 0.98 + (taste || sniff ? 0.2 : 0) + Math.sin(time * 2.4 + i) * 0.04; h.position.z = taste ? 0.25 : 0.08; });
    (this.materials[0] as THREE.MeshLambertMaterial).opacity = 0.62 * fade;
    (this.materials[1] as THREE.MeshBasicMaterial).opacity = 0.85 * fade;
  }
}

/** The gardener's cursed form: a scarecrow in his straw hat and patched green shirt. */
export class ScarecrowRig {
  readonly root = new THREE.Group();
  private head = new THREE.Group();
  private frame = new THREE.Group();
  constructor() {
    this.root.add(this.frame);
    mesh(this.frame, cylinder, M.soil, [0, 0.04, 0], [0.5, 0.08, 0.42]);
    mesh(this.frame, boxGeometry, materials.darkWood, [0, 0.8, -0.04], [0.07, 1.6, 0.07]);
    mesh(this.frame, boxGeometry, materials.darkWood, [0, 1.3, -0.04], [1.05, 0.06, 0.06]);
    mesh(this.frame, boxGeometry, H.patch, [0, 1.12, 0], [0.42, 0.5, 0.24]);
    mesh(this.frame, boxGeometry, M.leaf, [0.08, 1.05, 0.125], [0.12, 0.12, 0.01]);
    for (const side of [-1, 1]) {
      mesh(this.frame, boxGeometry, H.patch, [side * 0.33, 1.3, 0], [0.26, 0.15, 0.16]);
      for (const dy of [-0.05, 0, 0.05]) mesh(this.frame, boxGeometry, H.straw, [side * 0.5, 1.3 + dy, 0], [0.1, 0.025, 0.04]).rotation.z = dy * 4 * side;
      mesh(this.frame, boxGeometry, H.straw, [side * 0.08, 0.84, 0.02], [0.04, 0.12, 0.04]);
    }
    this.head.position.set(0, 1.42, 0);
    this.frame.add(this.head);
    mesh(this.head, ballGeometry, H.burlap, [0, 0.16, 0.02], [0.19, 0.2, 0.18]);
    for (const side of [-1, 1]) {
      const stitchA = mesh(this.head, boxGeometry, H.stitch, [side * 0.07, 0.2, 0.19], [0.06, 0.012, 0.01]); stitchA.rotation.z = 0.7;
      const stitchB = mesh(this.head, boxGeometry, H.stitch, [side * 0.07, 0.2, 0.19], [0.06, 0.012, 0.01]); stitchB.rotation.z = -0.7;
    }
    mesh(this.head, boxGeometry, H.stitch, [0, 0.09, 0.19], [0.1, 0.01, 0.01]);
    mesh(this.head, cylinder, H.hatStraw, [0, 0.31, 0], [0.5, 0.025, 0.5]);
    mesh(this.head, cylinder, H.hatStraw, [0, 0.38, 0], [0.24, 0.13, 0.24]);
    mesh(this.head, cylinder, M.leaf, [0, 0.335, 0], [0.25, 0.03, 0.25]);
    for (const dx of [-0.1, 0, 0.1]) mesh(this.head, boxGeometry, H.straw, [dx, 0.0, 0.1], [0.03, 0.08, 0.03]);
    bake(this.frame); bake(this.head);
    this.root.traverse(part => { part.castShadow = false; });
  }
  pose(clip: string, time: number, flowerSide: number) {
    const tremble = clip === 'tremble' ? Math.sin(time * 40) * 0.03 : 0;
    const target = clip === 'still' ? { x: 0.55, y: 0 } : clip === 'turn' ? { x: 0.05, y: flowerSide * 0.9 } : { x: 0, y: 0 };
    this.head.rotation.x += (target.x - this.head.rotation.x) * 0.06;
    this.head.rotation.y += (target.y - this.head.rotation.y) * 0.06;
    this.head.rotation.z = tremble * 2 + (clip === 'lift' ? Math.sin(time * 1.5) * 0.06 : 0);
    this.frame.rotation.z = tremble;
  }
}

/** A restored person: the shared human rig, plus their hat and work clothes. */
function restoredRig(id: string): HumanRig {
  if (id === 'gardener') {
    const rig = new HumanRig(0x5f9a4c, 0x8b6a4a);
    mesh(rig.body, cylinder, H.hatStraw, [0, 0.86, 0], [0.5, 0.03, 0.5]);
    mesh(rig.body, cylinder, H.hatStraw, [0, 0.93, 0], [0.3, 0.12, 0.3]);
    mesh(rig.body, cylinder, M.leaf, [0, 0.885, 0], [0.31, 0.03, 0.31]);
    mesh(rig.body, boxGeometry, lambert(0x6b4a2f), [0, 0.12, 0.13], [0.36, 0.28, 0.02]);
    return rig;
  }
  const rig = new HumanRig(0xf6f3ec, 0x6b3a2a);
  mesh(rig.body, cylinder, H.white, [0, 0.92, -0.01], [0.27, 0.22, 0.27]);
  mesh(rig.body, ballGeometry, H.white, [0, 1.06, -0.01], [0.19, 0.11, 0.19]);
  mesh(rig.body, boxGeometry, H.scarf, [0, 0.45, 0.13], [0.16, 0.07, 0.02]);
  mesh(rig.body, boxGeometry, H.apron, [0, 0.12, 0.135], [0.34, 0.38, 0.02]);
  return rig;
}

/** Sparkles, a column of light and a ring: the magical change back into a person. */
class TransformFx {
  readonly group = new THREE.Group();
  private column: THREE.Mesh;
  private ring: THREE.Mesh;
  private sparks: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  constructor() {
    this.column = mesh(this.group, new THREE.CylinderGeometry(0.5, 0.7, 1, 20, 1, true), H.light, [0, 1.6, 0], [1, 3.2, 1]);
    this.ring = mesh(this.group, new THREE.RingGeometry(0.55, 0.75, 32).rotateX(-Math.PI / 2), H.light, [0, 0.04, 0], [1, 1, 1]);
    this.sparks = new THREE.InstancedMesh(boxGeometry, H.sparkGold, 40);
    this.sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);
    this.group.visible = false;
  }
  update(progress: number, time: number) {
    this.group.visible = progress > 0 && progress < 1;
    if (!this.group.visible) return;
    const swell = smooth(progress / 0.55), fadeOut = 1 - smooth((progress - 0.7) / 0.3);
    const flash = Math.exp(-Math.pow((progress - 0.6) / 0.06, 2));
    H.light.opacity = (0.18 + swell * 0.35 + flash * 0.45) * fadeOut;
    this.column.scale.set(0.4 + swell * 0.8 + flash * 0.5, 3.2, 0.4 + swell * 0.8 + flash * 0.5);
    this.ring.scale.setScalar(0.6 + progress * 1.6);
    for (let i = 0; i < 40; i++) {
      const a = i * 2.399 + time * (2 + (i % 3));
      const r = (0.9 - swell * 0.45) + Math.sin(i) * 0.1 + flash * 0.8;
      const y = ((i * 0.13 + progress * 2.2) % 2.4);
      const s = (0.03 + (i % 4) * 0.012) * fadeOut;
      this.m.makeRotationY(a).scale(new THREE.Vector3(s, s * 2.2, s)).setPosition(Math.cos(a) * r, y, Math.sin(a) * r);
      this.sparks.setMatrixAt(i, this.m);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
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
  private wasRestored = new Set<string>();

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
    for (let i = 0; i < 6; i++) { const ray = mesh(this.seal, boxGeometry, H.curse, [Math.sin(i * Math.PI / 3) * 0.35, Math.cos(i * Math.PI / 3) * 0.35, 0.001], [0.03, 0.18, 0.004]); ray.rotation.z = -i * Math.PI / 3; }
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
      for (const k of CONNECTIONS) { const c = openingCentre(k); if (k.height < 2.4 && Math.hypot(m.x - c.x, m.z - c.z) < 0.8) crouch = 1; }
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
    this.gateLeaves.forEach((leaf, i) => { leaf.rotation.y = (i === 0 ? -1 : 1) * this.opening.gate * 1.7; });
    this.opening.vines += ((puzzle.vinesCleared ? 0 : 1) - this.opening.vines) * Math.min(1, dt * 1.2);
    this.vines.visible = this.opening.vines > 0.02;
    this.vines.scale.set(1, Math.max(0.02, this.opening.vines), 1);
    this.seal.rotation.z = time * 0.25;
    const pulse = 0.75 + Math.sin(time * 2.2) * 0.2;
    H.curse.opacity = pulse; H.curseSoft.opacity = 0.18 + Math.sin(time * 2.2) * 0.08;
    this.charm.scale.setScalar(1 + Math.sin(time * 1.7) * 0.04);
    this.letter.visible = puzzle.opened.includes('safe');
    // Inhabitants
    let fxProgress = 0;
    for (const person of v.inhabitants ?? []) {
      const human = this.humans.get(person.id)!;
      const before = person.form === 'cursed' || (person.form === 'transforming' && person.transform < 0.6);
      const visible = shown(person.area);
      if (person.form === 'transforming') { fxProgress = person.transform; this.fx.group.position.set(person.x, 0, person.z); }
      const vanish = person.form === 'transforming' ? 1 - smooth((person.transform - 0.4) / 0.2) : 1;
      const appear = person.form === 'transforming' ? smooth((person.transform - 0.6) / 0.25) : 1;
      if (person.id === 'gardener') {
        this.scarecrow.root.visible = visible && before;
        this.scarecrow.root.position.set(person.x, 0, person.z);
        this.scarecrow.root.rotation.y = person.facing;
        this.scarecrow.root.scale.setScalar(vanish);
        const flower = obj('flower-2');
        this.scarecrow.pose(person.clip, time, Math.sign(Math.sin(Math.atan2(flower.x - person.x, flower.z - person.z) - person.facing)) || 1);
      } else {
        this.ghost.root.visible = visible && before;
        this.ghost.root.position.set(person.x, 0, person.z);
        this.ghost.root.rotation.y = person.facing;
        this.ghost.pose(person.clip, time, vanish);
      }
      human.root.visible = visible && !before;
      human.root.position.set(person.x, 0, person.z);
      human.root.rotation.y = person.facing;
      human.root.scale.setScalar(0.4 + appear * 0.6);
      human.pose(person.clip === 'float' || person.clip === 'still' ? 'idle' : person.clip, time, (time * 0.5) % 1);
      if (person.form === 'restored') this.wasRestored.add(person.id);
    }
    this.fx.update(fxProgress, time);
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


