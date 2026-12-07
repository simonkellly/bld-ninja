import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';

const SIZE = 256;

/**
 * The top face of a waiting block: a line of light running around its edge
 * that burns down while the block is in line with the tower.
 */
export class FuseFace {
  readonly texture: CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private key = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearFilter;
    this.texture.anisotropy = 4;
  }

  /**
   * Redraws only when the visible fuse changes.
   * @param aspect the face's width / depth, so corners stay round on a sliced block.
   * @param fuse 1 when the block appears, 0 once it starts sliding.
   */
  draw(aspect: number, fuse: number) {
    const key = `${aspect.toFixed(3)}|${Math.round(fuse * 200)}`;
    if (key === this.key) return;
    this.key = key;
    const { ctx } = this;
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (fuse <= 0) {
      this.texture.needsUpdate = true;
      return;
    }
    // The texture is stretched over the face, so draw in a squashed frame to keep shapes true.
    const sx = aspect >= 1 ? 1 / aspect : 1;
    const sy = aspect >= 1 ? 1 : aspect;
    ctx.save();
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.scale(sx, sy);
    const w = ((SIZE / 2) * 0.84) / sx;
    const h = ((SIZE / 2) * 0.84) / sy;
    const r = Math.min(w, h) * 0.14;
    // Starts at the top centre and runs clockwise.
    const path = new Path2D();
    path.moveTo(0, -h);
    path.lineTo(w - r, -h);
    path.arcTo(w, -h, w, -h + r, r);
    path.lineTo(w, h - r);
    path.arcTo(w, h, w - r, h, r);
    path.lineTo(-w + r, h);
    path.arcTo(-w, h, -w, h - r, r);
    path.lineTo(-w, -h + r);
    path.arcTo(-w, -h, -w + r, -h, r);
    path.closePath();
    const perimeter = 4 * (w + h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 5;
    ctx.stroke(path);
    ctx.setLineDash([perimeter * fuse, perimeter]);
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = fuse < 0.25 ? '#ffe2b8' : '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke(path);
    ctx.restore();
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}
