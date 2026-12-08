import { Button, cn } from '@heroui/react';
import { ArrowLeftRight, Pin, Play, X } from 'lucide-react';
import { Fragment } from 'react';
import { caseId, caseLabel, inverseOf, sameCase } from '../model/cases';
import { shownCell, type SheetEntry, type SheetModel } from '../model/sheet';
import { formatSeconds } from './format';
import { entryFill, STATUS_STYLE } from './status-style';
import type { SheetsPage } from './use-sheets-page';

function CaseRow({ entry, sheet, page }: { entry: SheetEntry; sheet: SheetModel; page: SheetsPage }) {
  const { letters, selected, showDefaults } = page;
  const c = entry.case;
  const cell = shownCell(entry, showDefaults);
  const variants = sheet.usage.get(caseId(c)) ?? [];
  const done = variants.reduce((sum, v) => sum + v.count, 0);
  const speed = variants[0]?.medianDuration;
  const isSelected = selected !== null && sameCase(selected, c);
  const label = caseLabel(letters, c);

  return (
    <li>
      <button
        type="button"
        onClick={() => page.selectCase(c)}
        aria-current={isSelected || undefined}
        aria-label={`${label}, ${STATUS_STYLE[entry.status].title}`}
        className={cn(
          'flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors active:bg-content2',
          isSelected ? 'bg-content2 ring-1 ring-primary/50' : 'bg-content1'
        )}
      >
        <span className={cn('w-1 self-stretch shrink-0 rounded-full', entryFill(entry, showDefaults))} aria-hidden />
        <span className="w-9 shrink-0 font-mono text-lg font-extrabold">{label}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={cn('break-words font-mono text-[13px] leading-snug', entry.status === 'unseen' && 'text-default-500', !cell && 'text-default-400')}>
            {cell?.alg ?? '—'}
          </span>
          {entry.status === 'changed' && entry.defaultAlg && (
            <span className="break-words font-mono text-[12px] leading-snug text-default-400">
              <span className="mr-1.5 font-sans text-[11px] font-semibold">Default</span>
              {entry.defaultAlg}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 font-mono text-[11px] text-default-500">
          <span className="flex items-center gap-1">
            {cell?.source === 'pinned' && <Pin className="h-3 w-3" aria-label="Pinned" />}
            {cell?.inverted && <ArrowLeftRight className="h-3 w-3" aria-label={`Inverse of ${caseLabel(letters, inverseOf(c))}`} />}
            {done > 0 && <span>{done}×</span>}
          </span>
          {speed != null && <span>{formatSeconds(speed)}</span>}
        </span>
      </button>
    </li>
  );
}

/** The listed cases, under a heading that trains them. A status list is split by first letter. */
export default function CaseList({ sheet, page }: { sheet: SheetModel; page: SheetsPage }) {
  const { listed, listName, filter, letters } = page;

  return (
    <section className="flex flex-col gap-2" aria-label={listName}>
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className="flex items-center gap-1.5 text-[17px] font-bold">
          {listName} <span className="font-mono text-default-400">{listed.length}</span>
          {filter && (
            <button type="button" aria-label="Show all cases" onClick={() => page.setFilter(null)} className="flex h-7 w-7 items-center justify-center rounded-full text-default-500 active:bg-content2">
              <X className="h-4 w-4" />
            </button>
          )}
        </h2>
        <Button
          size="sm"
          color="primary"
          radius="full"
          className="font-semibold"
          isDisabled={listed.length === 0}
          startContent={<Play className="h-3.5 w-3.5 fill-current" />}
          onPress={page.trainListed}
        >
          Train
        </Button>
      </div>
      {listed.length === 0 ? (
        <p className="px-1 py-6 text-center text-sm text-default-400">None</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {listed.map((entry, i) => (
            <Fragment key={caseId(entry.case)}>
              {filter && entry.case.first !== listed[i - 1]?.case.first && (
                <li className="px-1 pt-2 font-mono text-[13px] font-bold text-default-500" aria-hidden>
                  {letters[entry.case.first]}
                </li>
              )}
              <CaseRow entry={entry} sheet={sheet} page={page} />
            </Fragment>
          ))}
        </ul>
      )}
    </section>
  );
}
