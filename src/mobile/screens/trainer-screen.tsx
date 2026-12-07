import { Button, cn, Skeleton } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import { ArrowRight, Layers, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Cell, Pie, PieChart } from 'recharts';
import { DrawLiveMoves } from '@/algs/components/live-cube-display';
import { algDb } from '@/algs/logic/alg-db';
import { SPEED_CATEGORIES, type SpeedRange } from '@/algs/logic/alg-stats';
import { AlgStore, nextAlgs, setCurrentSet, trainSlowCases } from '@/algs/logic/alg-store';
import { ALG_SETS, type AlgSet } from '@/algs/logic/algs';
import { useRankedCases, useSetAttempts, useSpeedStats } from '@/algs/logic/use-alg-stats';
import { MoveStore, retryAlg, useAlgTrainer } from '@/algs/logic/use-alg-trainer';
import BTCubeDisplay from '@/components/shared/bt-cube-display';
import { CubeStore } from '@/lib/cube/smart-cube';
import { haptics, holdScreenAwake } from '@/lib/platform';
import Segmented from '../components/segmented';
import Sheet from '../components/sheet';
import TrainerSetupSheet from '../components/trainer-setup-sheet';
import { openCubeSheet } from '../shell-store';

const SPEED_COLORS = [
  'hsl(var(--heroui-success-200))',
  'hsl(var(--heroui-success-400))',
  'hsl(var(--heroui-success-600))',
  'hsl(var(--heroui-success-800))',
  'hsl(var(--heroui-default-300))',
];

function timeColor(seconds: number) {
  if (seconds < 0.7) return 'text-success';
  if (seconds < 1.0) return 'text-success-300 dark:text-success-200';
  if (seconds < 1.3) return 'text-warning-600';
  return 'text-danger';
}

function AttemptTime({ ms, className }: { ms: number; className?: string }) {
  const seconds = ms / 1000;
  return <span className={cn(className, timeColor(seconds))}>{seconds.toFixed(2)}s</span>;
}

function CurrentCases() {
  const currentAlgs = useStore(AlgStore, state => state.currentAlgs);
  const currentAlgIdx = useStore(AlgStore, state => state.currentAlgIdx);
  const retries = useStore(AlgStore, state => state.retries);
  const algsLoaded = useStore(AlgStore, state => state.algs.length > 0);
  const selected = useStore(AlgStore, state => state.selectedCases.length);

  let content;
  if (!algsLoaded) {
    content = <Skeleton className="h-14 w-64 rounded-xl" />;
  } else if (!currentAlgs) {
    content = (
      <p className="max-w-[260px] text-center text-[15px] text-default-500">
        {selected === 0 ? 'Choose some letters to train in the setup sheet.' : 'No algorithms match the selected letters.'}
      </p>
    );
  } else {
    const len = currentAlgs.length;
    content = (
      <>
        <div className={cn('flex flex-wrap justify-center gap-x-2.5 gap-y-1 font-mono font-extrabold tracking-tight', len > 4 ? 'text-[42px]' : 'text-[54px]')}>
          {currentAlgs.map((alg, idx) => (
            <span
              key={`${alg.case.first}${alg.case.second}${idx}`}
              className={cn(
                'px-1',
                idx < currentAlgIdx && 'text-primary',
                idx === currentAlgIdx && 'border-b-4 border-foreground',
                idx > currentAlgIdx && 'text-default-400'
              )}
            >
              {alg.case.first + alg.case.second}
            </span>
          ))}
        </div>
        <span className="text-[13px] text-default-500">
          Case {Math.min(currentAlgIdx + 1, len)} of {len} · {retries} retr{retries === 1 ? 'y' : 'ies'}
        </span>
      </>
    );
  }

  return <div className="flex min-h-[170px] flex-1 flex-col items-center justify-center gap-3.5 px-4">{content}</div>;
}

function LiveCubeTile() {
  const cube = useStore(CubeStore, state => state.cube);
  const showMoves = useStore(MoveStore, state => state.showMoves);
  const moves = useStore(MoveStore, state => state.moves);
  if (!cube) {
    return (
      <button type="button" onClick={openCubeSheet} className="flex h-32 flex-col items-center justify-center rounded-[18px] border border-dashed border-default-300 px-2 text-center text-sm font-semibold text-primary">
        Connect a cube
      </button>
    );
  }
  return (
    <div className="relative h-32 overflow-hidden rounded-[18px] bg-content1">
      <span className="absolute left-2.5 top-2 z-10 text-[11px] font-semibold text-default-500">{showMoves ? 'Moves' : 'Live'}</span>
      {showMoves ? <DrawLiveMoves moves={moves} className="h-full w-full" /> : <BTCubeDisplay className="h-full w-full" />}
    </div>
  );
}

function RecentTile({ onOpen }: { onOpen: () => void }) {
  const attempts = useSetAttempts();
  const recent = attempts?.slice(-4).reverse() ?? [];
  return (
    <button type="button" onClick={onOpen} className="flex h-32 flex-col gap-1.5 rounded-[18px] bg-content1 px-3 py-2.5 text-left" aria-label="Recent results. Open all results">
      <span className="flex w-full justify-between text-[11px] font-semibold text-default-500">
        <span>Recent</span>
        <span>{attempts?.length ?? 0} total</span>
      </span>
      {recent.length === 0 && <span className="text-[13px] text-default-500">No results yet</span>}
      <span className="flex w-full flex-col gap-[5px] font-mono text-sm font-semibold">
        {recent.map(result => (
          <span key={result.id} className="flex justify-between">
            <span>{result.case}</span>
            <AttemptTime ms={result.time} />
          </span>
        ))}
      </span>
    </button>
  );
}

function ResultsSheet({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const attempts = useSetAttempts();
  const currentSet = useStore(AlgStore, state => state.currentSet);
  const shown = attempts?.slice(-20).reverse() ?? [];
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Results"
      subtitle={attempts?.length ? `${currentSet} · showing ${shown.length} of ${attempts.length}` : currentSet}
    >
      <div className="flex flex-col overflow-hidden rounded-2xl bg-content2">
        {shown.length === 0 && <p className="p-4 text-sm text-default-500">No results yet</p>}
        {shown.map(result => (
          <div key={result.id} className="flex items-center gap-3 border-b border-divider py-1 pl-3.5 pr-1.5 last:border-b-0">
            <span className="flex-1 font-mono text-base font-semibold">{result.case}</span>
            <AttemptTime ms={result.time} className="font-mono text-base font-semibold" />
            <Button isIconOnly variant="light" aria-label={`Delete ${result.case} result`} className="h-11 w-11 min-w-11" onPress={() => void algDb.algAttempts.delete(result.id!)}>
              <Trash2 className="h-[18px] w-[18px] text-danger" />
            </Button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function SpeedCard() {
  const [range, setRange] = useState<SpeedRange>('all-time');
  const { hasData, chartData, average } = useSpeedStats(range);

  return (
    <div className="flex flex-col gap-2 rounded-[18px] bg-content1 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold">Speed</h2>
        <Segmented<SpeedRange>
          size="sm"
          label="Time range"
          className="w-[168px]"
          value={range}
          onChange={setRange}
          options={[{ value: 'all-time', label: 'All' }, { value: 'last-day', label: 'Day' }, { value: 'last-month', label: 'Month' }]}
        />
      </div>
      {hasData ? (
        <div className="flex items-center gap-3">
          <div className="relative h-[124px] w-[124px] shrink-0">
            <PieChart width={124} height={124}>
              <Pie data={chartData} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" strokeWidth={0} isAnimationActive={false}>
                {chartData.map((_, index) => <Cell key={index} fill={SPEED_COLORS[index]} />)}
              </Pie>
            </PieChart>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold">{Number.isFinite(average) ? `${average.toFixed(2)}s` : '–'}</span>
              <span className="text-[10px] font-medium text-default-500">Average</span>
            </div>
          </div>
          <ul className="flex flex-col gap-1 text-sm text-default-600">
            {SPEED_CATEGORIES.map((category, index) => (
              <li key={category} className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SPEED_COLORS[index] }} />
                <span className="w-20">{category}</span>
                <span className="font-mono font-semibold text-foreground">{chartData[index].value}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-default-500">No results in this range yet.</p>
      )}
    </div>
  );
}

function FastSlowCard() {
  const ranked = useRankedCases();
  const fastest = ranked.slice(0, 4);
  const slowest = ranked.slice(-4).reverse();

  const trainSlow = () => {
    void haptics.tap();
    trainSlowCases(ranked);
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-[18px] bg-content1 p-3.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-bold">Fast · Slow</h2>
        <Button size="sm" variant="bordered" radius="full" className="font-bold" isDisabled={ranked.length === 0} onPress={trainSlow}>
          Train slow
        </Button>
      </div>
      {ranked.length === 0 ? (
        <p className="text-sm text-default-500">No data yet</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 font-mono text-sm font-semibold">
          <ul className="flex flex-col gap-1.5">
            {fastest.map(([cas, time]) => (
              <li key={cas} className="flex justify-between rounded-lg bg-success/10 px-2.5 py-1.5 text-success-600 dark:text-success">
                <span>{cas}</span><span>{time.toFixed(2)}s</span>
              </li>
            ))}
          </ul>
          <ul className="flex flex-col gap-1.5">
            {slowest.map(([cas, time]) => (
              <li key={cas} className="flex justify-between rounded-lg bg-danger/10 px-2.5 py-1.5 text-danger">
                <span>{cas}</span><span>{time.toFixed(2)}s</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function TrainerScreen() {
  useAlgTrainer();
  const navigate = useNavigate();
  const currentSet = useStore(AlgStore, state => state.currentSet);
  const selected = useStore(AlgStore, state => state.selectedCases.length);
  const [setupOpen, setSetupOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);

  useEffect(() => holdScreenAwake(), []);

  return (
    <div className="h-full overflow-y-auto overscroll-contain pb-4">
      <header className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),16px)]">
        <h1 className="pt-2 text-[32px] font-extrabold tracking-tight">Trainer</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Play Stack"
            onClick={() => {
              void haptics.tap();
              void navigate({ to: '/stack' });
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-default-200 bg-content1 active:opacity-70"
          >
            <Layers className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="flex h-10 items-center gap-1.5 rounded-full border border-default-200 bg-content1 px-3.5 text-sm font-semibold active:opacity-70"
          >
            <SlidersHorizontal className="h-4 w-4" />
            {selected === 0 ? 'Choose letters' : `${selected} letter${selected === 1 ? '' : 's'}`}
          </button>
        </div>
      </header>
      <Segmented<AlgSet>
        label="Alg set"
        className="mx-4 mt-3.5"
        value={currentSet}
        options={ALG_SETS}
        onChange={setCurrentSet}
      />

      <CurrentCases />

      <div className="grid grid-cols-[128px_minmax(0,1fr)] gap-2.5 px-4">
        <LiveCubeTile />
        <RecentTile onOpen={() => setResultsOpen(true)} />
      </div>

      <div className="grid grid-cols-2 gap-2.5 px-4 pt-3">
        <Button
          className="h-[60px] rounded-[18px] text-[17px] font-bold"
          variant="flat"
          startContent={<RotateCcw className="h-5 w-5" />}
          onPress={() => {
            void haptics.tap();
            retryAlg();
          }}
        >
          Retry
        </Button>
        <Button
          className="h-[60px] rounded-[18px] text-[17px] font-bold"
          color="primary"
          endContent={<ArrowRight className="h-5 w-5" />}
          onPress={() => {
            void haptics.tap();
            nextAlgs();
          }}
        >
          Next set
        </Button>
      </div>

      <div className="flex flex-col gap-2.5 px-4 pt-3">
        <SpeedCard />
        <FastSlowCard />
      </div>

      <TrainerSetupSheet isOpen={setupOpen} onOpenChange={setSetupOpen} />
      <ResultsSheet isOpen={resultsOpen} onOpenChange={setResultsOpen} />
    </div>
  );
}
