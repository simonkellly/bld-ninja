import { AlgStore } from '@/algs/logic/alg-store';
import CaseSettings from '@/algs/components/case-settings';
import LiveCubeDisplay from '@/algs/components/live-cube-display';
import { useAlgTrainer } from '@/algs/logic/use-alg-trainer';
import { createFileRoute, Link } from '@tanstack/react-router'
import { Gamepad2 } from 'lucide-react';
import { useStore } from '@tanstack/react-store';
import ResultsDisplay from '@/algs/components/results-display';
import StatDisplay from '@/algs/components/stat-display';
import HotColdDisplay from '@/algs/components/hot-cold-display';
import { layoutSwitch } from '@/lib/layout-switch';
import TrainerScreen from '@/mobile/screens/trainer-screen';
import { useLetters } from '@/lib/cube/letter-scheme-store';
import { caseLabel } from '@/sheets/model/cases';

export const Route = createFileRoute('/algs')({
  component: layoutSwitch(TrainerScreen, DesktopAlgs),
})

function Sidebar() {
  return (
    <div className="w-96 flex-none flex flex-col rounded-large p-4 border-small border-default-200 rounded-r-none">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-bold text-3xl">Alg Trainer</h1>
          <h2 className="font-normal text-1xl">Customise the cases to train</h2>
        </div>
        <Link to="/stack" aria-label="Play Stack" title="Play Stack" className="stack-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#ffd75e] to-[#ffb020] text-[#18205b] shadow-small">
          <Gamepad2 className="h-5 w-5" strokeWidth={2.4} />
        </Link>
      </div>
      <CaseSettings />
      <div className="flex-grow" />
      <div className="flex-none h-64">
        <LiveCubeDisplay />
      </div>
    </div>
  );
}

function AlgTrainer() {
  useAlgTrainer();

  return <></>
}

function AlgDisplay() {
  const currentAlgs = useStore(AlgStore, state => state.currentAlgs);
  const currentAlgIdx = useStore(AlgStore, state => state.currentAlgIdx);
  const letters = useLetters();

  if (!currentAlgs) return <>...</>

  return currentAlgs.map((a, idx) => (
    <div className={`px-2 ${idx < currentAlgIdx ? "text-primary" : ""}`} key={a.key + idx}>
      {caseLabel(letters, a.case)}
    </div>
  ))
}

function AlgHint() {
  const showAlg = useStore(AlgStore, state => state.showAlg);
  const current = useStore(AlgStore, state => state.currentAlgs?.[state.currentAlgIdx]);
  if (!showAlg || !current) return null;
  return <p className={`font-mono text-2xl ${current.alg ? '' : 'text-default-400'}`}>{current.alg ?? 'No alg yet'}</p>;
}

function DesktopAlgs() {
  return (
    <div className="px-4 pb-4 h-full w-full relative flex">
      <Sidebar />
      <div className="flex-grow flex flex-col rounded-large p-4 border-small border-default-200 border-l-0 rounded-l-none">
        <div className="flex-grow  flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="text-7xl text-center font-extrabold select-none flex flex-wrap justify-center">
              <AlgDisplay />
            </div>
            <AlgHint />
          </div>
        </div>
        <div className="flex-none grid grid-cols-3 h-64 gap-4">
          {/* TODO: Add the algs */}
          <ResultsDisplay />
          <StatDisplay />
          <HotColdDisplay />
        </div>
      </div>
      <AlgTrainer />
    </div>
  )
} 