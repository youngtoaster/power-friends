import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.powerfriends.game',
  appName: 'POWER FRIENDS',
  webDir: 'dist',
  android: {
    backgroundColor: '#10172a',
    allowMixedContent: true,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
