import { cn } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { ArrowLeftRight, Bluetooth, ChevronUp, Crown, Flame, Hand, Pause, Play, RotateCcw, Sparkles, Timer, Volume2, VolumeX, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { StackHudStore } from '../hud';
import type { StackResult } from '../model/run';

export const safeTop = 'max(env(safe-area-inset-top), 16px)';
export const safeBottom = 'max(env(safe-area-inset-bottom), 16px)';
const INK = 'text-[#18205b]';
const secs = (ms: number) => (ms / 1000).toFixed(2);

export function IconButton({ label, onPress, children, className }: { label: string; onPress: () => void; children: ReactNode; className?: string }) {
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
          <X className="h-5 w-5" strokeWidth={2.6} />
        </IconButton>
        <IconButton label={muted ? 'Unmute' : 'Mute'} onPress={onToggleMute}>
          {muted ? <VolumeX className="h-5 w-5" strokeWidth={2.4} /> : <Volume2 className="h-5 w-5" strokeWidth={2.4} />}
        </IconButton>
      </div>

      <div className="mt-8 flex flex-col items-center">
        <h1 className="stack-rise stack-glow select-none text-[68px] font-black uppercase leading-none tracking-[0.08em]">Stack</h1>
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
            {cubeName && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-[#2fdc7a]" />}
          </button>
          <div className={cn('stack-surface flex min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-3', INK)}>
            <span className="truncate text-[15px] font-extrabold">{setLabel}</span>
            <span className="shrink-0 text-[14px] font-bold tabular-nums text-[#18205b]/45">{poolSize}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ playing

export function PlayHud({ onPause, onDecline }: { onPause: () => void; onDecline: () => void }) {
  const hud = useStore(StackHudStore);
  const tapHint = hud.tapMode && (hud.phase === 'play' || hud.reviving);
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
            <span className="text-[17px] font-black tracking-wide">{hud.next}</span>
          </div>
        ) : (
          <span className="w-11" />
        )}
      </div>

      {hud.wrong && (
        <div className="mt-20 flex justify-center">
          <div key={hud.wrong.key} className="stack-pop stack-pink flex items-center gap-2 rounded-full border-[2.5px] border-white px-4 py-1.5">
            {hud.wrong.inverse ? <ArrowLeftRight className="h-4 w-4" strokeWidth={3} /> : <X className="h-4 w-4" strokeWidth={3.2} />}
            <span className="text-[17px] font-black tracking-wide">{hud.wrong.did}</span>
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
        {hud.reviving && (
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

/** Perfect streak: three pips that fill towards the next grow, and a count past that. */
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

// ------------------------------------------------------------------ pause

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

// ------------------------------------------------------------------ results

function Stat({ icon, tone, value, unit }: { icon: ReactNode; tone: string; value: string; unit?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-1.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-full text-white" style={{ background: tone }}>
        {icon}
      </span>
      <span className="text-[22px] font-black leading-none tabular-nums">
        {value}
        {unit && <span className="text-[13px] font-extrabold text-[#18205b]/45">{unit}</span>}
      </span>
    </div>
  );
}

type ResultsProps = { result: StackResult; best: number; onAgain: () => void; onDone: () => void; sheetRef: (el: HTMLDivElement | null) => void };

export function ResultsSheet({ result, best, onAgain, onDone, sheetRef }: ResultsProps) {
  const perfectRate = result.blocks > 0 ? Math.round((result.perfects / result.blocks) * 100) : 0;
  const missedKeys = new Set(result.missed.map(m => m.caseKey));
  const drill = [...result.missed.map(m => ({ caseKey: m.caseKey, ms: null as number | null })), ...result.slowest.filter(s => !missedKeys.has(s.caseKey))].slice(0, 5);
  // Cube runs show the comm itself; tap runs show how long each block took.
  const timed = result.avgExecMs ?? result.avgTotalMs;
  const recall = result.avgRecallMs ?? 0;
  const exec = result.avgExecMs ?? 0;
  return (
    <div className={cn('stack-font absolute inset-x-0 bottom-0 flex justify-center', INK)}>
      <div ref={sheetRef} className="stack-sheet w-full max-w-[480px] rounded-t-[32px] bg-white px-5 pt-5 shadow-[0_-16px_40px_-8px_rgba(18,26,84,0.35)]" style={{ paddingBottom: safeBottom }}>
        <div className="mx-auto -mt-2 mb-3 h-1.5 w-10 rounded-full bg-[#18205b]/10" />
        <div className="flex items-center justify-between">
          <span className="text-[64px] font-black leading-[0.9] tabular-nums">{result.height}</span>
          {result.newRecord && result.height > 0 ? (
            <span className="stack-pop flex items-center gap-1.5 rounded-full bg-[#fff3d1] px-3 py-1.5 text-[15px] font-black text-[#c27a00]">
              <Crown className="h-4 w-4" fill="#ffc94d" strokeWidth={2.2} />
              {result.height}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[16px] font-extrabold text-[#18205b]/40">
              <Crown className="h-4 w-4" strokeWidth={2.4} />
              {best}
            </span>
          )}
        </div>

        <div className="mt-5 flex">
          <Stat tone="#ff3d9e" icon={<Sparkles className="h-4 w-4" strokeWidth={2.6} />} value={`${perfectRate}`} unit="%" />
          <Stat tone="#ff9f1a" icon={<Flame className="h-4 w-4" strokeWidth={2.6} />} value={`${result.bestStreak}`} />
          <Stat tone="#22a8ff" icon={<Timer className="h-4 w-4" strokeWidth={2.6} />} value={timed !== null ? secs(timed) : '–'} unit={timed !== null ? 's' : undefined} />
        </div>

        {result.avgExecMs !== null && (
          <div className="mt-5">
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              <div className="rounded-l-full bg-[#ffb020]" style={{ flex: recall }} />
              <div className="rounded-r-full bg-[#22a8ff]" style={{ flex: exec }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[13px] font-extrabold tabular-nums text-[#18205b]/50">
              <span>{secs(recall)}s</span>
              <span>{secs(exec)}s</span>
            </div>
          </div>
        )}

        {drill.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {drill.map(pair => (
              <span key={pair.caseKey} className={cn('flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-3 text-[15px] font-black', pair.ms === null ? 'bg-[#ffe3f1] text-[#e0157f]' : 'bg-[#eef1ff]')}>
                {pair.caseKey}
                <span className="text-[13px] font-extrabold opacity-55">{pair.ms === null ? <X className="h-3.5 w-3.5" strokeWidth={3.2} /> : `${secs(pair.ms)}s`}</span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-6 flex gap-3">
          <button type="button" aria-label="Done" onClick={onDone} className="stack-press flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#eef1ff]">
            <X className="h-6 w-6" strokeWidth={2.6} />
          </button>
          <button type="button" aria-label="Play again" onClick={onAgain} className="stack-pink stack-press flex h-14 flex-1 items-center justify-center rounded-full text-white">
            <RotateCcw className="h-6 w-6" strokeWidth={2.8} />
          </button>
        </div>
      </div>
    </div>
  );
}
