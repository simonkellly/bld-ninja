import { cn } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { useRef, useState } from 'react';
import { PRESETS, schemeProblems, type Preset } from '@/lib/cube/letter-scheme';
import { chooseScheme, LetterSchemeStore, setLetter, useLetters } from '@/lib/cube/letter-scheme-store';
import { FACE_STICKERS, pieceTypeOf, samePiece, type Face, type Sticker } from '@/lib/cube/stickers';
import Segmented from '@/mobile/components/segmented';
import { ALG_SETS, SET_INFO } from '../model/sets';

/** Faces in the order the unfolded cube reads, with where each sits (in face units). */
const NET: readonly { face: Face; col: number; row: number }[] = [
  { face: 'U', col: 1, row: 0 },
  { face: 'L', col: 0, row: 1 },
  { face: 'F', col: 1, row: 1 },
  { face: 'R', col: 2, row: 1 },
  { face: 'B', col: 3, row: 1 },
  { face: 'D', col: 1, row: 2 },
];

/** Grid spots of a face's stickers, clockwise from the top-left, matching `FACE_STICKERS`. */
const CORNER_SPOTS = [[0, 0], [0, 2], [2, 2], [2, 0]] as const;
const EDGE_SPOTS = [[0, 1], [1, 2], [2, 1], [1, 0]] as const;

/** Standard colour scheme: white top, green front. */
const FACE_COLOR: Record<Face, { tint: string; solid: string; ink: string }> = {
  U: { tint: 'rgba(161, 161, 170, 0.16)', solid: '#ffffff', ink: '#18181b' },
  F: { tint: 'rgba(34, 197, 94, 0.22)', solid: '#16a34a', ink: '#ffffff' },
  R: { tint: 'rgba(239, 68, 68, 0.22)', solid: '#dc2626', ink: '#ffffff' },
  B: { tint: 'rgba(59, 130, 246, 0.22)', solid: '#2563eb', ink: '#ffffff' },
  L: { tint: 'rgba(249, 115, 22, 0.24)', solid: '#ea580c', ink: '#ffffff' },
  D: { tint: 'rgba(250, 204, 21, 0.3)', solid: '#facc15', ink: '#18181b' },
};

const NET_ORDER: readonly Sticker[] = NET.flatMap(({ face }) => [...FACE_STICKERS[face].corners, ...FACE_STICKERS[face].edges]);
const BUFFERS = ALG_SETS.map(set => SET_INFO[set].buffer);
const isOnBuffer = (sticker: Sticker) => BUFFERS.some(buffer => samePiece(buffer, sticker));

/** Pick a preset or type letters straight onto an unfolded cube. */
export default function LetterSchemeEditor() {
  const scheme = useStore(LetterSchemeStore, state => state.scheme);
  const letters = useLetters();
  const problems = schemeProblems(letters);
  const flagged = new Set(problems.flatMap(p => p.stickers));
  const [focused, setFocused] = useState<Sticker | null>(null);
  const inputs = useRef(new Map<Sticker, HTMLInputElement>());

  /** After a letter is typed, move on to the next sticker of the same kind. */
  const advanceFrom = (sticker: Sticker) => {
    const sameKind = NET_ORDER.filter(s => pieceTypeOf(s) === pieceTypeOf(sticker));
    inputs.current.get(sameKind[sameKind.indexOf(sticker) + 1])?.focus();
  };

  return (
    <div className="flex flex-col gap-4">
      <Segmented<Preset | 'Custom'>
        label="Letter scheme"
        value={scheme}
        onChange={chooseScheme}
        options={[...PRESETS, 'Custom']}
      />

      <div className="grid grid-cols-12 gap-[3px]" style={{ gridTemplateRows: 'repeat(9, minmax(0, 1fr))' }} aria-label="Unfolded cube">
        {NET.map(({ face, col, row }) => {
          const color = FACE_COLOR[face];
          const place = (r: number, c: number) => ({ gridRow: row * 3 + r + 1, gridColumn: col * 3 + c + 1 });
          const stickers = [
            ...FACE_STICKERS[face].corners.map((s, i) => [s, CORNER_SPOTS[i]] as const),
            ...FACE_STICKERS[face].edges.map((s, i) => [s, EDGE_SPOTS[i]] as const),
          ];
          return [
            <span
              key={face}
              aria-hidden
              className="flex aspect-square items-center justify-center rounded-md text-xs font-extrabold ring-1 ring-black/10"
              style={{ ...place(1, 1), background: color.solid, color: color.ink }}
            >
              {face}
            </span>,
            ...stickers.map(([sticker, [r, c]]) => (
              <input
                key={sticker}
                ref={el => {
                  if (el) inputs.current.set(sticker, el);
                  else inputs.current.delete(sticker);
                }}
                aria-label={`${sticker}${isOnBuffer(sticker) ? ' (buffer)' : ''}`}
                title={sticker}
                value={letters[sticker]}
                onFocus={event => {
                  setFocused(sticker);
                  event.currentTarget.select();
                }}
                onBlur={() => setFocused(current => (current === sticker ? null : current))}
                onChange={event => {
                  const typed = [...event.currentTarget.value.trim()].at(-1)?.toLocaleUpperCase() ?? '';
                  setLetter(sticker, typed);
                  if (typed) advanceFrom(sticker);
                }}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck="false"
                enterKeyHint="next"
                className={cn(
                  'aspect-square w-full min-w-0 p-0 text-center font-mono text-[15px] font-bold text-foreground outline-none transition-shadow md:text-lg',
                  pieceTypeOf(sticker) === 'corner' ? 'rounded-lg' : 'rounded-[4px]',
                  isOnBuffer(sticker) && 'border border-dashed border-default-500',
                  flagged.has(sticker) && 'ring-2 ring-danger',
                  'focus:ring-2 focus:ring-primary'
                )}
                style={{ ...place(r, c), background: color.tint }}
              />
            )),
          ];
        })}
      </div>

      <p className="min-h-[1.25rem] text-center font-mono text-sm font-semibold text-default-500" aria-live="polite">
        {focused && `${focused}${isOnBuffer(focused) ? ' · buffer' : ''}`}
      </p>

      {problems.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-[14px] bg-danger/10 px-3 py-2.5 text-[13px] text-danger-600" aria-label="Letter scheme problems">
          {problems.map(({ type, letter, stickers }) => (
            <li key={`${type}${letter}`}>
              {letter
                ? `${type === 'corner' ? 'Corners' : 'Edges'}: ${letter} is on ${stickers.join(', ')}`
                : `${type === 'corner' ? 'Corners' : 'Edges'}: ${stickers.join(', ')} ${stickers.length === 1 ? 'has' : 'have'} no letter`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
