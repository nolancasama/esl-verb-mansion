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
    if (light.kind === 'lamp') {
      const height = area === 'study' ? .46 : ROOMS[area].ceiling - y;
      part(new THREE.CylinderGeometry(.016, .016, height, 6), 0x5a3826, height * (area === 'study' ? -.5 : .5));
      if (area === 'study') part(new THREE.CylinderGeometry(.09, .13, .04, 10), 0xb08a3e, -.44);
      part(new THREE.CylinderGeometry(.075, .22, .18, 12), light.color, .09);
      part(new THREE.CylinderGeometry(.23, .23, .022, 12), 0xb08a3e);
      part(new THREE.IcosahedronGeometry(.08), 0xfff1cd, -.03);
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
  private readonly scale = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly facing = new THREE.Quaternion();
  private practicals: Practical[] = [];
  private area?: Area;

  constructor(scene: THREE.Scene, private readonly key: THREE.DirectionalLight) {
    scene.add(this.fill, this.cards, ...this.points);
    this.cards.name = 'practical-glows';
    this.cards.frustumCulled = false;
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

  update(area: Area, dt: number, aim: THREE.Vector3, camera: THREE.Camera) {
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
    }
    if (changed || !this.facing.equals(camera.quaternion)) {
      this.facing.copy(camera.quaternion);
      this.practicals.forEach(({ position, size }, i) => {
        this.matrix.compose(this.position.fromArray(position), this.facing, this.scale.setScalar(size));
        this.cards.setMatrixAt(i, this.matrix);
      });
      this.cards.instanceMatrix.needsUpdate = true;
    }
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

  dispose() {
    for (const mesh of this.fixtures.values()) mesh.geometry.dispose();
    this.material.dispose();
    this.cards.dispose();
    this.cards.geometry.dispose();
    this.halo.map!.dispose();
    this.halo.dispose();
  }
}
