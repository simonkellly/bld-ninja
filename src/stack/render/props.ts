import { BufferAttribute, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, Shape, SphereGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Geometry for the world around the tower, built procedurally with baked
 * vertex colours so each prop is a single draw call with no textures.
 */

type Rand = () => number;

export function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paint(geometry: BufferGeometry, colorAt: (x: number, y: number, z: number) => Color) {
  const pos = geometry.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = colorAt(pos.getX(i), pos.getY(i), pos.getZ(i));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

const tmp = new Color();

/** A rounded cone of a hill, smooth enough for painted bands and an icing cap in the shader. */
export function hillGeometry(radius: number, height: number) {
  const points: Vector2[] = [];
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push(new Vector2(radius * Math.pow(Math.max(0, 1 - Math.pow(t, 1.5)), 0.85) + 0.001, height * t));
  }
  return new LatheGeometry(points, 64);
}

/** A puffy cumulus: a cluster of overlapping spheres with a flattened base. */
export function cloudGeometry(rand: Rand, size = 1, detail = 2) {
  const parts: BufferGeometry[] = [];
  const n = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    const r = (0.5 + Math.cos(t * Math.PI) * 0.45 + rand() * 0.15) * size;
    const g = new IcosahedronGeometry(r, detail);
    g.translate(t * 2.6 * size, r * 0.35 + rand() * 0.12 * size, (rand() - 0.5) * 0.7 * size);
    parts.push(g);
  }
  for (let i = 0; i < 2; i++) {
    const g = new IcosahedronGeometry((0.45 + rand() * 0.2) * size, detail);
    g.translate((rand() - 0.5) * 1.4 * size, 0.75 * size + rand() * 0.2 * size, (rand() - 0.5) * 0.4 * size);
    parts.push(g);
  }
  // Icosahedra are already non-indexed, so they merge as they are.
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  // Flatten the underside a little, so clouds sit on an invisible shelf.
  const pos = merged.getAttribute('position');
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0) pos.setY(i, pos.getY(i) * 0.45);
  return merged;
}

/** A capsule tree in a vertical gradient, like the candy trees around a show course. */
export function treeGeometry(height: number, top: string, bottom: string) {
  const radius = height * 0.2;
  const geometry = new CapsuleGeometry(radius, height - radius * 2, 4, 14);
  geometry.translate(0, height / 2, 0);
  const a = new Color(bottom);
  const b = new Color(top);
  return paint(geometry, (_x, y) => tmp.copy(a).lerp(b, Math.min(1, Math.max(0, y / height))));
}

/** A hot-air balloon's teardrop envelope (stripes come from its material), centred on its widest point. */
export function balloonEnvelope() {
  const envelope = new SphereGeometry(1, 40, 24);
  envelope.scale(1, 1.18, 1);
  const pos = envelope.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < 0) {
      const k = 1 - Math.pow(-y / 1.18, 2) * 0.55;
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k);
    }
  }
  envelope.computeVertexNormals();
  return envelope;
}

/** The basket and ropes hanging under a balloon envelope. */
export function balloonBasket() {
  const basket = new CylinderGeometry(0.22, 0.18, 0.22, 20);
  basket.translate(0, -1.62, 0);
  paint(basket, () => tmp.set('#b0743f'));
  const ropes: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rope = new CylinderGeometry(0.012, 0.012, 0.5, 6);
    rope.translate(Math.cos(a) * 0.2, -1.32, Math.sin(a) * 0.2);
    ropes.push(paint(rope, () => tmp.set('#7a5638')));
  }
  return mergeGeometries([basket, ...ropes].map(g => g.toNonIndexed()));
}

/** A hexagonal floating platform: a pale top on a coloured rim. */
export function hexGeometry(rim: string) {
  const top = new CylinderGeometry(1, 1, 0.12, 6, 1);
  top.translate(0, 0.06, 0);
  paint(top, () => tmp.set('#fff4dc'));
  const side = new CylinderGeometry(0.98, 0.9, 0.34, 6);
  side.translate(0, -0.17, 0);
  paint(side, () => tmp.set(rim));
  return mergeGeometries([top.toNonIndexed(), side.toNonIndexed()]);
}

/**
 * A floating hexagonal platform with softly bevelled edges, standing on
 * y = 0. Group 0 is the top and bottom faces, group 1 the sides.
 */
export function hexPlatformGeometry(radius: number, height: number) {
  const bevel = Math.min(0.06, height * 0.3);
  const shape = new Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * (radius - bevel);
    const y = Math.sin(a) * (radius - bevel);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: height - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 1 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel, 0);
  return geometry;
}
