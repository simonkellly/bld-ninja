import OrientationPicker from '@/components/shared/orientation-picker';
import { Button, cn, Input, Spinner } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { Bluetooth, Power, RotateCcw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AppearanceStore, setAppearance, type Appearance } from '@/lib/appearance';
import {
  clearConnectionError,
  connectToNearby,
  connectWithBrowser,
  ConnectionStore,
  disconnectCube,
  reconnectLastCube,
  startCubeScan,
  stopCubeScan,
} from '@/lib/cube/cube-connection';
import { CubeStore, getLastCube, reset } from '@/lib/cube/smart-cube';
import { haptics, isNative } from '@/lib/platform';
import { ShellStore, updateShell } from '../shell-store';
import Segmented from './segmented';
import Sheet from './sheet';

const sectionLabel = 'text-xs font-semibold tracking-[0.06em] text-default-500';

function brandFor(protocol: string | undefined) {
  if (!protocol) return 'Smart cube';
  if (protocol.startsWith('gan')) return 'GAN';
  if (protocol.startsWith('moyu')) return 'MoYu';
  if (protocol === 'qiyi') return 'QiYi';
  return protocol;
}

function ConnectedCube() {
  const cube = useStore(CubeStore, state => state.cube);
  const battery = useStore(CubeStore, state => state.info?.battery);
  const charging = useStore(CubeStore, state => state.info?.charging);
  if (!cube) return null;

  return (
    <div className="flex flex-col gap-3.5 rounded-[20px] bg-content2 p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-success/15">
          <Bluetooth className="h-[22px] w-[22px] text-success" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-base font-semibold">{cube.device.name ?? 'Smart cube'}</span>
          <span className="truncate text-[13px] text-default-500">
            {brandFor(cube.protocol)}{cube.macAddress ? ` · ${cube.macAddress}` : ''}
          </span>
        </div>
      </div>
      {battery !== undefined && (
        <div className="flex items-center gap-2.5">
          <span className="w-14 text-[13px] text-default-500">Battery</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-default-300" aria-hidden="true">
            <div className={cn('h-full', battery > 20 ? 'bg-success' : 'bg-danger')} style={{ width: `${battery}%` }} />
          </div>
          <span className="font-mono text-sm font-semibold">{battery}%{charging ? ' ⚡︎' : ''}</span>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          className="h-12 font-semibold"
          variant="flat"
          startContent={<RotateCcw className="h-[18px] w-[18px]" />}
          onPress={() => {
            void haptics.tap();
            void reset();
          }}
        >
          Mark solved
        </Button>
        <Button
          className="h-12 font-semibold"
          color="danger"
          variant="flat"
          startContent={<Power className="h-[18px] w-[18px]" />}
          onPress={() => void disconnectCube()}
        >
          Disconnect
        </Button>
      </div>
      <p className="text-xs leading-snug text-default-500">
        Use “Mark solved” after physically solving the cube if the app’s state has drifted.
      </p>
    </div>
  );
}

function MacPrompt() {
  const request = useStore(ConnectionStore, state => state.macRequest);
  const [value, setValue] = useState('');
  useEffect(() => setValue(''), [request]);
  if (!request) return null;

  const valid = /^([0-9a-f]{2}[:-]?){5}[0-9a-f]{2}$/i.test(value.trim());
  return (
    <form
      className="flex flex-col gap-3 rounded-[20px] border border-warning/40 bg-warning/10 p-4"
      onSubmit={event => {
        event.preventDefault();
        if (valid) request.submit(value);
      }}
    >
      <div className="flex flex-col gap-1">
        <span className="text-[15px] font-semibold">Bluetooth address needed</span>
        <span className="text-[13px] text-default-600">
          {request.deviceName} didn’t share its MAC address. You can find it in the cube’s official app or on its box.
        </span>
      </div>
      <Input
        aria-label="Cube MAC address"
        placeholder="AA:BB:CC:DD:EE:FF"
        value={value}
        onValueChange={setValue}
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck="false"
        variant="bordered"
        classNames={{ input: 'font-mono text-base' }}
      />
      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="flat" onPress={() => request.submit(null)}>Cancel</Button>
        <Button color="primary" type="submit" isDisabled={!valid}>Connect</Button>
      </div>
    </form>
  );
}

function ConnectionStatus() {
  const status = useStore(ConnectionStore, state => state.status);
  const name = useStore(ConnectionStore, state => state.connectingName);
  const progress = useStore(ConnectionStore, state => state.progress);
  const error = useStore(ConnectionStore, state => state.error);

  if (status === 'connecting') {
    return (
      <div className="flex items-center gap-3 rounded-[20px] bg-content2 p-4">
        <Spinner size="sm" />
        <div className="flex min-w-0 flex-col">
          <span className="text-[15px] font-semibold">Connecting{name ? ` to ${name}` : ''}…</span>
          {progress && <span className="text-[13px] text-default-500">{progress}</span>}
        </div>
      </div>
    );
  }

  if (status === 'error' && error) {
    return (
      <div className="flex items-start gap-3 rounded-[20px] border border-danger/40 bg-danger/10 p-4">
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[15px] font-semibold">Couldn’t connect</span>
          <span className="break-words text-[13px] text-default-600">{error}</span>
        </div>
        <button type="button" onClick={clearConnectionError} className="text-sm font-semibold text-primary">
          Dismiss
        </button>
      </div>
    );
  }

  return null;
}

function NearbyCubes() {
  const scanning = useStore(ConnectionStore, state => state.scanning);
  const nearby = useStore(ConnectionStore, state => state.nearby);
  const status = useStore(ConnectionStore, state => state.status);
  const connectedId = useStore(CubeStore, state => state.cube?.device.id);
  const lastCube = getLastCube();
  const cubes = nearby.filter(cube => cube.id !== connectedId);
  const showReconnect = !connectedId && lastCube && !cubes.some(cube => cube.id === lastCube.id);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className={sectionLabel}>{connectedId ? 'OTHER CUBES' : 'NEARBY CUBES'}</span>
        {scanning ? (
          <span className="flex items-center gap-1.5 text-xs text-default-500"><Spinner size="sm" classNames={{ wrapper: 'h-3.5 w-3.5' }} /> Scanning</span>
        ) : (
          <button type="button" className="text-xs font-semibold text-primary" onClick={() => void startCubeScan()}>Scan again</button>
        )}
      </div>
      <div className="flex flex-col overflow-hidden rounded-2xl bg-content2">
        {showReconnect && (
          <CubeRow
            name={lastCube.name ?? 'Last cube'}
            detail="Last used · tap to reconnect"
            disabled={status === 'connecting'}
            onConnect={() => void stopCubeScan().then(() => reconnectLastCube({ silent: false }))}
          />
        )}
        {cubes.map(cube => (
          <CubeRow
            key={cube.id}
            name={cube.name ?? cube.id}
            detail={`${cube.brand}${cube.rssi !== undefined ? ` · ${cube.rssi} dBm` : ''}`}
            disabled={status === 'connecting'}
            onConnect={() => void connectToNearby(cube)}
          />
        ))}
        {!showReconnect && cubes.length === 0 && (
          <p className="px-3.5 py-4 text-[13px] leading-snug text-default-500">
            {scanning
              ? 'Turn a face of your cube to wake it up. Supported: QiYi, GAN and MoYu smart cubes.'
              : 'No cubes found yet.'}
          </p>
        )}
      </div>
    </div>
  );
}

function CubeRow({ name, detail, onConnect, disabled }: { name: string; detail: string; onConnect: () => void; disabled: boolean }) {
  return (
    <div className="flex items-center gap-3 border-b border-divider px-3.5 py-3 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold">{name}</span>
        <span className="truncate text-xs text-default-500">{detail}</span>
      </div>
      <Button size="sm" radius="full" color="primary" className="h-9 px-4 font-semibold" isDisabled={disabled} onPress={onConnect}>
        Connect
      </Button>
    </div>
  );
}

function WebConnect() {
  const status = useStore(ConnectionStore, state => state.status);
  const cube = useStore(CubeStore, state => state.cube);
  if (cube) return null;
  const supported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  return (
    <div className="flex flex-col gap-2">
      <Button
        color="primary"
        className="h-12 font-semibold"
        isDisabled={!supported || status === 'connecting'}
        startContent={<Bluetooth className="h-5 w-5" />}
        onPress={() => void connectWithBrowser()}
      >
        Connect a cube
      </Button>
      {!supported && (
        <p className="text-[13px] text-default-500">This browser has no Web Bluetooth. Use the iOS app, or Chrome on Android or desktop.</p>
      )}
    </div>
  );
}

export default function CubeSheet() {
  const isOpen = useStore(ShellStore, state => state.cubeSheetOpen);
  const preference = useStore(AppearanceStore, state => state.preference);
  const status = useStore(ConnectionStore, state => state.status);

  // Depends on `status` so scanning restarts once a connection attempt finishes.
  useEffect(() => {
    if (!isOpen || !isNative) return;
    if (status !== 'connecting') void startCubeScan();
    return () => void stopCubeScan();
  }, [isOpen, status]);

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={cubeSheetOpen => updateShell({ cubeSheetOpen })}
      title="Smart cube"
    >
      <div className="flex flex-col gap-[18px]">
        <ConnectionStatus />
        <MacPrompt />
        <ConnectedCube />
        {isNative ? <NearbyCubes /> : <WebConnect />}
        <OrientationPicker />
        <div className="flex flex-col gap-2">
          <span className={sectionLabel}>APPEARANCE</span>
          <Segmented<Appearance>
            label="Appearance"
            value={preference}
            onChange={setAppearance}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </div>
      </div>
    </Sheet>
  );
}
