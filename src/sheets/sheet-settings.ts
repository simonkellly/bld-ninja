import { Store } from '@tanstack/react-store';
import { persistStore, readStorage } from '@/lib/storage';
import { ALG_SETS, type AlgSet } from './model/sets';

type SheetSettings = {
  set: AlgSet;
  /** Fill cases the solver has no alg for from the default sheet, rather than leaving them blank. */
  includeDefaults: boolean;
};

const KEY = 'bldninja.sheets.settings';

const saved = readStorage<Partial<SheetSettings>>(KEY, {});

export const SheetSettingsStore = new Store<SheetSettings>({
  set: ALG_SETS.find(set => set === saved.set) ?? ALG_SETS[0],
  includeDefaults: saved.includeDefaults ?? true,
});

persistStore(SheetSettingsStore, KEY, state => state);

export const setIncludeDefaults = (includeDefaults: boolean) => SheetSettingsStore.setState(state => ({ ...state, includeDefaults }));

export const setSheetSet = (set: AlgSet) => SheetSettingsStore.setState(state => ({ ...state, set }));
