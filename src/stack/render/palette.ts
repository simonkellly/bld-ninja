import { Color } from 'three';

/**
 * The tower's colour climbs through the hue wheel a few degrees a floor, so
 * every run paints its own gradient.
 */
export const START_HUES = [330, 195, 28, 265, 160];
const HUE_STEP = 5;

/** Bright but soft, like painted plastic, with a lightness ripple so neighbouring floors stay distinct. */
export function blockColor(startHue: number, floor: number, out = new Color()) {
  const hue = (((startHue + floor * HUE_STEP) % 360) + 360) % 360;
  const light = 0.63 + Math.sin(floor * 0.9) * 0.03;
  return out.setHSL(hue / 360, 0.78, light, 'srgb');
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
