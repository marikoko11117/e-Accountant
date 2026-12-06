/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOBILE_ONLY?: string;
  readonly VITE_ENABLE_DEMO_MODE?: string;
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
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.txt?raw' {
  const content: string;
  export default content;
}
