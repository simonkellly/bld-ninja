import { Button, Modal, ModalBody, ModalContent, ModalHeader, Skeleton } from '@heroui/react';
import { Download, SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { caseId, caseLabel } from '../model/cases';
import CaseDetail, { caseStickers } from './case-detail';
import CaseList from './case-list';
import { FindPair, LetterPicker, SetPicker } from './controls';
import ExportPanel from './export-panel';
import SheetMatrix from './sheet-matrix';
import SheetSettingsPanel from './sheet-settings-panel';
import StatusFilter from './status-filter';
import { useSheetsPage } from './use-sheets-page';

function Dialog({ isOpen, onOpenChange, title, children }: { isOpen: boolean; onOpenChange: (open: boolean) => void; title: string; children: ReactNode }) {
  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="lg" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="text-xl font-bold">{title}</ModalHeader>
        <ModalBody className="pb-6">{children}</ModalBody>
      </ModalContent>
    </Modal>
  );
}

const column = 'flex min-h-0 flex-col gap-3 overflow-y-auto pb-2';
const panel = 'flex flex-col gap-3 rounded-[18px] bg-content1 p-4';

export default function DesktopSheetsScreen() {
  const page = useSheetsPage();
  const { sheet, resolved, letters, selected } = page;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const selectedEntry = selected && resolved?.get(caseId(selected));

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-4 px-6 pb-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-3xl font-extrabold tracking-tight">Alg Sheets</h1>
        <SetPicker set={page.set} className="w-64" />
        <FindPair page={page} className="w-56" />
        <div className="ml-auto flex gap-2">
          <Button variant="flat" className="font-semibold" onPress={() => setSettingsOpen(true)} startContent={<SlidersHorizontal className="h-4 w-4" />}>
            Settings
          </Button>
          <Button variant="flat" className="font-semibold" isDisabled={!resolved} onPress={() => setExportOpen(true)} startContent={<Download className="h-4 w-4" />}>
            Export
          </Button>
        </div>
      </header>

      {sheet && resolved ? (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(360px,440px)_minmax(0,1fr)_minmax(340px,400px)] gap-5">
          <div className={column}>
            <section className={panel} aria-label="Overview">
              <SheetMatrix page={page} resolved={resolved} />
            </section>
          </div>

          <div className={column}>
            <StatusFilter resolved={resolved} filter={page.filter} onChange={page.setFilter} />
            {!page.filter && <LetterPicker page={page} />}
            <CaseList sheet={sheet} page={page} />
          </div>

          <aside className={column} aria-label="Case">
            {selected && selectedEntry ? (
              <div className={panel}>
                <div>
                  <h2 className="font-mono text-3xl font-extrabold">{caseLabel(letters, selected)}</h2>
                  <p className="text-[13px] text-default-500">{caseStickers(sheet, selected)}</p>
                </div>
                <CaseDetail sheet={sheet} entry={selectedEntry} page={page} />
              </div>
            ) : (
              <p className="pt-24 text-center text-sm text-default-400">Select a case</p>
            )}
          </aside>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-3 gap-5">
          <Skeleton className="rounded-[18px]" />
          <Skeleton className="rounded-[18px]" />
          <Skeleton className="rounded-[18px]" />
        </div>
      )}

      <Dialog isOpen={settingsOpen} onOpenChange={setSettingsOpen} title="Settings">
        <SheetSettingsPanel />
      </Dialog>
      <Dialog isOpen={exportOpen} onOpenChange={setExportOpen} title={`Export ${page.set}`}>
        {resolved && <ExportPanel page={page} resolved={resolved} />}
      </Dialog>
    </div>
  );
}
