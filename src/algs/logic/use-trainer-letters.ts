import { useStore } from '@tanstack/react-store';
import { STORAGE_LETTERS } from '@/lib/cube/letter-scheme';
import { useLetters } from '@/lib/cube/letter-scheme-store';
import { keyLabel } from '@/sheets/model/cases';
import { targetsByLetter } from '@/sheets/model/sets';
import { AlgStore } from './alg-store';

/** The current set's letters as the solver reads them, with the storage letter each is saved as. */
export function useTrainerLetters() {
  const set = useStore(AlgStore, state => state.currentSet);
  const letters = useLetters();
  return targetsByLetter(set, letters).map(sticker => ({ stored: STORAGE_LETTERS[sticker], shown: letters[sticker] }));
}

/** Shows a stored case key, e.g. a result's, in the solver's letters. */
export function useKeyLabel() {
  const set = useStore(AlgStore, state => state.currentSet);
  const letters = useLetters();
  return (key: string) => keyLabel(set, letters, key);
}
