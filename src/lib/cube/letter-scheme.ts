import { FACE_STICKERS, PIECE_TYPES, STICKERS, type Face, type PieceType, type Sticker } from './stickers';

/** The letter a solver gives each sticker. Corners and edges are lettered independently. */
export type Letters = Readonly<Record<Sticker, string>>;

export const PRESETS = ['UFRBLD', 'Speffz'] as const;
export type Preset = (typeof PRESETS)[number];

/** Letters A–X handed out face by face, each face's stickers clockwise from the top-left. */
function lettersInFaceOrder(faceOrder: readonly Face[]): Letters {
  const letters: Partial<Record<Sticker, string>> = {};
  for (const type of ['corners', 'edges'] as const) {
    faceOrder.forEach((face, faceIdx) => {
      FACE_STICKERS[face][type].forEach((sticker, i) => {
        letters[sticker] = String.fromCharCode(65 + faceIdx * 4 + i);
      });
    });
  }
  return letters as Letters;
}

export const PRESET_LETTERS: Record<Preset, Letters> = {
  UFRBLD: lettersInFaceOrder(['U', 'F', 'R', 'B', 'L', 'D']),
  Speffz: lettersInFaceOrder(['U', 'L', 'F', 'R', 'B', 'D']),
};

/**
 * The letters trainer attempts are stored under. They predate letter schemes,
 * so they stay fixed whatever scheme the solver displays.
 */
export const STORAGE_LETTERS = PRESET_LETTERS.UFRBLD;

export function stickerForLetter(letters: Letters, type: PieceType, letter: string): Sticker | undefined {
  return STICKERS[type].find(sticker => letters[sticker] === letter);
}

export type SchemeProblem = { type: PieceType; letter: string; stickers: Sticker[] };

/** Letters missing or shared by more than one sticker of the same piece type. */
export function schemeProblems(letters: Letters): SchemeProblem[] {
  return PIECE_TYPES.flatMap(type => {
    const byLetter = new Map<string, Sticker[]>();
    for (const sticker of STICKERS[type]) {
      const letter = letters[sticker].trim();
      byLetter.set(letter, [...(byLetter.get(letter) ?? []), sticker]);
    }
    return [...byLetter]
      .filter(([letter, stickers]) => letter === '' || stickers.length > 1)
      .map(([letter, stickers]) => ({ type, letter, stickers }));
  });
}
