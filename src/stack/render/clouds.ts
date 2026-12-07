import { CanvasTexture, Color, Group, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three';

type Cloud = { sprite: Sprite; material: SpriteMaterial; layer: number; y: number; x: number; depth: number; speed: number; width: number };

const LAYERS = [0.35, 0.6, 0.82];
const COUNT = 16;
const RANGE = 14;

/**
 * Puffy painted clouds drifting past the tower in three layers. Each layer
 * slides down at its own rate as the camera climbs, so the sky has depth.
 */
export class CloudLayer {
  readonly group = new Group();
  private readonly clouds: Cloud[] = [];
  private readonly textures: CanvasTexture[];

  constructor() {
    this.textures = [0, 1, 2].map(seed => makeCloudTexture(seed));
    for (let i = 0; i < COUNT; i++) {
      const layer = i % 3;
      const material = new SpriteMaterial({ map: this.textures[i % 3], transparent: true, depthWrite: false, fog: true });
      const sprite = new Sprite(material);
      sprite.renderOrder = -1;
      this.group.add(sprite);
      this.clouds.push({
        sprite,
        material,
        layer,
        y: (i / COUNT) * RANGE - RANGE / 2 + Math.random() * 0.8,
        x: (Math.random() - 0.5) * 7,
        depth: 4 + layer * 6 + Math.random() * 3,
        speed: (0.05 + Math.random() * 0.06) * (i % 2 ? 1 : -1),
        width: (1.3 + Math.random() * 1.2) * (1 - layer * 0.18),
      });
    }
  }

  update(dt: number, camY: number, lateral: Vector3, back: Vector3, light: Color, shade: Color, fade: number) {
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 4) c.x = -4;
      if (c.x < -4) c.x = 4;
      const rel = c.y - camY * (1 - LAYERS[c.layer]);
      const wrapped = ((((rel + RANGE / 2) % RANGE) + RANGE) % RANGE) - RANGE / 2;
      c.sprite.position.set(0, camY + wrapped, 0).addScaledVector(lateral, c.x).addScaledVector(back, c.depth);
      c.sprite.scale.set(c.width, c.width * 0.5, 1);
      c.material.color.copy(light).lerp(shade, c.layer * 0.1);
      c.material.opacity = (0.92 - c.layer * 0.12) * fade;
    }
  }

  dispose() {
    for (const c of this.clouds) c.material.dispose();
    for (const t of this.textures) t.dispose();
  }
}

/** A cartoon cumulus: overlapping puffs, bright on top, softly shaded underneath. */
function makeCloudTexture(seed: number) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  // Big puffs along a gentle arch on top, smaller ones rounding off the base, all inside the canvas.
  const puffs: [number, number, number][] = [];
  const n = 5 + Math.floor(rand() * 2);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const r = 38 + Math.sin(t * Math.PI) * 36 + rand() * 10;
    puffs.push([96 + t * (w - 192), h * 0.6 - Math.sin(t * Math.PI) * 34 - rand() * 10, r]);
  }
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    puffs.push([110 + t * (w - 220), h * 0.7 + rand() * 6, 30 + rand() * 8]);
  }
  const shape = () => {
    ctx.beginPath();
    for (const [x, y, r] of puffs) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  };
  // Soft shadow pass, then the lit body clipped to the same shape.
  ctx.save();
  ctx.filter = 'blur(6px)';
  ctx.fillStyle = 'rgba(120,130,200,0.28)';
  ctx.translate(0, 6);
  shape();
  ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.92);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.6, '#fbfbff');
  g.addColorStop(1, '#dfe3fb');
  ctx.fillStyle = g;
  shape();
  ctx.fill();
  // A highlight along the tops of the puffs.
  ctx.save();
  shape();
  ctx.clip();
  for (const [x, y, r] of puffs) {
    const hl = ctx.createRadialGradient(x - r * 0.3, y - r * 0.45, 2, x - r * 0.3, y - r * 0.45, r * 0.9);
    hl.addColorStop(0, 'rgba(255,255,255,0.9)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
  }
  ctx.restore();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
