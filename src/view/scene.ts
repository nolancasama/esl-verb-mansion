import * as THREE from 'three';
import { OBJECTS, ROOMS, type Area, type WorldObject } from '../data/world';
import { DogRig, HumanRig } from './rigs';

export interface ViewSnapshot {
  area: Area;
  player: { x: number; y: number; z: number; facing: number; action: string | null; clip: string; grounded: boolean };
  dog: { area: Area; x: number; z: number; mode: string; following: boolean; clip: string; facing?: number };
  box: { x: number; z: number }; key: { held: boolean }; lockedDoorOpen: boolean;
  npcs: { id: string; x: number; z: number; facing: number; clip: string }[];
  selected: string | null;
  nearby?: string | null;
  timeline: { verb: string; phase: string; progress: number; target: string | null } | null;
  time: number;
  props?: { ball: { x: number; y: number; z: number } };
}
export interface ViewEvent { type: string; text?: string; verb?: string; area?: string; cue?: string; effect?: string; target?: string }

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const ballGeometry = new THREE.SphereGeometry(1, 10, 8);
const ringGeometry = new THREE.TorusGeometry(0.17, 0.045, 5, 14);
const materials = {
  wall: new THREE.MeshLambertMaterial({ color: 0xf7f4e6 }),
  trim: new THREE.MeshLambertMaterial({ color: 0x7a8d88 }),
  wood: new THREE.MeshLambertMaterial({ color: 0xc78a4b }),
  darkWood: new THREE.MeshLambertMaterial({ color: 0x805c40 }),
  platform: new THREE.MeshLambertMaterial({ color: 0x657f97 }),
  top: new THREE.MeshLambertMaterial({ color: 0xb9d0da }),
  red: new THREE.MeshLambertMaterial({ color: 0xec795d }),
  green: new THREE.MeshLambertMaterial({ color: 0x6caa6e }),
  gold: new THREE.MeshBasicMaterial({ color: 0xffca30 }),
  discovery: new THREE.MeshBasicMaterial({ color: 0x70dcdf }),
  pink: new THREE.MeshBasicMaterial({ color: 0xff638a, side: THREE.DoubleSide }),
  blue: new THREE.MeshBasicMaterial({ color: 0x6bd4ed, side: THREE.DoubleSide }),
  eyes: new THREE.MeshLambertMaterial({ color: 0x222c3a }),
  white: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
};
/** Slightly turned, elevated view. Movement stays on the world axes, which keeps box pushing and doorways simple. */
const CAMERA_OFFSET = new THREE.Vector3(-Math.sin(0.36) * Math.cos(0.72), Math.sin(0.72), Math.cos(0.36) * Math.cos(0.72)).multiplyScalar(22);
const blobGeometry = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
const blobMaterial = new THREE.MeshBasicMaterial({ color: 0x1c2a33, transparent: true, opacity: 0.22, depthWrite: false });
type BoxPart = { position: number[]; size: number[] };

/** Static room parts share an instanced draw per material. No per-frame geometry allocation. */
class RoomBuilder {
  private batches = new Map<THREE.Material, BoxPart[]>();
  box(material: THREE.Material, position: number[], size: number[]) {
    const batch = this.batches.get(material) ?? [];
    batch.push({ position, size });
    this.batches.set(material, batch);
  }
  finish(group: THREE.Group) {
    const matrix = new THREE.Matrix4();
    for (const [material, parts] of this.batches) {
      const mesh = new THREE.InstancedMesh(boxGeometry, material, parts.length);
      parts.forEach((part, i) => {
        matrix.makeScale(part.size[0], part.size[1], part.size[2]).setPosition(part.position[0], part.position[1], part.position[2]);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.castShadow = material !== materials.wall; mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
}

function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: number[], scale: number[]) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(position[0], position[1], position[2]);
  result.scale.set(scale[0], scale[1], scale[2]);
  parent.add(result);
  return result;
}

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
  private groups = new Map<Area, THREE.Group>();
  private player = new HumanRig(0x2f8fd0);
  private blobs: THREE.Mesh[] = [];
  private groundY = 0;
  private light = new THREE.DirectionalLight(0xfff3dd, 1.9);
  private guests = new Map<string, HumanRig>();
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
    this.renderer.setClearColor(0xd1dfdf);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.setAttribute('aria-label', 'ことばのおやしき');
    this.host.append(this.renderer.domElement);
    const gl = this.renderer.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    this.hardwareRenderer = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    console.info(`[Verb Mansion] WebGL renderer: ${this.hardwareRenderer}`);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9b94, 1.75));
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
      this.groups.get('sitting')!.add(rig.root);
    }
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
      const bounds = this.renderer.domElement.getBoundingClientRect();
      this.pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const state = this.lastSnapshot;
      const active = this.pickables.filter(object => state && (object.userData.area === state.area || (object.userData.id === 'dog' && state.dog.area === state.area)));
      const hit = this.raycaster.intersectObjects(active, false)[0];
      onSelect(hit ? hit.object.userData.id as string : null);
    };
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDown);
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
    if (area !== 'hallway') {
      builder.box(materials.wall, [room.x, 0.9, -10], [7, 1.8, 0.14]);
      for (const side of [-1, 1]) {
        builder.box(materials.wall, [room.x + side * 3.5, 0.65, -6.5], [0.14, 1.3, 7]);
        // The near wall is cut away, leaving the physical doorway readable.
        builder.box(materials.trim, [room.x + side * 2.18, 0.07, -3], [2.64, 0.14, 0.16]);
        builder.box(materials.trim, [room.x + side * 0.91, 0.85, -3], [0.12, 1.7, 0.16]);
      }
      const leaf = new THREE.Group();
      leaf.position.set(room.x - 0.85, 0, -3);
      mesh(leaf, boxGeometry, materials.wood, [0.8, 0.72, 0], [1.6, 1.44, 0.08]);
      mesh(leaf, ballGeometry, materials.gold, [1.4, 0.7, 0.08], [0.06, 0.06, 0.06]);
      this.doorLeaves.set(area, leaf);
      this.scene.add(leaf);
    } else {
      // Full-height wall with three doorways. Each door has a picture sign.
      const edges = [-3.5, -0.85, 0.85, 7.15, 8.85, 15.15, 16.85, 19.5];
      for (let i = 0; i < edges.length; i += 2) builder.box(materials.wall, [(edges[i] + edges[i + 1]) / 2, 1.1, -3], [edges[i + 1] - edges[i], 2.2, 0.14]);
      for (const center of [0, 8, 16]) {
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
      builder.box(materials.trim, [8, 0.06, 0], [23, 0.12, 0.12]);
    }
    for (const object of OBJECTS.filter(object => object.area === area)) {
      const { x, z, width: w, depth: d, height: h, kind } = object;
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
    for (const [area, group] of this.groups) group.visible = area === this.area || (this.transition > 0 && area === this.previousArea);
    const room = ROOMS[snapshot.area];
    const ease = this.previousArea ? 1 - Math.exp(-dt * 6) : 1;
    // Rooms fit whole between the top HUD and the command box; the long hallway scrolls with the player.
    const hallway = snapshot.area === 'hallway';
    this.span += ((hallway ? 13 : 16.4) - this.span) * ease;
    this.cameraLook.lerp(this.cameraTarget.set(hallway ? THREE.MathUtils.clamp(snapshot.player.x, 1.4, 14.6) : room.x, 0.45, room.z - (hallway ? 0.4 : 0)), ease);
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
    this.player.pose(snapshot.area === 'sitting' && timeline?.verb === 'play' && timeline.phase !== 'approach' ? 'listen' : p.clip, time, progress);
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
      if (rig) { rig.root.position.set(npc.x, 0, npc.z); rig.root.rotation.y = npc.facing; rig.pose(npc.clip, time, progress); }
    }
    // Contact shadows. The player's stays on the surface below while in the air.
    if (p.grounded) this.groundY = p.y; else if (p.y < this.groundY) this.groundY = 0;
    this.blobs[0].position.set(p.x, this.groundY + 0.035, p.z);
    snapshot.npcs.forEach((npc, i) => { this.blobs[i + 1].position.set(npc.x, 0.035, npc.z); this.blobs[i + 1].visible = this.groups.get('sitting')!.visible; });
    this.blobs[3].position.set(dog.x, 0.035, dog.z); this.blobs[3].visible = this.dog.root.visible;
    this.box.position.set(snapshot.box.x, 0, snapshot.box.z);
    this.key.visible = !snapshot.key.held;
    this.key.rotation.y = Math.sin(time * 2) * 0.2;
    this.door.rotation.y += ((snapshot.lockedDoorOpen ? 1.9 : 0) - this.door.rotation.y) * Math.min(1, dt * 6);
    this.surprise.visible = snapshot.lockedDoorOpen;
    for (const [area, leaf] of this.doorLeaves) {
      const near = Math.hypot(p.x - ROOMS[area].x, p.z + 3) < 2.5 || Math.hypot(dog.x - ROOMS[area].x, dog.z + 3) < 2;
      leaf.visible = hallway || area === snapshot.area;
      // Cut the leaf low inside a room, like the rest of the near wall.
      leaf.scale.y = hallway ? 1 : 0.35;
      leaf.rotation.y += ((near ? -1.65 : 0) - leaf.rotation.y) * Math.min(1, dt * 8);
    }
    this.updateProps(snapshot);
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
    this.renderer.render(this.scene, this.camera);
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
    this.sweat.visible = !!active && /strain|lift|get-failed|stretch|fly/.test(clip);
    this.dots.visible = !!active && /talk|join/.test(clip);
    this.food.visible = !!active && clip === 'feed';
    this.foodStream.visible = !!active && clip === 'feed' && timeline?.phase === 'contact';
    this.book.visible = !!active && /read|study/.test(clip);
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
        if (npc) proxy.position.set(npc.x, 0.75, npc.z);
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
    this.projection.set(point.x, point.y, point.z).project(this.camera);
    return { x: (this.projection.x + 1) * this.width / 2, y: (1 - this.projection.y) * this.height / 2, visible: Math.abs(this.projection.x) < 1 && Math.abs(this.projection.y) < 1 && this.projection.z < 1 };
  }

  info() { return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, renderer: this.hardwareRenderer }; }

  dispose() {
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDown);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
