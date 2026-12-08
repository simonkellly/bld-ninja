import { Skeleton } from '@heroui/react';
import { Share, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import Sheet from '@/mobile/components/sheet';
import { caseId, caseLabel } from '../model/cases';
import CaseDetail, { caseStickers } from './case-detail';
import CaseList from './case-list';
import { FindPair, LetterPicker, SetPicker } from './controls';
import ExportPanel from './export-panel';
import SheetMatrix from './sheet-matrix';
import SheetSettingsPanel from './sheet-settings-panel';
import StatusFilter from './status-filter';
import { useSheetsPage } from './use-sheets-page';

const iconButton = 'flex h-10 w-10 items-center justify-center rounded-full border border-default-200 bg-content1 active:opacity-70 disabled:opacity-40';

export default function MobileSheetsScreen() {
  const page = useSheetsPage();
  const { sheet, resolved, selected, letters } = page;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const selectedEntry = selected && resolved?.get(caseId(selected));

  return (
    <div className="h-full overflow-y-auto overscroll-contain pb-4">
      <header className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),16px)]">
        <h1 className="pt-2 text-[32px] font-extrabold tracking-tight">Sheets</h1>
        <div className="flex items-center gap-2">
          <button type="button" className={iconButton} onClick={() => setExportOpen(true)} aria-label="Export" disabled={!resolved}>
            <Share className="h-[18px] w-[18px]" />
          </button>
          <button type="button" className={iconButton} onClick={() => setSettingsOpen(true)} aria-label="Settings">
            <SlidersHorizontal className="h-[18px] w-[18px]" />
          </button>
        </div>
      </header>

      <SetPicker set={page.set} className="mx-4 mt-3.5" />
      <FindPair page={page} className="px-4 pt-2.5" />

      {sheet && resolved ? (
        <>
          <section className="mx-4 mt-3 flex flex-col gap-3 rounded-[18px] bg-content1 p-3" aria-label="Overview">
            <SheetMatrix page={page} resolved={resolved} />
          </section>

          <div className="sticky z-10 flex flex-col gap-2 bg-default-100/90 px-4 pb-2 pt-3 backdrop-blur-md dark:bg-background/90" style={{ top: 'env(safe-area-inset-top)' }}>
            <StatusFilter resolved={resolved} filter={page.filter} onChange={page.setFilter} />
            {!page.filter && <LetterPicker page={page} />}
          </div>
          <div className="px-4 pt-3">
            <CaseList sheet={sheet} page={page} />
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-3 px-4 pt-3">
          <Skeleton className="h-80 rounded-[18px]" />
          <Skeleton className="h-40 rounded-[18px]" />
        </div>
      )}

      <Sheet
        full
        isOpen={Boolean(selectedEntry)}
        onOpenChange={open => !open && page.closeCase()}
        title={selected ? <span className="font-mono">{caseLabel(letters, selected)}</span> : ''}
        subtitle={selected && sheet ? caseStickers(sheet, selected) : undefined}
      >
        {sheet && selectedEntry && <CaseDetail sheet={sheet} entry={selectedEntry} page={page} />}
      </Sheet>

      <Sheet full isOpen={settingsOpen} onOpenChange={setSettingsOpen} title="Settings">
        <SheetSettingsPanel />
      </Sheet>

      <Sheet isOpen={exportOpen} onOpenChange={setExportOpen} title={`Export ${page.set}`}>
        {resolved && <ExportPanel page={page} resolved={resolved} />}
      </Sheet>
    </div>
  );
}
