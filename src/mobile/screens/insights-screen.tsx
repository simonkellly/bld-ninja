import { Button, cn } from '@heroui/react';
import { RefreshCw } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState, type ReactNode } from 'react';
import { algDb, type AlgAttempt, type InversePerformed } from '@/algs/logic/alg-db';
import type { AlgSet } from '@/sheets/model/sets';
import { useAlgLookup } from '@/algs/logic/use-alg-lookup';
import { useLetters } from '@/lib/cube/letter-scheme-store';
import { keyLabel } from '@/sheets/model/cases';
import { analyseAlgSet, dnfAlgIssues, dnfReasonCounts, overviewStats, type SetAnalysis } from '@/analysis/compute';
import DrawScramble from '@/components/shared/draw-scramble';
import { useReanalyseAll } from '@/timer/logic/solve-actions';
import { timerDb, type Solve } from '@/timer/logic/timer-db';
import MemoExecPanel from '@/analysis/memo-exec-panel';
import Segmented from '../components/segmented';

type Section = 'dnf' | 'speed' | 'edges' | 'corners';
type Metric = 'slowest' | 'retries' | 'inverses';
const METRIC_ORDER: readonly Metric[] = ['slowest', 'retries', 'inverses'];

const SET_FOR_SECTION: Record<Exclude<Section, 'dnf' | 'speed'>, AlgSet> = {
  edges: 'UF Edges',
  corners: 'UFR Corners',
};

type CaseRowData = { case: string; subtitle?: string; trailing: ReactNode };

const METRICS: Record<Metric, { label: string; empty: string; rows: (analysis: SetAnalysis) => CaseRowData[] }> = {
  slowest: {
    label: 'Slowest',
    empty: 'Cases need at least 3 attempts to be ranked',
    rows: analysis => analysis.slowestCases.map(c => ({
      case: c.case,
      subtitle: `${c.attemptCount} attempts`,
      trailing: <>
        <span className="font-mono text-base font-bold">{(c.medianTime / 1000).toFixed(2)}s</span>
        <span className="text-[11px] text-default-500">median · {(c.avgTime / 1000).toFixed(2)} avg</span>
      </>,
    })),
  },
  retries: {
    label: 'Most retries',
    empty: 'No retries recorded',
    rows: analysis => analysis.mostRetries.map(c => ({
      case: c.case,
      trailing: <span className="rounded-full bg-warning/15 px-2.5 py-1 text-sm font-semibold text-warning-600">{c.retries} retries</span>,
    })),
  },
  inverses: {
    label: 'Most inverses',
    empty: 'No inverses recorded',
    rows: analysis => analysis.mostInverses.map(c => ({
      case: c.case,
      trailing: <span className="rounded-full bg-secondary/15 px-2.5 py-1 text-sm font-semibold text-secondary">{c.count} inverses</span>,
    })),
  },
};

function OverviewTile({ value, label, className }: { value: ReactNode; label: string; className: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-2xl bg-content1 px-3 py-2.5">
      <span className={cn('font-mono text-2xl font-extrabold', className)}>{value}</span>
      <span className="text-xs text-default-500">{label}</span>
    </div>
  );
}

function ExpandableRow({ title, subtitle, trailing, alg }: { title: string; subtitle?: ReactNode; trailing: ReactNode; alg?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      aria-expanded={alg ? open : undefined}
      disabled={!alg}
      onClick={() => setOpen(v => !v)}
      className={cn('flex w-full flex-col gap-2.5 rounded-[14px] px-3 py-2.5 text-left disabled:opacity-100', open ? 'bg-content2' : 'bg-content1')}
    >
      <span className="flex w-full items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="break-words font-mono text-[17px] font-bold">{title}</span>
          {subtitle && <span className="flex flex-wrap gap-1 text-xs text-default-500">{subtitle}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5">{trailing}</span>
      </span>
      {open && alg && (
        <span className="flex items-center gap-3">
          <DrawScramble reverse scramble={alg} className="h-24 w-36" />
          <span className="min-w-0 break-words font-mono text-xs text-default-500">{alg}</span>
        </span>
      )}
    </button>
  );
}

function ReanalyseButton() {
  const { run, running, label } = useReanalyseAll();
  return (
    <Button
      variant="flat"
      className="mx-4 mt-3 h-11 w-[calc(100%-2rem)] font-semibold"
      isLoading={running}
      startContent={!running && <RefreshCw className="h-4 w-4" />}
      onPress={() => void run()}
    >
      {label}
    </Button>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-[14px] bg-content1 px-3 py-8 text-center text-sm text-default-500">{children}</p>;
}

function DnfSection({ solves }: { solves: Solve[] | undefined }) {
  const issues = useMemo(() => dnfAlgIssues(solves), [solves]);
  const reasons = useMemo(() => dnfReasonCounts(solves), [solves]);
  return (
    <>
      {reasons.length > 0 && (
        <section className="px-4 pt-3" aria-label="DNF reasons">
          <h2 className="pb-2 text-[13px] font-semibold text-default-500">Why solves were DNFs</h2>
          <div className="flex flex-wrap gap-1.5">
            {reasons.map(({ reason, count }) => (
              <span key={reason} className="flex items-center gap-1.5 rounded-full bg-content1 px-2.5 py-1 text-[13px] font-semibold">
                {reason}
                <span className="font-mono text-danger">{count}</span>
              </span>
            ))}
          </div>
        </section>
      )}
      <ReanalyseButton />
      <p className="px-4 pt-3 text-xs text-default-500">Algorithms that caused One Move, Inverse or Bad Execution DNFs. Tap one to see its case.</p>
      <div className="flex flex-col gap-2 px-4 pt-2">
        {issues.length === 0 ? <Empty>No DNF algorithm issues found</Empty> : issues.map(group => (
          <ExpandableRow
            key={group.alg}
            title={group.alg}
            alg={group.alg}
            subtitle={group.issues.map((issue, i) => (
              <span key={i} className="rounded-full bg-danger/15 px-2 py-0.5 font-semibold text-danger">{issue}</span>
            ))}
            trailing={<><span className="text-xl font-bold text-danger">{group.issueCount}</span><span className="text-[11px] text-default-500">issues</span></>}
          />
        ))}
      </div>
    </>
  );
}

function SetSection({ set, algAttempts, inversePerformed }: { set: AlgSet; algAttempts: AlgAttempt[] | undefined; inversePerformed: InversePerformed[] | undefined }) {
  const [metric, setMetric] = useState<Metric>('slowest');
  const analysis = useMemo(() => (algAttempts ? analyseAlgSet(set, algAttempts, inversePerformed) : null), [set, algAttempts, inversePerformed]);
  const lookup = useAlgLookup(set);
  const letters = useLetters();
  const rows = analysis ? METRICS[metric].rows(analysis) : [];

  return (
    <>
      <div className="flex gap-2 px-4 pt-2.5" role="group" aria-label="Metric">
        {METRIC_ORDER.map(value => (
          <button
            key={value}
            type="button"
            aria-pressed={metric === value}
            onClick={() => setMetric(value)}
            className={cn(
              'h-8 rounded-full px-3 text-[13px] font-semibold',
              metric === value ? 'bg-foreground text-background' : 'border border-default-200 bg-content1'
            )}
          >
            {METRICS[value].label}
          </button>
        ))}
      </div>
      <p className="px-4 pt-3 text-xs text-default-500">Tap a case to see it on the cube.</p>
      <div className="flex flex-col gap-2 px-4 pt-2">
        {!analysis ? <Empty>No alg trainer data available</Empty> : rows.length === 0 ? <Empty>{METRICS[metric].empty}</Empty> : rows.map(row => (
          <ExpandableRow key={row.case} title={keyLabel(set, letters, row.case)} alg={lookup?.get(row.case)} subtitle={row.subtitle} trailing={row.trailing} />
        ))}
      </div>
    </>
  );
}

export default function InsightsScreen() {
  const solves = useLiveQuery(() => timerDb.solves.toArray());
  const algAttempts = useLiveQuery(() => algDb.algAttempts.toArray());
  const inversePerformed = useLiveQuery(() => algDb.inversePerformed.toArray());
  const [section, setSection] = useState<Section>('dnf');
  const overview = useMemo(() => overviewStats(solves, algAttempts, inversePerformed), [solves, algAttempts, inversePerformed]);

  return (
    <div className="h-full overflow-y-auto overscroll-contain pb-4">
      <header className="px-4 pt-[max(env(safe-area-inset-top),16px)]">
        <h1 className="pt-2 text-[32px] font-extrabold tracking-tight">Insights</h1>
      </header>

      <section className="grid grid-cols-2 gap-2 px-4 pt-3.5" aria-label="Overview">
        <OverviewTile value={overview.totalSolves} label="Total solves" className="text-primary" />
        <OverviewTile value={`${overview.dnfRate}%`} label="DNF rate" className="text-danger" />
        <OverviewTile value={overview.totalAlgAttempts.toLocaleString()} label="Alg attempts" className="text-success" />
        <OverviewTile value={overview.totalInverses} label="Inverses performed" className="text-warning" />
      </section>

      <Segmented<Section>
        label="Analysis section"
        className="mx-4 mt-4"
        value={section}
        onChange={setSection}
        options={[{ value: 'dnf', label: 'DNFs' }, { value: 'speed', label: 'Speed' }, { value: 'edges', label: 'Edges' }, { value: 'corners', label: 'Corners' }]}
      />
      {section === 'dnf' && <DnfSection solves={solves} />}
      {section === 'speed' && <div className="px-4 pt-3"><MemoExecPanel solves={solves} /></div>}
      {(section === 'edges' || section === 'corners') && (
        <SetSection set={SET_FOR_SECTION[section]} algAttempts={algAttempts} inversePerformed={inversePerformed} />
      )}
    </div>
  );
}
