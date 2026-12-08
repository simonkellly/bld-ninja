import { useNavigate } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import { useMemo, useState } from 'react';
import { trainCases } from '@/algs/logic/alg-store';
import { useLetters } from '@/lib/cube/letter-scheme-store';
import type { Sticker } from '@/lib/cube/stickers';
import { caseId, caseLabel, storedKey, type Case } from '../model/cases';
import { targetsByLetter, type AlgSet } from '../model/sets';
import { resolveSheet, type CaseStatus, type SheetEntry } from '../model/sheet';
import { SheetSettingsStore } from '../sheet-settings';
import { useSheet } from '../use-sheet';
import { STATUS_STYLE } from './status-style';

type Focus = { set: AlgSet; first: Sticker | null; filter: CaseStatus | null; selected: Case | null };

/**
 * What the sheets page shows: the set's resolved sheet, and the cases listed,
 * either one first letter's or every case with a status.
 */
export function useSheetsPage() {
  const set = useStore(SheetSettingsStore, state => state.set);
  const showDefaults = useStore(SheetSettingsStore, state => state.includeDefaults);
  const letters = useLetters();
  const sheet = useSheet(set);
  const resolved = useMemo(() => (sheet ? resolveSheet(sheet) : undefined), [sheet]);
  const navigate = useNavigate();

  // Focus belongs to one set; switching sets starts again from its first letter.
  const [focus, setFocus] = useState<Focus>({ set, first: null, filter: null, selected: null });
  const current = focus.set === set ? focus : { set, first: null, filter: null, selected: null };
  const targets = useMemo(() => targetsByLetter(set, letters), [set, letters]);
  const first = current.first ?? targets[0];

  const listName = current.filter ? STATUS_STYLE[current.filter].label : `Letter ${letters[first]}`;
  const train = (label: string, entries: readonly SheetEntry[], once: boolean) => {
    trainCases(set, { label, keys: entries.map(entry => storedKey(entry.case)), once });
    void navigate({ to: '/algs' });
  };

  const listed = useMemo((): SheetEntry[] => {
    if (!resolved) return [];
    const firsts = current.filter ? targets : [first];
    return firsts.flatMap(f =>
      targets.flatMap(second => {
        const entry = resolved.get(caseId({ first: f, second }));
        return entry && (!current.filter || entry.status === current.filter) ? [entry] : [];
      })
    );
  }, [resolved, targets, first, current.filter]);

  return {
    set,
    letters,
    sheet,
    resolved,
    showDefaults,
    first,
    filter: current.filter,
    selected: current.selected,
    listed,
    /** What the listed cases are called, in the list's heading and the trainer. */
    listName,
    /** Shows one first letter's cases, leaving any status filter. */
    selectFirst: (sticker: Sticker) => setFocus({ ...current, first: sticker, filter: null }),
    /** Lists every case with a status, or one letter's cases when there is none. */
    setFilter: (filter: CaseStatus | null) => setFocus({ ...current, filter }),
    selectCase: (c: Case) => setFocus({ ...current, first: current.filter ? first : c.first, selected: c }),
    closeCase: () => setFocus({ ...current, selected: null }),
    /** Trains the listed cases. Ones not done yet are worked through once each, so training them fills in the sheet. */
    trainListed: () => train(listName, listed, current.filter === 'unseen'),
    trainCase: (entry: SheetEntry) => train(caseLabel(letters, entry.case), [entry], false),
  };
}

export type SheetsPage = ReturnType<typeof useSheetsPage>;
