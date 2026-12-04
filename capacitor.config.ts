export interface CapacitorAndroidConfig {
  appId: string;
  appName: string;
  webDir: string;
  server: {
    androidScheme: 'https' | 'http';
    cleartext: boolean;
  };
  android: {
    allowMixedContent: boolean;
    backgroundColor: string;
    initialFocus: boolean;
  };
}

const config: CapacitorAndroidConfig = {
  appId: 'com.eaccountant.app',
  appName: 'e-Accountant',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#f4f6fa',
    initialFocus: true,
  },
};

export default config;
