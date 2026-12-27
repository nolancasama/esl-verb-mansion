import * as THREE from 'three';
import { FRONT_DOOR, OBJECTS, type Area } from '../data/world';
import { CLOCK_HOUR } from '../data/puzzles';
import type { RoomState } from '../sim/deeds';
import { ballGeometry, boxGeometry, materials, mesh } from './kit';
import { roomMaterials as M } from './rooms';
import { CUT } from './architecture';
import { bake } from './horror';

const obj = (id: string) => OBJECTS.find(o => o.id === id)!;
const daylight = new THREE.MeshBasicMaterial({ color: 0xfff4c8 });
const steel = new THREE.MeshLambertMaterial({ color: 0x55606b });
const brass = new THREE.MeshLambertMaterial({ color: 0xc9a23a });
const doorWood = new THREE.MeshLambertMaterial({ color: 0x5b3a26 });

/** A sheet of paper with a few scribbled lines: legible only when read, never from across the room. */
export function paper(parent: THREE.Object3D, w: number, h: number, lines: number, flat = false): THREE.Group {
  const sheet = new THREE.Group();
  mesh(sheet, boxGeometry, M.paper, [0, 0, 0], [w, h, 0.006]);
  for (let i = 0; i < lines; i++) mesh(sheet, boxGeometry, M.ink, [-w * 0.06 + (i % 2) * w * 0.05, h * 0.32 - i * h * 0.17, 0.005], [w * (0.62 - (i % 3) * 0.08), h * 0.035, 0.004]);
  bake(sheet);
  if (flat) sheet.rotation.x = -Math.PI / 2;
  parent.add(sheet);
  return sheet;
}

export interface PuzzleView { rooms: RoomState; lockedDoorOpen: boolean; time: number; eyes?: boolean }

/** Things whose look follows the puzzle state: doors and lids that open, notes that appear, the big key. */
export class PuzzleProps {
  private leaves: THREE.Group[] = [];
  private outside: THREE.Mesh;
  private closetNote: THREE.Group;
  private lid = new THREE.Group();
  private chestNote: THREE.Group;
  private safeDoor = new THREE.Group();
  private opening = { front: 1, chest: 0, safe: 0 };

  constructor(groups: Map<Area, THREE.Group>) {
    const hall = groups.get('foyer')!, fz = FRONT_DOOR.z;
    // Front door: two heavy leaves that swing outward, with daylight behind once the big key opens them.
    const x = FRONT_DOOR.x, half = FRONT_DOOR.width / 2;
    this.outside = mesh(hall, boxGeometry, daylight, [x, 1.05, fz + 0.5], [FRONT_DOOR.width, 2.1, 0.02]);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.position.set(x + side * half, 0, fz - 0.06);
      const out = -side * half / 2;
      mesh(leaf, boxGeometry, doorWood, [out, 1.04, 0], [half - 0.01, 2.08, 0.06]);
      for (const y of [0.55, 1.5]) mesh(leaf, boxGeometry, materials.darkWood, [out, y, -0.035], [half - 0.16, 0.7, 0.012]);
      mesh(leaf, ballGeometry, materials.gold, [-side * (half - 0.1), 1.0, -0.05], [0.04, 0.04, 0.04]);
      if (side > 0) {
        // The sign is taped to the right-hand leaf.
        const sign = paper(leaf, 0.3, 0.36, 5);
        sign.position.set(out + 0.02, 1.36, -0.045);
        sign.rotation.y = Math.PI;
        // A big keyhole below the handle.
        mesh(leaf, boxGeometry, materials.eyes, [-side * (half - 0.1), 0.86, -0.04], [0.035, 0.08, 0.01]);
      }
      bake(leaf);
      hall.add(leaf); this.leaves.push(leaf);
    }
    // Closet: the note behind the sock king, seen once the small door is open.
    const closet = obj('closet-note');
    this.closetNote = paper(groups.get(closet.area)!, 0.18, 0.24, 4);
    this.closetNote.position.set(closet.x + .02, closet.height - 0.13, closet.z);
    this.closetNote.rotation.y = -Math.PI / 2;
    // Clock hands, stopped at the hour of the clue, on the face of the clock (which may face any wall).
    const clock = obj('clock'), hands = new THREE.Group(), turned = Math.abs(Math.sin(clock.facing ?? 0)) > .5;
    hands.position.set(clock.x, 0, clock.z); hands.rotation.y = clock.facing ?? 0;
    const face = { x: 0, y: 1.45, z: (turned ? clock.width : clock.depth) * .35 + 0.03 };
    const hour = (CLOCK_HOUR % 12) / 12 * Math.PI * 2;
    const hourHand = mesh(hands, boxGeometry, M.black, [face.x + Math.sin(hour) * 0.055, face.y + Math.cos(hour) * 0.055, face.z], [0.024, 0.11, 0.008]);
    hourHand.rotation.z = -hour;
    mesh(hands, boxGeometry, M.black, [face.x, face.y + 0.08, face.z + 0.004], [0.014, 0.16, 0.008]);
    mesh(hands, ballGeometry, brass, [face.x, face.y, face.z + 0.01], [0.022, 0.022, 0.01]);
    bake(hands);
    groups.get(clock.area)!.add(hands);
    // Chest: the lid hinges along the back edge; the note lies inside.
    const chest = obj('chest'), music = groups.get('music')!;
    this.lid.position.set(chest.x + chest.width / 2, chest.height, chest.z);
    mesh(this.lid, boxGeometry, materials.wood, [-chest.width / 2, 0.035, 0], [chest.width + 0.02, 0.07, chest.depth + 0.02]);
    for (const dz of [-0.28, 0.28]) mesh(this.lid, boxGeometry, brass, [-chest.width / 2, 0.035, dz], [chest.width + 0.03, 0.075, 0.04]);
    music.add(this.lid);
    this.chestNote = paper(music, 0.2, 0.26, 4, true);
    this.chestNote.position.set(chest.x, chest.height - 0.06, chest.z);
    this.chestNote.rotation.z = -Math.PI / 2;
    // Safe: the door hinges on its left edge and swings toward the room.
    const safe = obj('safe'), dog = groups.get('dog')!;
    const front = safe.z + safe.depth / 2;
    this.safeDoor.position.set(safe.x - safe.width / 2 + 0.03, 0, front);
    mesh(this.safeDoor, boxGeometry, steel, [safe.width / 2 - 0.03, safe.height / 2, 0.025], [safe.width - 0.08, safe.height - 0.08, 0.05]);
    mesh(this.safeDoor, boxGeometry, brass, [safe.width / 2 - 0.03, safe.height * 0.62, 0.06], [0.3, 0.1, 0.02]);
    for (const dx of [-0.09, 0, 0.09]) mesh(this.safeDoor, boxGeometry, M.ivory, [safe.width / 2 - 0.03 + dx, safe.height * 0.62, 0.075], [0.06, 0.07, 0.012]);
    mesh(this.safeDoor, boxGeometry, M.black, [safe.width - 0.16, safe.height * 0.4, 0.07], [0.04, 0.16, 0.03]);
    dog.add(this.safeDoor);
  }

  update(view: PuzzleView, dt: number) {
    const p = view.rooms.puzzle, ease = Math.min(1, dt * 3);
    // The player has just come in: the doors stand open on daylight, then slam shut (0.4 s) and stay sealed.
    const open = view.time < 0.4 ? 1 : 0;
    this.opening.front = open ? 1 : Math.max(0, this.opening.front - dt * 7);
    this.opening.chest += ((p.opened.includes('chest') ? 1 : 0) - this.opening.chest) * ease;
    this.opening.safe += ((p.opened.includes('safe') ? 1 : 0) - this.opening.safe) * ease;
    // Outward (toward the porch); cut low like the rest of the front wall unless seen through the eyes.
    this.leaves.forEach((leaf, i) => { leaf.rotation.y = (i === 0 ? -1 : 1) * this.opening.front * 1.45; leaf.scale.y = view.eyes ? 1 : CUT / 2.08; });
    this.outside.visible = this.opening.front > 0.01;
    this.closetNote.visible = view.lockedDoorOpen;
    this.lid.rotation.z = -this.opening.chest * 1.75;
    this.chestNote.visible = p.opened.includes('chest');
    // Swings to the left, away from where the player stands to look inside.
    this.safeDoor.rotation.y = -this.opening.safe * 2.3;
  }
}
