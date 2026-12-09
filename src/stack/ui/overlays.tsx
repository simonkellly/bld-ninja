import { cn } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { ArrowLeftRight, Bluetooth, ChevronDown, ChevronUp, Crown, Flame, Hand, Pause, Play, RotateCcw, Sparkles, Target, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useKeyLabel } from '@/algs/logic/use-trainer-letters';
import { StackHudStore } from '../hud';
import type { PairResult, StackResult } from '../model/run';

const safeTop = 'max(env(safe-area-inset-top), 16px)';
const safeBottom = 'max(env(safe-area-inset-bottom), 16px)';
const INK = 'text-[#18205b]';
const secs = (ms: number) => (ms / 1000).toFixed(2);

export type PoolName = { set: string; scope: string | null; count: number };

function IconButton({ label, onPress, children, className }: { label: string; onPress: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onPress} className={cn('stack-surface stack-press flex h-11 w-11 items-center justify-center rounded-full bg-white', INK, className)}>
      {children}
    </button>
  );
}

function PlayButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onPress}
      className={cn('stack-pink stack-press flex h-[68px] w-[200px] items-center justify-center rounded-full border-[3px] border-white text-white', disabled && 'opacity-50')}
    >
      <Play className="ml-1 h-8 w-8" fill="currentColor" strokeWidth={0} />
    </button>
  );
}

type StartProps = {
  best: number;
  poolName: PoolName;
  cubeName: string | null;
  canPlay: boolean;
  muted: boolean;
  onPlay: () => void;
  onClose: () => void;
  onCube: () => void;
  onCases: () => void;
  onToggleMute: () => void;
};

export function StartOverlay({ best, poolName, cubeName, canPlay, muted, onPlay, onClose, onCube, onCases, onToggleMute }: StartProps) {
  return (
    <div className="stack-font absolute inset-0 flex flex-col text-white">
      <div className="flex items-center justify-between px-4" style={{ paddingTop: safeTop }}>
        <IconButton label="Close" onPress={onClose}>
          <X className="h-5 w-5" strokeWidth={2.6} />
        </IconButton>
        <IconButton label={muted ? 'Unmute' : 'Mute'} onPress={onToggleMute}>
          {muted ? <VolumeX className="h-5 w-5" strokeWidth={2.4} /> : <Volume2 className="h-5 w-5" strokeWidth={2.4} />}
        </IconButton>
      </div>

      <div className="mt-8 flex flex-col items-center">
        <h1 className="stack-rise stack-glow select-none text-[56px] font-black uppercase leading-none tracking-[0.08em]">BLOCK-UP</h1>
        {best > 0 && (
          <div className={cn('stack-rise stack-surface mt-4 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 [animation-delay:80ms]', INK)}>
            <Crown className="h-4 w-4 text-[#ffb020]" fill="#ffc94d" strokeWidth={2.2} />
            <span className="text-[17px] font-black tabular-nums">{best}</span>
          </div>
        )}
      </div>

      <div className="flex-1" />

      <div className="flex flex-col items-center gap-5 px-5" style={{ paddingBottom: safeBottom }}>
        <PlayButton label="Play" onPress={onPlay} disabled={!canPlay} />
        <div className="flex w-full max-w-[380px] gap-2.5">
          <button type="button" onClick={onCube} className={cn('stack-surface stack-press flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white px-3.5 py-3 text-left', INK)}>
            {cubeName ? <Bluetooth className="h-[18px] w-[18px] shrink-0 text-[#22a8ff]" strokeWidth={2.6} /> : <Hand className="h-[18px] w-[18px] shrink-0 text-[#ff3d9e]" strokeWidth={2.6} />}
            <span className="truncate text-[15px] font-extrabold">{cubeName ?? 'Tap mode'}</span>
          </button>
          <button type="button" onClick={onCases} className={cn('stack-surface stack-press flex min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-3 text-left', INK)}>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[15px] font-extrabold">
                {poolName.set} <span className="tabular-nums text-[#18205b]/45">({poolName.count})</span>
              </span>
              {poolName.scope && <span className="truncate text-[13px] font-bold text-[#18205b]/55">{poolName.scope}</span>}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PlayHud({ onPause, onDecline }: { onPause: () => void; onDecline: () => void }) {
  const hud = useStore(StackHudStore);
  const label = useKeyLabel();
  const tapHint = hud.tapMode && (hud.phase === 'play' || hud.phase === 'revive');
  return (
    <div className="stack-font pointer-events-none absolute inset-0 flex flex-col text-white">
      <div className="relative flex items-start justify-between px-4" style={{ paddingTop: safeTop }}>
        <IconButton label="Pause" onPress={onPause} className="pointer-events-auto">
          <Pause className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} />
        </IconButton>
        <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: safeTop }}>
          <span key={hud.height} className="stack-tick stack-glow text-[68px] font-black leading-[0.95] tabular-nums">
            {hud.height}
          </span>
          <Streak streak={hud.streak} />
        </div>
        {hud.next ? (
          <div key={hud.next} className={cn('stack-pop stack-surface flex h-11 items-center gap-1 rounded-full bg-white pl-2.5 pr-3.5', INK)}>
            <ChevronUp className="h-4 w-4 text-[#18205b]/40" strokeWidth={3} />
            <span className="text-[17px] font-black tracking-wide">{label(hud.next)}</span>
          </div>
        ) : (
          <span className="w-11" />
        )}
      </div>

      {hud.wrong && (
        <div className="mt-20 flex justify-center">
          <div key={hud.wrong.key} className="stack-pop stack-pink flex items-center gap-2 rounded-full border-[2.5px] border-white px-4 py-1.5">
            {hud.wrong.inverse ? <ArrowLeftRight className="h-4 w-4" strokeWidth={3} /> : <X className="h-4 w-4" strokeWidth={3.2} />}
            <span className="text-[17px] font-black tracking-wide">{label(hud.wrong.did)}</span>
          </div>
        </div>
      )}

      {hud.countdown !== null && (
        <div className="flex flex-1 items-center justify-center">
          <span key={hud.countdown} className="stack-count stack-glow text-[150px] font-black leading-none tabular-nums">
            {hud.countdown}
          </span>
        </div>
      )}

      <div className="flex-1" />

      <div className="flex flex-col items-center gap-3 px-4" style={{ paddingBottom: safeBottom }}>
        {hud.phase === 'revive' && (
          <IconButton label="End run" onPress={onDecline} className="stack-pop pointer-events-auto">
            <X className="h-5 w-5" strokeWidth={2.8} />
          </IconButton>
        )}
        {tapHint && (
          <div className="relative mb-2 flex h-16 w-16 items-center justify-center" aria-hidden>
            <span className="stack-ring absolute inset-0 rounded-full border-2 border-white/70" />
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/25 backdrop-blur-md">
              <Hand className="h-6 w-6" strokeWidth={2.4} />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function Streak({ streak }: { streak: number }) {
  if (streak < 1) return <span className="h-5" />;
  const filled = ((streak - 1) % 3) + 1;
  return (
    <div className="mt-1.5 flex h-5 items-center gap-1.5">
      {[0, 1, 2].map(i => (
        <span key={i} className={cn('h-2 w-5 rounded-full transition-all duration-300', i < filled ? 'bg-white shadow-[0_2px_8px_rgba(18,26,84,0.25)]' : 'bg-white/35')} />
      ))}
      {streak >= 3 && <span className="stack-glow ml-1 text-[16px] font-black tabular-nums">{streak}</span>}
    </div>
  );
}

export function PauseOverlay({ muted, onResume, onQuit, onToggleMute }: { muted: boolean; onResume: () => void; onQuit: () => void; onToggleMute: () => void }) {
  return (
    <div className="stack-fade stack-font absolute inset-0 flex flex-col items-center justify-center gap-6 bg-[#18205b]/35 backdrop-blur-md">
      <PlayButton label="Resume" onPress={onResume} />
      <div className="flex gap-4">
        <IconButton label={muted ? 'Unmute' : 'Mute'} onPress={onToggleMute} className="h-14 w-14">
          {muted ? <VolumeX className="h-5 w-5" strokeWidth={2.4} /> : <Volume2 className="h-5 w-5" strokeWidth={2.4} />}
        </IconButton>
        <IconButton label="Quit run" onPress={onQuit} className="h-14 w-14">
          <X className="h-6 w-6" strokeWidth={2.6} />
        </IconButton>
      </div>
    </div>
  );
}

type RunResultsProps = {
  result: StackResult;
  best: number;
  poolName: PoolName;
  onAgain: () => void;
  onDone: () => void;
  clean: boolean;
  onTrain: (caseKeys: string[]) => void;
  bottomRef: (el: HTMLDivElement | null) => void;
};

function runSummary(result: StackResult) {
  const exec = result.avgExecMs !== null;
  const time = result.avgExecMs ?? result.avgTotalMs;
  return {
    perfect: `${result.blocks > 0 ? Math.round((result.perfects / result.blocks) * 100) : 0}%`,
    streak: `${result.bestStreak}`,
    time: time !== null ? `${secs(time)}s` : '–',
    timeLabel: exec ? 'Per comm' : 'Per block',
  };
}

function PlayAgain({ onPress }: { onPress: () => void }) {
  return (
    <button type="button" aria-label="Play again" onClick={onPress} className="stack-pink stack-press flex h-[60px] w-full max-w-[380px] items-center justify-center rounded-full border-[3px] border-white text-white">
      <RotateCcw className="h-7 w-7" strokeWidth={2.8} />
    </button>
  );
}

function DetailStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-2xl bg-[#eef1ff] py-3">
      <span className="text-[22px] font-black leading-none tabular-nums">{value}</span>
      <span className="text-[12px] font-extrabold text-[#18205b]/50">{label}</span>
    </div>
  );
}

function PairRow({ pair, label, tapMode }: { pair: PairResult; label: string; tapMode: boolean }) {
  const trouble = pair.missed ? 'Fell' : pair.wrongs > 0 ? `${pair.wrongs} wrong` : null;
  return (
    <li className="flex items-center gap-3 px-3.5 py-2.5">
      <span className="w-9 shrink-0 text-[17px] font-black">{label}</span>
      <span className="min-w-0 flex-1 break-words font-mono text-[12px] font-semibold leading-snug text-[#18205b]/55">{pair.alg || '—'}</span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-[16px] font-black tabular-nums">{pair.avgMs !== null ? `${secs(pair.avgMs)}s` : '–'}</span>
        <span className={cn('text-[11px] font-extrabold tabular-nums', trouble ? 'text-[#e0157f]' : 'text-[#18205b]/45')}>
          {[trouble, !tapMode && pair.execMs !== null && `exec ${secs(pair.execMs)}s`, pair.landed > 1 && `×${pair.landed}`].filter(Boolean).join(' · ')}
        </span>
      </span>
    </li>
  );
}

function RunDetails({ result, onHide, onAgain, onTrain }: { result: StackResult; onHide: () => void; onAgain: () => void; onTrain: (caseKeys: string[]) => void }) {
  const label = useKeyLabel();
  const summary = runSummary(result);
  const [showAll, setShowAll] = useState(false);
  const worst = result.pairs.slice(0, 5);
  const recall = result.avgRecallMs ?? 0;
  const exec = result.avgExecMs ?? 0;
  const stats: [string, string][] = [
    [summary.perfect, 'Perfect'],
    [summary.streak, 'Best streak'],
    [summary.time, summary.timeLabel],
    ...(result.tapMode ? [] : ([[`${result.wrongs}`, 'Wrong comms'], [`${result.inverses}`, 'Inverses'], [`${result.pbs}`, 'Pair PBs']] as [string, string][])),
  ];

  return (
    <div className="stack-sheet mx-auto flex max-h-[82dvh] w-full max-w-[480px] flex-col rounded-t-[32px] bg-white shadow-[0_-16px_40px_-8px_rgba(18,26,84,0.35)]">
      <button type="button" aria-label="Hide details" onClick={onHide} className="flex h-10 w-full shrink-0 items-center justify-center">
        <ChevronDown className="h-6 w-6 text-[#18205b]/30" strokeWidth={3} />
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
        <div className="grid grid-cols-3 gap-2">
          {stats.map(([value, name]) => <DetailStat key={name} value={value} label={name} />)}
        </div>

        {result.avgExecMs !== null && (
          <div className="mt-4">
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              <div className="rounded-l-full bg-[#ffb020]" style={{ flex: recall }} />
              <div className="rounded-r-full bg-[#22a8ff]" style={{ flex: exec }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[13px] font-extrabold tabular-nums text-[#18205b]/55">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#ffb020]" />Recall {secs(recall)}s</span>
              <span className="flex items-center gap-1.5">Exec {secs(exec)}s<span className="h-2 w-2 rounded-full bg-[#22a8ff]" /></span>
            </div>
          </div>
        )}

        {result.pairs.length > 0 && (
          <section className="mt-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-black">{showAll ? `All ${result.pairs.length} pairs` : 'Worst pairs'}</h2>
              <button
                type="button"
                onClick={() => onTrain(worst.map(p => p.caseKey))}
                className="stack-press flex h-9 items-center gap-1.5 rounded-full bg-[#18205b] px-3.5 text-[14px] font-extrabold text-white"
              >
                <Target className="h-4 w-4" strokeWidth={2.6} />
                Train worst {worst.length}
              </button>
            </div>
            <ul className="mt-2.5 divide-y divide-[#18205b]/[0.07] overflow-hidden rounded-2xl bg-[#f6f7ff]">
              {(showAll ? result.pairs : worst).map(pair => <PairRow key={pair.caseKey} pair={pair} label={label(pair.caseKey)} tapMode={result.tapMode} />)}
            </ul>
            {result.pairs.length > worst.length && (
              <button type="button" onClick={() => setShowAll(!showAll)} className="mt-1 h-11 w-full text-[15px] font-extrabold text-[#ff3d9e]">
                {showAll ? 'Show worst only' : `Show all ${result.pairs.length}`}
              </button>
            )}
          </section>
        )}
      </div>
      <div className="flex shrink-0 justify-center border-t border-[#18205b]/[0.07] px-5 pt-3" style={{ paddingBottom: safeBottom }}>
        <PlayAgain onPress={onAgain} />
      </div>
    </div>
  );
}

export function RunResults({ result, best, poolName, onAgain, onDone, onTrain, clean, bottomRef }: RunResultsProps) {
  const [details, setDetails] = useState(false);
  const chrome = cn('transition-opacity duration-200', clean ? 'opacity-0' : 'pointer-events-auto');

  useEffect(() => {
    if (clean) setDetails(false);
  }, [clean]);
  const summary = runSummary(result);

  return (
    <div className={cn('stack-font pointer-events-none absolute inset-0 flex flex-col', INK)}>
      <div className="relative flex items-start justify-between px-4" style={{ paddingTop: safeTop }}>
        <IconButton label="Done" onPress={onDone} className={chrome}>
          <X className="h-5 w-5" strokeWidth={2.6} />
        </IconButton>
        <div className="absolute inset-x-0 flex flex-col items-center gap-2 text-white" style={{ top: safeTop }}>
          <span className="stack-glow text-[68px] font-black leading-[0.95] tabular-nums">{result.height}</span>
          {result.newRecord && result.height > 0 ? (
            <span className="stack-pop stack-surface flex items-center gap-1.5 rounded-full bg-[#fff3d1] px-3.5 py-1.5 text-[15px] font-black text-[#c27a00]">
              <Crown className="h-4 w-4" fill="#ffc94d" strokeWidth={2.2} />
              New best
            </span>
          ) : (
            <span className={cn('stack-surface flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[15px] font-black', INK)}>
              <Crown className="h-4 w-4 text-[#ffb020]" strokeWidth={2.4} />
              Best {best}
            </span>
          )}
          <span className="stack-glow text-[15px] font-extrabold text-white/90">
            {poolName.set}{poolName.scope && ` · ${poolName.scope}`} ({poolName.count})
          </span>
        </div>
      </div>

      <div className="flex-1" />

      <div ref={bottomRef} className={chrome}>
        {details ? (
          <RunDetails result={result} onHide={() => setDetails(false)} onAgain={onAgain} onTrain={onTrain} />
        ) : (
          <div className="flex flex-col items-center gap-3 px-5" style={{ paddingBottom: safeBottom }}>
            <button
              type="button"
              onClick={() => setDetails(true)}
              className="stack-surface stack-press flex h-11 items-center gap-3.5 rounded-full bg-white pl-4 pr-3 text-[16px] font-black tabular-nums"
            >
              <span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-[#ff3d9e]" strokeWidth={2.6} />{summary.perfect}</span>
              <span className="flex items-center gap-1.5"><Flame className="h-4 w-4 text-[#ff9f1a]" strokeWidth={2.6} />{summary.streak}</span>
              <span className="flex items-center gap-1.5"><Timer className="h-4 w-4 text-[#22a8ff]" strokeWidth={2.6} />{summary.time}</span>
              <ChevronUp className="h-4 w-4 text-[#18205b]/35" strokeWidth={3} />
            </button>
            <PlayAgain onPress={onAgain} />
          </div>
        )}
      </div>
    </div>
  );
}
