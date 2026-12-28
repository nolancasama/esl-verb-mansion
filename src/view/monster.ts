import * as THREE from 'three';
import { ball, join, painted, taper } from './shapes';

const night = 0x0b0d18;
const fold = 0x24233a;
const edge = 0x494560;

/** A continuous pleated mantle and a separate, freely swinging hem. Both meet at the waist. */
function cloak(hem: boolean) {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const sides = 32;
  const rings = hem
    ? [[-0.48, 0.49], [-0.28, 0.42], [0.04, 0.30]]
    : [[0.64, 0.31], [1.12, 0.25], [1.52, 0.36], [1.71, 0.39], [1.86, 0.16]];
  const shade = new THREE.Color(fold), tint = new THREE.Color();
  for (let j = 0; j < rings.length; j++) {
    const [height, radius] = rings[j];
    for (let i = 0; i < sides; i++) {
      const a = i * Math.PI * 2 / sides;
      const pleat = Math.cos(8 * a);
      const rag = hem && j === 0 ? 0.11 * Math.sin(i * 2.7) + 0.06 * Math.cos(i * 1.2) : 0;
      const r = radius * (1 + 0.09 * pleat);
      positions.push(r * Math.sin(a), height + rag, r * Math.cos(a) * 0.84);
      tint.setHex(night).lerp(shade, 0.5 + 0.4 * pleat);
      colors.push(tint.r, tint.g, tint.b);
      if (j > 0) {
        const p = (j - 1) * sides + i, q = (j - 1) * sides + (i + 1) % sides;
        indices.push(p, q, p + sides, q, q + sides, p + sides);
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

/** Soft falloff around both eyes in a single additive draw. */
function eyeGlow() {
  const geometry = new THREE.RingGeometry(0, 1, 16, 3);
  const positions = geometry.getAttribute('position');
  const rgba: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const radius = Math.hypot(positions.getX(i), positions.getY(i));
    rgba.push(1, 1, 1, (1 - radius) ** 2);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
  const pair = join(...[-1, 1].map(side => geometry.clone().scale(0.14, 0.13, 1).translate(side * 0.092, 0, 0.252)));
  return new THREE.Mesh(pair, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}

/** The hood bends forward over a featureless shadow. The eyes alone give away its attention. */
export class MonsterRig {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private hem = cloak(true);
  private eyes = new THREE.Mesh(join(...[-1, 1].map(side =>
    ball(0xffffff, side * 0.092, 0, 0.237, 0.046, 0.039, 0.014)
  )), new THREE.MeshBasicMaterial());
  private halos = eyeGlow();
  private arms: { upper: THREE.Group; lower: THREE.Group }[] = [];
  private amber = new THREE.Color(0xffb661);
  private red = new THREE.Color(0xff382e);
  private lastTime = -1;
  private phase = 0;
  private pace = 0;
  private stoop = 0;
  private alert = 0;

  constructor() {
    this.root.add(this.body);
    this.body.add(cloak(false), this.hem, this.head);
    this.hem.position.y = 0.64;
    painted(this.body,
      ball(fold, 0, 1.72, -0.07, 0.4, 0.23, 0.3),
      taper(edge, 0, 1.7, 0.04, 0.30, 0.37, 0.09, 0.81),
      taper(fold, 0, 1.76, 0.04, 0.27, 0.38, 0.1, 0.8));
    this.head.position.set(0, 1.94, 0.22);
    painted(this.head,
      ball(fold, 0, 0.02, -0.04, 0.27, 0.32, 0.245),
      taper(fold, 0, 0, 0, 0.015, 0.19, 0.32).translate(0, 0.16, 0).rotateX(-0.64).translate(0, 0.16, -0.09),
      ball(edge, 0, 0.015, 0.119, 0.224, 0.26, 0.115),
      ball(night, 0, 0.006, 0.166, 0.201, 0.226, 0.084));
    this.head.add(this.eyes, this.halos);
    this.halos.renderOrder = 2;
    for (const side of [-1, 1]) {
      const upper = new THREE.Group(), lower = new THREE.Group();
      upper.position.set(side * 0.34, 1.70, 0.02);
      lower.position.y = -0.66;
      this.body.add(upper);
      upper.add(lower);
      this.arms.push({ upper, lower });
      painted(upper,
        ball(fold, 0, -0.04, 0, 0.126, 0.16, 0.14),
        taper(fold, 0, -0.33, 0, 0.112, 0.082, 0.62),
        taper(edge, 0, -0.60, 0, 0.085, 0.107, 0.065),
        taper(night, 0, -0.65, 0, 0.109, 0.135, 0.06));
      const fingers = [-1, 0, 1].map(i =>
        taper(fold, 0, -0.095, 0, 0.022, 0.007, 0.19).rotateX(-0.35).rotateZ(i * 0.12)
          .translate(i * 0.036, -0.72 + Math.abs(i) * 0.035, 0));
      painted(lower,
        taper(night, 0, -0.30, 0, 0.079, 0.045, 0.64),
        ball(fold, 0, -0.65, 0, 0.075, 0.125, 0.055), ...fingers);
    }
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: night, transparent: true, opacity: 0.42, depthWrite: false }));
    shadow.position.y = 0.03;
    shadow.scale.set(0.62, 1, 0.55);
    this.root.add(shadow);
  }

  /** Crouch 0..1 ducks under the 2 m cellar door and 2.1 m lintels. */
  pose(clip: string, time: number, crouch: number) {
    const dt = this.lastTime < 0 ? 0 : THREE.MathUtils.clamp(time - this.lastTime, 0, 0.1);
    const ease = this.lastTime < 0 ? 1 : 1 - Math.exp(-dt * 9);
    this.lastTime = time;
    const chase = clip === 'chase', grab = clip === 'grab', alert = clip === 'alert';
    const sniff = clip === 'sniff', search = clip === 'search' || clip === 'look';
    const walking = clip === 'walk' || chase || clip === 'search';
    this.pace += ((walking ? 1 : 0) - this.pace) * ease;
    this.alert += ((alert || chase || grab ? 1 : 0) - this.alert) * ease;
    // Clear the lintel immediately on entry, then rise gradually on the far side.
    this.stoop = Math.max(crouch, this.stoop * Math.exp(-dt * 10));
    this.phase += dt * (chase ? 9 : 4);
    // Catch on one step, then swing through the other. The trailing cloth lags behind the shoulders.
    const step = this.phase - (chase ? 0.12 : 0.78) * Math.sin(this.phase);
    const sway = Math.sin(step) * this.pace;
    const bob = Math.abs(sway) * 0.055 + Math.sin(time * 1.6) * 0.015;
    const lean = sniff ? 0.45 : chase ? 0.29 : grab ? 0.24 : alert ? 0.02 : 0.13;
    this.body.rotation.x += (lean + this.stoop * 0.18 - this.body.rotation.x) * ease;
    this.body.rotation.z = sway * 0.065 + Math.sin(time * 1.3) * 0.02;
    this.body.position.y = bob + (alert ? 0.09 : 0);
    this.body.scale.y = 1 - this.stoop * 0.24;
    this.hem.rotation.set(-this.body.rotation.x * 0.8 + Math.sin(step - 0.7) * this.pace * 0.08,
      0.11 * Math.sin(step - 0.6), -this.body.rotation.z * 0.6);
    this.hem.scale.y = 1 + 0.05 * Math.sin(time * 2.5);
    const pitch = sniff ? 0.29 + Math.sin(time * 10) * 0.08 : -0.04 - this.stoop * 0.15;
    const yaw = search ? Math.sin(time * 1.4) * 0.8 : clip === 'listen' ? 0.4 : 0;
    const tilt = clip === 'listen' ? 0.35 : search ? 0.16 * Math.cos(time * 1.4) : -sway * 0.07;
    this.head.rotation.x += (pitch - this.head.rotation.x) * ease;
    this.head.rotation.y += (yaw - this.head.rotation.y) * ease;
    this.head.rotation.z += (tilt - this.head.rotation.z) * ease;
    for (let i = 0; i < this.arms.length; i++) {
      const { upper, lower } = this.arms[i];
      const side = i ? 1 : -1;
      const swing = grab ? -1.45 + Math.sin(time * 6) * 0.05 : alert ? -2.3 : sniff ? -0.35 :
        chase ? -0.7 + side * sway * 0.2 : side * sway * 0.42 + Math.sin(time * 1.2 + i) * 0.06;
      const bend = sniff ? -0.6 : alert ? -0.5 : chase || grab ? -0.1 : -0.25;
      upper.rotation.x += (swing - upper.rotation.x) * ease;
      upper.rotation.z += (side * (alert ? 0.65 : 0.12) - upper.rotation.z) * ease;
      lower.rotation.x += (bend - lower.rotation.x) * ease;
    }
    const flare = 1 + this.alert * 0.45 + 0.05 * Math.sin(time * 3);
    this.eyes.scale.set(1, flare, 1);
    this.eyes.material.color.copy(this.amber).lerp(this.red, this.alert);
    this.halos.material.color.copy(this.eyes.material.color);
    this.halos.material.opacity = 0.55 * flare;
  }
}
