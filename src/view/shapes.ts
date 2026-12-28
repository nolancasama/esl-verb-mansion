import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Build in local space once. Vertex colours let trims and the garment share a draw.
function tint(geometry: THREE.BufferGeometry, color: number) {
  const rgb = new THREE.Color(color);
  const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
  for (let i = 0; i < colors.count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
  geometry.setAttribute('color', colors);
  return geometry;
}

export function ball(color: number, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  return tint(new THREE.SphereGeometry(1, 10, 7).scale(rx, ry, rz).translate(x, y, z), color);
}

export function taper(color: number, x: number, y: number, z: number, top: number, bottom: number, height: number, depth = 1) {
  return tint(new THREE.CylinderGeometry(top, bottom, height, 10).scale(1, 1, depth).translate(x, y, z), color);
}

export function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  return tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
}

export function join(...parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts)!;
}

export function painted(parent: THREE.Object3D, ...parts: THREE.BufferGeometry[]) {
  const mesh = new THREE.Mesh(join(...parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  parent.add(mesh);
  return mesh;
}

/** Track a world point in the neck's parent space, preserving the clip's roll. */
export class Gaze {
  private target = new THREE.Vector3();
  private local = new THREE.Vector3();
  private active = false;
  private yaw = 0;
  private pitch = 0;

  set(target: THREE.Vector3 | null) {
    this.active = target !== null;
    if (target) this.target.copy(target);
  }

  apply(head: THREE.Group, ease: number, yaw: number, pitch: number, roll: number) {
    if (this.active) {
      const d = head.parent!.worldToLocal(this.local.copy(this.target)).sub(head.position);
      const flat = Math.hypot(d.x, d.z);
      if (flat > 0.001) yaw = THREE.MathUtils.clamp(Math.atan2(d.x, d.z), -0.85, 0.85);
      pitch = THREE.MathUtils.clamp(-Math.atan2(d.y, flat), -0.55, 0.65);
    }
    this.yaw += (yaw - this.yaw) * ease;
    this.pitch += (pitch - this.pitch) * ease;
    head.rotation.set(this.pitch, this.yaw, roll, 'YXZ');
  }
}
