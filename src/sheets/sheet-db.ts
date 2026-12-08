import Dexie, { type Table } from 'dexie';
import type { CaseId } from './model/cases';
import type { AlgSet } from './model/sets';
import type { SheetPick } from './model/sheet';

class SheetDb extends Dexie {
  declare picks: Table<SheetPick, [AlgSet, CaseId]>;

  constructor() {
    super('sheets');
    this.version(1).stores({ picks: '[set+caseId], set' });
  }
}

export const sheetDb = new SheetDb();
