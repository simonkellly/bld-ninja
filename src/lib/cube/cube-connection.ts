import { Store } from '@tanstack/react-store';
import type { ScanResult } from '@capacitor-community/bluetooth-le';
import { haptics, isNative } from '@/lib/platform';
import {
  connect,
  CubeStore,
  disconnect,
  getLastCube,
  isConnecting,
  type CubeConnectOptions,
} from '@/lib/cube/smart-cube';

export type NearbyCube = {
  id: string;
  name?: string;
  brand: string;
  rssi?: number;
  result: ScanResult;
};

type MacRequest = {
  deviceName: string;
  submit: (mac: string | null) => void;
};

type ConnectionState = {
  scanning: boolean;
  nearby: NearbyCube[];
  status: 'idle' | 'connecting' | 'error';
  connectingName?: string;
  progress?: string;
  error?: string;
  macRequest: MacRequest | null;
};

/** UI state for the phone connection flow; the desktop uses `connect` directly. */
export const ConnectionStore = new Store<ConnectionState>({
  scanning: false,
  nearby: [],
  status: 'idle',
  macRequest: null,
});

const update = (patch: Partial<ConnectionState>) =>
  ConnectionStore.setState(state => ({ ...state, ...patch }));

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const loadNative = () => import('@/lib/cube/native-bluetooth');

let scanToken: symbol | null = null;

export async function startCubeScan() {
  if (!isNative || scanToken) return;
  const native = await loadNative();
  update({ scanning: true, nearby: [], error: undefined });
  try {
    scanToken = await native.startScan(result => {
      if (!native.isSmartCube(result)) return;
      const id = result.device.deviceId;
      const name = native.scanResultName(result);
      ConnectionStore.setState(state => {
        const others = state.nearby.filter(cube => cube.id !== id);
        const cube: NearbyCube = { id, name, brand: native.cubeBrand(name), rssi: result.rssi, result };
        const nearby = [...others, cube].sort((a, b) => (a.name ?? a.id).localeCompare(b.name ?? b.id));
        return { ...state, nearby };
      });
    });
  } catch (error) {
    scanToken = null;
    update({ scanning: false, status: 'error', error: errorMessage(error) });
  }
}

export async function stopCubeScan() {
  const token = scanToken;
  if (!token) return;
  scanToken = null;
  const native = await loadNative();
  await native.stopScan(token);
  update({ scanning: false });
}

function requestMacFromUser(device: BluetoothDevice) {
  return new Promise<string | null>(resolve => {
    update({
      macRequest: {
        deviceName: device.name ?? 'cube',
        submit: mac => {
          update({ macRequest: null });
          resolve(mac?.trim() || null);
        },
      },
    });
  });
}

let attempt: { done: Promise<boolean>; abort: AbortController } | null = null;

async function cancelPendingAttempt() {
  if (!attempt) return;
  attempt.abort.abort();
  ConnectionStore.state.macRequest?.submit(null);
  await attempt.done;
}

function runConnect(name: string | undefined, options: CubeConnectOptions, silent = false) {
  const abort = new AbortController();
  update({ status: 'connecting', connectingName: name, progress: undefined, error: undefined });

  const done = (async () => {
    try {
      await connect({
        requestMacAddress: requestMacFromUser,
        onProgress: progress => update({ progress }),
        signal: abort.signal,
        ...options,
      });
      if (!CubeStore.state.cube) throw new Error('The cube did not finish connecting.');
      update({ status: 'idle', progress: undefined, connectingName: undefined });
      void haptics.success();
      return true;
    } catch (error) {
      const quiet = silent || abort.signal.aborted;
      update({
        status: quiet ? 'idle' : 'error',
        error: quiet ? undefined : errorMessage(error),
        progress: undefined,
        connectingName: undefined,
      });
      if (!quiet) void haptics.warning();
      return false;
    } finally {
      if (attempt?.abort === abort) attempt = null;
    }
  })();

  attempt = { done, abort };
  return done;
}

export async function connectToNearby(cube: NearbyCube) {
  await stopCubeScan();
  await cancelPendingAttempt();
  if (isConnecting()) return false;
  if (CubeStore.state.cube) await disconnect();
  const native = await loadNative();
  return runConnect(cube.name, { device: native.deviceFromScanResult(cube.result) });
}

/** Web: opens the browser's Bluetooth chooser (Chrome on Android/desktop). */
export async function connectWithBrowser() {
  await cancelPendingAttempt();
  if (isConnecting() || CubeStore.state.cube) return false;
  return runConnect(undefined, {});
}

/** Quietly reconnects to the last cube, e.g. on launch or when the app resumes. */
export async function reconnectLastCube({ silent = true } = {}) {
  if (!isNative || CubeStore.state.cube || attempt || isConnecting()) return false;
  const last = getLastCube();
  if (!last) return false;
  try {
    const native = await loadNative();
    const device = await native.retrieveDevice(last.id, last.name);
    if (!device) return false;
    return runConnect(
      last.name,
      {
        device,
        requestMacAddress: silent ? async () => null : requestMacFromUser,
      },
      silent,
    );
  } catch (error) {
    if (!silent) update({ status: 'error', error: errorMessage(error) });
    return false;
  }
}

export async function disconnectCube() {
  await cancelPendingAttempt();
  await disconnect();
}

export function clearConnectionError() {
  update({ status: 'idle', error: undefined });
}
