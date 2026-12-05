import { Button, cn } from '@heroui/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import DrawScramble from '@/components/shared/draw-scramble';
import { haptics, openExternal } from '@/lib/platform';
import { reanalyseSolve, reconUrl, solutionString } from '@/timer/logic/solve-actions';
import { formatSolveTime, getDisplayTime } from '@/timer/logic/stats';
import { timerDb, type Comm } from '@/timer/logic/timer-db';
import Sheet from './sheet';

function AlgRow({ alg, expanded, onToggle }: { alg: Comm; expanded: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onToggle}
      className={cn(
        'flex w-full flex-col gap-2.5 border-b border-divider px-3 py-2.5 text-left last:border-b-0',
        expanded && 'bg-content3/60'
      )}
    >
      <span className="grid w-full grid-cols-[52px_minmax(0,1fr)_56px] items-center gap-2">
        <span className="font-mono text-[13px] text-default-500">
          {alg.duration ? `${(alg.duration / 1000).toFixed(2)}s` : '-'}
        </span>
        <span className="flex flex-wrap items-center gap-1.5 font-mono text-sm font-semibold">
          {alg.alg}
          {alg.issue !== 'NONE' && (
            <span className="rounded-full bg-danger/15 px-2 py-0.5 font-sans text-[11px] font-bold text-danger">{alg.issue}</span>
          )}
        </span>
        <span className="text-right text-xs text-default-500">{alg.type}</span>
      </span>
      {expanded && <DrawScramble reverse scramble={alg.alg} className="ml-[60px] h-28 w-40" />}
    </button>
  );
}

export type SolveSelection = { id: number; index: number };

export default function SolveDetailSheet({ selection, onClose }: { selection: SolveSelection | null; onClose: () => void }) {
  const solveId = selection?.id;
  const solve = useLiveQuery(() => (solveId ? timerDb.solves.get(solveId) : undefined), [solveId]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [reanalyzing, setReanalyzing] = useState(false);

  const handleDelete = async () => {
    if (!solve?.id) return;
    if (!window.confirm('Delete this solve?')) return;
    await timerDb.solves.delete(solve.id);
    void haptics.warning();
    onClose();
  };

  const handleReanalyze = async () => {
    if (!solve) return;
    setReanalyzing(true);
    try {
      await reanalyseSolve(solve);
      void haptics.success();
    } finally {
      setReanalyzing(false);
    }
  };

  return (
    <Sheet
      isOpen={selection !== null}
      onOpenChange={open => {
        if (!open) {
          setExpanded(null);
          onClose();
        }
      }}
      full
      title={`Solve #${(selection?.index ?? 0) + 1}`}
      subtitle={solve ? new Date(solve.timestamp).toLocaleString() : undefined}
      footer={
        solve && (
          <div className="grid w-full grid-cols-3 gap-2">
            <Button className="h-12 font-semibold" color="primary" variant="flat" onPress={() => void openExternal(reconUrl(solve))}>
              Recon
            </Button>
            <Button className="h-12 font-semibold" color="secondary" variant="flat" isLoading={reanalyzing} onPress={() => void handleReanalyze()}>
              Re-analyze
            </Button>
            <Button className="h-12 font-semibold" color="danger" variant="flat" onPress={() => void handleDelete()}>
              Delete
            </Button>
          </div>
        )
      }
    >
      {solve && (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[38px] font-extrabold leading-tight tracking-tight">{getDisplayTime(solve)}</span>
            {solve.execTime !== undefined && (
              <span className="font-mono text-sm text-default-500">
                memo {formatSolveTime(solve.solveTime - solve.execTime)} + exec {formatSolveTime(solve.execTime)}
              </span>
            )}
          </div>

          {solve.solveState === 'DNF' && solve.analysis?.dnfReason && (
            <div className="flex items-start gap-2.5 rounded-[14px] border border-danger/35 bg-danger/10 px-3 py-2.5">
              <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0 text-danger" />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-sm font-semibold text-danger">DNF reason: {solve.analysis.dnfReason}</span>
                {solve.analysis.dnfDetails?.map((detail, idx) => (
                  <span key={idx} className="text-[13px] leading-snug text-danger/90">{detail}</span>
                ))}
              </div>
            </div>
          )}

          <p className="select-text font-mono text-[13px] leading-relaxed">{solve.scramble}</p>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1.5 rounded-2xl bg-content2 p-2.5">
              <span className="text-xs font-semibold text-default-500">Scrambled</span>
              <DrawScramble scramble={solve.scramble} className="h-24 w-full" />
            </div>
            <div className="flex flex-col gap-1.5 rounded-2xl bg-content2 p-2.5">
              <span className="text-xs font-semibold text-default-500">After solve</span>
              <DrawScramble scramble={`${solve.scramble} ${solutionString(solve)}`} className="h-24 w-full" />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold tracking-[0.06em] text-default-500">SOLUTION · TAP AN ALG FOR ITS CASE</span>
            {solve.analysis?.algs && solve.analysis.algs.length > 0 ? (
              <div className="flex flex-col overflow-hidden rounded-2xl bg-content2">
                {solve.analysis.algs.map((alg, index) => (
                  <AlgRow
                    key={index}
                    alg={alg}
                    expanded={expanded === index}
                    onToggle={() => setExpanded(expanded === index ? null : index)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-content2 p-3 text-sm text-default-500">No algorithm analysis available</p>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
