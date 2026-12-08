import { cn } from '@heroui/react';
import type { Sticker } from '@/lib/cube/stickers';
import { caseId, caseLabel, sameCase, type Case } from '../model/cases';
import { targetsByLetter } from '../model/sets';
import type { ResolvedSheet } from '../model/sheet';
import { STATUS_STYLE, entryFill } from './status-style';
import type { SheetsPage } from './use-sheets-page';

/**
 * The whole sheet at a glance, laid out like the spreadsheet: first letters
 * across the top, second letters down the side, one square per case.
 */
export default function SheetMatrix({ page, resolved, className }: { page: SheetsPage; resolved: ResolvedSheet; className?: string }) {
  const { set, letters, first, filter, selected, showDefaults } = page;
  const targets = targetsByLetter(set, letters);
  const column = (sticker: Sticker) => !filter && sticker === first && 'bg-primary/15';

  return (
    <div
      role="grid"
      aria-label="Sheet overview"
      className={cn('grid font-mono text-[10px] font-bold leading-none text-default-500 md:text-[11px]', className)}
      style={{ gridTemplateColumns: `1.1em repeat(${targets.length}, minmax(0, 1fr))` }}
    >
      <span aria-hidden />
      {targets.map(sticker => (
        <button
          key={sticker}
          type="button"
          role="columnheader"
          aria-label={`Cases starting with ${letters[sticker]}`}
          aria-pressed={!filter && sticker === first}
          onClick={() => page.selectFirst(sticker)}
          className={cn('flex aspect-square items-end justify-center rounded-t-[4px] pb-0.5', column(sticker) ? 'bg-primary/15 text-primary' : 'active:text-foreground')}
        >
          {letters[sticker]}
        </button>
      ))}
      {targets.map(second => (
        <div key={second} role="row" className="contents">
          <span role="rowheader" className="flex items-center justify-start">
            {letters[second]}
          </span>
          {targets.map(f => {
            const c: Case = { first: f, second };
            const entry = resolved.get(caseId(c));
            if (!entry) return <span key={f} className={cn(column(f))} aria-hidden />;
            const label = caseLabel(letters, c);
            const isSelected = selected !== null && sameCase(selected, c);
            return (
              <span key={f} className={cn('p-[1px]', column(f))}>
                <button
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={`${label}, ${STATUS_STYLE[entry.status].title}`}
                  title={`${label} · ${entry.cell?.alg ?? 'No alg'}`}
                  onClick={() => page.selectCase(c)}
                  className={cn(
                    'block aspect-square w-full rounded-[3px] transition-[transform,opacity] active:scale-90',
                    entryFill(entry, showDefaults),
                    filter && entry.status !== filter && 'opacity-15',
                    isSelected && 'ring-2 ring-foreground ring-offset-1 ring-offset-content1'
                  )}
                />
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
