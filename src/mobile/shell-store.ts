import { Store } from '@tanstack/react-store';

type ShellState = {
  /** Hides the tab bar while a timed attempt is in progress. */
  immersive: boolean;
  cubeSheetOpen: boolean;
  sessionsSheetOpen: boolean;
};

export const ShellStore = new Store<ShellState>({
  immersive: false,
  cubeSheetOpen: false,
  sessionsSheetOpen: false,
});

export const updateShell = (patch: Partial<ShellState>) => ShellStore.setState(state => ({ ...state, ...patch }));
export const openCubeSheet = () => updateShell({ cubeSheetOpen: true });
export const openSessionsSheet = () => updateShell({ sessionsSheetOpen: true });
