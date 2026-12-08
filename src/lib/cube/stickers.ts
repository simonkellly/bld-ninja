/**
 * The 24 corner and 24 edge stickers a blindfolded solver letters, named the
 * way letter schemes and alg sheets name them: the sticker's own face first,
 * then the piece's other faces, U/D before F/B before R/L (UBL, FUL, RDB, BR).
 */

export const FACES = ['U', 'F', 'R', 'B', 'L', 'D'] as const;
export type Face = (typeof FACES)[number];

/**
 * Each face's stickers clockwise from the top-left, as the face appears on an
 * unfolded cube (U above F, D below it, L F R B around the middle). Corners
 * sit at the grid's corners, edges between them: top, right, bottom, left.
 */
export const FACE_STICKERS = {
  U: { corners: ['UBL', 'UBR', 'UFR', 'UFL'], edges: ['UB', 'UR', 'UF', 'UL'] },
  F: { corners: ['FUL', 'FUR', 'FDR', 'FDL'], edges: ['FU', 'FR', 'FD', 'FL'] },
  R: { corners: ['RUF', 'RUB', 'RDB', 'RDF'], edges: ['RU', 'RB', 'RD', 'RF'] },
  B: { corners: ['BUR', 'BUL', 'BDL', 'BDR'], edges: ['BU', 'BL', 'BD', 'BR'] },
  L: { corners: ['LUB', 'LUF', 'LDF', 'LDB'], edges: ['LU', 'LF', 'LD', 'LB'] },
  D: { corners: ['DFL', 'DFR', 'DBR', 'DBL'], edges: ['DF', 'DR', 'DB', 'DL'] },
} as const;

export type CornerSticker = (typeof FACE_STICKERS)[Face]['corners'][number];
export type EdgeSticker = (typeof FACE_STICKERS)[Face]['edges'][number];
export type Sticker = CornerSticker | EdgeSticker;

export const PIECE_TYPES = ['corner', 'edge'] as const;
export type PieceType = (typeof PIECE_TYPES)[number];

export const CORNER_STICKERS: readonly CornerSticker[] = FACES.flatMap(face => FACE_STICKERS[face].corners);
export const EDGE_STICKERS: readonly EdgeSticker[] = FACES.flatMap(face => FACE_STICKERS[face].edges);

/** Every sticker of a piece type, face by face in U F R B L D order. */
export const STICKERS: Record<PieceType, readonly Sticker[]> = { corner: CORNER_STICKERS, edge: EDGE_STICKERS };

export const pieceTypeOf = (sticker: Sticker): PieceType => (sticker.length === 3 ? 'corner' : 'edge');

/** Whether two stickers belong to the same piece (UFR, FUR and RUF do). */
export const samePiece = (a: Sticker, b: Sticker) => a.length === b.length && [...a].sort().join('') === [...b].sort().join('');

const ALL_STICKERS = new Set<string>([...CORNER_STICKERS, ...EDGE_STICKERS]);
export const isSticker = (value: string): value is Sticker => ALL_STICKERS.has(value);

const AXIS_ORDER = 'UDFBRL';

/** The canonical name of the sticker on `face` of the piece touching `faces`, in any order. */
export function stickerOnFace(face: string, faces: string): Sticker | undefined {
  const others = [...faces].filter(f => f !== face).sort((a, b) => AXIS_ORDER.indexOf(a) - AXIS_ORDER.indexOf(b));
  const name = face + others.join('');
  return isSticker(name) ? name : undefined;
}
