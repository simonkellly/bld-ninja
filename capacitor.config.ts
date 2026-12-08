import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.simonkellly.bldninja',
  appName: 'BLD Ninja',
  webDir: 'dist',
  backgroundColor: '#000000',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    backgroundColor: '#000000',
  },
  plugins: {
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
    BluetoothLe: {
      displayStrings: {
        scanning: 'Looking for smart cubes…',
        cancel: 'Cancel',
        availableDevices: 'Available cubes',
        noDeviceFound: 'No cubes found',
      },
    },
  },
};

export default config;
