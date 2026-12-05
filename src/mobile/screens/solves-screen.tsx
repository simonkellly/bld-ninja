import { cn } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useMemo, useRef, useState } from 'react';
import { ResultsStore } from '@/timer/logic/result-store';
import { calculateMo3, computeSessionStats, formatStat, getListTime } from '@/timer/logic/stats';
import type { Solve } from '@/timer/logic/timer-db';
import { SessionPill } from '../components/pills';
import SolveDetailSheet, { type SolveSelection } from '../components/solve-detail-sheet';
import SuccessBar from '../components/success-bar';

function StatTile({ label, value, big, accent }: { label: string; value: string; big?: boolean; accent?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-0.5 bg-content1', big ? 'rounded-[18px] px-3.5 py-3' : 'rounded-[14px] px-3 py-2')}>
      <span className={cn('font-semibold text-default-500', big ? 'text-xs' : 'text-[11px]')}>{label}</span>
      <span className={cn('font-mono font-bold', big ? 'text-[30px] font-extrabold leading-tight' : 'text-base', accent && 'text-success')}>
        {value}
      </span>
    </div>
  );
}

function ReasonChip({ solve }: { solve: Solve }) {
  const reason = solve.analysis?.dnfReason;
  if (!reason) return null;
  const plusTwo = solve.solveState === 'PLUS_TWO';
  return (
    <span className={cn('rounded-full px-2 py-1 text-xs font-semibold', plusTwo ? 'bg-warning/15 text-warning-600' : 'bg-danger/15 text-danger')}>
      {reason}
    </span>
  );
}

export default function SolvesScreen() {
  const results = useStore(ResultsStore, state => state.results);
  const stats = useMemo(() => computeSessionStats(results), [results]);
  const successes = results.filter(r => r.solveState !== 'DNF').length;
  const parentRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<SolveSelection | null>(null);

  const virtualizer = useVirtualizer({
    count: results.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 50,
    overscan: 8,
  });

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-end justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),16px)]">
        <h1 className="pt-2 text-[32px] font-extrabold tracking-tight">Solves</h1>
        <SessionPill compact />
      </header>

      <section className="flex flex-col gap-2 px-4 pt-4" aria-label="Session statistics">
        <div className="grid grid-cols-2 gap-2">
          <StatTile big label="Best" value={formatStat(stats.bestTime, '–')} accent />
          <StatTile big label="Ao5" value={formatStat(stats.currentAo5, '–')} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="Now" value={formatStat(stats.currentTime, '–')} />
          <StatTile label="Mo3" value={formatStat(stats.currentMo3, '–')} />
          <StatTile label="All" value={formatStat(stats.allTimeAverage, '–')} />
          <StatTile label="PB Mo3" value={formatStat(stats.pbMo3, '–')} />
          <StatTile label="PB Ao5" value={formatStat(stats.pbAo5, '–')} />
          <StatTile label="Success" value={results.length ? `${successes} / ${results.length}` : '–'} />
        </div>
        <SuccessBar results={results} className="px-0.5 pt-1" />
      </section>

      <div className="mt-3.5 grid grid-cols-[44px_96px_80px_minmax(0,1fr)] px-4 text-xs font-semibold tracking-[0.04em] text-default-500">
        <span>#</span><span>TIME</span><span>MO3</span><span>REASON</span>
      </div>
      <div ref={parentRef} className="mt-1.5 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {results.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-default-500">No solves in this session yet. Head to the Timer tab to start.</p>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map(item => {
              const actualIndex = results.length - 1 - item.index;
              const solve = results[actualIndex];
              return (
                <button
                  key={item.key}
                  type="button"
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  onClick={() => solve.id !== undefined && setSelected({ id: solve.id, index: actualIndex })}
                  className="absolute left-0 top-0 grid h-[50px] w-full grid-cols-[44px_96px_80px_minmax(0,1fr)] items-center border-t border-divider px-4 text-left text-[15px] active:bg-content2"
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  <span className="text-default-500">{actualIndex + 1}</span>
                  <span className={cn('font-mono font-bold', solve.solveState === 'DNF' && 'text-danger')}>{getListTime(solve)}</span>
                  <span className="font-mono text-default-500">{calculateMo3(results, actualIndex)}</span>
                  <span><ReasonChip solve={solve} /></span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <SolveDetailSheet selection={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
