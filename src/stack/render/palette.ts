import { Color } from 'three';

/**
 * The tower is painted from a small set of candy colours, equally bright so
 * none jumps out. Each floor draws a colour that differs from the two below
 * it, from a shuffled bag so every colour comes round evenly, and every
 * milestone floor is pearl.
 */
const CANDY = ['#ff6fae', '#ff8a66', '#ffc93c', '#5bd99c', '#4dbdff', '#a68bff', '#ff9f43'];
const PEARL = '#fff3f6';

export class BlockPalette {
  private readonly order: number[] = [];
  private bag: number[] = [];
  private seed = 1;

  constructor(seed = Math.random()) {
    this.reseed(seed);
  }

  /** Starts a new sequence: each run gets its own. */
  reseed(seed = Math.random()) {
    this.seed = Math.floor(seed * 2 ** 31) || 1;
    this.order.length = 0;
    this.bag = [];
  }

  /** Whether a floor is a milestone floor (every `milestone`th height). */
  static isMilestone(floor: number, milestone: number) {
    return floor >= 0 && (floor + 1) % milestone === 0;
  }

  /** The colour of a floor; floor -1 is the plinth under the tower. */
  color(floor: number, milestone: number, out = new Color()) {
    if (BlockPalette.isMilestone(floor, milestone)) return out.set(PEARL);
    const index = floor + 1;
    while (this.order.length <= index) this.order.push(this.draw());
    return out.set(CANDY[this.order[index]]);
  }

  private draw() {
    const recent = this.order.slice(-2);
    if (this.bag.length < 3) this.bag.push(...this.shuffled());
    const pick = this.bag.findIndex(c => !recent.includes(c));
    return this.bag.splice(Math.max(0, pick), 1)[0];
  }

  private shuffled() {
    const colors = CANDY.map((_, i) => i);
    for (let i = colors.length - 1; i > 0; i--) {
      this.seed = (Math.imul(this.seed, 48271) >>> 0) % 2147483647;
      const j = this.seed % (i + 1);
      [colors[i], colors[j]] = [colors[j], colors[i]];
    }
    return colors;
  }
}

/**
 * The sky the tower climbs through: a bright show-day morning, a candy
 * sunset, a violet dusk, then a starry night. Each stop is the palette at
 * that height in floors; the world blends between them as the tower rises.
 */
type SkyStop = { at: number; top: string; mid: string; bottom: string; sun: string; cloud: string; shade: string; haze: string; light: string };

const STOPS: SkyStop[] = [
  { at: 0, top: '#1c8dff', mid: '#4cc6ff', bottom: '#c4f0ff', sun: '#fffbe8', cloud: '#ffffff', shade: '#b4c4f2', haze: '#bfe9ff', light: '#fff6e6' },
  { at: 18, top: '#3f6dff', mid: '#ff9ccf', bottom: '#ffdc94', sun: '#fff0c8', cloud: '#fff6f8', shade: '#e6a6d8', haze: '#ffcfe0', light: '#ffe6cf' },
  { at: 36, top: '#3a27b8', mid: '#a95ae0', bottom: '#ff8fbd', sun: '#ffd6ef', cloud: '#f7e4ff', shade: '#a77bd8', haze: '#d79ae0', light: '#f2d8ff' },
  { at: 54, top: '#120c52', mid: '#3a2a9a', bottom: '#8a4fd0', sun: '#eee6ff', cloud: '#b7a8f0', shade: '#4a3a9c', haze: '#5f45b0', light: '#c9c0ff' },
  { at: 74, top: '#070424', mid: '#1c1366', bottom: '#4a2a9a', sun: '#e2d8ff', cloud: '#7d6cd0', shade: '#261a6a', haze: '#33247e', light: '#a99cf0' },
];

export type Sky = { top: Color; mid: Color; bottom: Color; sun: Color; cloud: Color; shade: Color; haze: Color; light: Color; night: number };

export const newSky = (): Sky => ({ top: new Color(), mid: new Color(), bottom: new Color(), sun: new Color(), cloud: new Color(), shade: new Color(), haze: new Color(), light: new Color(), night: 0 });

const a = new Color();
const b = new Color();
const KEYS = ['top', 'mid', 'bottom', 'sun', 'cloud', 'shade', 'haze', 'light'] as const;

export function skyAt(height: number, sky: Sky) {
  let i = 0;
  while (i < STOPS.length - 2 && height > STOPS[i + 1].at) i++;
  const from = STOPS[i];
  const to = STOPS[i + 1];
  const k = Math.min(1, Math.max(0, (height - from.at) / (to.at - from.at)));
  const s = k * k * (3 - 2 * k);
  for (const key of KEYS) sky[key].copy(a.set(from[key])).lerp(b.set(to[key]), s);
  sky.night = Math.min(1, Math.max(0, (height - 44) / 18));
  return sky;
}
