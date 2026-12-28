import * as THREE from 'three';
import { dress } from './portraits';
import { ball, Gaze, painted, taper } from './shapes';

const up = new THREE.Vector3(0, 1, 0);
const direction = new THREE.Vector3();
const middle = new THREE.Vector3();
const skin = 0xffd0a0;
const cream = 0xe6d8bb;
const walnut = 0x3b2418;
const brass = 0xb08a3e;
const walking = /walk|run|jog|approach|fetch/;
const seatedClip = /^(desk-|piano|eat-seat|drink-seat|watch)/;
const carryingClip = /^(idle|walk|carry-walk)$/;
const trotting = /walk|follow|fetch|run/;
const wagging = /wag|happy|fetch|follow|walk|dance|lick/;
const tilting = /talk|tilt|bark/;

// Unit-length bones stretch along their local Y axis only.
function segment(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  direction.subVectors(b, a);
  mesh.position.copy(middle.addVectors(a, b).multiplyScalar(0.5));
  mesh.scale.y = direction.length();
  mesh.quaternion.setFromUnitVectors(up, direction.normalize());
}

/** One rig for player and guests. Feet are at the root; forward is local +Z. */
export class HumanRig {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private head = new THREE.Group();
  private gaze = new Gaze();
  private animateFace: ReturnType<typeof dress>;
  private clothes: THREE.MeshLambertMaterial[] = [];
  private glow = new THREE.Color(0xffb661);
  private faceTint = new THREE.Color(0x28150f);
  private arms: THREE.Mesh[][] = [];
  private legs: THREE.Mesh[][] = [];
  private shoulders = [new THREE.Vector3(-0.235, 0.4, 0), new THREE.Vector3(0.235, 0.4, 0)];
  private elbow = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private hip = new THREE.Vector3();
  private knee = new THREE.Vector3();
  private foot = new THREE.Vector3();
  private left = new THREE.Vector3();
  private right = new THREE.Vector3();
  private leftHand = new THREE.Vector3(-0.29, -0.07, 0);
  private rightHand = new THREE.Vector3(0.29, -0.07, 0);
  private pelvis = 0.76;
  private lean = 0;
  private twist = 0;
  private lastTime = -1;
  private stride = 0;
  private pace = 0;
  private phase = 0;
  private threat = 0;
  private fear = 0;
  private tuck = 0;

  constructor(color: number, hairColor = 0x343349) {
    this.root.add(this.body);
    this.body.add(this.head);
    this.head.position.y = 0.63;
    this.animateFace = dress(this.body, this.head, color, hairColor);
    for (const side of [-1, 1]) {
      const sleeve = painted(this.body,
        taper(color, 0, 0, 0, 0.064, 0.055, 1),
        ball(color, 0, -0.46, 0, 0.066, 0.24, 0.066),
        taper(cream, 0, 0.42, 0, 0.061, 0.064, 0.17));
      const hand = painted(this.body,
        taper(skin, 0, 0, 0, 0.039, 0.048, 1),
        ball(skin, 0, 0.5, 0, 0.053, 0.25, 0.055),
        ball(skin, -side * 0.039, 0.38, 0.022, 0.025, 0.13, 0.026));
      this.arms.push([sleeve, hand]);
      const trousers = color === 0x5f9a4c ? walnut : 0x334963;
      const thigh = painted(this.root, taper(trousers, 0, 0, 0, 0.066, 0.082, 1),
        ball(trousers, 0, 0.47, 0, 0.067, 0.16, 0.067));
      const shin = painted(this.root, taper(trousers, 0, 0, 0, 0.05, 0.067, 1),
        taper(cream, 0, 0.42, 0, 0.051, 0.055, 0.16));
      const shoe = painted(this.root, ball(walnut, 0, 0, 0, 0.077, 0.061, 0.13),
        ball(cream, 0, -0.052, 0.004, 0.08, 0.024, 0.136),
        ball(brass, 0, 0.043, 0.044, 0.045, 0.011, 0.02));
      this.legs.push([thigh, shin, shoe]);
    }
    this.root.traverse(part => {
      if (part instanceof THREE.Mesh) this.clothes.push(part.material);
    });
  }

  setGlow(strength: number) {
    for (const material of this.clothes) {
      material.emissive.copy(this.glow).multiplyScalar(strength);
      if (material.map) material.emissive.add(this.faceTint);
    }
  }

  setGaze(target: THREE.Vector3 | null) { this.gaze.set(target); }
  setThreat(threat: number) { this.threat = threat; }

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
    segment(this.arms[index][0], shoulder, this.elbow);
    segment(this.arms[index][1], this.elbow, this.hand);
  }

  /** World position of a hand (0 left, 1 right) after the last pose. */
  handWorld(index: number, out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const hand = index ? this.rightHand : this.leftHand;
    return this.body.localToWorld(out.copy(hand));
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
    const dt = this.lastTime < 0 ? 0.1 : THREE.MathUtils.clamp(time - this.lastTime, 0, 0.1);
    this.lastTime = time;
    const ease = 1 - Math.exp(-dt * 16);
    const moving = walking.test(clip);
    const running = clip === 'run' || clip === 'jog';
    this.pace += ((running ? 1 : 0) - this.pace) * (1 - Math.exp(-dt * 7));
    this.phase += dt * (10 + this.pace * 5);
    const wave = Math.sin(time * 9);
    const gait = Math.sin(this.phase);
    const breath = Math.sin(time * 2.6);
    const idle = clip === 'idle' || clip === 'scared';
    let pelvis = 0.76, lean = 0, twist = 0;
    const left = this.left.set(-0.29, -0.07, 0);
    const right = this.right.set(0.29, -0.07, 0);
    let stride = 0, crouch = false, sitting = false;
    const seated = seatedClip.test(clip);
    if (seated) { sitting = true; pelvis = 0.5; }
    if (moving) {
      stride = gait * (0.2 + this.pace * 0.12);
      left.z = -stride;
      right.z = stride;
      left.y = right.y = -0.06 + 0.16 * this.pace;
      pelvis += Math.abs(gait) * (0.025 + this.pace * 0.04);
      lean = 0.04 + 0.16 * this.pace;
      twist = -gait * 0.09;
    }
    switch (clip) {
      case 'hug': left.set(-0.32, 0.34, 0.46); right.set(0.32, 0.34, 0.46); lean = 0.17; break;
      case 'give': left.set(-0.19, 0.27, 0.49); right.set(0.19, 0.27, 0.49); break;
      case 'wave': right.set(0.45 + wave * 0.1, 0.71, 0.16); break;
      case 'talk': left.set(-0.48, 0.35 + wave * 0.1, 0.28); right.set(0.25, 0.12, 0.32); break;
      case 'join': left.set(-0.56, 0.63 + wave * 0.1, 0.12); right.set(0.55, 0.48 - wave * 0.1, 0.17); twist = wave * 0.15; break;
      case 'listen': right.set(0.34, 0.62, 0.04); left.set(-0.26, 0, 0); lean = 0.22; twist = Math.sin(time * 4) * 0.05; break;
      case 'sit': {
        // Stand in front of the seat, then lower onto it.
        const down = Math.max(0, Math.min(1, (progress - 0.2) / 0.5));
        sitting = down > 0.35; pelvis = 0.76 - 0.2 * down; lean = Math.sin(down * Math.PI) * 0.35; left.set(-0.24, 0.12, 0.24); right.set(0.24, 0.12, 0.24); break;
      }
      case 'sit-floor': sitting = true; pelvis = 0.16; left.set(-0.34, 0, -0.2); right.set(0.34, 0, -0.2); lean = -0.12; break;
      case 'touch': crouch = true; pelvis = 0.39; lean = 0.36; right.set(0.18, 0.08, 0.56 + wave * 0.05); left.set(-0.3, 0.12, 0.18); break;
      case 'love': crouch = true; pelvis = 0.38; lean = 0.32; left.set(-0.34, 0.12, 0.54); right.set(0.34, 0.12, 0.54); break;
      case 'like': left.set(-0.07, 0.38, 0.36); right.set(0.07, 0.38, 0.36); twist = Math.sin(time * 5) * 0.07; break;
      case 'talk-dog': case 'talkDog': pelvis = 0.60; lean = 0.5; right.set(0.36, 0.22, 0.42); left.set(-0.32, 0.1, 0.25); break;
      case 'come': right.set(0.38, 0.46, 0.16 + wave * 0.20); left.set(-0.32, 0.04, 0); break;
      case 'stay': right.set(0.29, 0.43, 0.48); break;
      case 'feed': left.set(-0.2, 0.3, 0.35); right.set(0.12, 0.18 + wave * 0.08, 0.46); lean = 0.3; break;
      case 'play': right.set(0.25, 0.6, Math.sin(progress * Math.PI * 2) * 0.5); left.set(-0.38, 0.16, 0.1); twist = Math.sin(progress * Math.PI * 2) * 0.4; break;
      case 'push': case 'strain': lean = 0.38; left.set(-0.22, 0.2, 0.54); right.set(0.22, 0.2, 0.54); stride = gait * 0.09; break;
      case 'pull': lean = -0.32; left.set(-0.22, 0.05, 0.43); right.set(0.22, 0.05, 0.43); stride = -gait * 0.12; break;
      case 'climb': pelvis = 0.66; left.set(-0.28, 0.67, 0.32); right.set(0.28, 0.54, 0.32); stride = gait * 0.26; lean = 0.2; break;
      case 'jump': left.set(-0.38, 0.64, 0); right.set(0.38, 0.64, 0); break;
      case 'get': case 'get-failed': case 'stretch': left.set(-0.3, 0.22, 0.22); right.set(0.23, 1.0, 0.28); lean = -0.11; break;
      case 'dance': left.set(-0.57, 0.64 + wave * 0.15, 0.03); right.set(0.57, 0.35 - wave * 0.15, 0.03); twist = wave * 0.38; stride = gait * 0.19; pelvis += Math.abs(wave) * 0.12; break;
      case 'sing': right.set(0.08, 0.58, 0.30); left.set(-0.56, 0.37, 0.05); twist = wave * 0.1; break;
      case 'fly': left.set(-0.70, 0.34 + wave * 0.28, 0); right.set(0.70, 0.34 + wave * 0.28, 0); pelvis += Math.abs(Math.sin(time * 6)) * 0.13; break;
      case 'think': right.set(0.12, 0.5, 0.26); left.set(-0.05, 0.16, 0.23); twist = -0.15; break;
      case 'look': right.set(0.15, 0.73, 0.2); twist = Math.sin(time * 3) * 0.5; break;
      case 'lift': pelvis = 0.57; lean = 0.28; left.set(-0.32, -0.12, 0.36); right.set(0.32, -0.12, 0.36); break;
      case 'kick': case 'hit': stride = Math.max(0, Math.sin(progress * Math.PI)) * 0.53; left.set(-0.43, 0.25, 0.1); right.set(0.43, 0.25, 0.1); lean = -0.2; break;
      case 'swim': left.set(-0.5, 0.38, wave * 0.4); right.set(0.5, 0.38, -wave * 0.4); lean = 0.5; break;
      case 'hide-in': case 'crawl-under': case 'climb-in': {
        const low = clip === 'crawl-under';
        const climb = clip === 'climb-in';
        const down = THREE.MathUtils.smoothstep(progress, 0.1, 0.78);
        const step = Math.sin(progress * Math.PI);
        pelvis -= down * (low ? 0.48 : 0.3) - (climb ? step * 0.23 : 0);
        lean = down * (low ? 0.94 : 0.38);
        crouch = true;
        stride = step * (climb ? 0.42 : 0.15);
        const reach = climb ? 0.44 : low ? 0.48 : 0.29;
        const height = low ? -0.13 : 0.28 + step * 0.21;
        left.set(-0.24, height, reach);
        right.set(0.24, height, reach);
        break;
      }
      case 'hide': crouch = true; pelvis = 0.35; left.set(-0.15, 0.66, 0.21); right.set(0.15, 0.66, 0.21); break;
      case 'crawl': pelvis = 0.24; lean = 1.0; left.set(-0.3, -0.15, 0.4); right.set(0.3, -0.15, 0.4); stride = gait * 0.16; break;
      case 'read': case 'study': left.set(-0.13, 0.29, 0.39); right.set(0.13, 0.29, 0.39); lean = 0.12; break;
      case 'open': right.set(0.28, 0.18, 0.45); twist = progress * 0.5; break;
      case 'eat': right.set(0.05, 0.46 + Math.abs(wave) * 0.1, 0.3); left.set(-0.1, 0.2, 0.3); break;
      case 'write': right.set(0.1 + Math.sin(time * 7) * 0.2, 0.5 + Math.sin(time * 13) * 0.08, 0.42); break;
      case 'scrub': right.set(0.15 + wave * 0.18, 0.15, 0.42); left.set(-0.15 + wave * 0.18, 0.15, 0.42); lean = 0.3; break;
      case 'reach': right.set(0.16, 0.38, 0.2 + Math.sin(progress * Math.PI) * 0.35); lean = 0.12; break;
      case 'dig': crouch = true; pelvis = 0.42; lean = 0.6; left.set(-0.12, -0.1 + wave * 0.12, 0.4); right.set(0.12, -0.1 - wave * 0.12, 0.4); break;
      case 'wobble': left.set(-0.6, 0.3 + wave * 0.2, 0.1); right.set(0.6, 0.3 - wave * 0.2, 0.1); pelvis = 0.64; twist = 0.5; lean = wave * 0.2; stride = 0.2; break;
      case 'shrug': left.set(-0.42, 0.22, 0.2); right.set(0.42, 0.22, 0.2); twist = Math.sin(time * 4) * 0.12; break;
      case 'shake': left.set(-0.2, 0.25, 0.4); right.set(0.2, 0.25, 0.4); twist = Math.sin(time * 12) * 0.3; break;
      case 'turn': twist = progress * Math.PI * 2; break;
      // Study
      case 'desk-write': lean = 0.3; right.set(0.1 + Math.sin(time * 7) * 0.06, 0.27 + Math.sin(time * 13) * 0.02, 0.46); left.set(-0.18, 0.26, 0.42); break;
      case 'desk-draw': lean = 0.3; right.set(0.04 + Math.cos(time * 6) * 0.09, 0.27, 0.47 + Math.sin(time * 6) * 0.05); left.set(-0.2, 0.26, 0.4); break;
      case 'desk-study': lean = 0.36; left.set(-0.2, 0.3, 0.42); right.set(0.14 + Math.sin(time * 5) * 0.04, 0.27, 0.44); twist = Math.sin(time * 1.5) * 0.12; break;
      case 'read-book': lean = 0.1; left.set(-0.15, 0.3, 0.36); right.set(0.15 - Math.max(0, Math.sin(time * 3)) * 0.26, 0.32 + Math.max(0, Math.sin(time * 3)) * 0.06, 0.38); break;
      // Aquarium
      case 'peer': pelvis = 0.7; lean = 0.5; left.set(-0.18, -0.12, 0.26); right.set(0.18, -0.12, 0.26); twist = Math.sin(time * 2) * 0.15; break;
      case 'watch': lean = 0.12; left.set(-0.16, -0.02, 0.3); right.set(0.16, -0.02, 0.3); twist = Math.sin(time * 0.8) * 0.3; break;
      case 'feed-fish': lean = 0.15; right.set(0.15, 0.48 + Math.sin(time * 14) * 0.03, 0.46); left.set(-0.26, 0.04, 0.1); break;
      case 'wipe': lean = 0.1; right.set(0.12 + Math.cos(time * 7) * 0.12, 0.36 + Math.sin(time * 7) * 0.12, 0.5); left.set(-0.3, -0.04, 0.05); break;
      case 'net': {
        const y = progress < 0.45 ? 0.5 - Math.sin(progress / 0.45 * Math.PI) * 0.12 : progress < 0.75 ? 0.62 : 0.48;
        lean = progress < 0.45 ? 0.2 : 0; left.set(-0.08, y, 0.38); right.set(0.1, y + 0.06, 0.44); twist = progress > 0.45 && progress < 0.75 ? -0.35 : 0; break;
      }
      // Greenhouse
      case 'water': lean = 0.2; right.set(0.18, 0.26, 0.46); left.set(-0.1, 0.22, 0.4); break;
      case 'plant': crouch = true; pelvis = 0.4; lean = 0.45; left.set(-0.12, -0.05 + Math.abs(Math.sin(time * 6)) * 0.08, 0.45); right.set(0.12, -0.05 + Math.abs(Math.cos(time * 6)) * 0.08, 0.45); break;
      case 'snip': lean = 0.12; right.set(0.1, 0.38 + Math.sin(time * 16) * 0.02, 0.5); left.set(-0.2, 0.48, 0.45); break;
      case 'pick': { const pull = progress > 0.45 ? 1 : 0; lean = 0.12; right.set(0.16, 0.3 - pull * 0.15, 0.55 - pull * 0.25); left.set(-0.24, 0.1, 0.25); break; }
      case 'pull-carrot': crouch = true; pelvis = 0.45; lean = progress < 0.45 ? 0.55 : 0.25; left.set(-0.08, progress < 0.45 ? -0.12 : 0.15, 0.4); right.set(0.08, progress < 0.45 ? -0.12 : 0.15, 0.42); break;
      case 'lift-basket': { const up = Math.min(1, progress * 1.6); crouch = up < 0.6; pelvis = 0.5 + up * 0.26; lean = 0.4 * (1 - up); left.set(-0.2, -0.1 + up * 0.15, 0.35); right.set(0.2, -0.1 + up * 0.15, 0.35); break; }
      case 'put': lean = 0.3; left.set(-0.18, 0.02, 0.46); right.set(0.18, 0.02, 0.46); break;
      // Music room
      case 'press': lean = 0.25; right.set(0.12, 0.18, 0.48 + Math.max(0, Math.sin(progress * Math.PI * 3)) * 0.05); break;
      case 'listen-music': left.set(-0.12, 0.25, 0.2); twist = Math.sin(time * 2) * 0.2; lean = Math.sin(time * 4) * 0.06; pelvis += Math.abs(Math.sin(time * 4)) * 0.02; break;
      case 'dance-big': {
        left.set(-0.55, 0.7 + wave * 0.15, 0); right.set(0.55, 0.7 - wave * 0.15, 0); stride = gait * 0.25; pelvis += Math.abs(Math.sin(time * 7)) * 0.15;
        twist = progress > 0.35 && progress < 0.65 ? (progress - 0.35) / 0.3 * Math.PI * 2 : Math.sin(time * 6) * 0.3; break;
      }
      case 'piano': lean = 0.15; left.set(-0.2 + Math.sin(time * 9) * 0.05, 0.28 + Math.abs(Math.sin(time * 11)) * 0.03, 0.42); right.set(0.2 + Math.cos(time * 8) * 0.05, 0.28 + Math.abs(Math.sin(time * 12)) * 0.03, 0.42); twist = Math.sin(time * 2) * 0.08; break;
      case 'guitar': left.set(-0.42, 0.26, 0.26); right.set(0.1, 0.12 + Math.sin(time * 14) * 0.06, 0.2); twist = Math.sin(time * 3) * 0.1; pelvis += Math.abs(Math.sin(time * 5)) * 0.03; break;
      case 'drum': lean = 0.15; left.set(-0.18, 0.12 + Math.max(0, Math.sin(time * 12)) * 0.16, 0.4); right.set(0.18, 0.12 + Math.max(0, -Math.sin(time * 12)) * 0.16, 0.4); break;
      // Kitchen
      case 'wash': lean = 0.3; left.set(-0.12 + wave * 0.1, 0.1, 0.42); right.set(0.12 - wave * 0.1, 0.1, 0.42); break;
      case 'chop': lean = 0.3; right.set(0.12, 0.16 + Math.max(0, Math.sin(time * 14)) * 0.18, 0.45); left.set(-0.15, 0.13, 0.42); break;
      case 'stir': lean = 0.25; right.set(0.05 + Math.cos(time * 7) * 0.1, 0.2, 0.45 + Math.sin(time * 7) * 0.08); left.set(-0.18, 0.15, 0.4); break;
      case 'cook': lean = 0.2; right.set(0.12 + Math.sin(time * 5) * 0.08, 0.16, 0.45); left.set(-0.2, 0.13 + Math.sin(time * 9) * 0.03, 0.4); break;
      case 'eat-seat': lean = 0.15; right.set(0.05, 0.26 + (Math.sin(time * 4) * 0.5 + 0.5) * 0.3, 0.38 - (Math.sin(time * 4) * 0.5 + 0.5) * 0.15); left.set(-0.16, 0.26, 0.38); break;
      case 'drink-seat':
        lean = progress > 0.4 && progress < 0.8 ? -0.18 : 0.05;
        if (progress > 0.3 && progress < 0.85) right.set(0.04, 0.52, 0.2);
        else right.set(0.12, 0.28, 0.4);
        left.set(-0.2, 0.26, 0.4);
        break;
      case 'show': left.set(-0.13, 0.46, 0.45); right.set(0.13, 0.46, 0.45); lean = 0.05; break;
      case 'serve': lean = 0.15; left.set(-0.16, 0.2, 0.5); right.set(0.16, 0.2, 0.5); break;
      // Guests
      case 'examine': lean = 0.35; left.set(-0.1, 0.3, 0.3); right.set(0.1, 0.3, 0.3); twist = Math.sin(time * 3) * 0.1; break;
      case 'clap': { const open = Math.abs(Math.sin(time * 10)) * 0.1; left.set(-0.05 - open, 0.3, 0.3); right.set(0.05 + open, 0.3, 0.3); break; }
    }
    // Carrying something while standing or walking: both hands in front.
    if (carrying && carryingClip.test(clip)) {
      const high = carrying === 'picture';
      left.set(-0.17, high ? 0.3 : 0.06, 0.36); right.set(0.17, high ? 0.3 : 0.06, 0.36);
    }
    // The hide overlay closes directly into idle. Unfold from the last entry pose.
    const hiding = clip === 'hide-in' || clip === 'crawl-under' || clip === 'climb-in';
    if (hiding) this.tuck = progress;
    // Scene visibility still reflects the previous frame when pose runs.
    else if (this.root.visible) this.tuck = Math.max(0, this.tuck - dt * 2.8);
    if (idle && this.tuck > 0) {
      pelvis -= 0.28 * this.tuck;
      lean += 0.4 * this.tuck;
      left.y = right.y = 0.26 * this.tuck;
      left.z = right.z = 0.27 * this.tuck;
    }
    const alarm = clip === 'scared' ? 1 : this.threat >= 3 ? (this.threat === 4 ? 1 : 0.65) : 0;
    this.fear += (alarm - this.fear) * ease;
    const tremble = this.fear * Math.sin(time * 33);
    const shift = idle ? Math.sin(time * 1.35) : 0;
    pelvis += breath * 0.006 - this.fear * 0.025;
    if ((idle || moving) && !carrying) {
      left.y += this.fear * (moving ? 0.09 : 0.33);
      right.y += this.fear * (moving ? 0.09 : 0.33);
      left.z += this.fear * 0.16;
      right.z += this.fear * 0.16;
    }
    this.pelvis += (pelvis - this.pelvis) * ease;
    this.lean += (lean - this.lean) * ease;
    this.twist = clip === 'turn' || clip === 'dance-big' || Math.abs(this.twist) > Math.PI ? twist : this.twist + (twist - this.twist) * ease;
    this.stride += (stride - this.stride) * ease;
    this.leftHand.lerp(left, ease);
    this.rightHand.lerp(right, ease);
    const seat = sitting && clip === 'sit' ? -0.2 : seated ? -0.05 : 0;
    this.body.position.set(shift * 0.028 + tremble * 0.007, this.pelvis, seat);
    this.body.rotation.set(this.lean, this.twist, -shift * 0.035 + tremble * 0.014);
    this.body.scale.y = 1 + breath * 0.012;
    this.head.position.y = 0.63 - this.fear * 0.015;
    const glance = idle ? Math.sin(time * 0.78) * 0.25 + Math.sin(time * 1.6) * 0.06 : 0;
    this.gaze.apply(this.head, 1 - Math.exp(-dt * 8), glance,
      -this.lean * 0.52 + breath * 0.018, shift * 0.036 + tremble * 0.018);
    this.animateFace(time, clip, this.fear);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      this.shoulders[i].y = 0.4 + this.fear * 0.066 + breath * 0.008;
      const hand = i === 0 ? this.leftHand : this.rightHand;
      this.arm(i, hand.x, hand.y, hand.z);
      this.hip.set(this.body.position.x + side * 0.11, this.pelvis, seat);
      const lift = moving ? Math.max(0, side * Math.cos(this.phase)) * (0.055 + this.pace * 0.1) : 0;
      this.foot.set(side * 0.13, 0.076 + lift, -side * this.stride + (clip === 'sit-floor' ? 0.62 : sitting ? 0.24 : 0));
      this.knee.addVectors(this.hip, this.foot).multiplyScalar(0.5);
      if (seated) { this.knee.set(this.hip.x, this.pelvis - 0.02, 0.3); this.foot.z = 0.36; }
      else if (clip === 'sit' && sitting) this.knee.set(this.hip.x, this.pelvis - 0.02, 0.24);
      else if (clip === 'sit-floor') this.knee.y += 0.12;
      else this.knee.z += crouch ? 0.27 : 0.04 + lift;
      segment(this.legs[i][0], this.hip, this.knee);
      segment(this.legs[i][1], this.knee, this.foot);
      this.legs[i][2].position.copy(this.foot);
      this.legs[i][2].position.z += 0.05;
    }
  }
}

export class DogRig {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private gaze = new Gaze();
  private tail: THREE.Mesh;
  private eyes: THREE.Mesh;
  private legs: THREE.Mesh[] = [];
  private ears: THREE.Mesh[] = [];
  private lastTime = -1;
  private stride = 0;
  private wag = 0;
  private sit = 0;

  constructor() {
    const fur = 0xd68a45, dark = 0x593124, pale = 0xffe6ac;
    this.root.add(this.body);
    this.body.add(this.head);
    this.head.position.set(0, 0.49, 0.32);
    painted(this.body, ball(fur, 0, 0.33, 0, 0.18, 0.155, 0.324),
      ball(pale, 0, 0.31, 0.184, 0.148, 0.146, 0.17),
      taper(0x5e1a26, 0, 0.413, 0.23, 0.161, 0.164, 0.056, 0.89),
      ball(brass, 0, 0.372, 0.375, 0.037, 0.042, 0.013));
    painted(this.head, ball(fur, 0, 0, 0, 0.19, 0.169, 0.16),
      ball(pale, 0, -0.059, 0.151, 0.132, 0.087, 0.133),
      ball(pale, 0, 0.075, 0.126, 0.034, 0.075, 0.029),
      ball(0x251b29, 0, -0.015, 0.269, 0.054, 0.036, 0.04),
      ball(cream, -0.016, 0.004, 0.3, 0.013, 0.006, 0.005));
    const eyes: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      eyes.push(ball(0x251b29, side * 0.088, 0, 0.142, 0.032, 0.039, 0.02),
        ball(0xffffff, side * 0.088 - 0.008, 0.011, 0.16, 0.01, 0.011, 0.005));
      const ear = painted(this.head, ball(dark, 0, -0.068, 0, 0.059, 0.133, 0.085),
        ball(dark, 0, -0.143, 0.015, 0.056, 0.084, 0.074));
      ear.position.set(side * 0.161, 0.095, -0.008);
      this.ears.push(ear);
      for (const z of [-0.2, 0.2]) {
        const leg = painted(this.body, taper(fur, 0, -0.117, 0, 0.061, 0.044, 0.234),
          ball(pale, 0, -0.263, 0.025, 0.061, 0.047, 0.079));
        leg.position.set(side * 0.117, 0.31, z);
        this.legs.push(leg);
      }
    }
    this.eyes = painted(this.head, ...eyes);
    this.eyes.position.y = 0.036;
    this.tail = painted(this.body, taper(fur, 0, 0, 0, 0.039, 0.057, 0.28).rotateX(-Math.PI / 2).translate(0, 0, -0.14),
      ball(pale, 0, 0, -0.28, 0.045, 0.045, 0.08));
    this.tail.position.set(0, 0.37, -0.26);
  }

  setGaze(target: THREE.Vector3 | null) { this.gaze.set(target); }

  pose(clip: string, time: number) {
    const dt = this.lastTime < 0 ? 0.1 : THREE.MathUtils.clamp(time - this.lastTime, 0, 0.1);
    this.lastTime = time;
    const ease = 1 - Math.exp(-dt * 10);
    this.stride += ((trotting.test(clip) ? 1 : 0) - this.stride) * ease;
    this.sit += ((clip === 'sit' || clip === 'watch' ? 1 : 0) - this.sit) * ease;
    this.wag += ((wagging.test(clip) ? 1 : 0) - this.wag) * ease;
    const gait = Math.sin(time * 13);
    const breath = Math.sin(time * 3);
    const bounce = clip === 'dance' ? Math.abs(Math.sin(time * 6)) * 0.06 : Math.abs(gait) * this.stride * 0.025;
    this.body.rotation.set(-this.sit * 0.14, clip === 'spin' ? time * 5 : 0, 0);
    this.body.position.y = bounce - this.sit * 0.062 + 0.005 * breath;
    this.body.scale.y = 1 + 0.018 * breath;
    const pitch = clip === 'eat' ? 0.8 : clip === 'lick' ? -0.31 : clip === 'dance' ? Math.sin(time * 6) * 0.2 : -0.05 * breath;
    const tilt = tilting.test(clip) ? Math.sin(time * 3) * 0.4 : 0.04 * Math.sin(time * 1.6);
    this.gaze.apply(this.head, ease, Math.sin(time * 0.9) * (clip === 'watch' ? 0.45 : 0.12), pitch, tilt);
    this.eyes.scale.y = (time + 0.35 * Math.sin(time * 1.1)) % 4.3 < 0.11 ? 0.12 : 1;
    this.tail.rotation.set(0.64 + 0.08 * breath, Math.sin(time * 5) * 0.32 * (1 - this.wag) + Math.sin(time * 15) * 0.72 * this.wag, 0);
    for (let i = 0; i < 2; i++) {
      this.ears[i].rotation.z = (i ? 1 : -1) * (0.26 + 0.06 * breath + 0.13 * gait * this.stride);
    }
    for (let i = 0; i < 4; i++) {
      const leg = this.legs[i];
      const back = i % 2 === 0;
      const step = (i === 0 || i === 3 ? 1 : -1) * gait * this.stride;
      leg.rotation.set(step * 0.51 - (back ? 0.54 : 0.07) * this.sit, 0, 0);
      leg.position.y = 0.31 + (back ? -0.015 : 0.085) * this.sit;
      leg.position.z = (back ? -0.2 : 0.2) + (back ? -0.04 : 0.02) * this.sit;
    }
  }
}
