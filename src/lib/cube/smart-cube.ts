import { Store } from '@tanstack/react-store';
import { KPattern, type KPuzzle } from 'cubing/kpuzzle';
import { cube3x3x3 } from 'cubing/puzzles';
import {
  connectSmartCube,
  type ConnectOptions,
  type CubeInfoEvent,
  type CubeMoveEvent,
  type SmartCube,
} from 'btcube-web';
import { readStorage, writeStorage } from '@/lib/storage';

export type CubeStoreType = {
  cube?: SmartCube | null;
  lastMoves?: CubeMoveEvent[];
  kpattern?: KPattern;
  puzzle?: KPuzzle;
  info?: {
    battery?: number;
    charging?: boolean;
  }
};

export const CubeStore = new Store<CubeStoreType>({});
const puzzleReady = cube3x3x3.kpuzzle();

let connecting = false;
const subscriptions: { unsubscribe(): void }[] = [];

function clearConnection() {
  for (const subscription of subscriptions.splice(0)) subscription.unsubscribe();
  CubeStore.setState(() => ({}));
}

const MAX_LAST_MOVES = 256;

function handleMoveEvent(event: CubeMoveEvent) {
  CubeStore.setState(state => ({
    ...state,
    lastMoves: [...(state.lastMoves ?? []), event].slice(-MAX_LAST_MOVES),
  }));
}

function handleInfoEvent(ev: CubeInfoEvent) {
  if (ev.type === 'battery') {
    CubeStore.setState(state => ({
      ...state,
      info: {
        ...state.info,
        battery: ev.battery,
        charging: ev.charging,
      },
    }));
  }
}

export const reset = async () => {
  CubeStore.setState(state => ({ ...state, lastMoves: [] }));
  await CubeStore.state.cube?.commands.sync();
};

export async function refreshCube(cube: SmartCube, onMove: (event: CubeMoveEvent) => void) {
  let refreshing = false;
  let resolveState: () => void = () => undefined;
  const receivedState = new Promise<void>(resolve => {
    resolveState = resolve;
  });
  const movesSubscription = cube.events.moves.subscribe(onMove);
  const stateSubscription = cube.events.state.subscribe({
    next: event => {
      if (refreshing && (event.type === 'status' || event.type === 'freshState')) resolveState();
    },
    complete: () => resolveState(),
  });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    refreshing = true;
    await cube.commands.freshState();
    await Promise.race([
      receivedState,
      new Promise<void>(resolve => {
        timeout = setTimeout(resolve, 1500);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
    stateSubscription.unsubscribe();
    movesSubscription.unsubscribe();
  }
}

const MAC_STORAGE_KEY = 'bldninja.cubeMacs';
const LAST_CUBE_STORAGE_KEY = 'bldninja.lastCube';

type LastCube = { id: string; name?: string };

const savedMacs = () => readStorage<Record<string, string>>(MAC_STORAGE_KEY, {});

function savedMacFor(device: BluetoothDevice) {
  const macs = savedMacs();
  return macs[device.id] ?? (device.name ? macs[device.name] : undefined) ?? null;
}

function rememberCube({ device, macAddress }: SmartCube) {
  if (macAddress) {
    const macs = savedMacs();
    macs[device.id] = macAddress;
    if (device.name) macs[device.name] = macAddress;
    writeStorage(MAC_STORAGE_KEY, macs);
  }
  writeStorage(LAST_CUBE_STORAGE_KEY, { id: device.id, name: device.name } satisfies LastCube);
}

export function getLastCube() {
  return readStorage<LastCube | null>(LAST_CUBE_STORAGE_KEY, null);
}

export function isConnecting() {
  return connecting;
}

export async function disconnect() {
  const conn = CubeStore.state.cube;
  if (!conn) return;
  clearConnection();
  await conn.commands.disconnect();
}

export type CubeConnectOptions = Pick<
  ConnectOptions,
  'device' | 'requestMacAddress' | 'onProgress' | 'signal'
>;

/**
 * Without a `device` the browser's Web Bluetooth chooser is used; the iOS app
 * passes a native device from its own picker.
 */
export async function connect(options: CubeConnectOptions = {}) {
  if (connecting || CubeStore.state.cube) return;

  connecting = true;
  try {
    const newConn = await connectSmartCube({
      requestMacAddress: async device => window.prompt(`Bluetooth MAC for ${device.name ?? 'cube'}`),
      getSavedMacAddress: async device => savedMacFor(device),
      ...options,
    });
    const puzzle = await puzzleReady;
    CubeStore.setState(() => ({ cube: newConn, lastMoves: [] }));
    subscriptions.push(
      newConn.events.state.subscribe(({ pattern }) => {
        CubeStore.setState(state => ({
          ...state,
          puzzle,
          kpattern: new KPattern(puzzle, pattern.patternData),
        }));
      }),
      newConn.events.info.subscribe(handleInfoEvent),
      newConn.events.moves.subscribe(handleMoveEvent),
    );
    const connectionSubscription = newConn.events.connection?.subscribe(({ type }) => {
      if (type === 'disconnected' && CubeStore.state.cube === newConn) clearConnection();
    });
    if (connectionSubscription) subscriptions.push(connectionSubscription);
    rememberCube(newConn);
  } finally {
    connecting = false;
  }
}
