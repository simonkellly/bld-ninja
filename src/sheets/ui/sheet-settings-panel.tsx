import OrientationPicker from '@/components/shared/orientation-picker';
import { Switch } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { setIncludeDefaults, SheetSettingsStore } from '../sheet-settings';
import LetterSchemeEditor from './letter-scheme-editor';

export default function SheetSettingsPanel() {
  const showDefaults = useStore(SheetSettingsStore, state => state.includeDefaults);
  return (
    <div className="flex flex-col gap-5">
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-content2 px-3.5 py-3">
        <span className="text-[15px] font-semibold">Show default algs</span>
        <Switch aria-label="Show default algs" size="sm" isSelected={showDefaults} onValueChange={setIncludeDefaults} />
      </label>
      <OrientationPicker />
      <section className="flex flex-col gap-3" aria-label="Letter scheme">
        <h3 className="text-[15px] font-bold">Letter scheme</h3>
        <LetterSchemeEditor />
      </section>
    </div>
  );
}
