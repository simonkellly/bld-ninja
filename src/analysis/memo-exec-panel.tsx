import { cn } from '@heroui/react';
import { useMemo, useState, type ReactNode } from 'react';
import Segmented from '@/mobile/components/segmented';
import { formatTime } from '@/timer/logic/stats';
import { TIMER_MODES, type Solve, type TimerMode } from '@/timer/logic/timer-db';
import { analyseSpeed, RECENT_SOLVES, speedModeCounts, type SpeedScope, type SpeedSummary } from './memo-exec';

const MEMO_FILL = 'bg-primary';
const EXEC_FILL = 'bg-warning-600 dark:bg-warning';

const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`;
const signedSeconds = (ms: number) => `${ms >= 0 ? '+' : '−'}${(Math.abs(ms) / 1000).toFixed(2)}s`;

function Tile({ label, value, detail, surface }: { label: string; value: ReactNode; detail?: ReactNode; surface: string }) {
  return (
    <div className={cn('flex flex-col gap-0.5 rounded-2xl px-3 py-2.5', surface)}>
      <span className="text-xs text-default-500">{label}</span>
      <span className="font-mono text-2xl font-extrabold">{value}</span>
      {detail && <span className="text-xs text-default-500">{detail}</span>}
    </div>
  );
}

/** "last 12 · 41.20 (−2.10s)" so a trend shows up next to the all-time figure. */
function recentDetail(recent: SpeedSummary | null, overall: SpeedSummary, key: 'memo' | 'exec' | 'total') {
  if (!recent) return undefined;
  const delta = recent[key] - overall[key];
  return <>last {RECENT_SOLVES} · {formatTime(recent[key])} <span className="font-mono">({signedSeconds(delta)})</span></>;
}

function Legend() {
  return (
    <span className="flex items-center gap-3 text-xs text-default-500">
      <span className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', MEMO_FILL)} />Memo</span>
      <span className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', EXEC_FILL)} />Exec</span>
    </span>
  );
}

/** Memo then exec as one bar, with a 2px gap between the segments. */
function SplitBar({ memo, exec, max }: { memo: number; exec: number; max: number }) {
  return (
    <span className="flex h-3 w-full gap-[2px]" aria-hidden>
      <span className={cn('h-full rounded-l-[4px]', MEMO_FILL)} style={{ width: `${(memo / max) * 100}%` }} />
      <span className={cn('h-full rounded-r-[4px]', EXEC_FILL)} style={{ width: `${(exec / max) * 100}%` }} />
    </span>
  );
}

export default function MemoExecPanel({ solves, surface = 'bg-content1' }: { solves: Solve[] | undefined; surface?: string }) {
  const [scope, setScope] = useState<SpeedScope>('solved');
  const modeCounts = useMemo(() => speedModeCounts(solves, scope), [solves, scope]);
  const modes = TIMER_MODES.filter(mode => modeCounts.has(mode));
  const [pickedMode, setMode] = useState<TimerMode | null>(null);
  const mode = pickedMode && modes.includes(pickedMode)
    ? pickedMode
    : [...modeCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '3BLD';

  const analysis = useMemo(() => analyseSpeed(solves, mode, scope), [solves, mode, scope]);
  const { overall, recent, byAlgCount, perAlgCost, commSpeeds } = analysis;
  const maxTotal = Math.max(...byAlgCount.map(row => row.memo + row.exec), 1);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      {modes.length > 1 && (
        <Segmented<TimerMode> label="Solve type" size="sm" className="min-w-56 flex-1" value={mode} onChange={setMode} options={modes} />
      )}
      <Segmented<SpeedScope>
        label="Solves counted"
        size="sm"
        className="min-w-64 flex-1"
        value={scope}
        onChange={setScope}
        options={[{ value: 'solved', label: 'Successes' }, { value: 'known', label: '+ Known DNFs' }]}
      />
    </div>
  );

  if (!overall) {
    return (
      <div className="flex flex-col gap-3">
        {controls}
        <p className={cn('rounded-[14px] px-3 py-8 text-center text-sm text-default-500', surface)}>
          Memo and exec splits appear once you finish analysed solves on a smart cube
        </p>
      </div>
    );
  }

  const algRange = `${byAlgCount[0].algs}–${byAlgCount.at(-1)!.algs}`;

  return (
    <div className="flex flex-col gap-4">
      {controls}
      <p className="text-xs text-default-500">
        Medians of {overall.count} {mode} solves with {byAlgCount.length > 1 ? algRange : byAlgCount[0].algs} algs
        {scope === 'known' ? ', including DNFs with a known cause.' : '.'}
      </p>

      <section className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Memo and exec overview">
        <Tile surface={surface} label="Memo" value={formatTime(overall.memo)} detail={recentDetail(recent, overall, 'memo') ?? `${seconds(overall.memoPerAlg)} per alg`} />
        <Tile surface={surface} label="Exec" value={formatTime(overall.exec)} detail={recentDetail(recent, overall, 'exec') ?? `${seconds(overall.execPerAlg)} per alg`} />
        <Tile surface={surface} label="Per alg" value={seconds(overall.execPerAlg)} detail={`exec · ${seconds(overall.memoPerAlg)} memo`} />
        <Tile
          surface={surface}
          label="Memo share"
          value={`${Math.round(overall.memoShare * 100)}%`}
          detail={`of ${formatTime(overall.total)} total`}
        />
      </section>

      {perAlgCost && byAlgCount.length > 1 && (
        <p className={cn('rounded-2xl px-3 py-2.5 text-sm', surface)}>
          Each extra alg adds about <span className="font-mono font-bold">{signedSeconds(perAlgCost.memo)}</span> memo
          and <span className="font-mono font-bold">{signedSeconds(perAlgCost.exec)}</span> exec.
        </p>
      )}

      <section className="flex flex-col gap-2" aria-label="Memo and exec by number of algs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-default-500">By number of algs</h3>
          <Legend />
        </div>
        {byAlgCount.map(row => (
          <div key={row.algs} className={cn('flex flex-col gap-1.5 rounded-[14px] px-3 py-2.5', surface)}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-bold">
                {row.algs} algs <span className="font-normal text-default-500">· {row.count} {row.count === 1 ? 'solve' : 'solves'}</span>
              </span>
              <span className="font-mono text-sm font-bold">{formatTime(row.memo + row.exec)}</span>
            </div>
            <SplitBar memo={row.memo} exec={row.exec} max={maxTotal} />
            <span className="flex flex-wrap gap-x-3 font-mono text-xs text-default-500">
              <span>memo {formatTime(row.memo)}</span>
              <span>exec {formatTime(row.exec)}</span>
              <span>{seconds(row.execPerAlg)}/alg exec</span>
            </span>
          </div>
        ))}
      </section>

      {commSpeeds.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Comm execution speed">
          <h3 className="text-[13px] font-semibold text-default-500">Median time per comm</h3>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {commSpeeds.map(comm => (
              <Tile key={comm.type} surface={surface} label={comm.type} value={seconds(comm.median)} detail={`${comm.count.toLocaleString()} comms`} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
