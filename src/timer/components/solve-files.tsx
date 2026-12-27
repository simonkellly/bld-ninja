import { registerPlugin } from '@capacitor/core';
import { Button } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { isNative } from '@/lib/platform';
import { setup } from '../logic/session-store';
import { backupJson, mergeBackup, parseBackup, snapshot, solvesCsv, type SolveBackup } from '../logic/solve-backup';
import { TimerStore } from '../logic/timer-store';

type Format = 'json' | 'csv';
const files = registerPlugin<{
  save(options: { text: string; format: Format }): Promise<{ saved: boolean }>;
}>('SolveFiles');

async function save(format: Format) {
  const data = await snapshot();
  const text = format === 'json' ? backupJson(data) : solvesCsv(data);
  if (isNative) {
    const { saved } = await files.save({ text, format });
    return saved ? `Saved ${data.solves.length} solves to Files.` : '';
  }
  const link = document.createElement('a');
  const stamp = new Date(data.createdAt).toISOString().replaceAll(':', '-');
  link.download = `BLD-Ninja-${stamp}.${format}`;
  link.href = URL.createObjectURL(new Blob([text], {
    type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
  }));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return `Download started for ${data.solves.length} solves.`;
}

export default function SolveFiles() {
  const input = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<SolveBackup>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const locked = useStore(TimerStore, state => state.solveInProgress);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      setStatus(await action());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to process file. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-2 text-sm" aria-label="Solve data">
      <h3 className="font-semibold">Solve data</h3>
      {backup ? (
        <>
          <p>Backup from {new Date(backup.createdAt).toLocaleString()}<br />
            {backup.solves.length} solves across {backup.sessions.length} sessions
          </p>
          <p className="text-xs text-default-600">
            Sessions with the same name and mode will merge. Existing solves stay unchanged. Duplicates are skipped.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="flat" isDisabled={busy} onPress={() => { setBackup(undefined); setError(''); }}>Cancel</Button>
            <Button color="primary" isDisabled={locked || busy} isLoading={busy} onPress={() => void run(async () => {
              const { added, skipped, created } = await mergeBackup(backup);
              setBackup(undefined);
              await setup();
              return `Added ${added} solves and ${created} sessions. Skipped ${skipped} duplicates.`;
            })}>Import solves</Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs leading-relaxed text-default-600">
            Back up all timer sessions, including archives, moves and analysis.
            {isNative && ' Save to iCloud Drive before switching apps or deleting this build.'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button color="primary" variant="flat" isDisabled={busy || locked} startContent={<Download size={16} />}
              onPress={() => void run(() => save('json'))}>Back up JSON</Button>
            <Button variant="flat" isDisabled={busy || locked} startContent={<Upload size={16} />}
              onPress={() => input.current?.click()}>Restore JSON</Button>
          </div>
          <input ref={input} hidden type="file" accept=".json,application/json" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void run(async () => {
              setBackup(parseBackup(await file.text()));
              return '';
            });
          }} />
          <Button size="sm" variant="light" isDisabled={busy || locked} startContent={<FileSpreadsheet size={16} />}
            onPress={() => void run(() => save('csv'))}>Export CSV for spreadsheets</Button>
        </>
      )}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <p role="status" className="text-xs text-default-600">{locked ? 'Available between solves.' : busy ? 'Working…' : status}</p>
    </section>
  );
}
