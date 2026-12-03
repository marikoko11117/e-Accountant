/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOBILE_ONLY?: string;
  readonly VITE_ENABLE_DEMO_MODE?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_MEASUREMENT_ID?: string;
  readonly VITE_LEGAL_NAME?: string;
  readonly VITE_TRADING_NAME?: string;
  readonly VITE_SUPPORT_EMAIL?: string;
  readonly VITE_PRIVACY_EMAIL?: string;
  readonly VITE_COMPANY_NUMBER?: string;
  readonly VITE_OPERATING_JURISDICTION?: string;
  readonly VITE_GOVERNING_LAW?: string;
  readonly VITE_LAST_UPDATED?: string;
  readonly VITE_APK_URL?: string;
  readonly VITE_APK_VERSION?: string;
  readonly VITE_APK_SIZE?: string;
  readonly VITE_APK_SHA256?: string;
  readonly VITE_PLAY_URL?: string;
  readonly VITE_WEB_APP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
