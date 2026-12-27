import * as THREE from 'three';
import { doorZ, HALL, OBJECTS, ROOMS, SIDE_ROOMS, type Area, type WorldObject } from '../data/world';
import { PuzzleProps } from './puzzles';
import { buildFurniture, RoomProps, roomMaterials } from './rooms';
import { DogRig, HumanRig } from './rigs';
import { buildHorrorFurniture, hallwayGaps, HorrorProps, type HorrorRooms } from './horror';
import type { InhabitantView, MonsterView } from '../sim/contract';
import { boxGeometry, ballGeometry, ringGeometry, materials, CAMERA_OFFSET, blobGeometry, blobMaterial, RoomBuilder, mesh } from './kit';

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
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-6, 6, 4, -4, 0.1, 100);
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
  private guests = new Map<string, HumanRig>();
  private roomProps: RoomProps;
  private dog = new DogRig();
  private box = new THREE.Group();
  private key = new THREE.Group();
  private door = new THREE.Group();
  private surprise = new THREE.Group();
  private doorLeaves = new Map<Area, THREE.Group>();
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
  private pickables: THREE.Mesh[] = [];
  private objectData: readonly WorldObject[] = OBJECTS;
  private area: Area | null = null;
  private previousArea: Area | null = null;
  private transition = 0;
  private width = 1;
  private height = 1;
  private span = 12;
  private hardwareRenderer = 'WebGL';
  private resizeObserver: ResizeObserver;
  private lastSnapshot: ViewSnapshot | null = null;
  private pointerDown: (event: PointerEvent) => void;

  constructor(private host: HTMLElement, onSelect: (id: string | null) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x171a28);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.setAttribute('aria-label', 'ことばのおやしき');
    this.host.append(this.renderer.domElement);
    const gl = this.renderer.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    this.hardwareRenderer = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    console.info(`[Verb Mansion] WebGL renderer: ${this.hardwareRenderer}`);
    this.scene.add(new THREE.HemisphereLight(0xe4e6ff, 0x4a4256, 1.55));
    // One small shadow map over the active area shows how high the box and platform are.
    this.renderer.shadowMap.enabled = true;
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.normalBias = 0.03;
    Object.assign(this.light.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    this.scene.add(this.light, this.light.target);
    for (const size of [0.3, 0.3, 0.3, 0.34]) this.blobs.push(mesh(this.scene, blobGeometry, blobMaterial, [0, 0, 0], [size, 1, size]));
    for (const area of Object.keys(ROOMS) as Area[]) this.makeRoom(area);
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
    // A shallow closet against the north wall, covered by a small padlocked door.
    const closet = OBJECTS.find(object => object.id === 'locked-door')!;
    mesh(this.groups.get('hallway')!, boxGeometry, materials.eyes, [closet.x, 0.75, -2.92], [0.84, 1.5, 0.02]);
    // Hinged on the right, away from the camera, so the open door never hides the closet.
    this.door.position.set(closet.x + 0.4, 0, -2.68);
    mesh(this.door, boxGeometry, materials.red, [-0.4, 0.75, 0], [0.8, 1.5, 0.08]);
    mesh(this.door, boxGeometry, materials.gold, [-0.62, 0.7, 0.07], [0.2, 0.18, 0.08]);
    mesh(this.door, ringGeometry, materials.gold, [-0.62, 0.82, 0.07], [0.45, 0.6, 0.6]);
    mesh(this.door, boxGeometry, materials.eyes, [-0.62, 0.69, 0.115], [0.035, 0.08, 0.01]);
    this.groups.get('hallway')!.add(this.door);
    // The closet surprise: a sock who is a king.
    mesh(this.surprise, boxGeometry, materials.green, [closet.x, 0.5, -2.82], [0.26, 0.8, 0.16]);
    mesh(this.surprise, boxGeometry, materials.green, [closet.x + 0.1, 0.12, -2.8], [0.46, 0.2, 0.18]);
    mesh(this.surprise, boxGeometry, materials.white, [closet.x, 0.5, -2.735], [0.27, 0.09, 0.01]);
    for (const side of [-1, 1]) mesh(this.surprise, boxGeometry, materials.eyes, [closet.x + side * 0.06, 0.72, -2.735], [0.045, 0.07, 0.01]);
    mesh(this.surprise, boxGeometry, materials.gold, [closet.x, 0.94, -2.82], [0.3, 0.09, 0.2]);
    for (const side of [-1, 0, 1]) mesh(this.surprise, boxGeometry, materials.gold, [closet.x + side * 0.11, 1.03, -2.82], [0.07, 0.13, 0.18]);
    this.groups.get('hallway')!.add(this.surprise);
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
    const group = new THREE.Group();
    this.groups.set(area, group);
    this.scene.add(group);
    const builder = new RoomBuilder();
    builder.box(new THREE.MeshLambertMaterial({ color: room.color }), [room.x, -0.09, room.z], [room.width, 0.18, room.depth]);
    const wall = area === 'greenhouse' ? roomMaterials.greenWall : materials.wall;
    if (area !== 'hallway') {
      // North rooms: the door wall is nearest the camera and cut low; the far wall is at the back.
      // South rooms: the door wall is the far wall, full height with a doorway; the near wall is cut low.
      const south = room.side === 'south', doorLine = doorZ(area), back = south ? room.z + room.depth / 2 : room.z - room.depth / 2;
      for (const side of [-1, 1]) builder.box(wall, [room.x + side * 3.5, 0.65, room.z], [0.14, 1.3, room.depth]);
      if (south) {
        for (const side of [-1, 1]) {
          builder.box(wall, [room.x + side * 2.175, 0.9, doorLine], [2.65, 1.8, 0.14]);
          builder.box(materials.trim, [room.x + side * 0.91, 0.85, doorLine + 0.02], [0.12, 1.7, 0.16]);
        }
        builder.box(wall, [room.x, 1.7, doorLine], [1.7, 0.2, 0.14]);
        builder.box(materials.trim, [room.x, 0.07, back], [7, 0.14, 0.16]);
      } else {
        builder.box(wall, [room.x, 0.9, back], [7, 1.8, 0.14]);
        for (const side of [-1, 1]) {
          builder.box(materials.trim, [room.x + side * 2.18, 0.07, doorLine], [2.64, 0.14, 0.16]);
          builder.box(materials.trim, [room.x + side * 0.91, 0.85, doorLine], [0.12, 1.7, 0.16]);
        }
      }
      const leaf = new THREE.Group();
      leaf.position.set(room.x - 0.85, 0, doorLine);
      mesh(leaf, boxGeometry, materials.wood, [0.8, 0.72, 0], [1.6, 1.44, 0.08]);
      mesh(leaf, ballGeometry, materials.gold, [1.4, 0.7, south ? -0.08 : 0.08], [0.06, 0.06, 0.06]);
      this.doorLeaves.set(area, leaf);
      this.scene.add(leaf);
    } else {
      // Full-height north wall with a doorway per room, each with a picture sign. The south side is cut low.
      const north = SIDE_ROOMS.filter(a => ROOMS[a].side === 'north').map(a => ROOMS[a].x).sort((a, b) => a - b);
      const southDoors = SIDE_ROOMS.filter(a => ROOMS[a].side === 'south').map(a => ROOMS[a].x).sort((a, b) => a - b);
      const segments = (doors: number[]) => {
        const edges = [HALL.minX, ...doors.flatMap(x => [x - 0.85, x + 0.85]), HALL.maxX];
        const out: [number, number][] = [];
        for (let i = 0; i < edges.length; i += 2) out.push([edges[i], edges[i + 1]]);
        return out;
      };
      const gaps = hallwayGaps(), edges = [HALL.minX, ...gaps.flatMap(g => [g.x - g.half, g.x + g.half]), HALL.maxX];
      for (let i = 0; i < edges.length; i += 2) builder.box(materials.wall, [(edges[i] + edges[i + 1]) / 2, 1.1, HALL.minZ], [edges[i + 1] - edges[i], 2.2, 0.14]);
      for (const g of gaps.filter(g => g.half !== 0.85)) builder.box(materials.wall, [g.x, 2.16, HALL.minZ], [g.half * 2, 0.08, 0.14]);
      for (const [a, b] of segments(southDoors)) builder.box(materials.trim, [(a + b) / 2, 0.06, HALL.maxZ], [b - a, 0.12, 0.12]);
      for (const side of [-1, 1]) builder.box(materials.wall, [side < 0 ? HALL.minX : HALL.maxX, 1.1, room.z], [0.14, 2.2, room.depth]);
      for (const center of north) {
        builder.box(materials.wall, [center, 1.86, -3], [1.7, 0.68, 0.14]);
        for (const side of [-1, 1]) builder.box(materials.trim, [center + side * 0.9, 0.76, -2.96], [0.1, 1.52, 0.2]);
        builder.box(materials.trim, [center, 1.5, -2.96], [1.9, 0.1, 0.2]);
        builder.box(materials.white, [center, 1.86, -2.91], [0.78, 0.5, 0.03]);
      }
      const sign = (material: THREE.Material, x: number, y: number, w: number, h: number) => builder.box(material, [x, 1.86 + y, -2.88], [w, h, 0.03]);
      sign(materials.trim, 0, 0.04, 0.5, 0.24); sign(materials.trim, -0.12, -0.12, 0.08, 0.1);
      for (const x of [-0.13, 0, 0.13]) builder.box(materials.white, [x, 1.9, -2.86], [0.06, 0.06, 0.02]);
      sign(materials.darkWood, 8, -0.07, 0.24, 0.18);
      for (const [x, y] of [[-0.19, 0.05], [-0.07, 0.13], [0.07, 0.13], [0.19, 0.05]]) sign(materials.darkWood, 8 + x, y, 0.09, 0.1);
      sign(materials.wood, 16, 0, 0.36, 0.36);
      for (const x of [-0.11, 0.11]) builder.box(materials.darkWood, [16 + x, 1.86, -2.86], [0.04, 0.36, 0.02]);
      // Study: an open notebook and a pencil.
      sign(roomMaterials.paper, -8.09, 0, 0.17, 0.26); sign(roomMaterials.paper, -7.91, 0, 0.17, 0.26);
      for (const y of [-0.06, 0, 0.06]) builder.box(roomMaterials.ink, [-7.91, 1.86 + y, -2.86], [0.12, 0.015, 0.02]);
      builder.box(roomMaterials.yellow, [-7.75, 1.86, -2.86], [0.04, 0.3, 0.02]);
      // South doors: a picture mat on the hallway floor in front of each.
      const mat = (material: THREE.Material, x: number, z: number, w: number, d: number, y = 0.012) => builder.box(material, [x, y, -0.55 + z], [w, 0.01, d]);
      for (const x of southDoors) mat(materials.white, x, 0, 0.9, 0.6, 0.006);
      mat(roomMaterials.leaf, -8, 0.05, 0.08, 0.3); mat(roomMaterials.leafLight, -8.1, -0.05, 0.16, 0.1); mat(roomMaterials.leafLight, -7.9, 0.05, 0.16, 0.1); mat(roomMaterials.terracotta, -8, 0.2, 0.22, 0.12);
      mat(roomMaterials.black, 0, 0, 0.3, 0.3); mat(roomMaterials.black, 0.25, 0, 0.22, 0.05); mat(roomMaterials.meal, 0, 0, 0.18, 0.18, 0.018);
      mat(roomMaterials.water, 8, 0, 0.7, 0.45); mat(roomMaterials.fish, 7.98, 0, 0.22, 0.12, 0.018); mat(roomMaterials.fish, 8.14, 0, 0.06, 0.14, 0.018);
      mat(roomMaterials.purple, 15.94, 0.08, 0.12, 0.09); mat(roomMaterials.purple, 16.01, -0.04, 0.03, 0.26); mat(roomMaterials.purple, 16.07, -0.15, 0.13, 0.04);
    }
    for (const object of OBJECTS.filter(object => object.area === area)) {
      const { x, z, width: w, depth: d, height: h, kind } = object;
      if (buildHorrorFurniture(builder, object) || buildFurniture(builder, object)) continue;
      if (kind === 'chair') {
        builder.box(materials.wood, [x, h - 0.05, z], [w, 0.1, d]);
        builder.box(materials.darkWood, [x, 0.72, z - d / 2 + 0.05], [w, 0.55, 0.1]);
        for (const side of [-1, 1]) for (const front of [-1, 1]) builder.box(materials.darkWood, [x + side * 0.24, h / 2, z + front * 0.24], [0.08, h, 0.08]);
      } else if (kind === 'table') {
        builder.box(materials.wood, [x, h - 0.06, z], [w, 0.12, d]);
        for (const side of [-1, 1]) builder.box(materials.darkWood, [x + side * 0.43, h / 2, z], [0.12, h, d * 0.75]);
      } else if (kind === 'plant') {
        builder.box(materials.red, [x, 0.2, z], [0.35, 0.4, 0.35]);
        builder.box(materials.green, [x, 0.64, z], [0.5, 0.5, 0.4]);
      } else if (kind === 'platform') {
        builder.box(materials.platform, [x, h / 2, z], [w, h, d]);
        builder.box(materials.top, [x, h + 0.015, z], [w + 0.04, 0.03, d + 0.04]);
        // A horizontal band makes its height relative to the cube immediately visible.
        builder.box(materials.top, [x, 0.9, z + d / 2 + 0.01], [w, 0.045, 0.025]);
      } else if (kind === 'food') {
        builder.box(materials.green, [x, h / 2, z], [w, h, d]);
        builder.box(materials.gold, [x, h * 0.62, z + d / 2 + 0.01], [0.22, 0.15, 0.02]);
      } else if (kind === 'bowl') {
        builder.box(materials.red, [x, h / 2, z], [w, h, d]);
        builder.box(materials.darkWood, [x, h + 0.01, z], [w * 0.75, 0.02, d * 0.75]);
      } else if (kind === 'rug') builder.box(materials.red, [x, 0.015, z], [w, 0.025, d]);
    }
    builder.finish(group);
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
    this.renderer.setSize(this.width, this.height);
  }

  update(snapshot: ViewSnapshot, dt: number) {
    this.lastSnapshot = snapshot;
    if (snapshot.area !== this.area) {
      this.previousArea = this.area;
      this.area = snapshot.area;
      this.transition = this.previousArea ? 0.6 : 0;
    }
    this.transition = Math.max(0, this.transition - dt);
    // Through the eyes from a north room (or hiding there), the hallway beyond its doorway is drawn too.
    const eyesOpen = !!snapshot.inspect;
    this.alsoShown = eyesOpen && ROOMS[snapshot.area].side === 'north' ? 'hallway' : null;
    for (const [area, group] of this.groups) group.visible = this.shown(area);
    const room = ROOMS[snapshot.area];
    const ease = this.previousArea ? 1 - Math.exp(-dt * 6) : 1;
    // Rooms fit whole between the top HUD and the command box; the long hallway scrolls with the player.
    const hallway = snapshot.area === 'hallway';
    this.span += ((hallway ? 13 : 16.4) - this.span) * ease;
    this.cameraLook.lerp(this.cameraTarget.set(hallway ? THREE.MathUtils.clamp(snapshot.player.x, HALL.minX + 4.9, HALL.maxX - 4.9) : room.x, 0.45, room.z - (hallway ? 0.4 : 0)), ease);
    this.camera.position.copy(this.cameraLook).add(CAMERA_OFFSET);
    this.light.position.copy(this.cameraLook).add(this.cameraTarget.set(-4, 10, 5));
    this.light.target.position.copy(this.cameraLook);
    this.camera.lookAt(this.cameraLook);
    const halfWidth = this.span / 2;
    const halfHeight = halfWidth * this.height / this.width;
    this.camera.left = -halfWidth; this.camera.right = halfWidth;
    this.camera.top = halfHeight + 0.22; this.camera.bottom = -halfHeight + 0.22;
    this.camera.updateProjectionMatrix();
    const { player: p, dog, time, timeline } = snapshot;
    const progress = timeline?.progress ?? (p.clip === 'sit' ? 1 : 0);
    this.player.root.position.set(p.x, p.y, p.z);
    this.player.root.rotation.y = p.facing;
    const carrying = snapshot.rooms.carried ?? (p.clip === 'carry-walk' ? 'meal' : null);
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
    this.dog.pose(dog.clip, time);
    for (const npc of snapshot.npcs) {
      const rig = this.guests.get(npc.id);
      if (rig) {
        rig.root.visible = this.shown(npc.area);
        rig.root.position.set(npc.x, 0, npc.z); rig.root.rotation.y = npc.facing; rig.pose(npc.clip, time, progress);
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
    for (const [area, leaf] of this.doorLeaves) {
      const door = doorZ(area), south = ROOMS[area].side === 'south';
      const near = Math.hypot(p.x - ROOMS[area].x, p.z - door) < 2.5 || Math.hypot(dog.x - ROOMS[area].x, dog.z - door) < 2
        || snapshot.npcs.some(npc => Math.hypot(npc.x - ROOMS[area].x, npc.z - door) < 2);
      leaf.visible = hallway || area === snapshot.area;
      // A door in the wall nearest the camera is cut low, like the rest of that wall. Doors swing into the hallway.
      leaf.scale.y = hallway === south ? 0.35 : 1;
      leaf.rotation.y += ((near ? (south ? 1.65 : -1.65) : 0) - leaf.rotation.y) * Math.min(1, dt * 8);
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
    this.puzzleProps.update(snapshot, dt);
    const firstPerson = this.updateEyes(snapshot, dt);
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
    this.renderer.render(this.scene, firstPerson ? this.eyes : this.camera);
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
  private alsoShown: Area | null = null;
  private shown(area: Area | 'cellar'): boolean { return area === this.area || (this.transition > 0 && area === this.previousArea) || area === this.alsoShown; }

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

  info() {
    const fp = this.firstPerson.key ? { blend: this.firstPerson.blend, fov: this.eyes.fov, position: this.eyes.position.toArray().map(n => +n.toFixed(3)) } : null;
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, renderer: this.hardwareRenderer, camera: fp ? 'first-person' : 'room', firstPerson: fp };
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDown);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
