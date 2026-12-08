import { DataTexture, RGBAFormat } from 'three';

/**
 * A soft contact shadow: white with an alpha that fades from the middle out,
 * either round or a rounded square (for the foot of a square tower). `inner`
 * is how far out (0–1) it stays fully dark before fading.
 */
export function shadowTexture(shape: 'round' | 'square' = 'round', inner = 0, size = 64) {
  const data = new Uint8Array(size * size * 4);
  const power = shape === 'square' ? 4 : 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = Math.abs((x + 0.5) / size - 0.5) * 2;
      const v = Math.abs((y + 0.5) / size - 0.5) * 2;
      const d = (u ** power + v ** power) ** (1 / power);
      const a = Math.min(1, Math.max(0, (1 - d) / (1 - inner)));
      data.set([255, 255, 255, Math.round(255 * a * a * (3 - 2 * a))], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}
