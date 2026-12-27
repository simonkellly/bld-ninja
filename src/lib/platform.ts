import { Capacitor } from '@capacitor/core';
import { useSyncExternalStore } from 'react';

export const isNative = Capacitor.isNativePlatform();

const mobileQuery = window.matchMedia('(max-width: 767px)');

function subscribeToMobile(callback: () => void) {
  if (isNative) return () => undefined;
  mobileQuery.addEventListener('change', callback);
  return () => mobileQuery.removeEventListener('change', callback);
}

export function useIsMobile() {
  return useSyncExternalStore(subscribeToMobile, () => isNative || mobileQuery.matches);
}

type HapticsModule = typeof import('@capacitor/haptics');

async function withHaptics(run: (module: HapticsModule) => Promise<void>) {
  if (!isNative) return;
  // Vite reads `(await import(...)).catch` as a named import and tree-shakes Haptics away, so keep the module in a variable.
  const module = await import('@capacitor/haptics');
  await run(module).catch(() => undefined);
}

export const haptics = {
  tap: () => withHaptics(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light })),
  firm: () => withHaptics(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Heavy })),
  success: () => withHaptics(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Success })),
  warning: () => withHaptics(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Warning })),
};

function setKeepAwake(awake: boolean) {
  if (!isNative) return;
  import('@capacitor-community/keep-awake')
    .then(({ KeepAwake }) => (awake ? KeepAwake.keepAwake() : KeepAwake.allowSleep()))
    .catch(() => undefined);
}

let awakeHolders = 0;

export function holdScreenAwake() {
  if (++awakeHolders === 1) setKeepAwake(true);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--awakeHolders === 0) setKeepAwake(false);
  };
}

export async function openExternal(url: string) {
  if (!isNative) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}
