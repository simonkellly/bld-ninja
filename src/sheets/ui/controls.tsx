import { cn, Input } from '@heroui/react';
import { Search } from 'lucide-react';
import { useState } from 'react';
import Segmented from '@/mobile/components/segmented';
import { caseFromLabel } from '../model/cases';
import { ALG_SETS, SET_INFO, targetsByLetter, type AlgSet } from '../model/sets';
import { setSheetSet } from '../sheet-settings';
import type { SheetsPage } from './use-sheets-page';

export function SetPicker({ set, className }: { set: AlgSet; className?: string }) {
  return (
    <Segmented<AlgSet>
      label="Alg set"
      className={className}
      value={set}
      onChange={setSheetSet}
      options={ALG_SETS.map(value => ({ value, label: SET_INFO[value].name }))}
    />
  );
}

/** Type a letter pair to jump straight to it. */
export function FindPair({ page, className }: { page: SheetsPage; className?: string }) {
  const [text, setText] = useState('');
  const { set, letters } = page;
  // Schemes are usually upper case, but a custom one may not be.
  const find = (pair: string) => caseFromLabel(set, letters, pair) ?? caseFromLabel(set, letters, pair.toLocaleUpperCase());
  const invalid = [...text].length === 2 && !find(text);

  return (
    <Input
      aria-label="Find a letter pair"
      placeholder="Find a pair"
      value={text}
      onValueChange={value => {
        const next = value.trim().slice(0, 2);
        setText(next);
        const c = find(next);
        if (c) {
          page.selectCase(c);
          setText('');
        }
      }}
      autoCapitalize="characters"
      autoCorrect="off"
      spellCheck="false"
      isInvalid={invalid}
      errorMessage={invalid ? `${text.toLocaleUpperCase()} is not a ${SET_INFO[set].name.toLowerCase()} pair` : undefined}
      startContent={<Search className="h-4 w-4 text-default-400" />}
      className={className}
      classNames={{ input: 'font-mono uppercase placeholder:font-sans placeholder:normal-case' }}
    />
  );
}

/** First letters to browse by, in a grid that fits a phone without scrolling. */
export function LetterPicker({ page, className }: { page: SheetsPage; className?: string }) {
  const { set, letters, first, selectFirst } = page;
  return (
    <div className={cn('grid grid-cols-11 gap-1', className)} role="radiogroup" aria-label="First letter">
      {targetsByLetter(set, letters).map(sticker => {
        const on = sticker === first;
        return (
          <button
            key={sticker}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${letters[sticker]} (${sticker})`}
            onClick={() => selectFirst(sticker)}
            className={cn(
              'h-8 rounded-lg font-mono text-sm font-bold transition-colors',
              on ? 'bg-primary text-primary-foreground' : 'bg-content1 text-default-600 active:bg-content2'
            )}
          >
            {letters[sticker]}
          </button>
        );
      })}
    </div>
  );
}
