import { cn, Spinner } from '@heroui/react';
import { Link } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import { Check, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useEffect, useMemo, useState, type PointerEvent, type ReactNode } from 'react';
import { TimerRenderer, type Timer as PrecisionTimer } from 'react-use-precision-timer';
import BTCubeDisplay from '@/components/shared/bt-cube-display';
import DrawScramble from '@/components/shared/draw-scramble';
import { CubeStore } from '@/lib/cube/smart-cube';
import { holdScreenAwake } from '@/lib/platform';
import { ResultsStore } from '@/timer/logic/result-store';
import { SessionStore } from '@/timer/logic/session-store';
import { computeSessionStats, formatStat, formatTime, getListTime, PLUS_TWO_MS } from '@/timer/logic/stats';
import { TimerStore } from '@/timer/logic/timer-store';
import useCubeTimer, { HOLD_DOWN_TIME } from '@/timer/logic/use-cube-timer';
import { CubePill, SessionPill } from '../components/pills';
import SolveDetailSheet, { type SolveSelection } from '../components/solve-detail-sheet';
import SuccessBar from '../components/success-bar';
import { openCubeSheet, updateShell } from '../shell-store';

type CubeTimer = ReturnType<typeof useCubeTimer>;

const timeFont = 'font-mono font-extrabold tracking-[-0.04em] leading-none tabular-nums';

function ScrambleView() {
  const scramble = useStore(TimerStore, state => state.scramble);
  const scrambleIdx = useStore(TimerStore, state => state.scrambleIdx);
  const solveType = useStore(SessionStore, state => state.activeSession?.type);
  const hasParity = useStore(
    TimerStore,
    state => state.originalScramble.split(' ').filter(s => s.length === 1 || s[1] !== '2').length % 2 === 1
  );
  const moves = scramble.trim() ? scramble.split(' ') : [];
  const done = moves.length > 0 && scrambleIdx === moves.length;

  return (
    <section className="px-4 pt-5" aria-label="Scramble">
      <div className="mb-2.5 flex items-center justify-between text-xs font-semibold tracking-[0.06em] text-default-500">
        <span className="flex items-center gap-2">
          SCRAMBLE
          {hasParity && solveType === 'Edges' && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] tracking-normal text-secondary-foreground">Parity</span>
          )}
        </span>
        {moves.length > 0 && <span>{Math.min(scrambleIdx + 1, moves.length)} / {moves.length}</span>}
      </div>
      {moves.length === 0 && (
        <div className="flex h-[38px] items-center gap-2 text-sm text-default-500"><Spinner size="sm" /> Generating scramble…</div>
      )}
      {done ? (
        <div className="flex h-[84px] items-center justify-center text-primary" aria-label="Scrambled">
          <Check className="h-8 w-8" strokeWidth={3} />
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-x-0.5 gap-y-1 font-mono text-[22px] font-bold">
          {moves.map((move, i) => (
            <span
              key={`${scramble}-${i}`}
              className={cn(
                'min-w-[2.6ch] rounded-lg px-1 py-0.5 text-center',
                i < scrambleIdx && 'text-primary',
                i === scrambleIdx && 'bg-primary text-primary-foreground',
                i > scrambleIdx && move.includes('w') && 'text-secondary',
              )}
            >
              {move}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function PeekTile({ label, hidden, onToggle, children, hint }: { label: string; hidden: boolean; onToggle: () => void; children: ReactNode; hint?: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={!hidden}
      aria-label={`${label}. ${hidden ? 'Show' : 'Hide'}`}
      className="relative flex h-[clamp(112px,18dvh,148px)] items-center justify-center overflow-hidden rounded-[20px] bg-content1"
    >
      <span className="absolute left-3 top-2.5 z-10 text-xs font-semibold text-default-500">{label}</span>
      <div className={cn('h-full w-full pt-5', hidden && 'invisible')}>{children}</div>
      {hidden && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-xs font-semibold text-default-600">
          <Eye className="h-5 w-5" />
          {hint}
        </span>
      )}
      {!hidden && <EyeOff className="absolute right-3 top-2.5 h-3.5 w-3.5 text-default-400" aria-hidden="true" />}
    </button>
  );
}

function PeekTiles() {
  const cube = useStore(CubeStore, state => state.cube);
  const scramble = useStore(TimerStore, state => state.scramble);
  const scrambleIdx = useStore(TimerStore, state => state.scrambleIdx);
  const originalScramble = useStore(TimerStore, state => state.originalScramble);
  const nearEnd = scramble.split(' ').length - scrambleIdx <= 5;
  const [showCube, setShowCube] = useState(false);
  const [showTarget, setShowTarget] = useState(false);

  // Each new scramble starts hidden again, like the desktop hover cards.
  useEffect(() => {
    setShowCube(false);
    setShowTarget(false);
  }, [originalScramble]);

  return (
    <div className="grid grid-cols-2 gap-3 px-4">
      {cube ? (
        <PeekTile label="Live cube" hidden={nearEnd && !showCube} onToggle={() => setShowCube(v => !v)} hint="Hidden near the end">
          <BTCubeDisplay className="h-full w-full" />
        </PeekTile>
      ) : (
        <button
          type="button"
          onClick={openCubeSheet}
          className="flex h-[clamp(112px,18dvh,148px)] flex-col items-center justify-center gap-1 rounded-[20px] border border-dashed border-default-300 text-sm font-semibold text-primary"
        >
          Connect a cube
          <span className="px-3 text-center text-xs font-normal text-default-500">Scramble tracking and solve analysis need a smart cube</span>
        </button>
      )}
      <PeekTile label="Target state" hidden={!showTarget} onToggle={() => setShowTarget(v => !v)}>
        {showTarget && <DrawScramble className="h-full w-full p-1" scramble={scramble} />}
      </PeekTile>
    </div>
  );
}

function MiniStats() {
  const results = useStore(ResultsStore, state => state.results);
  const stats = useMemo(() => computeSessionStats(results), [results]);
  const item = (label: string, value: string, accent?: boolean) => (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] font-semibold text-default-500">{label}</span>
      <span className={cn('font-mono text-lg font-bold', accent && 'text-success')}>{value}</span>
    </div>
  );
  return (
    <Link to="/solves" className="mx-4 mt-3 flex flex-col gap-2.5 rounded-[20px] bg-content1 px-3.5 py-3 active:opacity-80" aria-label="Session statistics. Open solves">
      <div className="grid grid-cols-3 gap-2">
        {item('Mo3', formatStat(stats.currentMo3, '–'))}
        {item('Ao5', formatStat(stats.currentAo5, '–'))}
        {item('Best', formatStat(stats.bestTime, '–'), true)}
      </div>
      <SuccessBar results={results} />
    </Link>
  );
}

function LastSolve({ analyzing, onOpen }: { analyzing: boolean; onOpen: (selection: SolveSelection) => void }) {
  const results = useStore(ResultsStore, state => state.results);
  if (analyzing) {
    return <span className="flex h-9 items-center gap-2 text-sm text-default-500"><Spinner size="sm" /> Analyzing solve…</span>;
  }
  const last = results.at(-1);
  const id = last?.id;
  if (!last || id === undefined) return <span className="h-9" />;
  const reason = last.analysis?.dnfReason;
  return (
    <button
      type="button"
      onPointerDown={event => event.stopPropagation()}
      onClick={() => onOpen({ id, index: results.length - 1 })}
      className="flex h-9 items-center gap-2 rounded-full bg-content1 px-3.5 text-sm font-semibold"
    >
      <span className="text-default-500">Last</span>
      <span className={cn('font-mono', last.solveState === 'DNF' && 'text-danger')}>{getListTime(last)}</span>
      {reason && <span className={cn('text-xs', last.solveState === 'DNF' ? 'text-danger' : 'text-warning-600')}>· {reason}</span>}
    </button>
  );
}

/**
 * The solve the big time is showing: why it failed, if it did, and its memo.
 * Tapping opens the solve once it's saved.
 */
function ResultChip({ reason, dnf, plusTwo, memo, onOpen }: { reason?: string; dnf: boolean; plusTwo: boolean; memo: number | null; onOpen?: () => void }) {
  const penalty = dnf ? 'DNF, ' : plusTwo ? 'Plus 2, ' : '';
  const label = [reason && `${penalty}${reason}`, memo !== null && `Memo ${formatTime(memo)}`].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      onPointerDown={event => event.stopPropagation()}
      onClick={onOpen}
      aria-disabled={!onOpen}
      aria-label={onOpen ? `${label}. Open solve` : label}
      className="flex h-9 items-center gap-2 rounded-full bg-content1 pl-3.5 pr-2.5 text-sm font-semibold"
    >
      {reason && <span className={dnf ? 'text-danger' : 'text-warning-600'}>{reason}</span>}
      {reason && memo !== null && <span className="text-default-400" aria-hidden="true">·</span>}
      {memo !== null && (
        <span className="flex items-center gap-1.5">
          <span className="text-default-500">Memo</span>
          <span className="font-mono">{formatTime(memo)}</span>
        </span>
      )}
      {onOpen ? <ChevronRight className="h-4 w-4 text-default-400" aria-hidden="true" /> : <Spinner size="sm" color="default" className="scale-75" />}
    </button>
  );
}

function TimerPad({ cubeTimer, onOpenSolve }: { cubeTimer: CubeTimer; onOpenSolve: (selection: SolveSelection) => void }) {
  const { press, cancel, phase, analyzing, memoTime } = cubeTimer;
  const last = useStore(ResultsStore, state => state.results.at(-1));
  const lastIndex = useStore(ResultsStore, state => state.results.length - 1);

  // The time left on the pad after a solve; zero after a discard or on a fresh load.
  const shown = phase === 'INACTIVE' ? cubeTimer.stopwatch.getElapsedRunningTime() : 0;
  const saved = !analyzing && shown > 0 && last?.id !== undefined && Math.abs(last.solveTime - shown) < 50 ? last : null;
  const memo = shown > 0 ? memoTime : null;
  const reason = saved?.analysis?.dnfReason;
  const dnf = saved?.solveState === 'DNF';
  const plusTwo = saved?.solveState === 'PLUS_TWO';
  const showResult = (analyzing || saved !== null) && (memo !== null || reason !== undefined);
  const savedId = saved?.id;
  const openSaved = savedId !== undefined ? () => onOpenSolve({ id: savedId, index: lastIndex }) : undefined;

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    press(true);
  };
  const onPointerUp = () => press(false);
  const onPointerCancel = () => {
    if (cubeTimer.state.current === 'HOLDING_DOWN') cancel();
    else press(false);
  };

  const render = (timer: PrecisionTimer) => {
    const holding = cubeTimer.state.current === 'HOLDING_DOWN';
    const running = timer.getElapsedRunningTime();
    const ready = holding && running >= HOLD_DOWN_TIME;
    const time = holding ? 0 : running;
    return (
      <span className={cn(timeFont, 'text-[clamp(64px,22vw,108px)]', holding ? (ready ? 'text-success' : 'text-warning') : dnf ? 'text-danger' : plusTwo && 'text-warning')}>
        {/* A +2 shows the time that counts, as the solves list does. */}
        {!holding && plusTwo ? (
          <>{formatTime(time + PLUS_TWO_MS)}<span className="text-[0.5em]">+</span></>
        ) : formatTime(time)}
      </span>
    );
  };

  return (
    <div
      className="flex min-h-[180px] flex-1 touch-none select-none flex-col items-center justify-center gap-4"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={event => event.preventDefault()}
      role="button"
      aria-label="Timer. Touch and hold to start, release to begin memo"
    >
      <TimerRenderer timer={cubeTimer.stopwatch} renderRate={phase === 'INACTIVE' ? 4 : 30} render={render} />
      {/* Keep the chip's space while holding so the time doesn't jump. */}
      <div className={cn('flex h-9 items-center', phase !== 'INACTIVE' && 'invisible')}>
        {showResult ? (
          <ResultChip reason={reason} dnf={dnf} plusTwo={plusTwo} memo={memo} onOpen={openSaved} />
        ) : (
          <LastSolve analyzing={analyzing} onOpen={onOpenSolve} />
        )}
      </div>
    </div>
  );
}

function SolvingOverlay({ cubeTimer }: { cubeTimer: CubeTimer }) {
  const { press, cancel, memoTime, moveCount } = cubeTimer;

  const render = (timer: PrecisionTimer) => {
    const elapsed = timer.getElapsedRunningTime();
    return (
      <span className="flex flex-col items-center gap-[18px]">
        <span className={cn(timeFont, 'text-[clamp(72px,24vw,116px)]')}>{formatTime(elapsed)}</span>
        {/* The split appears on the first turn; its row is kept so the time doesn't move. */}
        <span className={cn('flex gap-2.5 font-mono text-[15px] font-semibold', memoTime === null && 'invisible')}>
          <span className="rounded-[10px] border border-default-200 bg-content1 px-2.5 py-1.5 text-default-500">
            Memo <span className="text-foreground">{formatTime(memoTime ?? 0)}</span>
          </span>
          <span className="rounded-[10px] border border-default-200 bg-content1 px-2.5 py-1.5 text-default-500">
            Exec <span className="text-foreground">{formatTime(elapsed - (memoTime ?? 0))}</span>
          </span>
        </span>
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex touch-none select-none flex-col items-center justify-center bg-background"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        press(true);
      }}
      onPointerUp={() => press(false)}
      onContextMenu={event => event.preventDefault()}
      role="button"
      aria-label="Tap anywhere to stop the timer"
    >
      <div className="absolute inset-x-0 top-[max(env(safe-area-inset-top),16px)] flex items-center justify-between px-4 pt-2">
        <span className="flex items-center gap-2 rounded-full border border-default-200 bg-content1 px-3.5 py-2 text-[13px] font-semibold text-default-500">
          <span className={cn('h-2 w-2 rounded-full', memoTime === null ? 'bg-primary' : 'bg-warning')} />
          {memoTime === null ? 'Memo' : `Solving · ${moveCount} moves`}
        </span>
        <button
          type="button"
          className="h-11 rounded-full px-3 text-[13px] font-semibold text-default-500"
          onPointerDown={event => event.stopPropagation()}
          onPointerUp={event => event.stopPropagation()}
          onClick={cancel}
        >
          Discard
        </button>
      </div>
      <TimerRenderer timer={cubeTimer.stopwatch} renderRate={30} render={render} />
    </div>
  );
}

export default function TimerScreen() {
  const cubeTimer = useCubeTimer();
  const { phase } = cubeTimer;
  const solving = phase === 'ACTIVE' || phase === 'FINISHING';
  const [selected, setSelected] = useState<SolveSelection | null>(null);

  useEffect(() => holdScreenAwake(), []);

  useEffect(() => {
    updateShell({ immersive: solving });
    return () => updateShell({ immersive: false });
  }, [solving]);

  return (
    <div className="flex h-full flex-col pb-3">
      <header className="flex items-center justify-between gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]">
        <SessionPill />
        <CubePill />
      </header>
      <ScrambleView />
      <TimerPad cubeTimer={cubeTimer} onOpenSolve={setSelected} />
      <PeekTiles />
      <MiniStats />
      {solving && <SolvingOverlay cubeTimer={cubeTimer} />}
      <SolveDetailSheet selection={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
