import { Color } from 'three';

/**
 * The tower's colour climbs through the hue wheel a few degrees a floor, so
 * every run paints its own gradient.
 */
export const START_HUES = [330, 195, 45, 265, 150];
const HUE_STEP = 5;

/** Candy-bright: high saturation, a gentle lightness ripple so neighbouring floors stay distinct. */
export function blockColor(startHue: number, floor: number, out = new Color()) {
  const hue = (((startHue + floor * HUE_STEP) % 360) + 360) % 360;
  const light = 0.6 + Math.sin(floor * 0.9) * 0.03;
  return out.setHSL(hue / 360, 0.88, light, 'srgb');
}

/**
 * The sky the tower climbs through: morning at the ground, golden hour,
 * dusk, night, and finally open space. Each stop is the colour set at that
 * height in floors; the sky blends between them as the tower rises.
 */
type SkyStop = { at: number; top: string; mid: string; bottom: string; sun: string; cloud: string; shade: string; haze: string };

const STOPS: SkyStop[] = [
  { at: 0, top: '#0f8cff', mid: '#4fc9ff', bottom: '#bff1ff', sun: '#fffbe6', cloud: '#ffffff', shade: '#a9b8ff', haze: '#d4f3ff' },
  { at: 16, top: '#4f63ff', mid: '#ff8fcf', bottom: '#ffd27a', sun: '#fff0c4', cloud: '#fff4f8', shade: '#e39ad8', haze: '#ffc9df' },
  { at: 32, top: '#4523c4', mid: '#b04ee6', bottom: '#ff7ab4', sun: '#ffd0f0', cloud: '#ffe0f4', shade: '#a86ad8', haze: '#e58ad0' },
  { at: 48, top: '#1b1272', mid: '#4a2db0', bottom: '#b24fe0', sun: '#f0e4ff', cloud: '#c9b8ff', shade: '#5a3cb0', haze: '#7a50d0' },
  { at: 68, top: '#0c0838', mid: '#2a1980', bottom: '#6a2fc0', sun: '#e4d8ff', cloud: '#8e78e0', shade: '#2e1d78', haze: '#4a2e9e' },
];

export type Sky = { top: Color; mid: Color; bottom: Color; sun: Color; cloud: Color; shade: Color; haze: Color; night: number; space: number };

export const newSky = (): Sky => ({ top: new Color(), mid: new Color(), bottom: new Color(), sun: new Color(), cloud: new Color(), shade: new Color(), haze: new Color(), night: 0, space: 0 });

const a = new Color();
const b = new Color();

export function skyAt(height: number, sky: Sky) {
  let i = 0;
  while (i < STOPS.length - 2 && height > STOPS[i + 1].at) i++;
  const from = STOPS[i];
  const to = STOPS[i + 1];
  const k = Math.min(1, Math.max(0, (height - from.at) / (to.at - from.at)));
  const s = k * k * (3 - 2 * k);
  for (const key of ['top', 'mid', 'bottom', 'sun', 'cloud', 'shade', 'haze'] as const) {
    sky[key].copy(a.set(from[key])).lerp(b.set(to[key]), s);
  }
  sky.night = Math.min(1, Math.max(0, (height - 36) / 14));
  sky.space = Math.min(1, Math.max(0, (height - 56) / 16));
  return sky;
}
