import { Button, cn, Input } from '@heroui/react';
import { ArrowLeftRight, Check, PinOff, Play } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import DrawScramble from '@/components/shared/draw-scramble';
import { haptics } from '@/lib/platform';
import { caseId, caseLabel, inverseOf, sameCase, type Case } from '../model/cases';
import { SET_INFO } from '../model/sets';
import type { SheetEntry, SheetModel } from '../model/sheet';
import { movesOf } from '../model/usage';
import { clearPick, pickAlg, useIdentifier } from '../use-sheet';
import { formatAgo, formatSeconds } from './format';
import { STATUS_STYLE } from './status-style';
import type { SheetsPage } from './use-sheets-page';

/** "UFR → UBL → UBR": the stickers a case cycles, starting from the buffer. */
export const caseStickers = (sheet: SheetModel, c: Case) => `${SET_INFO[sheet.set].buffer} → ${c.first} → ${c.second}`;

/** An alg the case can use; choosing one makes it the sheet's alg for the case. */
function AlgOption({ alg, current, children, onChoose }: { alg: string; current: boolean; children: ReactNode; onChoose: () => void }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={current}
        onClick={onChoose}
        className={cn('flex w-full items-start gap-3 rounded-[14px] px-3 py-2.5 text-left active:opacity-70', current ? 'bg-primary/10 ring-1 ring-primary/40' : 'bg-content2')}
      >
        <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', current ? 'border-primary bg-primary text-primary-foreground' : 'border-default-300')}>
          {current && <Check className="h-3 w-3" strokeWidth={3} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="break-words font-mono text-sm leading-snug">{alg}</span>
          <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-default-500">{children}</span>
        </span>
      </button>
    </li>
  );
}

const DefaultTag = () => <span className="font-semibold text-foreground">Default</span>;

/** A typed alg, checked to solve this case before it can be added. */
function AddAlg({ sheet, c, page }: { sheet: SheetModel; c: Case; page: SheetsPage }) {
  const [alg, setAlg] = useState('');
  const identify = useIdentifier();
  const trimmed = alg.trim();
  const found = trimmed && identify ? identify(trimmed) : null;
  const solves = found !== null && found.set === sheet.set && sameCase(found.case, c);

  let feedback: ReactNode = null;
  if (trimmed && identify) {
    if (solves) feedback = <span className="text-success-600 dark:text-success">Solves {caseLabel(page.letters, c)}</span>;
    else if (!found) feedback = `Not a ${SET_INFO[sheet.set].buffer} 3-cycle`;
    else if (found.set !== sheet.set) feedback = `${SET_INFO[found.set].name} alg`;
    else feedback = `Solves ${caseLabel(page.letters, found.case)}`;
  }

  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={event => {
        event.preventDefault();
        if (!solves) return;
        void haptics.success();
        void pickAlg(sheet.set, c, trimmed);
        setAlg('');
      }}
    >
      <div className="flex gap-2">
        <Input
          aria-label="Add an alg"
          placeholder="Add an alg"
          value={alg}
          onValueChange={setAlg}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck="false"
          classNames={{ input: 'font-mono text-sm placeholder:font-sans' }}
          isInvalid={Boolean(trimmed && identify && !solves)}
        />
        <Button type="submit" color="primary" className="shrink-0 font-semibold" isDisabled={!solves}>
          Add
        </Button>
      </div>
      {feedback && <p className="px-1 text-xs text-default-500">{feedback}</p>}
    </form>
  );
}

/** One case: its alg, how it compares with the default sheet, every alg the solver has used for it, and training it. */
export default function CaseDetail({ sheet, entry, page }: { sheet: SheetModel; entry: SheetEntry; page: SheetsPage }) {
  const { case: c, cell, status, defaultAlg } = entry;
  const label = caseLabel(page.letters, c);
  const variants = sheet.usage.get(caseId(c)) ?? [];
  const currentMoves = cell && movesOf(cell.alg);
  const defaultMoves = defaultAlg === null ? null : movesOf(defaultAlg);
  const defaultUsed = variants.some(v => v.moves === defaultMoves);
  // An alg the solver added but has not done yet still belongs in the list, ticked.
  const added = cell?.source === 'pinned' && currentMoves !== defaultMoves && !variants.some(v => v.moves === currentMoves) ? cell.alg : null;
  const choose = (alg: string) => {
    if (movesOf(alg) === currentMoves) return;
    void haptics.tap();
    void pickAlg(sheet.set, c, alg);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className={cn('break-words font-mono text-[19px] font-semibold leading-snug', status === 'unseen' && 'text-default-500', !cell && 'text-default-400')}>
            {cell?.alg ?? 'No alg'}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-default-500">
            {status !== 'same' && (
              <span className="flex items-center gap-1.5">
                <span className={cn('h-2 w-2 rounded-[2px]', STATUS_STYLE[status].fill)} aria-hidden />
                {STATUS_STYLE[status].label}
              </span>
            )}
            {cell?.inverted && (
              <span className="flex items-center gap-1">
                <ArrowLeftRight className="h-3 w-3" aria-hidden />
                Inverse of {caseLabel(page.letters, inverseOf(c))}
              </span>
            )}
          </div>
        </div>
        {cell && <DrawScramble reverse scramble={cell.alg} className="h-24 w-24 shrink-0" />}
      </div>

      <div className="flex gap-2">
        <Button color="primary" className="flex-1 font-semibold" startContent={<Play className="h-4 w-4 fill-current" />} onPress={() => page.trainCase(entry)}>
          Train {label}
        </Button>
        {cell?.source === 'pinned' && (
          <Button variant="flat" className="font-semibold" startContent={<PinOff className="h-4 w-4" />} onPress={() => void clearPick(sheet.set, c)}>
            Unpin
          </Button>
        )}
      </div>

      {(variants.length > 0 || defaultAlg || added) && (
        <section className="flex flex-col gap-1.5" aria-label="Algs">
          <h3 className="px-1 text-[13px] font-semibold text-default-500">Algs</h3>
          <ul className="flex flex-col gap-1.5">
            {added && (
              <AlgOption alg={added} current onChoose={() => choose(added)}>
                <span>Added</span>
              </AlgOption>
            )}
            {variants.map(variant => (
              <AlgOption key={variant.moves} alg={variant.alg} current={variant.moves === currentMoves} onChoose={() => choose(variant.alg)}>
                <span className="font-mono">{variant.count}×</span>
                {variant.medianDuration !== null && <span className="font-mono">{formatSeconds(variant.medianDuration)}</span>}
                <span>{formatAgo(variant.lastUsed)}</span>
                {variant.isDefault && <DefaultTag />}
              </AlgOption>
            ))}
            {defaultAlg && !defaultUsed && (
              <AlgOption alg={defaultAlg} current={defaultMoves === currentMoves} onChoose={() => choose(defaultAlg)}>
                <DefaultTag />
              </AlgOption>
            )}
          </ul>
        </section>
      )}

      <AddAlg key={caseId(c)} sheet={sheet} c={c} page={page} />
    </div>
  );
}
