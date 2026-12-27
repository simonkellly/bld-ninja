import { useStore } from '@tanstack/react-store';
import { TimerStore } from '@/timer/logic/timer-store';
import { FACE_COLOR } from '@/lib/cube/colors';
import { orientations, OrientationStore, useOrientation } from '@/lib/cube/orientation';
import { FACES } from '@/lib/cube/stickers';

export default function OrientationPicker() {
  const locked = useStore(TimerStore, state => state.solveInProgress);
  const orientation = useOrientation();
  const { top, frame } = orientation;
  const choices = orientations.filter(o => o.top === top);

  return (
    <fieldset disabled={locked} className="flex w-full min-w-0 flex-col gap-2">
      <legend className="mb-2 text-[15px] font-bold">Cube orientation</legend>
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 56 60" className="w-12 shrink-0" aria-hidden="true" stroke="#27272a" strokeWidth="2" strokeLinejoin="round">
          <path fill={FACE_COLOR[top].solid} d="M3 13 24 3 53 13 32 24Z" />
          <path fill={FACE_COLOR[orientation.front].solid} d="M3 13 32 24 32 57 3 45Z" />
          <path fill={FACE_COLOR[frame.of('R')].solid} d="M32 24 53 13 53 45 32 57Z" />
        </svg>
        {(['top', 'front'] as const).map(side => (
          <label key={side} className="min-w-0 flex-1 text-xs font-semibold text-default-500">
            {side === 'top' ? 'Top' : 'Front'}
            <select
              className="mt-1 h-11 w-full rounded-xl bg-default-100 px-2 text-base font-medium text-foreground"
              value={orientation[side]}
              onChange={event => {
                const value = event.target.value;
                const valid = side === 'top' ? orientations.filter(o => o.top === value) : choices;
                const front = side === 'front' ? value : orientation.front;
                OrientationStore.setState(() => valid.find(o => o.front === front) ?? valid[0]);
              }}
            >
              {(side === 'top' ? FACES : FACES.filter(face => choices.some(o => o.front === face))).map(face => (
                <option key={face} value={face}>{FACE_COLOR[face].name}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {locked && <p className="text-xs text-default-500">Change orientation between solves.</p>}
    </fieldset>
  );
}
