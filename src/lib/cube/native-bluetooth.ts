/**
 * A small Web Bluetooth compatible layer on top of CoreBluetooth (via
 * @capacitor-community/bluetooth-le). iOS has no Web Bluetooth, but btcube-web
 * accepts a `device` in its connect options, so we hand it a BluetoothDevice
 * look-alike that implements the subset of the API the library uses:
 *
 * - device.gatt.connect / disconnect / connected
 * - server.getPrimaryService(s) and service.getCharacteristic(s)
 * - characteristic.readValue / writeValue* / startNotifications and the
 *   `characteristicvaluechanged` event
 * - the `gattserverdisconnected` event
 * - device.watchAdvertisements and the `advertisementreceived` event (used to
 *   read the MAC address GAN/MoYu cubes put in their manufacturer data)
 */
import {
  BleClient,
  numberToUUID,
  type BleCharacteristic,
  type BleService,
  type ScanResult,
} from '@capacitor-community/bluetooth-le';

export function toUUID(id: BluetoothServiceUUID): string {
  if (typeof id === 'number') return numberToUUID(id);
  const lower = id.toLowerCase();
  if (/^[0-9a-f]{4}$/.test(lower)) return `0000${lower}-0000-1000-8000-00805f9b34fb`;
  if (/^[0-9a-f]{8}$/.test(lower)) return `${lower}-0000-1000-8000-00805f9b34fb`;
  return lower;
}

function toDataView(data: BufferSource): DataView {
  if (data instanceof DataView) return data;
  if (ArrayBuffer.isView(data)) return new DataView(data.buffer, data.byteOffset, data.byteLength);
  return new DataView(data);
}

function notFound(message: string) {
  const error = new Error(message);
  error.name = 'NotFoundError';
  return error;
}

function manufacturerDataMap(data?: Record<string, DataView>) {
  const map = new Map<number, DataView>();
  for (const [key, value] of Object.entries(data ?? {})) map.set(Number(key), value);
  return map;
}

// CoreBluetooth only runs one scan per plugin instance, so the cube picker and
// advertisement watching share this owner-tracked scanner.

let initialized: Promise<void> | null = null;

function initializeBluetooth() {
  initialized ??= BleClient.initialize().catch(error => {
    initialized = null;
    throw error;
  });
  return initialized;
}

async function assertBluetoothReady() {
  await initializeBluetooth();
  const enabled = await BleClient.isEnabled().catch(() => true);
  if (!enabled) throw new Error('Bluetooth is turned off. Turn it on in Control Center or Settings.');
}

let scanOwner: symbol | null = null;
const scanListeners = new Map<symbol, (result: ScanResult) => void>();

function dispatchScanResult(result: ScanResult) {
  for (const listener of scanListeners.values()) listener(result);
}

/**
 * Starts (or joins) a duplicate-reporting scan. Every caller gets every result;
 * the underlying scan stops once the last listener leaves.
 */
export async function startScan(listener: (result: ScanResult) => void) {
  await assertBluetoothReady();
  const token = Symbol('scan');
  scanListeners.set(token, listener);
  if (!scanOwner) {
    scanOwner = token;
    try {
      await BleClient.requestLEScan({ allowDuplicates: true }, dispatchScanResult);
    } catch (error) {
      scanListeners.delete(token);
      scanOwner = null;
      throw error;
    }
  }
  return token;
}

export async function stopScan(token: symbol) {
  if (!scanListeners.delete(token)) return;
  if (scanListeners.size > 0) return;
  scanOwner = null;
  await BleClient.stopLEScan().catch(() => undefined);
}

class NativeCharacteristic extends EventTarget {
  readonly service: NativeService;
  readonly uuid: string;
  readonly properties: BleCharacteristic['properties'];
  value?: DataView;

  constructor(service: NativeService, definition: BleCharacteristic) {
    super();
    this.service = service;
    this.uuid = toUUID(definition.uuid);
    this.properties = definition.properties;
  }

  private get target() {
    return [this.service.device.id, this.service.uuid, this.uuid] as const;
  }

  async readValue() {
    const value = await BleClient.read(...this.target);
    this.value = value;
    return value;
  }

  async writeValueWithResponse(data: BufferSource) {
    await BleClient.write(...this.target, toDataView(data));
  }

  async writeValueWithoutResponse(data: BufferSource) {
    await BleClient.writeWithoutResponse(...this.target, toDataView(data));
  }

  writeValue(data: BufferSource) {
    return this.properties.write
      ? this.writeValueWithResponse(data)
      : this.writeValueWithoutResponse(data);
  }

  async startNotifications() {
    await BleClient.startNotifications(...this.target, value => {
      this.value = value;
      this.dispatchEvent(new Event('characteristicvaluechanged'));
    });
    return this;
  }

  async stopNotifications() {
    await BleClient.stopNotifications(...this.target).catch(() => undefined);
    return this;
  }
}

class NativeService {
  readonly device: NativeBluetoothDevice;
  readonly uuid: string;
  readonly isPrimary = true;
  private readonly characteristics: NativeCharacteristic[];

  constructor(device: NativeBluetoothDevice, definition: BleService) {
    this.device = device;
    this.uuid = toUUID(definition.uuid);
    this.characteristics = definition.characteristics.map(c => new NativeCharacteristic(this, c));
  }

  async getCharacteristic(id: BluetoothServiceUUID) {
    const uuid = toUUID(id);
    const characteristic = this.characteristics.find(c => c.uuid === uuid);
    if (!characteristic) throw notFound(`No characteristic ${uuid} on service ${this.uuid}`);
    return characteristic;
  }

  async getCharacteristics(id?: BluetoothServiceUUID) {
    if (id === undefined) return [...this.characteristics];
    const uuid = toUUID(id);
    return this.characteristics.filter(c => c.uuid === uuid);
  }
}

class NativeGattServer {
  readonly device: NativeBluetoothDevice;
  connected = false;
  private services: NativeService[] = [];
  private connecting: Promise<NativeGattServer> | null = null;

  constructor(device: NativeBluetoothDevice) {
    this.device = device;
  }

  connect(): Promise<NativeGattServer> {
    if (this.connected) return Promise.resolve(this);
    this.connecting ??= (async () => {
      try {
        await BleClient.connect(this.device.id, () => this.device.handleDisconnect(), {
          timeout: 15000,
        });
        // The plugin resolves connect only after services and characteristics are discovered.
        const definitions = await BleClient.getServices(this.device.id);
        this.services = definitions.map(s => new NativeService(this.device, s));
        this.connected = true;
        return this;
      } finally {
        this.connecting = null;
      }
    })();
    return this.connecting;
  }

  disconnect() {
    if (!this.connected && !this.connecting) return;
    BleClient.disconnect(this.device.id)
      .catch(() => undefined)
      .finally(() => this.device.handleDisconnect());
  }

  private assertConnected() {
    if (!this.connected) {
      const error = new Error('GATT Server is disconnected.');
      error.name = 'NetworkError';
      throw error;
    }
  }

  async getPrimaryService(id: BluetoothServiceUUID) {
    this.assertConnected();
    const uuid = toUUID(id);
    const service = this.services.find(s => s.uuid === uuid);
    if (!service) throw notFound(`No service ${uuid}`);
    return service;
  }

  async getPrimaryServices(id?: BluetoothServiceUUID) {
    this.assertConnected();
    if (id === undefined) return [...this.services];
    const uuid = toUUID(id);
    return this.services.filter(s => s.uuid === uuid);
  }

  /** @internal */
  markDisconnected() {
    const wasConnected = this.connected;
    this.connected = false;
    this.services = [];
    return wasConnected;
  }
}

export class NativeBluetoothDevice extends EventTarget {
  readonly id: string;
  readonly name: string | undefined;
  readonly gatt: NativeGattServer;
  lastAdvertisement?: ScanResult;
  watchingAdvertisements = false;

  constructor(id: string, name: string | undefined, lastAdvertisement?: ScanResult) {
    super();
    this.id = id;
    this.name = name;
    this.lastAdvertisement = lastAdvertisement;
    this.gatt = new NativeGattServer(this);
  }

  /** @internal Called from the plugin's disconnect callback (idempotent). */
  handleDisconnect() {
    if (this.gatt.markDisconnected()) {
      this.dispatchEvent(new Event('gattserverdisconnected'));
    }
  }

  private emitAdvertisement(result: ScanResult) {
    const event = Object.assign(new Event('advertisementreceived'), {
      device: this,
      name: result.localName ?? result.device.name,
      rssi: result.rssi,
      txPower: result.txPower,
      uuids: result.uuids ?? [],
      manufacturerData: manufacturerDataMap(result.manufacturerData),
      serviceData: new Map<string, DataView>(),
    });
    this.dispatchEvent(event);
  }

  async watchAdvertisements(options: { signal?: AbortSignal } = {}) {
    const { signal } = options;
    if (signal?.aborted) return;

    // Replay the advertisement seen by the picker so the MAC is available
    // immediately; listeners are attached before this method is called.
    const cached = this.lastAdvertisement;
    if (cached?.manufacturerData && Object.keys(cached.manufacturerData).length > 0) {
      queueMicrotask(() => {
        if (!signal?.aborted) this.emitAdvertisement(cached);
      });
    }

    const token = await startScan(result => {
      if (result.device.deviceId !== this.id) return;
      this.lastAdvertisement = result;
      this.emitAdvertisement(result);
    });
    this.watchingAdvertisements = true;
    const stop = () => {
      this.watchingAdvertisements = false;
      void stopScan(token);
    };
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  }
}

const CUBE_NAME_PREFIXES = [
  'QY-QYSC',
  'XMD-TornadoV4-i',
  'GAN',
  'MG',
  'AiCube',
  'WCU_MY3',
  'WCU_MY00',
  'WCU_MY01',
  'WCU_MY02',
];

const CUBE_SERVICES = [
  '0783b03e-7735-b5a0-1760-a305d2795cb0', // MoYu
  '6e400001-b5a3-f393-e0a9-e50e24dc4179', // GAN v1
  '8653000a-43e6-47b7-9cb0-5fc21d4ae340', // GAN v2
  '00000010-0000-fff7-fff6-fff5fff4fff0', // GAN v3
];

export function scanResultName(result: ScanResult) {
  return result.localName ?? result.device.name ?? undefined;
}

export function isSmartCube(result: ScanResult) {
  const name = scanResultName(result)?.toUpperCase() ?? '';
  if (CUBE_NAME_PREFIXES.some(prefix => name.startsWith(prefix.toUpperCase()))) return true;
  return (result.uuids ?? []).some(uuid => CUBE_SERVICES.includes(toUUID(uuid)));
}

export function cubeBrand(name: string | undefined) {
  const upper = name?.toUpperCase() ?? '';
  if (upper.startsWith('QY-') || upper.startsWith('XMD-')) return 'QiYi';
  if (upper.startsWith('WCU_MY')) return 'MoYu';
  if (upper.startsWith('GAN') || upper.startsWith('MG') || upper.startsWith('AICUBE')) return 'GAN';
  return 'Smart cube';
}

/**
 * The native device implements the slice of Web Bluetooth that btcube-web
 * uses (see the top of this file), not the whole interface, so this is the
 * one place it is presented as a BluetoothDevice.
 */
const asWebBluetooth = (device: NativeBluetoothDevice) => device as unknown as BluetoothDevice;

export function deviceFromScanResult(result: ScanResult) {
  return asWebBluetooth(new NativeBluetoothDevice(result.device.deviceId, scanResultName(result), result));
}

/** Recreates a device the system already knows (e.g. the last connected cube). */
export async function retrieveDevice(deviceId: string, name?: string) {
  await assertBluetoothReady();
  const [device] = await BleClient.getDevices([deviceId]);
  if (!device) return null;
  return asWebBluetooth(new NativeBluetoothDevice(device.deviceId, device.name ?? name));
}
