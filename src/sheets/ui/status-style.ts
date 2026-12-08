import { shownCell, type CaseStatus, type SheetEntry } from '../model/sheet';

export const STATUS_STYLE: Record<CaseStatus, { label: string; title: string; fill: string }> = {
  same: { label: 'Same', title: 'Same as the default sheet', fill: 'bg-primary' },
  changed: { label: 'Changed', title: 'Different from the default sheet', fill: 'bg-warning-600 dark:bg-warning' },
  unseen: { label: 'Not done', title: 'Not done yet', fill: 'bg-default-300 dark:bg-default-200' },
};

const BLANK_FILL = 'border border-dashed border-default-400';

export const entryFill = (entry: SheetEntry, showDefaults: boolean) => (shownCell(entry, showDefaults) ? STATUS_STYLE[entry.status].fill : BLANK_FILL);
