import { addToast, Button, Switch } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { Copy, Download } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { formatCsv, formatTsv } from '@/lib/csv';
import { LetterSchemeStore } from '@/lib/cube/letter-scheme-store';
import { haptics } from '@/lib/platform';
import { saveTextFile } from '@/lib/save-file';
import { caseId } from '../model/cases';
import { sheetGrid } from '../model/sheet-csv';
import { shownCell, type ResolvedSheet } from '../model/sheet';
import type { SheetsPage } from './use-sheets-page';

function Option({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-3 px-3.5 py-3">
      <span className="text-[15px] font-semibold">{label}</span>
      {children}
    </label>
  );
}

/** Writes the sheet out in the same grid as the original Google Sheet, lettered with the solver's scheme. */
export default function ExportPanel({ page, resolved }: { page: SheetsPage; resolved: ResolvedSheet }) {
  const { set, letters } = page;
  const scheme = useStore(LetterSchemeStore, state => state.scheme);
  const [includeDefaults, setIncludeDefaults] = useState(page.showDefaults);
  const [includeInverses, setIncludeInverses] = useState(false);

  const grid = useMemo(
    () =>
      sheetGrid(set, letters, c => {
        const entry = resolved.get(caseId(c));
        const cell = entry && shownCell(entry, includeDefaults);
        return cell && (includeInverses || !cell.inverted) ? cell.alg : undefined;
      }),
    [set, letters, resolved, includeDefaults, includeInverses]
  );
  const algCount = grid.slice(1).reduce((sum, row) => sum + row.slice(1).filter(Boolean).length, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col divide-y divide-divider overflow-hidden rounded-2xl bg-content2">
        <Option label="Default algs">
          <Switch aria-label="Default algs" size="sm" isSelected={includeDefaults} onValueChange={setIncludeDefaults} />
        </Option>
        <Option label="Inverses">
          <Switch aria-label="Inverses" size="sm" isSelected={includeInverses} onValueChange={setIncludeInverses} />
        </Option>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Button
          variant="flat"
          className="h-12 font-semibold"
          startContent={<Copy className="h-4 w-4" />}
          onPress={async () => {
            await navigator.clipboard.writeText(formatTsv(grid));
            void haptics.success();
            addToast({ title: `Copied ${algCount} algs`, color: 'success' });
          }}
        >
          Copy
        </Button>
        <Button
          color="primary"
          className="h-12 font-semibold"
          startContent={<Download className="h-4 w-4" />}
          onPress={() => void saveTextFile(`${set} (${scheme}).csv`, formatCsv(grid), 'text/csv')}
        >
          CSV
        </Button>
      </div>
    </div>
  );
}
