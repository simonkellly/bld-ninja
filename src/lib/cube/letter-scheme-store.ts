import { Store, useStore } from '@tanstack/react-store';
import { persistStore, readStorage } from '@/lib/storage';
import { PRESET_LETTERS, PRESETS, type Letters, type Preset } from './letter-scheme';
import type { Sticker } from './stickers';

type SchemeState = {
  scheme: Preset | 'Custom';
  /** The solver's own letters, kept while a preset is shown so switching back restores them. */
  custom: Letters | null;
};

const KEY = 'bldninja.letterScheme';
const saved = readStorage<Partial<SchemeState>>(KEY, {});

export const LetterSchemeStore = new Store<SchemeState>({
  scheme: saved.scheme === 'Custom' && saved.custom ? 'Custom' : (PRESETS.find(p => p === saved.scheme) ?? 'UFRBLD'),
  custom: saved.custom ? { ...PRESET_LETTERS.UFRBLD, ...saved.custom } : null,
});

persistStore(LetterSchemeStore, KEY, state => state);

export const lettersOf = ({ scheme, custom }: SchemeState): Letters =>
  scheme === 'Custom' && custom ? custom : PRESET_LETTERS[scheme === 'Custom' ? 'UFRBLD' : scheme];

export const useLetters = () => useStore(LetterSchemeStore, lettersOf);

export function chooseScheme(scheme: Preset | 'Custom') {
  LetterSchemeStore.setState(state => ({
    scheme,
    custom: scheme === 'Custom' ? (state.custom ?? lettersOf(state)) : state.custom,
  }));
}

/** Changes one sticker's letter, turning whatever is shown into the solver's custom scheme. */
export function setLetter(sticker: Sticker, letter: string) {
  LetterSchemeStore.setState(state => ({ scheme: 'Custom', custom: { ...lettersOf(state), [sticker]: letter } }));
}
