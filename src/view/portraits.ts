import * as THREE from 'three';
import { ball, box, join, painted, taper } from './shapes';

const cream = 0xe6d8bb, gold = 0xb08a3e, walnut = 0x3b2418, red = 0x5e1a26, green = 0x23402f;
const honey = 0xffb661, skin = 0xffd0a0;
const speech = /talk|sing|join|come/;

/** Paint four expressions on one strip. The outer edges stay skin coloured for the ears and back of the head. */
function faceAtlas(hair: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffd0a0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.lineCap = 'round';
  for (let frame = 0; frame < 4; frame++) {
    const blink = frame === 1, speaking = frame === 2, worried = frame === 3;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(64, 64);
      ctx.scale(side, 1);
      oval(30, 17, 9, 5, '#ef9181');
      ctx.strokeStyle = new THREE.Color(hair).multiplyScalar(0.65).getStyle();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(12, worried ? -23 : -17);
      ctx.quadraticCurveTo(20, -23, 28, worried ? -15 : -16);
      ctx.stroke();
      if (blink) {
        ctx.strokeStyle = '#251b29';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(11, 3);
        ctx.quadraticCurveTo(20, -3, 28, 3);
        ctx.stroke();
      } else {
        oval(20, 1, 8, worried ? 13 : 11, '#251b29');
        oval(20, 5, 6, 6, '#50415b');
        oval(18, -3, 3.3, 3.5, '#fff9e9');
        oval(23, 5, 1.5, 1.5, '#ffcf8b');
      }
      ctx.restore();
    }
    oval(64, 76, 3, 1.8, '#df8c69');
    if (speaking || worried) {
      oval(64, 88, worried ? 5 : 9, 6, '#542435');
      if (speaking) oval(64, 91, 5, 2, '#f48c87');
    } else {
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#66343b';
      ctx.beginPath();
      ctx.moveTo(55, 85);
      ctx.quadraticCurveTo(64, 94, 73, 85);
      ctx.stroke();
    }
    ctx.translate(128, 0);
  }
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.repeat.x = 0.25;
  return atlas;
}

function portrait(head: THREE.Group, hair: number) {
  const face = new THREE.SphereGeometry(1, 24, 16);
  face.setAttribute('color', new THREE.BufferAttribute(new Float32Array(face.attributes.position.count * 3).fill(1), 3));
  // Centre the UV seam behind the hair and reserve most of the tile for the front of the face.
  const uv = face.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.5 + THREE.MathUtils.clamp((uv.getX(i) - 0.5) * 4.5, -0.46, 0.46),
      0.5 + THREE.MathUtils.clamp((uv.getY(i) - 0.5) * 2.1, -0.46, 0.46));
  }
  face.rotateY(-Math.PI / 2).scale(0.195, 0.195, 0.18);
  const ears = [-1, 1].map(side => ball(0xffffff, side * 0.186, -0.026, 0.005, 0.032, 0.046, 0.029));
  for (const ear of ears) {
    const coords = ear.attributes.uv;
    for (let i = 0; i < coords.count; i++) coords.setXY(i, 0.04, 0.5);
  }
  const atlas = faceAtlas(hair);
  // The atlas carries the skin colour. Use a single material for both face and ears.
  const geometry = join(face, ...ears);
  const material = new THREE.MeshLambertMaterial({ map: atlas, emissive: 0x28150f });
  head.add(new THREE.Mesh(geometry, material));
  return atlas;
}

function hairAndHat(head: THREE.Group, color: number, hair: number) {
  const parts = [
    ball(hair, 0, 0.08, -0.033, 0.202, 0.144, 0.173),
    ball(hair, 0, 0.012, -0.099, 0.19, 0.166, 0.105),
  ];
  const lock = (x: number, y: number, z: number, width: number, length: number, angle: number) =>
    ball(hair, 0, 0, 0, width, length, 0.054).rotateZ(angle).translate(x, y, z);
  if (color === 0xcd735e) { // Hana's bob and ribbon
    for (const side of [-1, 1]) parts.push(lock(side * 0.165, -0.03, -0.055, 0.062, 0.151, side * 0.1));
    parts.push(lock(-0.07, 0.125, 0.118, 0.079, 0.068, 0.55), lock(0.06, 0.14, 0.12, 0.1, 0.052, -0.36));
    for (const side of [-1, 1]) parts.push(ball(red, 0.145 + side * 0.045, 0.135, 0.119, 0.052, 0.041, 0.026));
    parts.push(ball(gold, 0.145, 0.13, 0.144, 0.025, 0.025, 0.014));
  } else if (color === 0x8a78ba) { // Ken's swept quiff
    parts.push(lock(-0.045, 0.187, 0.091, 0.074, 0.114, -0.88), lock(0.092, 0.143, 0.119, 0.076, 0.052, -0.6));
  } else if (color === 0x5f9a4c) { // Gardener's straw hat
    parts.push(
      taper(0xd8b35c, 0, 0.148, 0, 0.311, 0.32, 0.033),
      taper(0xd8b35c, 0, 0.217, 0, 0.17, 0.194, 0.12),
      taper(green, 0, 0.186, 0, 0.194, 0.201, 0.044),
      lock(-0.171, 0.063, 0.076, 0.035, 0.066, -0.2),
      lock(0.171, 0.063, 0.076, 0.035, 0.066, 0.2),
    );
  } else if (color === 0xf6f3ec) { // Chef's bun and pleated toque
    parts.push(ball(hair, 0, -0.023, -0.196, 0.115, 0.113, 0.099),
      taper(cream, 0, 0.226, 0, 0.157, 0.173, 0.151),
      ball(cream, 0, 0.319, 0, 0.185, 0.099, 0.18));
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      parts.push(ball(cream, 0.119 * Math.sin(a), 0.321, 0.119 * Math.cos(a), 0.103, 0.081, 0.103));
    }
  } else { // Player's uneven fringe
    parts.push(lock(-0.115, 0.128, 0.1, 0.054, 0.09, -0.65),
      lock(0.003, 0.146, 0.128, 0.058, 0.089, -0.84),
      lock(0.115, 0.116, 0.095, 0.052, 0.094, 0.51));
  }
  painted(head, ...parts);
}

function clothes(body: THREE.Group, color: number) {
  const parts = [
    taper(color, 0, 0.219, 0, 0.19, 0.204, 0.4, 0.64),
    ball(color, 0, 0.375, 0, 0.218, 0.098, 0.128),
    taper(skin, 0, 0.459, 0, 0.089, 0.094, 0.095),
    taper(walnut, 0, 0.075, 0, 0.207, 0.21, 0.048, 0.65),
    box(gold, 0, 0.075, 0.137, 0.072, 0.045, 0.017),
  ];
  const collar = color === 0xf6f3ec ? red : cream;
  for (const side of [-1, 1]) {
    parts.push(ball(collar, 0, 0, 0, 0.079, 0.046, 0.032).rotateZ(side * 0.52).translate(side * 0.061, 0.418, 0.098));
  }
  if (color === 0x5f9a4c || color === 0xf6f3ec) {
    const apron = color === 0x5f9a4c ? 0x5a3826 : 0xfff7df;
    parts.push(box(apron, 0, 0.194, 0.121, 0.271, 0.287, 0.05),
      box(apron, 0, 0.051, 0.142, 0.338, 0.11, 0.038),
      box(color === 0x5f9a4c ? green : cream, 0, 0.17, 0.15, 0.148, 0.09, 0.017));
    for (const side of [-1, 1]) parts.push(box(apron, side * 0.092, 0.362, 0.114, 0.045, 0.126, 0.035));
  } else if (color === 0x8a78ba) {
    parts.push(ball(red, 0, 0.374, 0.139, 0.114, 0.04, 0.033), ball(gold, 0, 0.374, 0.168, 0.032, 0.031, 0.017));
  } else if (color === 0xcd735e) {
    parts.push(ball(cream, 0.089, 0.246, 0.114, 0.055, 0.053, 0.022), ball(gold, 0.089, 0.246, 0.135, 0.026, 0.026, 0.017));
  } else {
    parts.push(box(0x5a3826, 0, 0, 0, 0.047, 0.415, 0.035).rotateZ(-0.68).translate(0, 0.24, 0.123),
      ball(honey, -0.086, 0.328, 0.149, 0.031, 0.031, 0.015),
      box(walnut, 0.147, 0.108, 0.119, 0.153, 0.152, 0.103),
      box(0x5a3826, 0.147, 0.139, 0.173, 0.158, 0.087, 0.02),
      box(gold, 0.147, 0.105, 0.186, 0.039, 0.035, 0.016));
  }
  painted(body, ...parts);
}

/** An independent UV offset per character keeps their expressions and blinks out of sync. */
export function dress(body: THREE.Group, head: THREE.Group, color: number, hairColor: number) {
  clothes(body, color);
  const atlas = portrait(head, hairColor);
  hairAndHat(head, color, hairColor);
  const seed = color % 97;
  return (time: number, clip: string, fear: number) => {
    const phase = time + seed * 0.27 + Math.sin(time * 1.14 + seed) * 0.47;
    const blink = phase % 3.7 < 0.115;
    const speaking = speech.test(clip) && Math.sin(time * 11) > -0.25;
    atlas.offset.x = blink ? 0.25 : fear > 0.45 ? 0.75 : speaking ? 0.5 : 0;
  };
}
