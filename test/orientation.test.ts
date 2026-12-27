import { expect, test } from 'bun:test';
import { cube3x3x3 } from 'cubing/puzzles';
import { orientations } from '@/lib/cube/orientation';
import { FACES } from '@/lib/cube/stickers';

test('all 24 grips have unique top/front pairs and four fronts per top', () => {
  expect(orientations[0]).toMatchObject({ top: 'U', front: 'F', rotation: '' });
  expect(new Set(orientations.map(o => o.top + o.front)).size).toBe(24);
  for (const face of FACES) expect(orientations.filter(o => o.top === face)).toHaveLength(4);
});

test('yellow top, red front maps physical turns and preserves timing', () => {
  const grip = orientations.find(o => o.top === 'D' && o.front === 'R')!;
  expect(grip.move({ move: "D'", step: 6, cubeTimestamp: 121 })).toEqual({ move: "U'", step: 6, cubeTimestamp: 121 });
  expect(grip.move({ move: 'R2' }).move).toBe('F2');
  expect(grip.frame.of('R')).toBe('F');
});

test('smart cube snapshots, recorded turns and display agree in every orientation', async () => {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const moves = "U R2 F' D L B2 U' F".split(' ');
  const raw = solved.applyAlg(moves.join(' '));
  for (const grip of orientations) {
    const mapped = moves.map(move => grip.move({ move }).move).join(' ');
    expect(grip.pattern(solved).patternData).toEqual(solved.patternData);
    expect(grip.pattern(raw).patternData).toEqual(solved.applyAlg(mapped).patternData);
    expect(raw.applyAlg(grip.rotation).patternData).toEqual(solved.applyAlg(grip.rotation).applyAlg(mapped).patternData);
  }
});
