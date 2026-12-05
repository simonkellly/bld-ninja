import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.simonkellly.bldninja',
  appName: 'BLD Ninja',
  webDir: 'dist',
  backgroundColor: '#000000',
  ios: {
    // Safe areas are handled in CSS with env(safe-area-inset-*).
    contentInset: 'never',
    // The page itself never scrolls; inner lists do.
    scrollEnabled: false,
    backgroundColor: '#000000',
  },
  plugins: {
    Keyboard: {
      // Shrink the web view so bottom sheets with inputs sit above the keyboard.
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
