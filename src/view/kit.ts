import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RoomDef } from '../data/architecture';
import { OBJECTS } from '../data/world';
import { lighting } from '../data/lighting';
import { atlasMaterial, atlasUV, surface } from './textures';

export const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
export const ballGeometry = new THREE.SphereGeometry(1, 10, 8);
export const ringGeometry = new THREE.TorusGeometry(0.17, 0.045, 5, 14);
export const materials = {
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
export const CAMERA_OFFSET = new THREE.Vector3(-Math.sin(0.36) * Math.cos(0.72), Math.sin(0.72), Math.cos(0.36) * Math.cos(0.72)).multiplyScalar(22);
export const blobGeometry = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
export const blobMaterial = new THREE.MeshBasicMaterial({ color: 0x1c2a33, transparent: true, opacity: 0.22, depthWrite: false });
export type BoxPart = { position: number[]; size: number[]; rotationY?: number };
export const AO_STRENGTH = .32;
const painted = new THREE.MeshLambertMaterial({ vertexColors: true });
const unlit = new THREE.MeshBasicMaterial({ vertexColors: true });
const mapped = new Map<THREE.Material, THREE.Material>();

// Keep transparent, emissive and textured surfaces distinct. Opaque paint colours can share a draw.
function batchMaterial(material: THREE.Material, tiled: boolean) {
  if (tiled) return atlasMaterial;
  if (!material.transparent && material.side === THREE.FrontSide) {
    if (material instanceof THREE.MeshLambertMaterial && !material.map && !material.emissive.getHex()) return painted;
    if (material instanceof THREE.MeshBasicMaterial && !material.map) return unlit;
  }
  let result = mapped.get(material);
  if (!result) {
    result = material.clone();
    result.vertexColors = true;
    mapped.set(material, result);
  }
  return result;
}

const contactPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let contactMaterial: THREE.MeshBasicMaterial | undefined;
function contacts(group: THREE.Group, feet: THREE.Box3[]) {
  if (!feet.length) return;
  if (!contactMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d')!;
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,0.65)');
    fade.addColorStop(.55, 'rgba(255,255,255,0.32)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    contactMaterial = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas), color: 0x0b0d18, transparent: true, depthWrite: false,
    });
  }
  const decals = new THREE.InstancedMesh(contactPlane, contactMaterial, feet.length);
  const matrix = new THREE.Matrix4();
  feet.forEach(({ min, max }, i) => {
    matrix.makeScale((max.x - min.x) * 1.45 + .32, 1, (max.z - min.z) * 1.45 + .32);
    matrix.setPosition((min.x + max.x) / 2, .009, (min.z + max.z) / 2);
    decals.setMatrixAt(i, matrix);
  });
  decals.name = 'furniture contacts';
  group.add(decals);
}

interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  bounds: THREE.Box3;
}

const fade = (distance: number, reach: number) => Math.max(0, 1 - Math.max(0, distance) / reach);

// Bounds are in room coordinates. Restrict the overlap search to parts close to the current part.
function shade(p: THREE.Vector3, neighbours: THREE.Box3[], room: RoomDef, furniture: boolean) {
  const { x1, x2, z1, z2, ceiling } = room;
  const x = Math.min(p.x - x1, x2 - p.x);
  const z = Math.min(p.z - z1, z2 - p.z);
  const edge = fade(Math.min(x, z), .55);
  const corner = fade(Math.max(x, z), 1.2);
  // Upper walls, cornices and corners fall into shadow; the wainscot zone and the floor stay lit.
  const high = THREE.MathUtils.smoothstep(p.y, 1.25, ceiling);
  let occlusion = edge * (fade(p.y, .6) + fade(ceiling - p.y, .9)) + corner * .85 + high * 2.05;
  if (furniture) occlusion = Math.min(.4, occlusion);
  let overlap = 0;
  for (const { min, max } of neighbours) {
    const distance = Math.max(min.x - p.x, p.x - max.x, min.y - p.y, p.y - max.y, min.z - p.z, p.z - max.z);
    overlap = Math.max(overlap, fade(distance, .12));
    if (overlap === 1) break;
  }
  return 1 - AO_STRENGTH * Math.min(furniture ? .55 : 2.35, occlusion + overlap * .48);
}

// A room has separate shell and furniture batches. Project the static footprints onto the shell
// so the wall behind a cabinet and the floor beneath it share the same soft falloff.
function furnitureBounds(room: RoomDef) {
  return OBJECTS.filter(o => o.area === room.id && o.solid !== false &&
    !['person', 'dog', 'box', 'ball', 'gate', 'frontdoor', 'door', 'rug'].includes(o.kind))
    .map(o => new THREE.Box3(
      new THREE.Vector3(o.x - o.width / 2, 0, o.z - o.depth / 2),
      new THREE.Vector3(o.x + o.width / 2, o.height, o.z + o.depth / 2),
    ));
}

/** Static parts are baked once. Dynamic leaves use a local builder, then animate the parent hinge. */
export class RoomBuilder {
  private parts: Part[] = [];
  constructor(private room?: RoomDef) {}

  box(material: THREE.Material, position: number[], size: number[], rotationY = 0) {
    this.shape(boxGeometry, material, position, size, rotationY);
  }

  shape(geometry: THREE.BufferGeometry, material: THREE.Material, position: number[], size: number[], rotationY = 0, rotationX = 0) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotationX, rotationY, 0, 'YXZ'));
    matrix.scale(new THREE.Vector3(size[0], size[1], size[2]));
    matrix.setPosition(position[0], position[1], position[2]);
    const part = geometry.clone().applyMatrix4(matrix);
    if (!part.index) part.setIndex(Array.from({ length: part.attributes.position.count }, (_, i) => i));
    if (!part.attributes.normal) part.computeVertexNormals();
    if (!part.attributes.uv) part.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(part.attributes.position.count * 2), 2));
    part.computeBoundingBox();
    this.parts.push({ geometry: part, material, bounds: part.boundingBox! });
  }

  /** Architecture receives shadows. Only opaque furniture casts them. */
  finish(group: THREE.Group, shadows = true) {
    const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const feet: THREE.Box3[] = [];
    const p = new THREE.Vector3(), color = new THREE.Color(), lightColor = new THREE.Color(), region = new THREE.Box3();
    const furnishings = this.room && !shadows ? furnitureBounds(this.room) : [];
    for (const part of this.parts) {
      const { geometry, material, bounds } = part;
      const timber = material === materials.wood || material === materials.darkWood;
      const tile = surface(material, timber);
      const target = batchMaterial(material, !!tile);
      const batch = batches.get(target) ?? [];
      batch.push(geometry);
      batches.set(target, batch);
      const { position, uv } = geometry.attributes;
      const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
      const tint = tile?.tint ?? (target === painted || target === unlit
        ? (material as THREE.MeshLambertMaterial | THREE.MeshBasicMaterial).color : new THREE.Color());
      region.copy(bounds).expandByScalar(.12);
      const neighbours = this.parts.filter(other => other !== part && region.intersectsBox(other.bounds)).map(other => other.bounds);
      const shell = !shadows && !tile && !!this.room;
      if (shell) neighbours.push(...furnishings.filter(bounds => region.intersectsBox(bounds)));
      const floor = shell && bounds.min.y > -.001 && bounds.max.y < .001;
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i);
        const ao = this.room && target !== unlit ? shade(p, neighbours, this.room, shadows) : 1;
        color.copy(tint).multiplyScalar(ao);
        if (shadows && target !== unlit) color.multiplyScalar(timber ? 1.45 : 1.24);
        if (floor && this.room) {
          // The upward faces retain a light floor even at the lowest preset, where practicals
          // have no point lights. The colour of the pool follows the room's lighting data.
          color.multiplyScalar(1.16);
          for (const light of lighting[this.room.id].practicals) {
            const distance = Math.hypot(p.x - light.position[0], p.z - light.position[2]);
            const amount = fade(distance, light.size) * .28;
            lightColor.setHex(light.color);
            color.r += lightColor.r * amount;
            color.g += lightColor.g * amount;
            color.b += lightColor.b * amount;
          }
        }
        if (tile) {
          const [u, v] = atlasUV(tile.tile, uv.getX(i), uv.getY(i));
          uv.setXY(i, u, v);
        }
        colors.setXYZ(i, color.r, color.g, color.b);
      }
      geometry.setAttribute('color', colors);
      if (shadows && bounds.min.y < .03 && bounds.max.y > .06 && !material.transparent) feet.push(bounds);
    }
    for (const [material, geometries] of batches) {
      const merged = mergeGeometries(geometries)!;
      merged.computeBoundingSphere();
      const result = new THREE.Mesh(merged, material);
      result.name = material === atlasMaterial ? 'atlas' : material === painted ? 'painted' : material === unlit ? 'unlit' : 'surface';
      result.castShadow = shadows && !material.transparent && material !== unlit;
      result.receiveShadow = true;
      group.add(result);
    }
    if (shadows) contacts(group, feet);
    this.parts.length = 0;
  }
}

export function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: number[], scale: number[]) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(position[0], position[1], position[2]);
  result.scale.set(scale[0], scale[1], scale[2]);
  parent.add(result);
  return result;
}
