import { describe, expect, mock, test } from 'bun:test';
import type { RequestBleDeviceOptions, ScanResult } from '@capacitor-community/bluetooth-le';

// A fake of the Capacitor CoreBluetooth plugin, recording calls.
type Notify = (value: DataView) => void;
const calls: string[] = [];
let disconnectCallback: ((id: string) => void) | undefined;
let scanCallback: ((result: ScanResult) => void) | undefined;
const notifications = new Map<string, Notify>();

const QIYI_SERVICE = '0000fff0-0000-1000-8000-00805f9b34fb';
const QIYI_CHARACTERISTIC = '0000fff6-0000-1000-8000-00805f9b34fb';

const BleClient = {
  initialize: async () => { calls.push('initialize'); },
  isEnabled: async () => true,
  requestLEScan: async (_options: RequestBleDeviceOptions, callback: (result: ScanResult) => void) => {
    calls.push('scan:start');
    scanCallback = callback;
  },
  stopLEScan: async () => {
    calls.push('scan:stop');
    scanCallback = undefined;
  },
  connect: async (id: string, onDisconnect: (id: string) => void) => {
    calls.push(`connect:${id}`);
    disconnectCallback = onDisconnect;
  },
  disconnect: async (id: string) => {
    calls.push(`disconnect:${id}`);
    disconnectCallback?.(id);
  },
  getServices: async () => [
    {
      uuid: QIYI_SERVICE,
      characteristics: [
        { uuid: QIYI_CHARACTERISTIC, properties: { write: false, writeWithoutResponse: true, notify: true, read: false } },
      ],
    },
  ],
  read: async () => new DataView(new Uint8Array([1, 2, 3, 4, 5, 6]).buffer),
  write: async (_id: string, service: string, characteristic: string, value: DataView) => {
    calls.push(`write:${service}:${characteristic}:${value.byteLength}`);
  },
  writeWithoutResponse: async (_id: string, service: string, characteristic: string, value: DataView) => {
    calls.push(`writeWithoutResponse:${service}:${characteristic}:${value.byteLength}`);
  },
  startNotifications: async (_id: string, service: string, characteristic: string, callback: Notify) => {
    calls.push(`notify:${service}:${characteristic}`);
    notifications.set(characteristic, callback);
  },
  stopNotifications: async () => undefined,
  getDevices: async (ids: string[]) => ids.map(deviceId => ({ deviceId, name: 'QY-QYSC-S-1A2B' })),
};

mock.module('@capacitor-community/bluetooth-le', () => ({
  BleClient,
  numberToUUID: (value: number) => `0000${value.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`,
}));

const native = await import('@/lib/cube/native-bluetooth');

describe('native Web Bluetooth shim', () => {
  test('normalises 16-bit, 32-bit and numeric UUIDs like Web Bluetooth', () => {
    expect(native.toUUID(65520)).toBe(QIYI_SERVICE);
    expect(native.toUUID('FFF6')).toBe(QIYI_CHARACTERISTIC);
    expect(native.toUUID('0000FFF0')).toBe(QIYI_SERVICE);
    expect(native.toUUID('0783B03E-7735-B5A0-1760-A305D2795CB0')).toBe('0783b03e-7735-b5a0-1760-a305d2795cb0');
  });

  test('exposes the GATT surface btcube-web uses', async () => {
    const device = new native.NativeBluetoothDevice('dev-1', 'QY-QYSC-S-1A2B');
    const server = await device.gatt.connect();
    expect(server.connected).toBe(true);
    expect(await device.gatt.connect()).toBe(server);

    const services = await server.getPrimaryServices();
    expect(services.map(s => s.uuid)).toEqual([QIYI_SERVICE]);

    const service = await server.getPrimaryService(65520);
    const characteristic = await service.getCharacteristic(65526);
    expect(characteristic.properties.writeWithoutResponse).toBe(true);
    await expect(service.getCharacteristic(65527)).rejects.toThrow('No characteristic');

    const received: number[][] = [];
    characteristic.addEventListener('characteristicvaluechanged', () => {
      received.push([...new Uint8Array(characteristic.value!.buffer)]);
    });
    await characteristic.startNotifications();
    notifications.get(QIYI_CHARACTERISTIC)!(new DataView(new Uint8Array([0xfe, 0x09]).buffer));
    expect(received).toEqual([[0xfe, 0x09]]);

    await characteristic.writeValueWithoutResponse(new Uint8Array([1, 2, 3]).buffer);
    expect(calls).toContain(`writeWithoutResponse:${QIYI_SERVICE}:${QIYI_CHARACTERISTIC}:3`);
  });

  test('fires gattserverdisconnected once when the cube drops or is disconnected', async () => {
    const device = new native.NativeBluetoothDevice('dev-2', 'QY-QYSC-S-1A2B');
    let events = 0;
    device.addEventListener('gattserverdisconnected', () => events++);
    await device.gatt.connect();
    device.gatt.disconnect();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(device.gatt.connected).toBe(false);
    expect(events).toBe(1);
    await expect(device.gatt.getPrimaryService(65520)).rejects.toThrow('disconnected');

    await device.gatt.connect();
    disconnectCallback?.('dev-2'); // unexpected drop reported by CoreBluetooth
    expect(events).toBe(2);
  });

  test('replays the picker advertisement and stops scanning when aborted', async () => {
    const manufacturerData = { '1': new DataView(new Uint8Array([0, 0, 0, 0x66, 0x55, 0x44, 0x33, 0x22, 0x11]).buffer) };
    const advert = { device: { deviceId: 'gan-1', name: 'GANi3-9F01' }, localName: 'GANi3-9F01', manufacturerData };
    const device = native.deviceFromScanResult(advert);
    const seen: Map<number, DataView>[] = [];
    device.addEventListener('advertisementreceived', event => {
      seen.push(event.manufacturerData);
    });
    const controller = new AbortController();
    await device.watchAdvertisements({ signal: controller.signal });
    await Promise.resolve();
    expect(seen).toHaveLength(1);
    expect(seen[0].get(1)?.byteLength).toBe(9);

    scanCallback?.({ ...advert, device: { deviceId: 'someone-else' } });
    expect(seen).toHaveLength(1);

    controller.abort();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(calls.at(-1)).toBe('scan:stop');
  });

  test('btcube-web reads a GAN MAC address from the native advertisement', async () => {
    const { connectSmartCube } = await import('btcube-web');
    const manufacturerData = { '1': new DataView(new Uint8Array([0, 0, 0, 0x66, 0x55, 0x44, 0x33, 0x22, 0x11]).buffer) };
    const device = native.deviceFromScanResult({
      device: { deviceId: 'gan-2', name: 'GANi3-9F01' },
      localName: 'GANi3-9F01',
      manufacturerData,
    });
    const progress: string[] = [];
    // The fake plugin has no GAN service, so the connection fails after the address step.
    await expect(
      connectSmartCube({
        device,
        onProgress: message => progress.push(message),
        requestMacAddress: async () => null,
        timeoutMs: 500,
      })
    ).rejects.toThrow();
    expect(progress).toContain('Cube address received from its Bluetooth advertisement.');
  });

  test('recognises supported cubes by name or advertised service', () => {
    const result = (name?: string, uuids?: string[]) => ({ device: { deviceId: 'x', name }, localName: name, uuids });
    expect(native.isSmartCube(result('QY-QYSC-S-1A2B'))).toBe(true);
    expect(native.isSmartCube(result('GANi3-9F01'))).toBe(true);
    expect(native.isSmartCube(result('WCU_MY32_44C1'))).toBe(true);
    expect(native.isSmartCube(result('Renamed', ['00000010-0000-FFF7-FFF6-FFF5FFF4FFF0']))).toBe(true);
    expect(native.isSmartCube(result('AirPods'))).toBe(false);
    expect(native.cubeBrand('XMD-TornadoV4-i-1234')).toBe('QiYi');
  });
});
