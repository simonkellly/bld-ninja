import { cn } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { ArrowLeftRight, Bluetooth, ChevronUp, Crown, Flame, Hand, Pause, Play, RotateCcw, Sparkles, Timer, Volume2, VolumeX, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { StackHudStore } from '../hud';
import type { StackResult } from '../model/run';

export const safeTop = 'max(env(safe-area-inset-top), 16px)';
export const safeBottom = 'max(env(safe-area-inset-bottom), 16px)';
const chip = 'bg-white text-[#2b1b6b] stack-btn';
const secs = (ms: number) => `${(ms / 1000).toFixed(2)}`;

export function IconButton({ label, onPress, children, className }: { label: string; onPress: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onPress} className={cn('flex h-11 w-11 items-center justify-center rounded-full', chip, className)}>
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ start

type StartProps = {
  best: number;
  setLabel: string;
  poolSize: number;
  cubeName: string | null;
  canPlay: boolean;
  muted: boolean;
  onPlay: () => void;
  onClose: () => void;
  onCube: () => void;
  onToggleMute: () => void;
};

export function StartOverlay({ best, setLabel, poolSize, cubeName, canPlay, muted, onPlay, onClose, onCube, onToggleMute }: StartProps) {
  return (
    <div className="stack-font absolute inset-0 flex flex-col text-white">
      <div className="flex items-center justify-between px-4" style={{ paddingTop: safeTop }}>
        <IconButton label="Close" onPress={onClose}>
          <X className="h-5 w-5" strokeWidth={2.4} />
        </IconButton>
        <IconButton label={muted ? 'Unmute' : 'Mute'} onPress={onToggleMute}>
          {muted ? <VolumeX className="h-5 w-5" strokeWidth={2.2} /> : <Volume2 className="h-5 w-5" strokeWidth={2.2} />}
        </IconButton>
      </div>

      <div className="mt-6 flex flex-col items-center">
        <h1 className="stack-rise select-none">
          <span className="stack-bob stack-outline block bg-gradient-to-b from-[#fff36b] to-[#ffae1f] bg-clip-text text-[84px] font-black uppercase leading-none tracking-wide text-transparent [filter:drop-shadow(0_6px_0_rgba(43,27,107,0.35))]">
            Stack
          </span>
        </h1>
        {best > 0 && (
          <div className="stack-rise mt-4 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[#2b1b6b] stack-btn [animation-delay:80ms]">
            <Crown className="h-4 w-4 text-[#ffae1f]" strokeWidth={2.6} fill="#ffd23f" />
            <span className="text-[18px] font-black tabular-nums">{best}</span>
          </div>
        )}
      </div>

      <div className="flex-1" />

      <div className="flex flex-col items-center gap-5 px-6" style={{ paddingBottom: safeBottom }}>
        <button
          type="button"
          aria-label="Play"
          disabled={!canPlay}
          onClick={onPlay}
          className={cn('stack-btn stack-breathe flex h-[96px] w-[96px] items-center justify-center rounded-full border-[5px] border-white bg-gradient-to-b from-[#ffe45c] to-[#ffa41b] text-white', !canPlay && 'opacity-40')}
        >
          <Play className="ml-1.5 h-10 w-10 drop-shadow-[0_3px_0_rgba(43,27,107,0.35)]" fill="currentColor" strokeWidth={0} />
        </button>
        <div className="flex w-full max-w-[360px] gap-2">
          <button type="button" onClick={onCube} className={cn('flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-3 py-2.5 text-left', chip)}>
            {cubeName ? <Bluetooth className="h-[18px] w-[18px] shrink-0 text-[#2ea8ff]" strokeWidth={2.6} /> : <Hand className="h-[18px] w-[18px] shrink-0 text-[#ff4fa3]" strokeWidth={2.6} />}
            <span className="truncate text-[15px] font-black">{cubeName ?? 'Tap mode'}</span>
            {cubeName && <span className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-[#2fdc7a]" />}
          </button>
          <div className={cn('flex min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl px-3 py-2.5', chip)}>
            <span className="truncate text-[15px] font-black">{setLabel}</span>
            <span className="shrink-0 rounded-full bg-[#efeaff] px-2 text-[13px] font-black tabular-nums">{poolSize}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ playing

export function PlayHud({ onPause, onChoose, onDecline }: { onPause: () => void; onChoose: (caseKey: string) => void; onDecline: () => void }) {
  const hud = useStore(StackHudStore);
  return (
    <div className="stack-font pointer-events-none absolute inset-0 flex flex-col text-white">
      <div className="pointer-events-auto relative flex items-start justify-between px-4" style={{ paddingTop: safeTop }}>
        <IconButton label="Pause" onPress={onPause}>
          <Pause className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} />
        </IconButton>
        <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: safeTop }}>
          <span key={hud.height} className="stack-tick stack-outline text-[72px] font-black leading-[0.95] tabular-nums [filter:drop-shadow(0_5px_0_rgba(43,27,107,0.3))]">
            {hud.height}
          </span>
          <Streak streak={hud.streak} />
        </div>
        {hud.next ? (
          <div key={hud.next} className={cn('stack-pop flex h-11 items-center gap-1 rounded-full pl-2.5 pr-3.5', chip)}>
            <ChevronUp className="h-4 w-4 text-[#8f7bd8]" strokeWidth={3} />
            <span className="text-[18px] font-black tracking-wide">{hud.next}</span>
          </div>
        ) : (
          <span className="w-11" />
        )}
      </div>

      {hud.wrong && (
        <div className="mt-24 flex justify-center">
          <div key={hud.wrong.key} className="stack-pop stack-btn flex items-center gap-2 rounded-full bg-[#ff3d6e] px-4 py-2">
            {hud.wrong.inverse ? <ArrowLeftRight className="h-4 w-4" strokeWidth={3} /> : <X className="h-4 w-4" strokeWidth={3.4} />}
            <span className="text-[18px] font-black tracking-wide">{hud.wrong.did}</span>
          </div>
        </div>
      )}

      {hud.countdown !== null && (
        <div className="flex flex-1 items-center justify-center">
          <span key={hud.countdown} className="stack-count stack-outline text-[150px] font-black leading-none tabular-nums text-[#ffe45c] [filter:drop-shadow(0_8px_0_rgba(43,27,107,0.3))]">
            {hud.countdown}
          </span>
        </div>
      )}

      <div className="flex-1" />

      <div className="pointer-events-auto flex flex-col items-center gap-2 px-4" style={{ paddingBottom: safeBottom }}>
        {hud.reviving && (
          <button type="button" aria-label="End run" onClick={onDecline} className={cn('stack-pop flex h-12 w-12 items-center justify-center rounded-full', chip)}>
            <X className="h-5 w-5" strokeWidth={3} />
          </button>
        )}
        {hud.choices && (
          <div key={hud.choices.map(c => c.caseKey).join()} className="flex w-full max-w-[420px] flex-col gap-2">
            {hud.choices.map((choice, i) => (
              <button
                key={choice.caseKey}
                type="button"
                onClick={() => onChoose(choice.caseKey)}
                style={{ animationDelay: `${i * 40}ms` }}
                className={cn('stack-pop min-h-[56px] rounded-2xl px-4 py-2 font-mono text-[15px] font-bold leading-snug', chip)}
              >
                {choice.alg}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Perfect streak: three pips that fill towards the next grow, and a count past that. */
function Streak({ streak }: { streak: number }) {
  if (streak < 1) return <span className="h-5" />;
  const filled = ((streak - 1) % 3) + 1;
  return (
    <div className="mt-1 flex h-5 items-center gap-1.5">
      {[0, 1, 2].map(i => (
        <span key={i} className={cn('h-2.5 w-6 rounded-full border-2 border-[#2b1b6b]/40 transition-all duration-300', i < filled ? 'bg-[#ffe45c]' : 'bg-white/40')} />
      ))}
      {streak >= 3 && <span className="stack-outline-sm ml-1 text-[18px] font-black tabular-nums text-[#ffe45c]">{streak}</span>}
    </div>
  );
}

// ------------------------------------------------------------------ pause

export function PauseOverlay({ muted, onResume, onQuit, onToggleMute }: { muted: boolean; onResume: () => void; onQuit: () => void; onToggleMute: () => void }) {
  return (
    <div className="stack-fade absolute inset-0 flex flex-col items-center justify-center gap-8 bg-[#2b1b6b]/40 text-white backdrop-blur-md">
      <button type="button" aria-label="Resume" onClick={onResume} className="stack-btn flex h-[96px] w-[96px] items-center justify-center rounded-full border-[5px] border-white bg-gradient-to-b from-[#ffe45c] to-[#ffa41b] text-white">
        <Play className="ml-1.5 h-10 w-10" fill="currentColor" strokeWidth={0} />
      </button>
      <div className="flex gap-4">
        <IconButton label={muted ? 'Unmute' : 'Mute'} onPress={onToggleMute} className="h-14 w-14">
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </IconButton>
        <IconButton label="Quit run" onPress={onQuit} className="h-14 w-14">
          <X className="h-6 w-6" strokeWidth={2.4} />
        </IconButton>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ results

function Stat({ icon, value, unit, tone }: { icon: ReactNode; value: string; unit?: string; tone: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-3" style={{ background: tone }}>
      <span className="text-white">{icon}</span>
      <span className="text-[24px] font-black leading-none tabular-nums text-white">
        {value}
        {unit && <span className="text-[14px] font-black text-white/80">{unit}</span>}
      </span>
    </div>
  );
}

type ResultsProps = { result: StackResult; best: number; onAgain: () => void; onDone: () => void; sheetRef: (el: HTMLDivElement | null) => void };

export function ResultsSheet({ result, best, onAgain, onDone, sheetRef }: ResultsProps) {
  const perfectRate = result.blocks > 0 ? Math.round((result.perfects / result.blocks) * 100) : 0;
  const missedKeys = new Set(result.missed.map(m => m.caseKey));
  const drill = [...result.missed.map(m => ({ ...m, ms: null as number | null })), ...result.slowest.filter(s => !missedKeys.has(s.caseKey))].slice(0, 4);
  // Cube runs show the comm itself; tap runs show how long picking took.
  const timed = result.avgExecMs ?? result.avgTotalMs;
  const recall = result.avgRecallMs ?? 0;
  const exec = result.avgExecMs ?? 0;
  return (
    <div className="stack-font absolute inset-x-0 bottom-0 flex justify-center text-[#2b1b6b]">
      <div ref={sheetRef} className="stack-sheet w-full max-w-[480px] rounded-t-[34px] bg-white px-5 pt-5 shadow-[0_-12px_40px_rgba(43,27,107,0.3)]" style={{ paddingBottom: safeBottom }}>
        <div className="flex items-end justify-between">
          <div className="flex items-baseline gap-3">
            <span className="text-[68px] font-black leading-[0.85] tabular-nums">{result.height}</span>
            {result.newRecord && result.height > 0 ? (
              <span className="stack-pop flex items-center gap-1 rounded-full bg-gradient-to-b from-[#ffe45c] to-[#ffa41b] px-3 py-1 text-[14px] font-black text-white">
                <Crown className="h-4 w-4" strokeWidth={2.6} fill="currentColor" />
                Best
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[16px] font-black text-[#2b1b6b]/45">
                <Crown className="h-4 w-4" strokeWidth={2.6} />
                {best}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <Stat tone="linear-gradient(#ff7ab8,#ff4f9a)" icon={<Sparkles className="h-4 w-4" strokeWidth={2.6} />} value={`${perfectRate}`} unit="%" />
          <Stat tone="linear-gradient(#ffc24a,#ff9a1f)" icon={<Flame className="h-4 w-4" strokeWidth={2.6} />} value={`${result.bestStreak}`} />
          <Stat tone="linear-gradient(#5cd2ff,#2e9bff)" icon={<Timer className="h-4 w-4" strokeWidth={2.6} />} value={timed !== null ? secs(timed) : '–'} unit={timed !== null ? 's' : undefined} />
        </div>

        {result.avgExecMs !== null && (
          <div className="mt-3">
            <div className="flex h-3 overflow-hidden rounded-full bg-[#efeaff]">
              <div className="bg-[#ffb31f]" style={{ flex: recall }} />
              <div className="bg-[#2e9bff]" style={{ flex: exec }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[13px] font-black tabular-nums text-[#2b1b6b]/60">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ffb31f]" />
                {secs(recall)}s
              </span>
              <span className="flex items-center gap-1">
                {secs(exec)}s
                <span className="h-2.5 w-2.5 rounded-full bg-[#2e9bff]" />
              </span>
            </div>
          </div>
        )}

        {drill.length > 0 && (
          <div className="mt-4 flex flex-col divide-y divide-[#2b1b6b]/8 overflow-hidden rounded-2xl bg-[#f6f3ff]">
            {drill.map(pair => (
              <div key={pair.caseKey} className="flex items-center gap-3 px-3.5 py-2.5">
                <span className={cn('w-8 text-[18px] font-black', pair.ms === null && 'text-[#ff3d6e]')}>{pair.caseKey}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-[13px] font-semibold text-[#2b1b6b]/80">{pair.alg}</span>
                <span className="shrink-0 text-[14px] font-black tabular-nums text-[#2b1b6b]/55">{pair.ms === null ? <X className="h-4 w-4 text-[#ff3d6e]" strokeWidth={3.4} /> : `${secs(pair.ms)}s`}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onDone} className="stack-btn h-14 flex-1 rounded-2xl bg-[#efeaff] text-[18px] font-black">
            Done
          </button>
          <button type="button" onClick={onAgain} className="stack-btn flex h-14 flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#ffe45c] to-[#ffa41b] text-[19px] font-black text-white">
            <RotateCcw className="h-5 w-5" strokeWidth={3} />
            Again
          </button>
        </div>
      </div>
    </div>
  );
}
