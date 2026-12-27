import type { Face } from './stickers';

export const FACE_COLOR: Record<Face, { name: string; tint: string; solid: string; ink: string }> = {
  U: { name: 'White', tint: 'rgba(161, 161, 170, 0.16)', solid: '#ffffff', ink: '#18181b' },
  F: { name: 'Green', tint: 'rgba(34, 197, 94, 0.22)', solid: '#16a34a', ink: '#ffffff' },
  R: { name: 'Red', tint: 'rgba(239, 68, 68, 0.22)', solid: '#dc2626', ink: '#ffffff' },
  B: { name: 'Blue', tint: 'rgba(59, 130, 246, 0.22)', solid: '#2563eb', ink: '#ffffff' },
  L: { name: 'Orange', tint: 'rgba(249, 115, 22, 0.24)', solid: '#ea580c', ink: '#ffffff' },
  D: { name: 'Yellow', tint: 'rgba(250, 204, 21, 0.3)', solid: '#facc15', ink: '#18181b' },
};
