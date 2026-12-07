import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial } from 'three';

type Particle = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; r: number; g: number; b: number; drag: number; gravity: number };

const MAX = 600;

/**
 * Soft glowing points, additively blended so they bloom: sparks on perfect
 * drops, embers on wrong comms, confetti-light on milestones.
 */
export class Particles {
  readonly points: Points;
  private readonly items: Particle[] = [];
  private readonly positions = new Float32Array(MAX * 3);
  private readonly colors = new Float32Array(MAX * 3);
  private readonly sizes = new Float32Array(MAX);
  private readonly alphas = new Float32Array(MAX);
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly tmp = new Color();

  constructor() {
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('size', new BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('alpha', new BufferAttribute(this.alphas, 1));
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float size;
        attribute float alpha;
        attribute vec3 color;
        uniform float uScale;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = color;
          vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = size * uScale;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float core = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vColor * (core * core * 1.6), vAlpha * core);
        }
      `,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  /** Pixels per world unit at the current zoom, so particle sizes track the camera. */
  setScale(pixelsPerUnit: number) {
    this.material.uniforms.uScale.value = pixelsPerUnit;
  }

  burst(x: number, y: number, z: number, opts: { count: number; color: Color | string; speed: number; up?: number; size?: number; life?: number; spread?: number; gravity?: number; drag?: number }) {
    const c = typeof opts.color === 'string' ? this.tmp.set(opts.color) : opts.color;
    for (let i = 0; i < opts.count && this.items.length < MAX; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = (Math.random() - 0.3) * Math.PI * 0.5;
      const s = opts.speed * (0.4 + Math.random() * 0.8);
      const spread = opts.spread ?? 0;
      this.items.push({
        x: x + (Math.random() - 0.5) * spread,
        y,
        z: z + (Math.random() - 0.5) * spread,
        vx: Math.cos(a) * Math.cos(e) * s,
        vy: Math.sin(e) * s + (opts.up ?? 0),
        vz: Math.sin(a) * Math.cos(e) * s,
        life: (opts.life ?? 0.9) * (0.6 + Math.random() * 0.6),
        max: opts.life ?? 0.9,
        size: (opts.size ?? 0.06) * (0.6 + Math.random() * 0.8),
        r: c.r,
        g: c.g,
        b: c.b,
        drag: opts.drag ?? 2.2,
        gravity: opts.gravity ?? 1.5,
      });
    }
  }

  /** Sparks running around a rectangle's edge, for perfect drops. */
  edgeBurst(x: number, y: number, z: number, w: number, d: number, color: Color | string, count: number) {
    const c = typeof color === 'string' ? this.tmp.set(color).clone() : color;
    for (let i = 0; i < count && this.items.length < MAX; i++) {
      const t = Math.random() * 4;
      const side = Math.floor(t);
      const f = t - side - 0.5;
      const px = side === 0 ? f * w : side === 1 ? w / 2 : side === 2 ? -f * w : -w / 2;
      const pz = side === 0 ? -d / 2 : side === 1 ? f * d : side === 2 ? d / 2 : -f * d;
      const len = Math.hypot(px, pz) || 1;
      const s = 0.6 + Math.random() * 0.8;
      this.items.push({ x: x + px, y, z: z + pz, vx: (px / len) * s, vy: 0.3 + Math.random() * 0.9, vz: (pz / len) * s, life: 0.7 + Math.random() * 0.5, max: 1.2, size: 0.05 + Math.random() * 0.05, r: c.r, g: c.g, b: c.b, drag: 2.6, gravity: 0.8 });
    }
  }

  update(dt: number) {
    let n = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (const p of this.items) {
      this.positions[n * 3] = p.x;
      this.positions[n * 3 + 1] = p.y;
      this.positions[n * 3 + 2] = p.z;
      this.colors[n * 3] = p.r;
      this.colors[n * 3 + 1] = p.g;
      this.colors[n * 3 + 2] = p.b;
      this.sizes[n] = p.size;
      this.alphas[n] = Math.min(1, (p.life / p.max) * 1.8);
      n++;
    }
    this.geometry.setDrawRange(0, n);
    for (const name of ['position', 'color', 'size', 'alpha']) this.geometry.getAttribute(name).needsUpdate = true;
  }

  clear() {
    this.items.length = 0;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
