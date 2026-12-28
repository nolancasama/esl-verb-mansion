import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AREAS, ROOMS, type Area } from '../data/architecture';
import { lighting, type Practical } from '../data/lighting';
import { quality } from './quality';

function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const halo = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  halo.addColorStop(0, 'rgba(255,255,255,.5)');
  halo.addColorStop(.25, 'rgba(255,255,255,.22)');
  halo.addColorStop(.65, 'rgba(255,255,255,.07)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** The wall a fixture hangs on (west, east or north; the south wall is the camera's cutaway), as an inward normal. */
function wallOf(area: Area, x: number, z: number) {
  const r = ROOMS[area];
  const walls = [{ nx: 1, nz: 0, depth: x - r.x1 }, { nx: -1, nz: 0, depth: r.x2 - x }, { nx: 0, nz: 1, depth: z - r.z1 }];
  return walls.reduce((a, b) => (b.depth < a.depth ? b : a));
}

function fixtures(area: Area) {
  const parts: THREE.BufferGeometry[] = [];
  for (const light of lighting[area].practicals) {
    if (light.chandelier) continue;
    const [x, y, z] = light.position;
    const part = (shape: THREE.BufferGeometry, color: number, offset = 0) => {
      const geometry = shape.index ? shape.toNonIndexed() : shape;
      const rgb = new THREE.Color(color);
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(geometry.translate(x, y + offset, z));
    };
    if (light.kind === 'lamp' && area === 'study') {
      part(new THREE.CylinderGeometry(.016, .016, .46, 6), 0x5a3826, -.23);
      part(new THREE.CylinderGeometry(.09, .13, .04, 10), 0xb08a3e, -.44);
      part(new THREE.CylinderGeometry(.075, .22, .18, 12), light.color, .09);
      part(new THREE.CylinderGeometry(.23, .23, .022, 12), 0xb08a3e);
      part(new THREE.IcosahedronGeometry(.08), 0xfff1cd, -.03);
    } else if (light.kind === 'lamp') {
      // A brass wall sconce: back plate on the nearest wall, a short arm, and a tulip shade open to the ceiling.
      const { nx, nz, depth } = wallOf(area, x, z);
      const across = nz !== 0;
      const plate = new THREE.BoxGeometry(across ? .14 : .025, .3, across ? .025 : .14);
      part(plate.translate(-nx * depth, 0, -nz * depth), 0x7a5a2a, -.06);
      const arm = new THREE.BoxGeometry(across ? .025 : depth, .025, across ? depth : .025);
      part(arm.translate(-nx * depth / 2, 0, -nz * depth / 2), 0xb08a3e, -.1);
      part(new THREE.CylinderGeometry(.03, .03, .1, 8), 0xb08a3e, -.08);
      part(new THREE.CylinderGeometry(.12, .055, .15, 12, 1, true), light.color, .04);
      part(new THREE.IcosahedronGeometry(.055), 0xfff1cd, .01);
    } else if (light.kind === 'fire') {
      part(new THREE.OctahedronGeometry(.1).scale(.72, 1.45, .72), light.color);
    } else if (light.kind === 'window') {
      part(new THREE.BoxGeometry(.32, .025, .012), light.color);
    } else {
      part(new THREE.OctahedronGeometry(.085), light.color);
    }
  }
  return parts.length ? mergeGeometries(parts) : null;
}

const targets = AREAS.map(area => {
  const { hemisphere, key } = lighting[area];
  const azimuth = THREE.MathUtils.degToRad(key.azimuth);
  const elevation = THREE.MathUtils.degToRad(key.elevation);
  return {
    sky: new THREE.Color(hemisphere.sky),
    ground: new THREE.Color(hemisphere.ground),
    key: new THREE.Color(key.color),
    direction: new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation),
    ),
  };
});

/** Only the active room supplies practicals. The key and fill ease through the camera cut. */
export class RoomLighting {
  private readonly fill = new THREE.HemisphereLight();
  private readonly direction = new THREE.Vector3();
  private readonly fixtures = new Map<Area, THREE.Mesh>();
  private readonly material = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly halo = new THREE.MeshBasicMaterial({
    map: haloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  private readonly count = Math.max(...AREAS.map(area => lighting[area].practicals.length));
  private readonly cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), this.halo, this.count);
  private readonly points = Array.from({ length: this.count }, () => new THREE.PointLight());
  /** Light falling on the floor (and washing up the wall behind wall lights): the pools the lowest preset relies on. */
  private readonly pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(), this.halo, this.count * 2);
  private readonly poolBase: { color: THREE.Color; strength: number; flicker: number }[] = [];
  private readonly tint = new THREE.Color();
  private time = 0;
  private readonly scale = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly facing = new THREE.Quaternion();
  private practicals: Practical[] = [];
  private area?: Area;

  constructor(scene: THREE.Scene, private readonly key: THREE.DirectionalLight) {
    scene.add(this.fill, this.cards, this.pools, ...this.points);
    this.cards.name = 'practical-glows';
    this.cards.frustumCulled = false;
    this.pools.name = 'light-pools';
    this.pools.frustumCulled = false;
    this.pools.renderOrder = 1;
    for (const area of AREAS) {
      const geometry = fixtures(area);
      if (!geometry) continue;
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.name = 'practicals-' + area;
      mesh.visible = false;
      this.fixtures.set(area, mesh);
      scene.add(mesh);
    }
  }

  private roomView = true;

  update(area: Area, dt: number, aim: THREE.Vector3, camera: THREE.Camera, firstPerson = false) {
    if (firstPerson === this.roomView) { this.roomView = !firstPerson; this.facing.set(0, 0, 0, 0); }
    const blend = this.area ? 1 - Math.exp(-6 * dt) : 1;
    const profile = lighting[area], target = targets[AREAS.indexOf(area)];
    this.fill.color.lerp(target.sky, blend);
    this.fill.groundColor.lerp(target.ground, blend);
    this.fill.intensity = THREE.MathUtils.lerp(this.fill.intensity, profile.hemisphere.intensity, blend);
    this.key.color.lerp(target.key, blend);
    this.key.intensity = THREE.MathUtils.lerp(this.key.intensity, profile.key.intensity, blend);
    this.direction.lerp(target.direction, blend).normalize();
    this.key.position.copy(aim).addScaledVector(this.direction, 14);
    this.key.target.position.copy(aim);
    const changed = area !== this.area;
    if (changed) {
      for (const [id, mesh] of this.fixtures) mesh.visible = id === area;
      this.area = area;
      this.practicals = profile.practicals;
      this.cards.count = this.practicals.length;
      this.practicals.forEach(({ color }, i) => this.cards.setColorAt(i, new THREE.Color(color)));
      this.cards.instanceColor!.needsUpdate = true;
      for (const point of this.points) point.intensity = 0;
      this.layPools(area);
    }
    if (changed || !this.facing.equals(camera.quaternion)) {
      this.facing.copy(camera.quaternion);
      this.practicals.forEach(({ position, size, eyesOnly }, i) => {
        // A chandelier drawn only through the eyes leaves no glow hanging in the room view; its floor pool stays.
        this.matrix.compose(this.position.fromArray(position), this.facing, this.scale.setScalar(eyesOnly && this.roomView ? 0 : size));
        this.cards.setMatrixAt(i, this.matrix);
      });
      this.cards.instanceMatrix.needsUpdate = true;
    }
    this.time += dt;
    this.flicker();
    const limit = quality().practicalLights;
    for (let i = 0; i < this.points.length; i++) {
      const point = this.points[i], light = this.practicals[i];
      point.visible = i < limit && !!light;
      if (!point.visible) continue;
      point.color.setHex(light.color);
      point.position.fromArray(light.position);
      point.distance = light.size * 1.8;
      point.intensity = THREE.MathUtils.lerp(point.intensity, light.size ** 2 * 1.4, blend);
    }
  }

  private layPools(area: Area) {
    const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const upright = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
    this.poolBase.length = 0;
    let n = 0;
    const add = (x: number, y: number, z: number, q: THREE.Quaternion, sx: number, sy: number, color: number, strength: number, flicker: number) => {
      this.matrix.compose(this.position.set(x, y, z), q, this.scale.set(sx, sy, 1));
      this.pools.setMatrixAt(n, this.matrix);
      this.poolBase.push({ color: new THREE.Color(color), strength, flicker });
      n++;
    };
    for (const light of this.practicals) {
      const [x, y, z] = light.position;
      const flicker = light.kind === 'fire' ? 1 : light.kind === 'candle' ? .35 : 0;
      const wall = light.chandelier || light.kind === 'magic' ? null : wallOf(area, x, z);
      const reach = light.size * (light.chandelier ? .95 : 1.1);
      const into = wall ? Math.min(reach * .4, 1.2) : 0;
      const strength = light.kind === 'window' ? .32 : light.kind === 'fire' ? .7 : .55;
      add(x + (wall?.nx ?? 0) * into, .03, z + (wall?.nz ?? 0) * into, flat, reach * 1.6, reach * 1.25, light.color, strength, flicker);
      if (wall && light.kind !== 'window') {
        upright.setFromAxisAngle(yAxis, Math.atan2(wall.nx, wall.nz));
        const height = light.kind === 'fire' ? 1.3 : y;
        add(x - wall.nx * (wall.depth - .03), height, z - wall.nz * (wall.depth - .03), upright, light.size * 1.1, light.size * 1.3, light.color, strength * .7, flicker);
      }
    }
    this.pools.count = n;
    this.pools.instanceMatrix.needsUpdate = true;
    this.flicker();
  }

  /** Fire and candles breathe; lamps and moonlight hold steady. No allocation per frame. */
  private flicker() {
    if (!this.poolBase.length) return;
    const t = this.time;
    this.poolBase.forEach(({ color, strength, flicker }, i) => {
      const wobble = flicker ? 1 - flicker * (.18 + .12 * Math.sin(t * 9.3 + i) + .07 * Math.sin(t * 23.1 + i * 2.7)) : 1;
      this.pools.setColorAt(i, this.tint.copy(color).multiplyScalar(strength * wobble));
    });
    this.pools.instanceColor!.needsUpdate = true;
  }

  dispose() {
    for (const mesh of this.fixtures.values()) mesh.geometry.dispose();
    this.material.dispose();
    this.cards.dispose();
    this.cards.geometry.dispose();
    this.pools.dispose();
    this.pools.geometry.dispose();
    this.halo.map!.dispose();
    this.halo.dispose();
  }
}
