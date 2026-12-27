import { Store, useStore } from '@tanstack/react-store';
import type { CubeMoveEvent } from 'btcube-web';
import type { KPattern } from 'cubing/kpuzzle';
import { persistStore, readStorage } from '@/lib/storage';
import { rotatedFrame } from './face-turns';
import { possibleRotations } from './rotations';
import { FACES } from './stickers';

// Positions are relative to the solver. Physical faces use the smart cube's white-up, green-front frame.
export const orientations = ['', ...possibleRotations].map(rotation => {
  const frame = rotatedFrame(rotation);
  const position = new Map<string, string>(FACES.map(face => [frame.of(face), face]));
  return {
    rotation,
    frame,
    top: frame.of('U'),
    front: frame.of('F'),
    move(event: CubeMoveEvent) {
      const face = position.get(event.move[0]);
      if (!face || face === event.move[0]) return event;
      return { ...event, move: face + event.move.slice(1) };
    },
    pattern(raw: KPattern) {
      if (!rotation) return raw;
      // Change basis so solved stays solved and applying a mapped turn commutes with conversion.
      const turn = raw.kpuzzle.algToTransformation(rotation);
      return turn.invert().applyTransformation(raw.experimentalToTransformation()!)
        .applyTransformation(turn).toKPattern();
    },
  };
});

const key = 'bldninja.orientation';
const saved = readStorage(key, '');
export const OrientationStore = new Store(orientations.find(o => o.rotation === saved) ?? orientations[0]);
persistStore(OrientationStore, key, o => o.rotation);
export const useOrientation = () => useStore(OrientationStore, o => o);
