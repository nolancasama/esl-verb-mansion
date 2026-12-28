import * as THREE from 'three';
import { OBJECTS, ROOMS, type Area, type WorldObject } from '../data/world';
import { CAMERAS, CONNECTIONS, type ConnectionDef, type CameraZone } from '../data/architecture';
import { archMaterials, buildRoom, CUT } from './architecture';
import { panelledDoor } from './archkit';
import { RoomLighting } from './lighting';
import { buildStory } from './story';
import { FK, chair, furnitureCylinder, local, table } from './furniture-kit';
import { onQualityChange, quality, qualityPreset, type QualitySettings } from './quality';
import { buildCloset, buildClock, buildFurnishing } from './furnishings';
import { PuzzleProps } from './puzzles';
import { buildFurniture, roomMaterials, RoomProps } from './rooms';
import { DogRig, HumanRig } from './rigs';
import { buildHorrorFurniture, HorrorProps, type HorrorRooms } from './horror';
import type { InhabitantView, MonsterView } from '../sim/contract';
import { boxGeometry, ballGeometry, ringGeometry, materials, blobGeometry, blobMaterial, RoomBuilder, mesh } from './kit';

export interface ViewSnapshot {
  area: Area;
  player: { x: number; y: number; z: number; facing: number; action: string | null; clip: string; grounded: boolean };
  dog: { area: Area; x: number; z: number; mode: string; following: boolean; clip: string; facing?: number };
  box: { x: number; z: number }; key: { held: boolean }; lockedDoorOpen: boolean;
  npcs: { id: string; x: number; z: number; facing: number; clip: string; area: Area }[];
  selected: string | null;
  nearby?: string | null;
  timeline: { verb: string; phase: string; progress: number; target: string | null } | null;
  time: number;
  props?: { ball: { x: number; y: number; z: number } };
  rooms: HorrorRooms;
  /** First-person investigation (and hiding): where the eyes are and what they rest on. */
  inspect?: { mode: string; target: string; eye: { x: number; y: number; z: number }; focus: { x: number; y: number; z: number }; fov: number; yawRange?: number; pitchRange?: number; style?: string } | null;
  monster?: MonsterView;
  inhabitants?: InhabitantView[];
  caught?: number | null;
  /** Door openness per doorway (connection id), 0..1, eased by the simulation. */
  doors?: Record<string, number>;
}
export interface ViewEvent { type: string; text?: string; verb?: string; area?: string; cue?: string; effect?: string; target?: string }

const heart = new THREE.Shape();
heart.moveTo(0, -0.15);
heart.bezierCurveTo(-0.42, 0.12, -0.17, 0.42, 0, 0.22);
heart.bezierCurveTo(0.17, 0.42, 0.42, 0.12, 0, -0.15);
const heartGeometry = new THREE.ShapeGeometry(heart, 8);
const droplet = new THREE.Shape();
droplet.moveTo(0, 0.25);
droplet.bezierCurveTo(-0.05, 0.1, -0.18, -0.04, -0.09, -0.15);
droplet.bezierCurveTo(0, -0.24, 0.18, -0.13, 0.1, 0.02);
droplet.quadraticCurveTo(0.04, 0.14, 0, 0.25);
const dropletGeometry = new THREE.ShapeGeometry(droplet, 8);

export class MansionView {
  private static veil = new THREE.MeshBasicMaterial({ color: 0x0a0c16, transparent: true, opacity: .55, depthWrite: false });
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(44, 1, 0.1, 140);
  private zone: CameraZone | null = null;
  private camPos = new THREE.Vector3();
  private camAim = new THREE.Vector3();
  private camReady = false;
  private dimmers = new Map<Area, THREE.Mesh>();
  private clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 100);
  private shells = new Map<Area, THREE.Group>();
  private eyeGroups = new Map<Area, THREE.Group>();
  private leaves = new Map<string, { k: ConnectionDef; hinges: THREE.Group[]; open: number }>();
  /** The player's eyes, used only while investigating. */
  private eyes = new THREE.PerspectiveCamera(50, 1, 0.03, 40);
  private firstPerson = { key: '', blend: 0, yaw: 0, pitch: 0, zoom: 1, dragging: false, lastX: 0, lastY: 0, yawRange: 0.55, pitchRange: 0.4 };
  private horror!: HorrorProps;
  private monsterBlob!: THREE.Mesh;
  private eyeStart = new THREE.Vector3();
  private eyeTarget = new THREE.Vector3();
  private eyeFocus = new THREE.Vector3();
  private fade: HTMLDivElement;
  private puzzleProps: PuzzleProps;
  private groups = new Map<Area, THREE.Group>();
  private player = new HumanRig(0x2f8fd0);
  private blobs: THREE.Mesh[] = [];
  private groundY = 0;
  private light = new THREE.DirectionalLight(0xffe7c4, 1.75);
  private lighting = new RoomLighting(this.scene, this.light);
  private guests = new Map<string, HumanRig>();
  private roomProps: RoomProps;
  private dog = new DogRig();
  private box = new THREE.Group();
  private key = new THREE.Group();
  private door = new THREE.Group();
  private surprise = new THREE.Group();
  private selection: THREE.Mesh;
  private ball: THREE.Mesh;
  private food: THREE.Mesh;
  private foodStream: THREE.InstancedMesh;
  private book: THREE.Mesh;
  private symbols: THREE.Group;
  private hearts: THREE.Mesh[] = [];
  private note: THREE.Group;
  private sweat: THREE.Mesh;
  private dots: THREE.Group;
  private particles: THREE.InstancedMesh;
  private particleMatrix = new THREE.Matrix4();
  private particleOrigin = new THREE.Vector3();
  private particleTime = 10;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private projection = new THREE.Vector3();
  private cameraTarget = new THREE.Vector3();
  private cameraLook = new THREE.Vector3();
  private worldLeft = new THREE.Vector3();
  private worldRight = new THREE.Vector3();
  private gazePoint = new THREE.Vector3();
  private pickables: THREE.Mesh[] = [];
  private objectData: readonly WorldObject[] = OBJECTS;
  private area: Area | null = null;
  private previousArea: Area | null = null;
  private transition = 0;
  private width = 1;
  private height = 1;
  private hardwareRenderer = 'WebGL';
  private resizeObserver: ResizeObserver;
  /** Adaptive render scale (1 = the preset's own scale), lowered when frames are slow and raised again slowly. */
  private adaptive = 1;
  private frameAverage = 1 / 60;
  private lastFrame = 0;
  private slowFor = 0;
  private fastFor = 0;
  private settleUntil = 0;
  private settleKey = '';
  private readonly adaptiveEnabled = !/[?&]adaptive=0\b/.test(typeof location === 'undefined' ? '' : location.search);
  private lastSnapshot: ViewSnapshot | null = null;
  private pointerDown: (event: PointerEvent) => void;

  constructor(private host: HTMLElement, onSelect: (id: string | null) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x0b0d18);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.setAttribute('aria-label', 'ことばのおやしき');
    this.host.append(this.renderer.domElement);
    const gl = this.renderer.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    this.hardwareRenderer = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    console.info(`[Verb Mansion] WebGL renderer: ${this.hardwareRenderer}`);
    this.renderer.clippingPlanes = [this.clip];
    // One small shadow map over the active area shows how high the box and platform are.
    this.renderer.shadowMap.enabled = true;
    this.light.shadow.normalBias = 0.03;
    this.applyQuality(quality(), false);
    onQualityChange(settings => this.applyQuality(settings, true));
    Object.assign(this.light.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
    this.scene.add(this.light, this.light.target);
    for (const size of [0.3, 0.3, 0.3, 0.34]) this.blobs.push(mesh(this.scene, blobGeometry, blobMaterial, [0, 0, 0], [size, 1, size]));
    for (const area of Object.keys(ROOMS) as Area[]) this.makeRoom(area);
    for (const k of CONNECTIONS) this.makeLeaves(k);
    this.scene.add(this.player.root, this.dog.root);
    for (const [index, id] of ['npc-a', 'npc-b'].entries()) {
      const rig = new HumanRig(index === 0 ? 0xcd735e : 0x8a78ba, index === 0 ? 0x8a4b2a : 0xd9b35a);
      this.guests.set(id, rig);
      // Guests can be invited along, so they live in the scene rather than in the sitting room.
      this.scene.add(rig.root);
    }
    this.roomProps = new RoomProps(this.groups, this.scene, (index, out) => this.player.handWorld(index, out));
    this.puzzleProps = new PuzzleProps(this.groups);
    this.horror = new HorrorProps(this.scene, this.groups);
    this.monsterBlob = mesh(this.scene, blobGeometry, blobMaterial, [0, 0, 0], [0.5, 1, 0.5]);
    // A short dip to dark hides the switch between the room camera and the player's eyes.
    this.fade = document.createElement('div');
    this.fade.className = 'view-fade';
    this.host.append(this.fade);
    mesh(this.box, boxGeometry, materials.wood, [0, 0.45, 0], [0.9, 0.9, 0.9]);
    for (const x of [-0.30, 0.30]) mesh(this.box, boxGeometry, materials.darkWood, [x, 0.45, 0], [0.045, 0.92, 0.92]);
    this.box.traverse(part => { part.castShadow = true; part.receiveShadow = true; });
    this.groups.get('storage')!.add(this.box, this.key);
    const keyData = OBJECTS.find(object => object.id === 'key')!;
    mesh(this.key, ringGeometry, materials.gold, [0, 0.17, 0], [1, 1, 1]);
    mesh(this.key, boxGeometry, materials.gold, [0, -0.01, 0], [0.07, 0.3, 0.07]);
    mesh(this.key, boxGeometry, materials.gold, [0.07, -0.11, 0], [0.18, 0.06, 0.07]);
    this.key.position.set(keyData.x, keyData.height, keyData.z);
    // The sock king's closet: a shallow recess in the gallery's east wall, behind a small padlocked red door.
    const closet = OBJECTS.find(object => object.id === 'locked-door')!;
    const closetFrame = new THREE.Group();
    closetFrame.position.set(closet.x + .1, 0, closet.z);
    closetFrame.rotation.y = closet.facing ?? 0;
    mesh(closetFrame, boxGeometry, materials.eyes, [0, 0.75, -0.02], [0.84, 1.5, 0.02]);
    for (const side of [-1, 1]) mesh(closetFrame, boxGeometry, archMaterials.trimDark, [side * 0.47, 0.8, 0.04], [0.1, 1.6, 0.1]);
    mesh(closetFrame, boxGeometry, archMaterials.trimDark, [0, 1.6, 0.04], [1.04, 0.1, 0.1]);
    // Hinged on the side away from the camera, so the open door never hides the closet.
    this.door.position.set(0.4, 0, 0.12);
    mesh(this.door, boxGeometry, materials.red, [-0.4, 0.75, 0], [0.8, 1.5, 0.08]);
    mesh(this.door, boxGeometry, materials.gold, [-0.62, 0.7, 0.07], [0.2, 0.18, 0.08]);
    mesh(this.door, ringGeometry, materials.gold, [-0.62, 0.82, 0.07], [0.45, 0.6, 0.6]);
    mesh(this.door, boxGeometry, materials.eyes, [-0.62, 0.69, 0.115], [0.035, 0.08, 0.01]);
    closetFrame.add(this.door);
    // The closet surprise: a sock who is a king.
    mesh(this.surprise, boxGeometry, materials.green, [0, 0.5, 0.06], [0.26, 0.8, 0.16]);
    mesh(this.surprise, boxGeometry, materials.green, [0.1, 0.12, 0.08], [0.46, 0.2, 0.18]);
    mesh(this.surprise, boxGeometry, materials.white, [0, 0.5, 0.145], [0.27, 0.09, 0.01]);
    for (const side of [-1, 1]) mesh(this.surprise, boxGeometry, materials.eyes, [side * 0.06, 0.72, 0.145], [0.045, 0.07, 0.01]);
    mesh(this.surprise, boxGeometry, materials.gold, [0, 0.94, 0.06], [0.3, 0.09, 0.2]);
    for (const side of [-1, 0, 1]) mesh(this.surprise, boxGeometry, materials.gold, [side * 0.11, 1.03, 0.06], [0.07, 0.13, 0.18]);
    closetFrame.add(this.surprise);
    this.groups.get('gallery')!.add(closetFrame);
    this.selection = new THREE.Mesh(new THREE.RingGeometry(0.40, 0.46, 32), new THREE.MeshBasicMaterial({ color: 0xffd85a, side: THREE.DoubleSide, depthTest: false }));
    this.selection.rotation.x = -Math.PI / 2;
    this.selection.renderOrder = 5;
    this.scene.add(this.selection);
    this.ball = mesh(this.scene, ballGeometry, materials.red, [6, 0.16, -7.5], [0.16, 0.16, 0.16]);
    this.food = mesh(this.scene, boxGeometry, materials.gold, [0, 0, 0], [0.18, 0.26, 0.16]);
    this.foodStream = new THREE.InstancedMesh(ballGeometry, materials.gold, 5);
    this.foodStream.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foodStream.frustumCulled = false;
    this.foodStream.visible = false;
    this.scene.add(this.foodStream);
    this.book = mesh(this.scene, boxGeometry, materials.green, [0, 0, 0], [0.33, 0.06, 0.25]);
    this.symbols = new THREE.Group();
    this.scene.add(this.symbols);
    for (let i = 0; i < 3; i++) this.hearts.push(mesh(this.symbols, heartGeometry, materials.pink, [(i - 1) * 0.35, i % 2 * 0.25, 0], [1, 1, 1]));
    this.note = new THREE.Group();
    mesh(this.note, ballGeometry, materials.gold, [-0.10, 0, 0], [0.12, 0.085, 0.05]);
    mesh(this.note, boxGeometry, materials.gold, [0, 0.22, 0], [0.05, 0.45, 0.04]);
    mesh(this.note, boxGeometry, materials.gold, [0.12, 0.42, 0], [0.25, 0.05, 0.04]);
    this.symbols.add(this.note);
    this.sweat = mesh(this.symbols, dropletGeometry, materials.blue, [0.26, 0, 0], [1, 1, 1]);
    this.dots = new THREE.Group();
    mesh(this.dots, ballGeometry, materials.white, [0, 0, 0], [0.36, 0.22, 0.05]);
    for (let i = 0; i < 3; i++) mesh(this.dots, ballGeometry, materials.trim, [(i - 1) * 0.13, 0, 0.06], [0.025, 0.025, 0.02]);
    this.symbols.add(this.dots);
    this.particles = new THREE.InstancedMesh(boxGeometry, materials.gold, 24);
    this.particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particles.frustumCulled = false;
    this.particles.visible = false;
    this.scene.add(this.particles);
    this.setObjects(OBJECTS);
    this.pointerDown = (event) => {
      if (this.lastSnapshot?.inspect) {
        // While investigating, dragging looks around instead of selecting.
        Object.assign(this.firstPerson, { dragging: true, lastX: event.clientX, lastY: event.clientY });
        return;
      }
      const bounds = this.renderer.domElement.getBoundingClientRect();
      this.pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const state = this.lastSnapshot;
      const active = this.pickables.filter(object => state && (object.userData.area === state.area || (object.userData.id === 'dog' && state.dog.area === state.area)));
      const hit = this.raycaster.intersectObjects(active, false)[0];
      onSelect(hit ? hit.object.userData.id as string : null);
    };
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDown);
    window.addEventListener('pointermove', event => {
      const fp = this.firstPerson;
      if (!fp.dragging || !this.lastSnapshot?.inspect) return;
      this.lookAround((event.clientX - fp.lastX) * -0.004, (event.clientY - fp.lastY) * -0.004);
      fp.lastX = event.clientX; fp.lastY = event.clientY;
    });
    window.addEventListener('pointerup', () => { this.firstPerson.dragging = false; });
    this.renderer.domElement.addEventListener('wheel', event => {
      if (!this.lastSnapshot?.inspect) return;
      event.preventDefault();
      this.zoomBy(event.deltaY > 0 ? -0.12 : 0.12);
    }, { passive: false });
    // Compile every material once up front (all areas and rigs shown for a moment), so walking into a new
    // area or meeting the monster never stalls a frame on a shader compile.
    const hiddenBefore: THREE.Object3D[] = [];
    this.scene.traverse(object => { if (!object.visible) { hiddenBefore.push(object); object.visible = true; } });
    this.renderer.compile(this.scene, this.camera);
    this.renderer.compile(this.scene, this.eyes);
    for (const object of hiddenBefore) object.visible = false;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
  }

  private makeRoom(area: Area) {
    const room = ROOMS[area];
    // Furniture and everything that changes lives in the room group (drawn only for the active room);
    // the architecture shell is also drawn for neighbouring rooms, seen through doorways.
    const group = new THREE.Group();
    this.groups.set(area, group);
    group.name = 'room:' + area;
    this.scene.add(group);
    const { shell, eyes } = buildRoom(area);
    this.shells.set(area, shell); this.eyeGroups.set(area, eyes);
    // A dark veil over this room when it is only a neighbour, so the room the player is in stands out.
    const dimmer = new THREE.Mesh(boxGeometry, MansionView.veil);
    dimmer.scale.set(room.x2 - room.x1, room.ceiling + .3, room.z2 - room.z1);
    dimmer.position.set((room.x1 + room.x2) / 2, (room.ceiling + .3) / 2 - .05, (room.z1 + room.z2) / 2);
    dimmer.name = 'veil:' + area;
    dimmer.renderOrder = 8; dimmer.visible = false;
    this.dimmers.set(area, dimmer); this.scene.add(dimmer);
    this.scene.add(shell, eyes);
    const builder = new RoomBuilder(room);
    for (const object of OBJECTS.filter(object => object.area === area)) {
      const { x, z, width: w, depth: d, height: h, kind } = object;
      if (buildFurnishing(builder, object) || buildCloset(builder, object) || buildClock(builder, object) || buildHorrorFurniture(builder, object) || buildFurniture(builder, object)) continue;
      if (kind === 'chair') {
        // Counted by a puzzle (the sitting room's chairs): one recognisable chair per object, no decorative extras.
        chair(local(builder, x, z, object.facing ?? 0), Math.min(w, d), Math.min(w, d), h, area === 'sitting' ? FK.green : FK.velvet);
      } else if (kind === 'table') {
        table(local(builder, x, z, 0), w, d, h, { top: materials.wood, radius: .045 });
      } else if (kind === 'plant') {
        // A potted fern in a glazed jardiniere.
        const f = local(builder, x, z, 0);
        f.shape(furnitureCylinder, FK.green, [0, .2, 0], [.36, .38, .36]);
        f.shape(furnitureCylinder, FK.brassDark, [0, .4, 0], [.4, .04, .4]);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9, r = i === 0 ? 0 : .13;
          f.shape(ballGeometry, i % 2 ? roomMaterials.leaf : roomMaterials.leafLight, [Math.cos(a) * r, .58 + (i % 3) * .07, Math.sin(a) * r], [.17, .13, .17]);
        }
      } else if (kind === 'platform') {
        // A tall storage shelf unit: the "shelf" the study note means. Same real heights as before.
        // Heavy timber: square posts, a plank deck on top and a mid shelf, X-braced sides, the back boarded in shadow.
        const f = local(builder, x, z, 0), post = .09;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(materials.darkWood, [sx * (w / 2 - post / 2), h / 2, sz * (d / 2 - post / 2)], [post, h, post]);
        for (let i = 0; i < 5; i++) f.box(materials.wood, [0, h - .025, -d / 2 + d * (i + .5) / 5], [w + .04, .05, d / 5 - .015]);
        for (const y of [h - .09, .9, .12]) for (const sz of [-1, 1]) f.box(materials.darkWood, [0, y, sz * (d / 2 - post / 2)], [w - post, .08, post * .8]);
        for (let i = 0; i < 5; i++) f.box(materials.wood, [0, .95, -d / 2 + d * (i + .5) / 5], [w - .04, .035, d / 5 - .02]);
        f.box(FK.shadow, [0, h / 2, -d / 2 + .02], [w - post * 2, h - .1, .02]);
        for (const sx of [-1, 1]) for (const [y0, y1] of [[.16, .86], [1.0, h - .13]]) {
          const len = Math.hypot(d - post * 2, y1 - y0), mid = (y0 + y1) / 2, tilt = Math.atan2(y1 - y0, d - post * 2);
          for (const sgn of [-1, 1]) builder.shape(boxGeometry, materials.darkWood, [x + sx * (w / 2 - post / 2), mid, z], [.04, .05, len], 0, sgn * tilt);
        }
      } else if (kind === 'food') {
        builder.box(materials.green, [x, h / 2, z], [w, h, d]);
        builder.box(materials.gold, [x, h * 0.62, z + d / 2 + 0.01], [0.22, 0.15, 0.02]);
      } else if (kind === 'bowl') {
        builder.box(materials.red, [x, h / 2, z], [w, h, d]);
        builder.box(materials.darkWood, [x, h + 0.01, z], [w * 0.75, 0.02, d * 0.75]);
      } else if (kind === 'rug') builder.box(area === 'dog' ? materials.red : area === 'hall' || area === 'foyer' ? archMaterials.runner : archMaterials.floor.carpet.material, [x, 0.015, z], [w, 0.025, d]);
    }
    buildStory(builder, area);
    builder.finish(group);
  }

  /** Door leaves for a doorway (arches have none). They swing into room `a` and are cut low on the camera side. */
  private makeLeaves(k: ConnectionDef) {
    if (k.style === 'arch' || k.style === 'grand-arch') return;
    const hinges: THREE.Group[] = [];
    const material = k.style === 'service-door' ? archMaterials.trimService : k.style === 'glass-door' ? archMaterials.iron : archMaterials.trimDark;
    const count = k.style === 'double-door' ? 2 : 1, w = k.width / count, h = 2.05;
    for (let i = 0; i < count; i++) {
      const hinge = new THREE.Group(), leaf = new THREE.Group();
      const from = k.at - k.width / 2 + i * k.width, sign = i === 0 ? 1 : -1;
      if (k.axis === 'x') hinge.position.set(from, 0, k.line); else hinge.position.set(k.line, 0, from);
      hinge.rotation.y = k.axis === 'x' ? 0 : -Math.PI / 2;
      leaf.scale.x = sign;
      const builder = new RoomBuilder();
      if (k.style === 'glass-door') {
        builder.box(material, [w / 2, h / 2, 0], [w - .02, h, .06]);
        builder.box(archMaterials.walls.glass.upper, [w / 2, h * .58, 0], [w - .16, h * .7, .07]);
      } else panelledDoor(builder, w, h, material);
      if (k.lock === 'bolt') builder.box(archMaterials.iron, [w / 2, 1.15, .06], [w * .8, .08, .05]);
      builder.finish(leaf, false);
      hinge.add(leaf);
      this.scene.add(hinge);
      hinges.push(hinge);
    }
    this.leaves.set(k.id, { k, hinges, open: 0 });
  }

  setObjects(objects: readonly WorldObject[]) {
    // Restored people appear later; they get selection proxies from the start.
    const people = ['gardener', 'chef'].filter(id => !objects.some(o => o.id === id))
      .map(id => ({ id, kind: 'person', area: id === 'gardener' ? 'greenhouse' : 'kitchen', x: 0, z: 0, width: 0.42, depth: 0.42, height: 1.5, capabilities: [] }) as WorldObject);
    objects = [...objects, ...people];
    this.objectData = objects;
    this.pickables = objects.map(object => {
      const proxy = new THREE.Mesh(boxGeometry);
      proxy.position.set(object.x, object.height / 2, object.z);
      proxy.scale.set(Math.max(object.width, 0.4), object.height, Math.max(object.depth, 0.4));
      if (object.kind === 'key') {
        proxy.position.y = object.height + 0.1;
        proxy.scale.set(0.5, 0.7, 0.4);
      }
      proxy.userData = { id: object.id, area: object.area };
      proxy.updateMatrixWorld();
      return proxy;
    });
  }

  private resize() {
    this.width = Math.max(1, this.host.clientWidth);
    this.height = Math.max(1, this.host.clientHeight);
    const q = quality();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.maxPixelRatio) * q.renderScale * this.adaptive);
    this.renderer.setSize(this.width, this.height);
  }

  /** Presets change only how the one scene is rendered (resolution, shadow map), never what is in it. */
  private applyQuality(q: QualitySettings, live: boolean) {
    this.light.castShadow = q.shadowMapSize > 0;
    if (q.shadowMapSize > 0) this.light.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    this.renderer.shadowMap.type = q.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.light.shadow.map?.dispose();
    this.light.shadow.map = null;
    this.renderer.shadowMap.needsUpdate = true;
    this.adaptive = 1;
    this.slowFor = this.fastFor = 0;
    this.settleUntil = performance.now() + 2000;
    if (live) this.resize();
  }

  /**
   * Keeps classroom frame rates near 30 FPS: if frames average slower than 1/30 s for about 2 s the render scale drops a
   * step (down to the preset's minimum); after about 5 s comfortably faster than 1/45 s it climbs back. Area changes and
   * switches into first person settle for 2 s first, so shader warm-up never counts.
   */
  private adaptFrame(key: string) {
    const now = performance.now();
    const frame = this.lastFrame ? Math.min(.25, (now - this.lastFrame) / 1000) : 1 / 60;
    this.lastFrame = now;
    this.frameAverage += (frame - this.frameAverage) * .08;
    if (key !== this.settleKey) { this.settleKey = key; this.settleUntil = now + 2000; }
    if (!this.adaptiveEnabled || now < this.settleUntil) { this.slowFor = this.fastFor = 0; return; }
    const q = quality(), floor = q.minRenderScale / q.renderScale;
    if (this.frameAverage > 1 / 30) { this.slowFor += frame; this.fastFor = 0; }
    else if (this.frameAverage < 1 / 45) { this.fastFor += frame; this.slowFor = 0; }
    else this.slowFor = this.fastFor = 0;
    let next = this.adaptive;
    if (this.slowFor > 2 && this.adaptive > floor + 1e-3) next = Math.max(floor, this.adaptive - .1);
    else if (this.fastFor > 5 && this.adaptive < 1) next = Math.min(1, this.adaptive + .1);
    if (next !== this.adaptive) {
      this.adaptive = next;
      this.slowFor = this.fastFor = 0;
      this.settleUntil = now + 1000;
      this.resize();
    }
  }

  update(snapshot: ViewSnapshot, dt: number) {
    this.lastSnapshot = snapshot;
    if (snapshot.area !== this.area) {
      this.previousArea = this.area;
      this.area = snapshot.area;
      this.transition = this.previousArea ? 0.6 : 0;
    }
    this.transition = Math.max(0, this.transition - dt);
    const eyesOpen = !!snapshot.inspect;
    // Through the eyes, the rooms next door are drawn too (their doorways are behind as well as in front).
    this.alsoShown = new Set(eyesOpen ? this.neighbours(snapshot.area) : []);
    for (const [area, group] of this.groups) group.visible = this.shown(area) && !this.alsoShown.has(area);
    // Architecture: the active room, plus the shells of neighbours that are not between it and the camera.
    const active = ROOMS[snapshot.area];
    for (const [area, shell] of this.shells) {
      const r = ROOMS[area];
      const behind = r.z2 <= active.z1 + 1e-6 || ((Math.abs(r.x2 - active.x1) < 1e-6 || Math.abs(r.x1 - active.x2) < 1e-6) && r.z1 < active.z2 - 1e-6);
      shell.visible = this.shown(area) || (this.neighbours(snapshot.area).includes(area) && (behind || eyesOpen));
      // A room seen through a doorway stays a shell, including through the player's eyes.
      const detailed = area === snapshot.area || this.overview;
      this.dimmers.get(area)!.visible = shell.visible && !this.shown(area) && !this.overview;
      shell.getObjectByName('detail')!.visible = detailed;
      shell.getObjectByName('cutaway')!.visible = !eyesOpen && detailed;
    }
    this.updateCamera(snapshot, dt);
    const { player: p, dog, time, timeline } = snapshot;
    const progress = timeline?.progress ?? (p.clip === 'sit' ? 1 : 0);
    void dt;
    this.player.root.position.set(p.x, p.y, p.z);
    this.player.root.rotation.y = p.facing;
    const carrying = snapshot.rooms.carried ?? (p.clip === 'carry-walk' ? 'meal' : null);
    // Head tracking (rigs ease and clamp it): the player watches a monster in the room; the dog and a spoken-to guest watch the player.
    const threat = snapshot.monster;
    this.player.setThreat(threat?.threat ?? 0);
    this.player.setGaze(threat && threat.area === snapshot.area && threat.threat >= 3 && !eyesOpen ? this.gazePoint.set(threat.x, 1.94, threat.z) : null);
    this.player.pose(snapshot.area === 'sitting' && timeline?.verb === 'play' && timeline.phase !== 'approach' ? 'listen' : p.clip, time, progress, carrying);
    if (timeline && /push|pull/.test(timeline.verb) && timeline.phase !== 'approach') {
      const dx = p.x - snapshot.box.x, dz = p.z - snapshot.box.z;
      const alongX = Math.abs(dx) > Math.abs(dz);
      const faceX = snapshot.box.x + (alongX ? Math.sign(dx) * 0.455 : 0);
      const faceZ = snapshot.box.z + (alongX ? 0 : Math.sign(dz) * 0.455);
      const sideX = Math.cos(p.facing) * 0.22, sideZ = -Math.sin(p.facing) * 0.22;
      this.worldLeft.set(faceX - sideX, 0.70, faceZ - sideZ);
      this.worldRight.set(faceX + sideX, 0.70, faceZ + sideZ);
      this.player.worldHands(this.worldLeft, this.worldRight, timeline.verb === 'push');
    }
    this.dog.root.visible = dog.area === snapshot.area || (this.transition > 0 && dog.area === this.previousArea);
    this.dog.root.position.set(dog.x, 0, dog.z);
    this.dog.root.rotation.y = dog.facing ?? Math.atan2(p.x - dog.x, p.z - dog.z);
    this.dog.setGaze(dog.area === snapshot.area && !eyesOpen && /^(idle|sit|wag|tilt|lick)$/.test(dog.clip) ? this.gazePoint.set(p.x, p.y + 1.4, p.z) : null);
    this.dog.pose(dog.clip, time);
    for (const npc of snapshot.npcs) {
      const rig = this.guests.get(npc.id);
      if (rig) {
        rig.root.visible = this.shown(npc.area);
        rig.root.position.set(npc.x, 0, npc.z); rig.root.rotation.y = npc.facing;
        rig.setGaze(npc.area === snapshot.area && !eyesOpen && timeline?.target === npc.id ? this.gazePoint.set(p.x, p.y + 1.4, p.z) : null);
        rig.pose(npc.clip, time, progress);
      }
    }
    // Contact shadows. The player's stays on the surface below while in the air.
    if (p.grounded) this.groundY = p.y; else if (p.y < this.groundY) this.groundY = 0;
    this.blobs[0].position.set(p.x, this.groundY + 0.035, p.z);
    snapshot.npcs.forEach((npc, i) => { this.blobs[i + 1].position.set(npc.x, 0.035, npc.z); this.blobs[i + 1].visible = this.shown(npc.area); });
    this.blobs[3].position.set(dog.x, 0.035, dog.z); this.blobs[3].visible = this.dog.root.visible;
    this.box.position.set(snapshot.box.x, 0, snapshot.box.z);
    this.key.visible = !snapshot.key.held;
    this.key.rotation.y = Math.sin(time * 2) * 0.2;
    this.door.rotation.y += ((snapshot.lockedDoorOpen ? 1.9 : 0) - this.door.rotation.y) * Math.min(1, dt * 6);
    this.surprise.visible = snapshot.lockedDoorOpen;
    const shortcuts = snapshot.rooms.puzzle.shortcuts ?? [];
    for (const { k, hinges } of this.leaves.values()) {
      const locked = !!k.lock && !shortcuts.includes(k.id);
      const opening = locked ? 0 : Math.min(1, Math.max(0, snapshot.doors?.[k.id] ?? 0));
      // A doorway in the wall nearest the camera is cut low, like the rest of that wall.
      const cut = k.axis === 'x' && Math.abs(k.line - active.z2) < 1e-6 && !eyesOpen;
      // Swing into room a: for an east-west wall that is toward a's side of the line.
      const ra = ROOMS[k.a], into = k.axis === 'x' ? ((ra.z1 + ra.z2) / 2 > k.line ? 1 : -1) : ((ra.x1 + ra.x2) / 2 > k.line ? -1 : 1);
      hinges.forEach((hinge, i) => {
        hinge.visible = this.shown(k.a) || this.shown(k.b) || this.overview;
        hinge.scale.y = cut ? CUT / 2.1 : 1;
        const base = k.axis === 'x' ? 0 : -Math.PI / 2, swing = (i === 0 ? -1 : 1) * into * 1.5 * opening;
        hinge.rotation.y = base + swing;
      });
    }
    this.updateProps(snapshot);
    this.roomProps.update(snapshot);
    this.updateSelection(snapshot);
    this.particleTime += dt;
    this.particles.visible = this.particleTime < 1.6;
    if (this.particles.visible) {
      for (let i = 0; i < 24; i++) {
        const angle = i * 2.399;
        const age = this.particleTime;
        this.particleMatrix.makeRotationZ(age * (i % 3 + 1));
        this.particleMatrix.scale(this.worldLeft.set(0.065, 0.13, 0.04));
        this.particleMatrix.setPosition(this.particleOrigin.x + Math.cos(angle) * age * 1.2, this.particleOrigin.y + 1.4 + age * (1 + i % 4 * 0.25) - age * age * 1.6, this.particleOrigin.z + Math.sin(angle) * age * 1.2);
        this.particles.setMatrixAt(i, this.particleMatrix);
      }
      this.particles.instanceMatrix.needsUpdate = true;
    }
    this.puzzleProps.update({ ...snapshot, eyes: !!snapshot.inspect }, dt);
    const firstPerson = this.updateEyes(snapshot, dt);
    // Through the eyes the room is whole: its camera-side wall and its ceiling.
    for (const [area, eyes] of this.eyeGroups) eyes.visible = firstPerson && area === snapshot.area;
    this.horror.update(snapshot, dt, area => this.shown(area), firstPerson);
    const m = snapshot.monster;
    this.monsterBlob.visible = this.horror.monster.root.visible;
    if (m) this.monsterBlob.position.set(m.x, 0.036, m.z);
    const hidden = !!(snapshot.player as { hidden?: string | null }).hidden;
    this.player.root.visible = !firstPerson && !hidden;
    this.blobs[0].visible = !firstPerson && !hidden;
    this.symbols.visible = !firstPerson;
    // Discovery confetti would fly straight through the eyes; the card and the chime still celebrate.
    if (firstPerson) this.particles.visible = false;
    if (firstPerson) this.selection.visible = false;
    this.renderer.clippingPlanes = firstPerson || this.overview ? [] : [this.clip];
    const camera = firstPerson ? this.eyes : this.camera;
    this.lighting.update(snapshot.area, dt, this.camAim, camera, firstPerson);
    this.adaptFrame(snapshot.area + (firstPerson ? ':eyes' : ''));
    this.renderer.render(this.scene, camera);
  }

  /** Look around a little while investigating (radians). Limited, so the view stays on the thing being examined. */
  lookAround(yaw: number, pitch: number) {
    const fp = this.firstPerson;
    fp.yaw = THREE.MathUtils.clamp(fp.yaw + yaw, -fp.yawRange, fp.yawRange);
    fp.pitch = THREE.MathUtils.clamp(fp.pitch + pitch, -fp.pitchRange, fp.pitchRange);
  }
  /** Lean in (positive) or back. 1 is the normal view; up to 2.6 times closer. */
  zoomBy(amount: number) { this.firstPerson.zoom = THREE.MathUtils.clamp(this.firstPerson.zoom + amount, 1, 2.6); }

  /** Ease from just behind the head to the eyes, then hold the view with the player's small look-around offsets. */
  private updateEyes(snapshot: ViewSnapshot, dt: number): boolean {
    const inspect = snapshot.inspect, fp = this.firstPerson;
    const key = inspect ? `${inspect.target}:${inspect.eye.x.toFixed(2)}:${inspect.eye.z.toFixed(2)}` : '';
    if (key !== fp.key) {
      if (!!key !== !!fp.key) this.dip();
      if (inspect && (!fp.key || fp.key.split(':')[0] !== inspect.target)) {
        Object.assign(fp, { blend: 0, yaw: 0, pitch: 0, zoom: 1 });
        // Start a little behind and above the eyes, along the line of sight.
        this.eyeStart.set(inspect.eye.x - inspect.focus.x, 0, inspect.eye.z - inspect.focus.z).normalize().multiplyScalar(0.7);
        this.eyeStart.add(this.eyeTarget.set(inspect.eye.x, inspect.eye.y + 0.35, inspect.eye.z));
      }
      fp.key = key;
    }
    if (!inspect) { fp.dragging = false; return false; }
    fp.yawRange = inspect.yawRange ?? 0.55; fp.pitchRange = inspect.pitchRange ?? 0.4;
    fp.blend = Math.min(1, fp.blend + dt / 0.55);
    const t = fp.blend * fp.blend * (3 - 2 * fp.blend);
    this.eyeTarget.set(inspect.eye.x, inspect.eye.y, inspect.eye.z);
    this.eyes.position.lerpVectors(this.eyeStart, this.eyeTarget, t);
    // Yaw turns around the eyes; pitch tilts. Both are small and eased.
    const dx = inspect.focus.x - inspect.eye.x, dz = inspect.focus.z - inspect.eye.z, dy = inspect.focus.y - inspect.eye.y;
    const flat = Math.hypot(dx, dz), heading = Math.atan2(dx, dz) + fp.yaw, tilt = Math.atan2(dy, flat) + fp.pitch;
    this.eyeFocus.set(this.eyes.position.x + Math.sin(heading) * Math.cos(tilt), this.eyes.position.y + Math.sin(tilt), this.eyes.position.z + Math.cos(heading) * Math.cos(tilt));
    this.eyes.lookAt(this.eyeFocus);
    this.eyes.fov = inspect.fov / fp.zoom;
    this.eyes.aspect = this.width / this.height;
    this.eyes.updateProjectionMatrix();
    return true;
  }
  private dip() {
    this.fade.style.transition = 'none';
    this.fade.style.opacity = '0.85';
    void this.fade.offsetWidth;
    this.fade.style.transition = 'opacity 0.45s ease-out';
    this.fade.style.opacity = '0';
  }

  /** The active area, or the one being left during a camera transition. */
  private alsoShown = new Set<Area>();
  private shown(area: Area | 'cellar'): boolean { return area === this.area || (this.transition > 0 && area === this.previousArea) || (area !== 'cellar' && this.alsoShown.has(area)); }
  private neighbours(area: Area): Area[] { return CONNECTIONS.filter(k => k.a === area || k.b === area).map(k => k.a === area ? k.b : k.a); }

  /** Fixed cameras: the zone of the player's room (with a little hysteresis), eased; all look roughly north. */
  /** Test evidence only: a high view of the whole ground floor with every room drawn. */
  overview = false;
  private updateCamera(snapshot: ViewSnapshot, dt: number) {
    if (this.overview) {
      for (const group of [...this.shells.values(), ...this.groups.values()]) group.visible = true;
      this.camera.position.set(0.5, 58, 20); this.camera.lookAt(0.5, 0, -8);
      this.camera.fov = 38; this.camera.aspect = this.width / this.height; this.camera.updateProjectionMatrix();
      return;
    }
    const p = snapshot.player, inside = (z: CameraZone, pad: number) => !z.rect || (p.x >= z.rect.x1 - pad && p.x <= z.rect.x2 + pad && p.z >= z.rect.z1 - pad && p.z <= z.rect.z2 + pad);
    const zones = CAMERAS.filter(z => z.area === snapshot.area);
    const keep = this.zone && this.zone.area === snapshot.area && this.zone.rect && inside(this.zone, .6) ? this.zone : null;
    const zone = keep ?? zones.find(z => z.rect && inside(z, 0)) ?? zones.find(z => !z.rect) ?? zones[0];
    this.zone = zone;
    const ease = this.camReady ? 1 - Math.exp(-dt * 4.5) : 1;
    this.camPos.lerp(this.cameraTarget.set(...zone.eye), ease);
    this.camAim.lerp(this.cameraTarget.set(...zone.target), ease);
    this.camReady = true;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camAim);
    const r = ROOMS[snapshot.area];
    // Nothing on the camera side of the room's cutaway wall is drawn (neighbours' foregrounds would clutter the view).
    this.clip.constant = r.z2 + .3;
    this.camera.fov += (zone.fov - this.camera.fov) * ease;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.cameraLook.copy(this.camAim);
  }

  private updateProps(snapshot: ViewSnapshot) {
    const { player: p, time, timeline } = snapshot;
    const active = timeline && timeline.phase !== 'approach';
    const clip = p.clip;
    this.symbols.position.set(p.x, p.y + 1.93, p.z);
    this.symbols.quaternion.copy(this.camera.quaternion);
    const hearts = active && /love|like/.test(clip);
    this.hearts.forEach((heartMesh, index) => { heartMesh.visible = !!hearts; heartMesh.position.y = index % 2 * 0.25 + Math.sin(time * 4 + index) * 0.08; });
    this.note.visible = !!active && /sing|dance|listen/.test(clip);
    this.sweat.visible = !!active && /strain|^lift$|get-failed|stretch|fly/.test(clip);
    this.dots.visible = !!active && /talk|join/.test(clip);
    this.food.visible = !!active && clip === 'feed';
    this.foodStream.visible = !!active && clip === 'feed' && timeline?.phase === 'contact';
    this.book.visible = !!active && /^(read|study)$/.test(clip);
    const sin = Math.sin(p.facing), cos = Math.cos(p.facing);
    this.food.position.set(p.x + sin * 0.42, p.y + 0.95, p.z + cos * 0.42);
    this.food.rotation.set(0, p.facing, timeline?.phase === 'contact' ? -0.7 : 0);
    if (this.foodStream.visible) {
      const bowl = this.objectData.find(object => object.kind === 'bowl')!;
      this.food.position.set(bowl.x - sin * 0.1, bowl.height + 0.52, bowl.z - cos * 0.1);
      this.food.rotation.set(0, p.facing, -0.7);
      const sideX = cos * 0.11, sideZ = -sin * 0.11;
      this.worldLeft.set(this.food.position.x - sideX, this.food.position.y + 0.04, this.food.position.z - sideZ);
      this.worldRight.set(this.food.position.x + sideX, this.food.position.y + 0.04, this.food.position.z + sideZ);
      this.player.worldHands(this.worldLeft, this.worldRight);
      for (let i = 0; i < 5; i++) {
        const fall = (time * 2 + i / 5) % 1;
        this.particleMatrix.makeScale(0.035, 0.045, 0.035).setPosition(bowl.x + Math.sin(i * 8) * 0.06, bowl.height + 0.08 + (1 - fall) * 0.4, bowl.z + Math.cos(i * 8) * 0.06);
        this.foodStream.setMatrixAt(i, this.particleMatrix);
      }
      this.foodStream.instanceMatrix.needsUpdate = true;
    }
    this.book.position.set(p.x + sin * 0.42, p.y + 1.04, p.z + cos * 0.42);
    this.book.rotation.set(0.3, p.facing, 0);
    this.ball.visible = snapshot.area === 'dog' || (!!active && clip === 'play');
    if (active && clip === 'play' && snapshot.props) {
      const ball = snapshot.props.ball;
      this.ball.position.set(ball.x, ball.y, ball.z);
    } else if (active && clip === 'play') {
      const thrower = snapshot.area === 'sitting' ? snapshot.npcs.find(npc => npc.clip === 'play') ?? snapshot.npcs[0] : p;
      const facing = thrower.facing;
      const throwSin = Math.sin(facing), throwCos = Math.cos(facing);
      const progress = timeline!.progress;
      const throwProgress = Math.max(0, Math.min(1, (progress - 0.25) / 0.45));
      this.ball.position.set(thrower.x + throwSin * (0.35 + throwProgress * 2), (snapshot.area === 'sitting' ? 0 : p.y) + 1 + Math.sin(throwProgress * Math.PI) * 1.2 - throwProgress * 0.85, thrower.z + throwCos * (0.35 + throwProgress * 2));
    } else this.ball.position.set(6, 0.16, -7.5);
  }

  private updateSelection(snapshot: ViewSnapshot) {
    this.selection.visible = false;
    for (const proxy of this.pickables) {
      const id = proxy.userData.id as string;
      if (id === 'box') proxy.position.set(snapshot.box.x, 0.45, snapshot.box.z);
      else if (id === 'dog') { proxy.position.set(snapshot.dog.x, 0.3, snapshot.dog.z); proxy.userData.area = snapshot.dog.area; }
      else {
        const npc = snapshot.npcs.find(npc => npc.id === id);
        const person = snapshot.inhabitants?.find(p => p.id === id || (id === 'scarecrow' && p.id === 'gardener') || (id === 'ghost' && p.id === 'chef'));
        if (npc) { proxy.position.set(npc.x, 0.75, npc.z); proxy.userData.area = npc.area; }
        else if (person) { proxy.position.set(person.x, 0.8, person.z); proxy.userData.area = person.area; }
      }
      proxy.updateMatrixWorld();
      if (id === (snapshot.timeline?.target ?? snapshot.selected ?? snapshot.nearby)) {
        this.selection.visible = proxy.userData.area === snapshot.area && !(id === 'key' && snapshot.key.held);
        this.selection.position.set(proxy.position.x, id === 'key' ? 1.84 : 0.035, proxy.position.z);
        const object = this.objectData.find(object => object.id === id);
        this.selection.scale.setScalar(Math.max(0.8, (object?.width ?? 0.6) * 1.05));
      }
    }
  }

  handleEvent(event: ViewEvent) {
    if (event.type === 'discovery' || event.type === 'hidden' || (event.type === 'effect' && /confetti|gold|celebrat/.test(event.effect ?? ''))) {
      this.particles.material = event.type === 'hidden' || event.effect === 'gold' ? materials.gold : materials.discovery;
      this.particleTime = 0;
      if (this.lastSnapshot) this.particleOrigin.set(this.lastSnapshot.player.x, this.lastSnapshot.player.y, this.lastSnapshot.player.z);
    }
  }

  project(point: { x: number; y: number; z: number }) {
    this.projection.set(point.x, point.y, point.z).project(this.lastSnapshot?.inspect ? this.eyes : this.camera);
    return { x: (this.projection.x + 1) * this.width / 2, y: (1 - this.projection.y) * this.height / 2, visible: Math.abs(this.projection.x) < 1 && Math.abs(this.projection.y) < 1 && this.projection.z < 1 };
  }

  /** Visible meshes by kind, for budget diagnosis (shadow casters are drawn twice). */
  private breakdown() {
    const out: Record<string, number> = {};
    const visit = (o: THREE.Object3D, label: string) => {
      if (!o.visible) return;
      if ((o as THREE.Mesh).isMesh) { out[label] = (out[label] ?? 0) + 1; if (o.castShadow) out.shadowCasters = (out.shadowCasters ?? 0) + 1; }
      for (const child of o.children) visit(child, label);
    };
    for (const child of this.scene.children) {
      const name = child.name || child.type;
      visit(child, name);
    }
    return out;
  }
  info() {
    const fp = this.firstPerson.key ? { blend: this.firstPerson.blend, fov: this.eyes.fov, position: this.eyes.position.toArray().map(n => +n.toFixed(3)) } : null;
    return { breakdown: this.breakdown(), calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, renderer: this.hardwareRenderer, camera: fp ? 'first-person' : 'room', firstPerson: fp,
      quality: { preset: qualityPreset(), renderScale: +(quality().renderScale * this.adaptive).toFixed(2), pixelRatio: this.renderer.getPixelRatio(), fps: Math.round(1 / this.frameAverage), shadowMap: this.light.castShadow ? quality().shadowMapSize : 0 } };
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDown);
    this.lighting.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
