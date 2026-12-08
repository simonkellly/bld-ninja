import type { Letters } from '@/lib/cube/letter-scheme';
import { samePiece, STICKERS, type PieceType, type Sticker } from '@/lib/cube/stickers';

export const ALG_SETS = ['UFR Corners', 'UF Edges'] as const;
export type AlgSet = (typeof ALG_SETS)[number];

type SetInfo = { piece: PieceType; buffer: Sticker; name: string };

export const SET_INFO: Record<AlgSet, SetInfo> = {
  'UFR Corners': { piece: 'corner', buffer: 'UFR', name: 'Corners' },
  'UF Edges': { piece: 'edge', buffer: 'UF', name: 'Edges' },
};

/** The stickers a set's cases target: every sticker of its piece type off the buffer piece. */
export const targetsOf = (set: AlgSet) => STICKERS[SET_INFO[set].piece].filter(s => !samePiece(s, SET_INFO[set].buffer));

/** The set's targets ordered by their letters, the order a sheet in that scheme reads in. */
export const targetsByLetter = (set: AlgSet, letters: Letters) =>
  [...targetsOf(set)].sort((a, b) => letters[a].localeCompare(letters[b]));
