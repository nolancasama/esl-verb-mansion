import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const cube = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(1, 8, 6);
const up = new THREE.Vector3(0, 1, 0);
const direction = new THREE.Vector3();
const middle = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
export const palette = {
  skin: new THREE.MeshLambertMaterial({ color: 0xffd0a0 }),
  hair: new THREE.MeshLambertMaterial({ color: 0x343349 }),
  eyes: new THREE.MeshLambertMaterial({ color: 0x222235 }),
  trousers: new THREE.MeshLambertMaterial({ color: 0x334963 }),
  shoes: new THREE.MeshLambertMaterial({ color: 0xf9f4df }),
  dog: new THREE.MeshLambertMaterial({ color: 0xd68a45 }),
  cream: new THREE.MeshLambertMaterial({ color: 0xffe6ac }),
};

function part(parent: THREE.Object3D, material: THREE.Material, size: number[], position: number[], round = false) {
  const mesh = new THREE.Mesh(round ? sphere : cube, material);
  mesh.scale.set(size[0], size[1], size[2]);
  mesh.position.set(position[0], position[1], position[2]);
  parent.add(mesh);
  return mesh;
}

function segment(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, width: number) {
  direction.subVectors(b, a);
  mesh.position.copy(middle.addVectors(a, b).multiplyScalar(0.5));
  mesh.scale.set(width, direction.length(), width);
  mesh.quaternion.copy(quaternion.setFromUnitVectors(up, direction.normalize()));
}

/** One rig for player and guests. Feet are at the root; forward is local +Z. */
export class HumanRig {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private arms: THREE.Mesh[][] = [];
  private legs: THREE.Mesh[][] = [];
  private shoulders = [new THREE.Vector3(-0.25, 0.4, 0), new THREE.Vector3(0.25, 0.4, 0)];
  private elbow = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private hip = new THREE.Vector3();
  private knee = new THREE.Vector3();
  private foot = new THREE.Vector3();

  private pelvis = 0.76;
  private lean = 0;
  private twist = 0;
  private leftHand = [-0.29, -0.07, 0];
  private rightHand = [0.29, -0.07, 0];
  private lastTime = 0;

  constructor(color: number, hairColor = 0x343349) {
    const hair = new THREE.MeshLambertMaterial({ color: hairColor });
    const shirt = new THREE.MeshLambertMaterial({ color });
    this.root.add(this.body);
    part(this.body, shirt, [0.4, 0.43, 0.25], [0, 0.25, 0]);
    part(this.body, palette.skin, [0.29, 0.31, 0.28], [0, 0.61, 0]);
    // Hair (top and back) is one mesh: one draw per character.
    this.body.add(new THREE.Mesh(mergeGeometries([cube.clone().scale(0.32, 0.12, 0.30).translate(0, 0.79, -0.01), cube.clone().scale(0.32, 0.22, 0.08).translate(0, 0.66, -0.14)])!, hair));
    // Two eyes share one inexpensive geometry / draw call.
    const eyes = new THREE.InstancedMesh(cube, palette.eyes, 2);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 2; i++) {
      matrix.makeScale(0.045, 0.045, 0.02).setPosition(i === 0 ? -0.07 : 0.07, 0.65, 0.147);
      eyes.setMatrixAt(i, matrix);
    }
    this.body.add(eyes);
    for (let i = 0; i < 2; i++) {
      this.arms.push([part(this.body, shirt, [1, 1, 1], [0, 0, 0]), part(this.body, palette.skin, [1, 1, 1], [0, 0, 0])]);
      this.legs.push([part(this.root, palette.trousers, [1, 1, 1], [0, 0, 0]), part(this.root, palette.trousers, [1, 1, 1], [0, 0, 0]), part(this.root, palette.shoes, [0.14, 0.1, 0.24], [0, 0, 0])]);
    }
  }

  private arm(index: number, x: number, y: number, z: number, straight = false) {
    const shoulder = this.shoulders[index];
    this.hand.set(x, y, z);
    this.elbow.addVectors(shoulder, this.hand).multiplyScalar(0.5);
    // A visible elbow bend, rather than a single straight cylinder.
    const distance = shoulder.distanceTo(this.hand);
    if (!straight) {
      this.elbow.x += (index === 0 ? -1 : 1) * Math.max(0, 0.2 - distance * 0.25);
      this.elbow.z -= Math.max(0, 0.12 - distance * 0.16);
    }
    segment(this.arms[index][0], shoulder, this.elbow, 0.105);
    segment(this.arms[index][1], this.elbow, this.hand, 0.085);
  }

  /** World position of a hand (0 left, 1 right) after the last pose. */
  handWorld(index: number, out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const hand = index ? this.rightHand : this.leftHand;
    return this.body.localToWorld(out.set(hand[0], hand[1], hand[2]));
  }

  worldHands(left: THREE.Vector3, right: THREE.Vector3, straight = false) {
    this.root.updateMatrixWorld(true);
    this.hand.copy(left);
    this.body.worldToLocal(this.hand);
    this.arm(0, this.hand.x, this.hand.y, this.hand.z, straight);
    this.hand.copy(right);
    this.body.worldToLocal(this.hand);
    this.arm(1, this.hand.x, this.hand.y, this.hand.z, straight);
  }

  pose(clip: string, time: number, progress: number, carrying: string | null = null) {
    const wave = Math.sin(time * 9);
    const gait = Math.sin(time * 11);
    let pelvis = 0.76, lean = 0, twist = 0;
    let left = [-0.29, -0.07, 0], right = [0.29, -0.07, 0];
    let stride = 0, crouch = false, sitting = false;
    // Seated deeds: at a desk, a piano, a table, or on the bench.
    const seated = /^(desk-|piano|eat-seat|drink-seat|watch)/.test(clip);
    if (seated) { sitting = true; pelvis = 0.5; }
    if (/walk|run|jog|approach|fetch/.test(clip)) {
      stride = gait * (clip === 'run' ? 0.32 : 0.2);
      left[2] = -stride; right[2] = stride;
      pelvis += Math.abs(gait) * 0.025;
      lean = clip === 'run' ? 0.2 : 0.04;
    }
    switch (clip) {
      case 'talk': left = [-0.48, 0.35 + wave * 0.1, 0.28]; right = [0.25, 0.12, 0.32]; break;
      case 'join': left = [-0.56, 0.63 + wave * 0.1, 0.12]; right = [0.55, 0.48 - wave * 0.1, 0.17]; twist = wave * 0.15; break;
      case 'listen': right = [0.34, 0.62, 0.04]; left = [-0.26, 0, 0]; lean = 0.22; twist = Math.sin(time * 4) * 0.05; break;
      case 'sit': {
        // Stand in front of the seat, then lower onto it.
        const down = Math.max(0, Math.min(1, (progress - 0.2) / 0.5));
        sitting = down > 0.35; pelvis = 0.76 - 0.2 * down; lean = Math.sin(down * Math.PI) * 0.35; left = [-0.24, 0.12, 0.24]; right = [0.24, 0.12, 0.24]; break;
      }
      case 'sit-floor': sitting = true; pelvis = 0.16; left = [-0.34, 0, -0.2]; right = [0.34, 0, -0.2]; lean = -0.12; break;
      case 'touch': crouch = true; pelvis = 0.39; lean = 0.36; right = [0.18, 0.08, 0.56 + wave * 0.05]; left = [-0.3, 0.12, 0.18]; break;
      case 'love': crouch = true; pelvis = 0.38; lean = 0.32; left = [-0.34, 0.12, 0.54]; right = [0.34, 0.12, 0.54]; break;
      case 'like': left = [-0.07, 0.38, 0.36]; right = [0.07, 0.38, 0.36]; twist = Math.sin(time * 5) * 0.07; break;
      case 'talk-dog': case 'talkDog': pelvis = 0.60; lean = 0.5; right = [0.36, 0.22, 0.42]; left = [-0.32, 0.1, 0.25]; break;
      case 'come': right = [0.38, 0.46, 0.16 + wave * 0.20]; left = [-0.32, 0.04, 0]; break;
      case 'stay': right = [0.29, 0.43, 0.48]; break;
      case 'feed': left = [-0.2, 0.3, 0.35]; right = [0.12, 0.18 + wave * 0.08, 0.46]; lean = 0.3; break;
      case 'play': right = [0.25, 0.6, Math.sin(progress * Math.PI * 2) * 0.5]; left = [-0.38, 0.16, 0.1]; twist = Math.sin(progress * Math.PI * 2) * 0.4; break;
      case 'push': case 'strain': lean = 0.38; left = [-0.22, 0.2, 0.54]; right = [0.22, 0.2, 0.54]; stride = gait * 0.09; break;
      case 'pull': lean = -0.32; left = [-0.22, 0.05, 0.43]; right = [0.22, 0.05, 0.43]; stride = -gait * 0.12; break;
      case 'climb': pelvis = 0.66; left = [-0.28, 0.67, 0.32]; right = [0.28, 0.54, 0.32]; stride = gait * 0.26; lean = 0.2; break;
      case 'jump': left = [-0.38, 0.64, 0]; right = [0.38, 0.64, 0]; break;
      case 'get': case 'get-failed': case 'stretch': left = [-0.3, 0.22, 0.22]; right = [0.23, 1.0, 0.28]; lean = -0.11; break;
      case 'dance': left = [-0.57, 0.64 + wave * 0.15, 0.03]; right = [0.57, 0.35 - wave * 0.15, 0.03]; twist = wave * 0.38; stride = gait * 0.19; pelvis += Math.abs(wave) * 0.12; break;
      case 'sing': right = [0.08, 0.58, 0.30]; left = [-0.56, 0.37, 0.05]; twist = wave * 0.1; break;
      case 'fly': left = [-0.70, 0.34 + wave * 0.28, 0]; right = [0.70, 0.34 + wave * 0.28, 0]; pelvis += Math.abs(Math.sin(time * 6)) * 0.13; break;
      case 'think': right = [0.12, 0.5, 0.26]; left = [-0.05, 0.16, 0.23]; twist = -0.15; break;
      case 'look': right = [0.15, 0.73, 0.2]; twist = Math.sin(time * 3) * 0.5; break;
      case 'lift': pelvis = 0.57; lean = 0.28; left = [-0.32, -0.12, 0.36]; right = [0.32, -0.12, 0.36]; break;
      case 'kick': case 'hit': stride = Math.max(0, Math.sin(progress * Math.PI)) * 0.53; left = [-0.43, 0.25, 0.1]; right = [0.43, 0.25, 0.1]; lean = -0.2; break;
      case 'swim': left = [-0.5, 0.38, wave * 0.4]; right = [0.5, 0.38, -wave * 0.4]; lean = 0.5; break;
      case 'hide': crouch = true; pelvis = 0.35; left = [-0.15, 0.66, 0.21]; right = [0.15, 0.66, 0.21]; break;
      case 'crawl': pelvis = 0.24; lean = 1.0; left = [-0.3, -0.15, 0.4]; right = [0.3, -0.15, 0.4]; stride = gait * 0.16; break;
      case 'read': case 'study': left = [-0.13, 0.29, 0.39]; right = [0.13, 0.29, 0.39]; lean = 0.12; break;
      case 'open': right = [0.28, 0.18, 0.45]; twist = progress * 0.5; break;
      case 'eat': right = [0.05, 0.46 + Math.abs(wave) * 0.1, 0.3]; left = [-0.1, 0.2, 0.3]; break;
      case 'write': right = [0.1 + Math.sin(time * 7) * 0.2, 0.5 + Math.sin(time * 13) * 0.08, 0.42]; break;
      case 'scrub': right = [0.15 + wave * 0.18, 0.15, 0.42]; left = [-0.15 + wave * 0.18, 0.15, 0.42]; lean = 0.3; break;
      case 'reach': right = [0.16, 0.38, 0.2 + Math.sin(progress * Math.PI) * 0.35]; lean = 0.12; break;
      case 'dig': crouch = true; pelvis = 0.42; lean = 0.6; left = [-0.12, -0.1 + wave * 0.12, 0.4]; right = [0.12, -0.1 - wave * 0.12, 0.4]; break;
      case 'wobble': left = [-0.6, 0.3 + wave * 0.2, 0.1]; right = [0.6, 0.3 - wave * 0.2, 0.1]; pelvis = 0.64; twist = 0.5; lean = wave * 0.2; stride = 0.2; break;
      case 'shrug': left = [-0.42, 0.22, 0.2]; right = [0.42, 0.22, 0.2]; twist = Math.sin(time * 4) * 0.12; break;
      case 'shake': left = [-0.2, 0.25, 0.4]; right = [0.2, 0.25, 0.4]; twist = Math.sin(time * 12) * 0.3; break;
      case 'turn': twist = progress * Math.PI * 2; break;
      // Study
      case 'desk-write': lean = 0.3; right = [0.1 + Math.sin(time * 7) * 0.06, 0.27 + Math.sin(time * 13) * 0.02, 0.46]; left = [-0.18, 0.26, 0.42]; break;
      case 'desk-draw': lean = 0.3; right = [0.04 + Math.cos(time * 6) * 0.09, 0.27, 0.47 + Math.sin(time * 6) * 0.05]; left = [-0.2, 0.26, 0.4]; break;
      case 'desk-study': lean = 0.36; left = [-0.2, 0.3, 0.42]; right = [0.14 + Math.sin(time * 5) * 0.04, 0.27, 0.44]; twist = Math.sin(time * 1.5) * 0.12; break;
      case 'read-book': lean = 0.1; left = [-0.15, 0.3, 0.36]; right = [0.15 - Math.max(0, Math.sin(time * 3)) * 0.26, 0.32 + Math.max(0, Math.sin(time * 3)) * 0.06, 0.38]; break;
      // Aquarium
      case 'peer': pelvis = 0.7; lean = 0.5; left = [-0.18, -0.12, 0.26]; right = [0.18, -0.12, 0.26]; twist = Math.sin(time * 2) * 0.15; break;
      case 'watch': lean = 0.12; left = [-0.16, -0.02, 0.3]; right = [0.16, -0.02, 0.3]; twist = Math.sin(time * 0.8) * 0.3; break;
      case 'feed-fish': lean = 0.15; right = [0.15, 0.48 + Math.sin(time * 14) * 0.03, 0.46]; left = [-0.26, 0.04, 0.1]; break;
      case 'wipe': lean = 0.1; right = [0.12 + Math.cos(time * 7) * 0.12, 0.36 + Math.sin(time * 7) * 0.12, 0.5]; left = [-0.3, -0.04, 0.05]; break;
      case 'net': {
        const y = progress < 0.45 ? 0.5 - Math.sin(progress / 0.45 * Math.PI) * 0.12 : progress < 0.75 ? 0.62 : 0.48;
        lean = progress < 0.45 ? 0.2 : 0; left = [-0.08, y, 0.38]; right = [0.1, y + 0.06, 0.44]; twist = progress > 0.45 && progress < 0.75 ? -0.35 : 0; break;
      }
      // Greenhouse
      case 'water': lean = 0.2; right = [0.18, 0.26, 0.46]; left = [-0.1, 0.22, 0.4]; break;
      case 'plant': crouch = true; pelvis = 0.4; lean = 0.45; left = [-0.12, -0.05 + Math.abs(Math.sin(time * 6)) * 0.08, 0.45]; right = [0.12, -0.05 + Math.abs(Math.cos(time * 6)) * 0.08, 0.45]; break;
      case 'snip': lean = 0.12; right = [0.1, 0.38 + Math.sin(time * 16) * 0.02, 0.5]; left = [-0.2, 0.48, 0.45]; break;
      case 'pick': { const pull = progress > 0.45 ? 1 : 0; lean = 0.12; right = [0.16, 0.3 - pull * 0.15, 0.55 - pull * 0.25]; left = [-0.24, 0.1, 0.25]; break; }
      case 'pull-carrot': crouch = true; pelvis = 0.45; lean = progress < 0.45 ? 0.55 : 0.25; left = [-0.08, progress < 0.45 ? -0.12 : 0.15, 0.4]; right = [0.08, progress < 0.45 ? -0.12 : 0.15, 0.42]; break;
      case 'lift-basket': { const up = Math.min(1, progress * 1.6); crouch = up < 0.6; pelvis = 0.5 + up * 0.26; lean = 0.4 * (1 - up); left = [-0.2, -0.1 + up * 0.15, 0.35]; right = [0.2, -0.1 + up * 0.15, 0.35]; break; }
      case 'put': lean = 0.3; left = [-0.18, 0.02, 0.46]; right = [0.18, 0.02, 0.46]; break;
      // Music room
      case 'press': lean = 0.25; right = [0.12, 0.18, 0.48 + Math.max(0, Math.sin(progress * Math.PI * 3)) * 0.05]; break;
      case 'listen-music': left = [-0.12, 0.25, 0.2]; twist = Math.sin(time * 2) * 0.2; lean = Math.sin(time * 4) * 0.06; pelvis += Math.abs(Math.sin(time * 4)) * 0.02; break;
      case 'dance-big': {
        left = [-0.55, 0.7 + wave * 0.15, 0]; right = [0.55, 0.7 - wave * 0.15, 0]; stride = gait * 0.25; pelvis += Math.abs(Math.sin(time * 7)) * 0.15;
        twist = progress > 0.35 && progress < 0.65 ? (progress - 0.35) / 0.3 * Math.PI * 2 : Math.sin(time * 6) * 0.3; break;
      }
      case 'piano': lean = 0.15; left = [-0.2 + Math.sin(time * 9) * 0.05, 0.28 + Math.abs(Math.sin(time * 11)) * 0.03, 0.42]; right = [0.2 + Math.cos(time * 8) * 0.05, 0.28 + Math.abs(Math.sin(time * 12)) * 0.03, 0.42]; twist = Math.sin(time * 2) * 0.08; break;
      case 'guitar': left = [-0.42, 0.26, 0.26]; right = [0.1, 0.12 + Math.sin(time * 14) * 0.06, 0.2]; twist = Math.sin(time * 3) * 0.1; pelvis += Math.abs(Math.sin(time * 5)) * 0.03; break;
      case 'drum': lean = 0.15; left = [-0.18, 0.12 + Math.max(0, Math.sin(time * 12)) * 0.16, 0.4]; right = [0.18, 0.12 + Math.max(0, -Math.sin(time * 12)) * 0.16, 0.4]; break;
      // Kitchen
      case 'wash': lean = 0.3; left = [-0.12 + wave * 0.1, 0.1, 0.42]; right = [0.12 - wave * 0.1, 0.1, 0.42]; break;
      case 'chop': lean = 0.3; right = [0.12, 0.16 + Math.max(0, Math.sin(time * 14)) * 0.18, 0.45]; left = [-0.15, 0.13, 0.42]; break;
      case 'stir': lean = 0.25; right = [0.05 + Math.cos(time * 7) * 0.1, 0.2, 0.45 + Math.sin(time * 7) * 0.08]; left = [-0.18, 0.15, 0.4]; break;
      case 'cook': lean = 0.2; right = [0.12 + Math.sin(time * 5) * 0.08, 0.16, 0.45]; left = [-0.2, 0.13 + Math.sin(time * 9) * 0.03, 0.4]; break;
      case 'eat-seat': lean = 0.15; right = [0.05, 0.26 + (Math.sin(time * 4) * 0.5 + 0.5) * 0.3, 0.38 - (Math.sin(time * 4) * 0.5 + 0.5) * 0.15]; left = [-0.16, 0.26, 0.38]; break;
      case 'drink-seat': lean = progress > 0.4 && progress < 0.8 ? -0.18 : 0.05; right = progress > 0.3 && progress < 0.85 ? [0.04, 0.52, 0.2] : [0.12, 0.28, 0.4]; left = [-0.2, 0.26, 0.4]; break;
      case 'show': left = [-0.13, 0.46, 0.45]; right = [0.13, 0.46, 0.45]; lean = 0.05; break;
      case 'serve': lean = 0.15; left = [-0.16, 0.2, 0.5]; right = [0.16, 0.2, 0.5]; break;
      // Guests
      case 'examine': lean = 0.35; left = [-0.1, 0.3, 0.3]; right = [0.1, 0.3, 0.3]; twist = Math.sin(time * 3) * 0.1; break;
      case 'clap': { const open = Math.abs(Math.sin(time * 10)) * 0.1; left = [-0.05 - open, 0.3, 0.3]; right = [0.05 + open, 0.3, 0.3]; break; }
    }
    // Carrying something while standing or walking: both hands in front.
    if (carrying && /^(idle|walk|carry-walk)$/.test(clip)) {
      const high = carrying === 'picture';
      left = [-0.17, high ? 0.3 : 0.06, 0.36]; right = [0.17, high ? 0.3 : 0.06, 0.36];
    }
    // Ease between poses; cyclic motion stays lively because the rate is high.
    const ease = 1 - Math.exp(-Math.min(0.1, Math.max(0, time - this.lastTime)) * 16);
    this.lastTime = time;
    this.pelvis += (pelvis - this.pelvis) * ease; pelvis = this.pelvis;
    this.lean += (lean - this.lean) * ease; lean = this.lean;
    this.twist = clip === 'turn' || clip === 'dance-big' || Math.abs(this.twist) > Math.PI ? twist : this.twist + (twist - this.twist) * ease; twist = this.twist;
    for (let i = 0; i < 3; i++) { this.leftHand[i] += (left[i] - this.leftHand[i]) * ease; this.rightHand[i] += (right[i] - this.rightHand[i]) * ease; }
    left = this.leftHand; right = this.rightHand;
    this.body.position.y = pelvis;
    const seat = sitting && clip === 'sit' ? -0.2 : seated ? -0.05 : 0;
    this.body.position.z = seat;
    this.body.rotation.set(lean, twist, 0);
    this.arm(0, left[0], left[1], left[2]);
    this.arm(1, right[0], right[1], right[2]);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      this.hip.set(side * 0.11, pelvis, seat);
      this.foot.set(side * 0.13, 0.08, (i === 0 ? stride : -stride) + (clip === 'sit-floor' ? 0.62 : sitting ? 0.24 : 0));
      this.knee.addVectors(this.hip, this.foot).multiplyScalar(0.5);
      if (seated) { this.knee.set(this.hip.x, pelvis - 0.02, 0.3); this.foot.z = 0.36; }
      else if (clip === 'sit' && sitting) this.knee.set(this.hip.x, pelvis - 0.02, 0.24);
      else if (clip === 'sit-floor') this.knee.y += 0.12;
      else this.knee.z += crouch ? 0.27 : 0.04;
      segment(this.legs[i][0], this.hip, this.knee, 0.13);
      segment(this.legs[i][1], this.knee, this.foot, 0.11);
      this.legs[i][2].position.copy(this.foot);
      this.legs[i][2].position.z += 0.05;
    }
  }
}

export class DogRig {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private tail: THREE.Mesh;
  private legs: THREE.Mesh[] = [];
  constructor() {
    this.root.add(this.body);
    part(this.body, palette.dog, [0.36, 0.28, 0.61], [0, 0.34, 0]);
    this.body.add(this.head);
    this.head.position.set(0, 0.48, 0.32);
    part(this.head, palette.dog, [0.32, 0.29, 0.29], [0, 0, 0]);
    part(this.head, palette.cream, [0.21, 0.13, 0.20], [0, -0.06, 0.20]);
    part(this.head, palette.eyes, [0.1, 0.07, 0.05], [0, -0.02, 0.31]);
    for (const side of [-1, 1]) {
      part(this.head, palette.hair, [0.09, 0.25, 0.16], [side * 0.16, 0.02, 0]);
      part(this.head, palette.eyes, [0.04, 0.04, 0.025], [side * 0.085, 0.04, 0.15]);
      for (const z of [-0.20, 0.20]) this.legs.push(part(this.body, palette.dog, [0.09, 0.25, 0.1], [side * 0.12, 0.14, z]));
    }
    this.tail = part(this.body, palette.cream, [0.08, 0.1, 0.33], [0, 0.48, -0.42]);
    this.tail.rotation.x = -0.7;
  }
  pose(clip: string, time: number) {
    this.body.rotation.set(0, clip === 'spin' ? time * 5 : 0, 0);
    this.body.position.y = clip === 'sit' || clip === 'watch' ? -0.06 : clip === 'dance' ? Math.abs(Math.sin(time * 6)) * 0.06 : 0;
    this.head.rotation.set(clip === 'eat' ? 0.8 : clip === 'watch' ? Math.sin(time * 1.3) * 0.15 : clip === 'dance' ? Math.sin(time * 6) * 0.2 : 0, clip === 'watch' ? Math.sin(time * 0.9) * 0.45 : 0, /talk|tilt|bark/.test(clip) ? Math.sin(time * 3) * 0.4 : 0);
    this.tail.rotation.y = Math.sin(time * (/wag|happy|fetch|follow|walk|dance/.test(clip) ? 15 : 5)) * 0.65;
    for (let i = 0; i < this.legs.length; i++) this.legs[i].rotation.x = /walk|follow|fetch|run/.test(clip) ? Math.sin(time * 13 + i * Math.PI) * 0.48 : 0;
  }
}
