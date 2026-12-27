import * as THREE from 'three';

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

/** Static room parts share an instanced draw per material. No per-frame geometry allocation. */
export class RoomBuilder {
  private batches = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; parts: BoxPart[] }>();
  box(material: THREE.Material, position: number[], size: number[]) { this.shape(boxGeometry, material, position, size); }
  /** Any unit-sized shared geometry, scaled and placed; one instanced draw per geometry and material. */
  shape(geometry: THREE.BufferGeometry, material: THREE.Material, position: number[], size: number[], rotationY = 0) {
    const key = geometry.uuid + material.uuid;
    const batch = this.batches.get(key) ?? { geometry, material, parts: [] };
    batch.parts.push({ position, size, rotationY });
    this.batches.set(key, batch);
  }
  /** `shadows`: whether these parts cast shadows (architecture does not; furniture does). */
  finish(group: THREE.Group, shadows = true) {
    const matrix = new THREE.Matrix4(), rotation = new THREE.Matrix4();
    for (const { geometry, material, parts } of this.batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
      parts.forEach((part, i) => {
        matrix.makeScale(part.size[0], part.size[1], part.size[2]);
        if (part.rotationY) matrix.premultiply(rotation.makeRotationY(part.rotationY));
        matrix.setPosition(part.position[0], part.position[1], part.position[2]);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = shadows && material !== materials.wall; mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
}

export function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: number[], scale: number[]) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(position[0], position[1], position[2]);
  result.scale.set(scale[0], scale[1], scale[2]);
  parent.add(result);
  return result;
}
