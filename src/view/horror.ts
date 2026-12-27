import * as THREE from 'three';
import { CELLAR, doorZ, FRONT_DOOR, HALL, OBJECTS, ROOMS, SIDE_ROOMS, STAIRS, type Area, type WorldObject } from '../data/world';
import { POT_COLORS } from '../data/inhabitants';
import type { RoomState } from '../sim/deeds';
import type { InhabitantView, MonsterView } from '../sim/contract';
import { ballGeometry, boxGeometry, materials, mesh, RoomBuilder } from './kit';
import { roomMaterials as M } from './rooms';
import { HumanRig } from './rigs';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Merge a group's direct mesh children into one mesh per material (one draw call each), keeping their placement. */
function bake(group: THREE.Group): void {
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
    merged.castShadow = true;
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
      this.eyes.push(mesh(this.face, ballGeometry, H.eye, [side * 0.085, 0.03, 0.25], [0.045, 0.032, 0.02]));
      const halo = mesh(this.face, ballGeometry, H.eyeHalo, [side * 0.085, 0.03, 0.24], [0.09, 0.07, 0.01]);
      halo.renderOrder = 2; this.halos.push(halo);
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
    this.head.add(this.face);
    // Static parts merge into one draw per material; arms, hem, head and eyes still move.
    bake(this.body); bake(this.head); bake(this.hem);
    this.root.traverse(part => { if (part instanceof THREE.Mesh && part.material !== H.aura && !(part.material as THREE.Material).transparent) part.castShadow = true; });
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
    this.eyes.forEach(eye => eye.scale.set(0.045 * flare, 0.032 * (clip === 'alert' ? 1.4 : 1), 0.02));
    (H.eye.color as THREE.Color).setRGB(1, 0.77 - this.alert * 0.4, 0.27 - this.alert * 0.15);
    this.halos.forEach(halo => halo.scale.set(0.09 * flare, 0.07 * flare, 0.01));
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
  private eyeWalls = new Map<Area, THREE.Group>();
  private opening = { cellar: 0, gate: 0, vines: 1 };
  private wasRestored = new Set<string>();

  constructor(scene: THREE.Scene, private groups: Map<Area, THREE.Group>) {
    const hall = groups.get('hallway')!;
    scene.add(this.monster.root, this.ghost.root, this.scarecrow.root, this.fx.group);
    for (const id of ['gardener', 'chef']) { const rig = restoredRig(id); rig.root.visible = false; this.humans.set(id, rig); scene.add(rig.root); }
    // Cellar door: heavy, iron-banded, opening onto darkness and steps going down.
    const cellar = obj('cellar-door');
    mesh(hall, boxGeometry, H.void, [CELLAR.x, 1.0, -3.12], [CELLAR.width, 2.0, 0.2]);
    for (let i = 0; i < 4; i++) mesh(hall, boxGeometry, H.stoneDark, [CELLAR.x, 0.02 - i * 0.12, -3.25 - i * 0.18], [CELLAR.width - 0.1, 0.05, 0.16]);
    for (const side of [-1, 1]) mesh(hall, boxGeometry, materials.darkWood, [CELLAR.x + side * (CELLAR.width / 2 + 0.06), 1.0, -2.95], [0.12, 2.0, 0.2]);
    mesh(hall, boxGeometry, materials.darkWood, [CELLAR.x, 2.04, -2.95], [CELLAR.width + 0.24, 0.1, 0.2]);
    this.cellarDoor.position.set(CELLAR.x - CELLAR.width / 2, 0, cellar.z);
    mesh(this.cellarDoor, boxGeometry, lambert(0x3e2c22), [CELLAR.width / 2, 0.99, 0], [CELLAR.width - 0.02, 1.98, 0.08]);
    for (const y of [0.35, 1.0, 1.65]) mesh(this.cellarDoor, boxGeometry, H.iron, [CELLAR.width / 2, y, 0.05], [CELLAR.width - 0.06, 0.08, 0.02]);
    mesh(this.cellarDoor, ringGeometryLike(), H.ironLight, [CELLAR.width - 0.18, 1.0, 0.08], [0.08, 0.08, 0.08]);
    hall.add(this.cellarDoor);
    // The main staircase behind its gate: wooden steps rising north into the dark.
    const sb = new RoomBuilder(), half = STAIRS.width / 2;
    for (let i = 0; i < 14; i++) {
      const top = 0.2 * (i + 1), z0 = -3.25 - i * 0.36;
      sb.box(H.stairWood, [STAIRS.x, top / 2, z0], [STAIRS.width - 0.1, top, 0.36]);
      sb.box(materials.darkWood, [STAIRS.x, top + 0.01, z0 + 0.17], [STAIRS.width - 0.1, 0.03, 0.04]);
    }
    for (const side of [-1, 1]) {
      sb.box(materials.wall, [STAIRS.x + side * (half + 0.07), 2.0, -5.6], [0.14, 4.0, 5.2]);
      for (let i = 0; i < 6; i++) sb.box(materials.darkWood, [STAIRS.x + side * (half - 0.08), 0.55 + i * 0.47, -3.4 - i * 0.84], [0.05, 0.9, 0.05]);
    }
    sb.box(H.void, [STAIRS.x, 3.4, -8.3], [STAIRS.width, 2, 0.1]);
    sb.box(lambert(0x8e2f3a), [STAIRS.x, 0.012, -2.2], [STAIRS.width - 0.3, 0.02, 1.1]);
    for (const side of [-1, 1]) sb.box(materials.darkWood, [STAIRS.x + side * (half + 0.04), 1.05, -2.95], [0.12, 2.1, 0.22]);
    sb.box(materials.darkWood, [STAIRS.x, 2.12, -2.95], [STAIRS.width + 0.3, 0.12, 0.22]);
    sb.finish(hall);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.position.set(STAIRS.x + side * half, 0, -2.94);
      const out = -side * half / 2;
      for (let i = 0; i < 6; i++) mesh(leaf, boxGeometry, H.iron, [out + (i - 2.5) * (half / 6.4), 0.98, 0], [0.035, 1.92, 0.035]);
      for (const y of [0.12, 1.0, 1.88]) mesh(leaf, boxGeometry, H.iron, [out, y, 0], [half - 0.04, 0.05, 0.05]);
      for (let i = 0; i < 6; i++) mesh(leaf, cone, H.ironLight, [out + (i - 2.5) * (half / 6.4), 2.0, 0], [0.06, 0.12, 0.06]);
      if (side > 0) {
        mesh(leaf, boxGeometry, materials.gold, [-0.08, 1.0, 0.04], [0.14, 0.18, 0.06]);
        mesh(leaf, boxGeometry, materials.eyes, [-0.08, 0.98, 0.075], [0.03, 0.07, 0.01]);
      }
      hall.add(leaf); this.gateLeaves.push(leaf);
    }
    // Cursed vines: thick dark stems with purple thorns, glowing faintly.
    const vineSpec: [number, number, number, number][] = [];
    for (let i = 0; i < 9; i++) vineSpec.push([STAIRS.x - half + 0.15 + i * (STAIRS.width - 0.3) / 8, 0.95 + Math.sin(i * 1.7) * 0.15, 0.25 + (i % 3) * 0.2, (i % 2 ? 1 : -1) * (0.25 + (i % 4) * 0.1)]);
    for (const [vx, vy, , tilt] of vineSpec) {
      const stem = mesh(this.vines, boxGeometry, vx % 2 > 1 ? H.vine : H.vineDark, [vx, vy, -2.78], [0.07, 1.95, 0.07]);
      stem.rotation.z = tilt;
    }
    for (let i = 0; i < 6; i++) { const cross = mesh(this.vines, boxGeometry, H.vineDark, [STAIRS.x, 0.3 + i * 0.33, -2.76], [STAIRS.width - 0.1, 0.06, 0.06]); cross.rotation.z = Math.sin(i * 2.1) * 0.08; }
    for (let i = 0; i < 22; i++) mesh(this.vines, cone, i % 3 ? H.thorn : H.curse, [STAIRS.x - half + 0.1 + ((i * 0.37) % 1) * (STAIRS.width - 0.2), 0.2 + ((i * 0.61) % 1) * 1.8, -2.7], [0.07, 0.14, 0.07]).rotation.set(1.2, 0, i);
    for (let i = 0; i < 7; i++) mesh(this.vines, ballGeometry, i % 2 ? H.vine : H.vineDark, [STAIRS.x - half + 0.2 + i * 0.34, 0.15 + (i % 3) * 0.06, -2.7], [0.16, 0.12, 0.13]);
    hall.add(this.vines);
    // The seal on the front door: a slowly turning purple sigil and a few vines.
    const fx = FRONT_DOOR.x;
    this.seal.position.set(fx, 1.2, -2.84);
    mesh(this.seal, new THREE.RingGeometry(0.42, 0.47, 40), H.curse, [0, 0, 0], [1, 1, 1]);
    mesh(this.seal, new THREE.RingGeometry(0.25, 0.28, 6), H.curse, [0, 0, 0.002], [1, 1, 1]);
    for (let i = 0; i < 6; i++) { const ray = mesh(this.seal, boxGeometry, H.curse, [Math.sin(i * Math.PI / 3) * 0.35, Math.cos(i * Math.PI / 3) * 0.35, 0.001], [0.03, 0.18, 0.004]); ray.rotation.z = -i * Math.PI / 3; }
    mesh(this.seal, new THREE.CircleGeometry(0.62, 32), H.curseSoft, [0, 0, -0.004], [1, 1, 1]);
    hall.add(this.seal);
    for (const [vx, tilt] of [[-0.55, 0.3], [0.5, -0.4], [-0.15, -0.2], [0.25, 0.5]]) {
      const vine = mesh(hall, boxGeometry, H.vineDark, [fx + vx, 0.9, -2.85], [0.06, 1.7, 0.05]); vine.rotation.z = tilt;
    }
    // A warm charm above the sitting-room door: the monster cannot pass it.
    this.charm.position.set(ROOMS.sitting.x, 1.86, -2.86);
    mesh(this.charm, new THREE.CircleGeometry(0.34, 24), H.charmSoft, [0, 0, -0.005], [1, 1, 1]);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const ray = mesh(this.charm, boxGeometry, H.charm, [Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.01], [0.05, 0.16, 0.01]); ray.rotation.z = -a;
    }
    mesh(this.charm, ballGeometry, H.charm, [0, 0, 0.012], [0.06, 0.06, 0.01]);
    hall.add(this.charm);
    // Ken's letter lies in the safe now; the chef keeps the stairs key herself.
    const safe = obj('safe');
    mesh(this.letter, boxGeometry, M.paper, [0, 0, 0], [0.24, 0.006, 0.17]);
    mesh(this.letter, boxGeometry, lambert(0xd9473a), [0, 0.005, 0.02], [0.05, 0.004, 0.05]);
    this.letter.position.set(safe.x, 0.32, safe.z + 0.02);
    this.letter.rotation.y = 0.15;
    groups.get('dog')!.add(this.letter);
    for (const area of SIDE_ROOMS) this.eyeWalls.set(area, this.buildEyeWalls(area));
    this.eyeWalls.set('hallway', this.buildHallEyeWalls());
  }

  /** The hallway through the eyes: its low south side becomes a full wall with the south doorways, and a ceiling. */
  private buildHallEyeWalls(): THREE.Group {
    const group = new THREE.Group(), b = new RoomBuilder(), top = 2.6;
    const doors = SIDE_ROOMS.filter(a => ROOMS[a].side === 'south').map(a => ROOMS[a].x).sort((a, c) => a - c);
    const edges = [HALL.minX, ...doors.flatMap(x => [x - 0.85, x + 0.85]), HALL.maxX];
    for (let i = 0; i < edges.length; i += 2) b.box(materials.wall, [(edges[i] + edges[i + 1]) / 2, top / 2, HALL.maxZ], [edges[i + 1] - edges[i], top, 0.14]);
    for (const x of doors) b.box(materials.wall, [x, (1.8 + top) / 2, HALL.maxZ], [1.7, top - 1.8, 0.14]);
    b.box(materials.wall, [(HALL.minX + HALL.maxX) / 2, (2.2 + top) / 2, HALL.minZ], [HALL.maxX - HALL.minX, top - 2.2, 0.14]);
    b.box(H.ceiling, [(HALL.minX + HALL.maxX) / 2, top + 0.05, (HALL.minZ + HALL.maxZ) / 2], [HALL.maxX - HALL.minX + 0.2, 0.1, 3.4]);
    b.finish(group);
    group.visible = false;
    this.groups.get('hallway')!.add(group);
    return group;
  }

  /** Full-height walls and a ceiling around a room, drawn only through the player's eyes, so first person feels enclosed. */
  private buildEyeWalls(area: Area): THREE.Group {
    const r = ROOMS[area], group = new THREE.Group(), b = new RoomBuilder(), top = 2.6;
    const wall = area === 'greenhouse' ? M.greenWall : materials.wall, sx = r.width / 2, sz = r.depth / 2;
    for (const side of [-1, 1]) b.box(wall, [r.x + side * sx, (1.3 + top) / 2, r.z], [0.14, top - 1.3, r.depth]);
    const back = r.side === 'south' ? r.z + sz : r.z - sz, doorLine = doorZ(area);
    b.box(wall, [r.x, (1.8 + top) / 2, r.side === 'south' ? doorLine : back], [r.width, top - 1.8, 0.14]);
    // The wall nearest the fixed camera is cut low; through the eyes it is whole (with the doorway on the hallway side).
    const near = r.side === 'south' ? back : doorLine;
    if (r.side === 'south') b.box(wall, [r.x, top / 2, near], [r.width, top, 0.14]);
    else {
      for (const s of [-1, 1]) b.box(wall, [r.x + s * 2.175, top / 2, near], [2.65, top, 0.14]);
      b.box(wall, [r.x, (1.52 + top) / 2, near], [1.7, top - 1.52, 0.14]);
    }
    b.box(H.ceiling, [r.x, top + 0.05, r.z], [r.width + 0.2, 0.1, r.depth + 0.2]);
    if (area === 'greenhouse') for (let i = -2; i <= 2; i++) b.box(H.night, [r.x + i * 1.3, top, r.z], [0.9, 0.12, r.depth - 0.6]);
    b.finish(group);
    group.visible = false;
    this.groups.get(area)!.add(group);
    return group;
  }

  update(v: HorrorView, dt: number, shown: (area: Area | 'cellar') => boolean, firstPerson: boolean) {
    const { time, rooms } = v, puzzle = rooms.puzzle;
    // Eye walls: only through the eyes, and only for the room the eyes are in.
    for (const [area, group] of this.eyeWalls) group.visible = firstPerson && (area === v.area || (area === 'hallway' && shown('hallway')));
    // Monster
    const m = v.monster, rig = this.monster;
    rig.root.visible = !!m && m.area !== 'cellar' && shown(m.area) && m.state !== 'resting' && m.state !== 'asleep';
    if (m) {
      rig.root.position.set(m.x, 0, m.z);
      rig.root.rotation.y = m.facing;
      // Duck under door lintels.
      let crouch = 0;
      for (const area of SIDE_ROOMS) if (Math.abs(m.x - ROOMS[area].x) < 1.2 && Math.abs(m.z - doorZ(area)) < 0.7) crouch = 1;
      if (Math.abs(m.x - CELLAR.x) < 0.9 && m.z < -2.4) crouch = 1;
      rig.pose(m.clip, time, crouch);
      // Coming up out of the cellar: it rises from the steps.
      rig.root.position.y = m.z < -3 ? Math.max(-0.6, (m.z + 3) * 0.9) : 0;
    }
    const cellarNear = !!m && Math.hypot(m.x - CELLAR.x, m.z - -3) < 1.6 && m.state !== 'resting' && m.state !== 'asleep';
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

/** Hallway wall gaps (centre x, half width) for doors, the front door, the cellar and the stairs. */
export function hallwayGaps(): { x: number; half: number }[] {
  return [
    ...SIDE_ROOMS.filter(a => ROOMS[a].side === 'north').map(a => ({ x: ROOMS[a].x, half: 0.85 })),
    { x: FRONT_DOOR.x, half: 0.85 }, { x: CELLAR.x, half: CELLAR.width / 2 + 0.12 }, { x: STAIRS.x, half: STAIRS.width / 2 + 0.1 },
  ].sort((a, b) => a.x - b.x);
}
export { HALL };
