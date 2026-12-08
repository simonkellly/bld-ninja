import { Button, cn, Skeleton, Switch } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { Minus, Plus } from 'lucide-react';
import { AlgStore } from '@/algs/logic/alg-store';
import { MoveStore } from '@/algs/logic/use-alg-trainer';
import { useTrainerLetters } from '@/algs/logic/use-trainer-letters';
import { haptics } from '@/lib/platform';
import Sheet from './sheet';

function SettingRow({ label, detail, children }: { label: string; detail?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-divider px-3.5 py-2 last:border-b-0">
      <div className="flex flex-col gap-0.5">
        <span className="text-[15px] font-medium">{label}</span>
        {detail && <span className="text-xs text-default-500">{detail}</span>}
      </div>
      {children}
    </div>
  );
}

export default function TrainerSetupSheet({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const currentSet = useStore(AlgStore, state => state.currentSet);
  const selectedCases = useStore(AlgStore, state => state.selectedCases);
  const trainInverses = useStore(AlgStore, state => state.trainInverses);
  const chunkSize = useStore(AlgStore, state => state.chunkSize);
  const loaded = useStore(AlgStore, state => state.algs.length > 0);
  const showMoves = useStore(MoveStore, state => state.showMoves);
  const trainerLetters = useTrainerLetters();
  const cases = trainerLetters.map(letter => letter.stored);

  const toggle = (letter: string) => {
    void haptics.tap();
    AlgStore.setState(prev => ({
      ...prev,
      selectedCases: prev.selectedCases.includes(letter)
        ? prev.selectedCases.filter(c => c !== letter)
        : [...prev.selectedCases, letter],
    }));
  };

  const setChunk = (value: number) =>
    AlgStore.setState(prev => ({ ...prev, chunkSize: Math.max(1, Math.min(6, value)) }));

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Cases to train"
      subtitle={loaded ? `${currentSet} · ${selectedCases.filter(c => cases.includes(c)).length} of ${cases.length} letters` : currentSet}
    >
      <div className="flex flex-col gap-4">
        {loaded ? (
          <div className="grid grid-cols-6 gap-2 font-mono text-lg font-bold" role="group" aria-label="Letters">
            {trainerLetters.map(({ stored, shown }) => {
              const on = selectedCases.includes(stored);
              return (
                <button
                  key={stored}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(stored)}
                  className={cn(
                    'h-12 rounded-xl transition-colors',
                    on ? 'bg-primary text-primary-foreground' : 'border border-default-300 bg-content2 text-default-500'
                  )}
                >
                  {shown}
                </button>
              );
            })}
          </div>
        ) : (
          <Skeleton className="h-40 rounded-2xl" />
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="bordered" className="h-11 font-semibold" isDisabled={!loaded} onPress={() => AlgStore.setState(prev => ({ ...prev, selectedCases: [] }))}>
            Clear
          </Button>
          <Button variant="flat" className="h-11 font-semibold" isDisabled={!loaded} onPress={() => AlgStore.setState(prev => ({ ...prev, selectedCases: cases }))}>
            Select all
          </Button>
        </div>

        <div className="flex flex-col overflow-hidden rounded-2xl bg-content2">
          <SettingRow label="Train inverse cases">
            <Switch
              aria-label="Train inverse cases"
              color="success"
              isSelected={trainInverses}
              onValueChange={checked => AlgStore.setState(prev => ({ ...prev, trainInverses: checked }))}
            />
          </SettingRow>
          <SettingRow label="Show current moves on cube">
            <Switch
              aria-label="Show current moves on cube"
              color="success"
              isSelected={showMoves}
              onValueChange={checked => MoveStore.setState(prev => ({ ...prev, showMoves: checked }))}
            />
          </SettingRow>
          <SettingRow label="Chunk size" detail="Cases per set (1–6)">
            <div className="flex items-center gap-1 rounded-xl bg-content3 p-0.5">
              <Button isIconOnly variant="light" aria-label="Decrease chunk size" className="h-10 w-11 min-w-11" isDisabled={chunkSize <= 1} onPress={() => setChunk(chunkSize - 1)}>
                <Minus className="h-5 w-5" />
              </Button>
              <span className="w-7 text-center font-mono text-[17px] font-bold" aria-live="polite">{chunkSize}</span>
              <Button isIconOnly variant="light" aria-label="Increase chunk size" className="h-10 w-11 min-w-11" isDisabled={chunkSize >= 6} onPress={() => setChunk(chunkSize + 1)}>
                <Plus className="h-5 w-5" />
              </Button>
            </div>
          </SettingRow>
        </div>
      </div>
    </Sheet>
  );
}
