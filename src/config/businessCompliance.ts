function readEnvString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export const BUSINESS_DETAILS = {
  legalName: readEnvString(import.meta.env && import.meta.env.VITE_LEGAL_NAME),
  tradingName: readEnvString(import.meta.env && import.meta.env.VITE_TRADING_NAME),
  companyNumber: readEnvString(import.meta.env && import.meta.env.VITE_COMPANY_NUMBER),
  registeredAddress: readEnvString(import.meta.env && import.meta.env.VITE_OPERATING_JURISDICTION),
  supportEmail: readEnvString(import.meta.env && import.meta.env.VITE_SUPPORT_EMAIL),
  dpoEmail: readEnvString(import.meta.env && import.meta.env.VITE_PRIVACY_EMAIL),
  governingLaw: readEnvString(import.meta.env && import.meta.env.VITE_GOVERNING_LAW),
  lastUpdated: readEnvString(import.meta.env && import.meta.env.VITE_LAST_UPDATED),
};

export const THIRD_PARTY_SDK_AUDIT = [
  {
    vendor: 'Firebase Authentication & Cloud Firestore',
    purpose: 'Authenticates accounts and stores owner-scoped Chart of Accounts, Journal Entries, Books, Receipts, and Settings in the cloud on web.',
    dataProcessed: 'Account email, display name, and encrypted user-owned bookkeeping documents isolated by Firebase Security Rules.',
    location: 'Google Cloud / Firebase',
    dpaStatus: 'TLS encrypted · Owner-scoped access rules',
  },
  {
    vendor: 'On-Device Browser / Mobile Storage',
    purpose: 'Caches preferences and stores offline/demo mode books and mobile receipt attachments locally when offline or in Demo mode.',
    dataProcessed: 'Theme, language, currency, fiscal year preference, and local/demo bookkeeping state.',
    location: 'End-user browser or device storage',
    dpaStatus: 'Cleared on Demo sign-out or Permanent Deletion',
  },
  {
    vendor: 'Device Camera & File Picker',
    purpose: 'Attaches source receipt images or imports/exports CSV and JSON backups strictly when initiated by the user.',
    dataProcessed: 'Selected receipt images or backup files only.',
    location: 'User-initiated upload or local export',
    dpaStatus: 'Runtime permission prompted only on action',
  },
  {
    vendor: 'Google Fonts & Lucide Icons',
    purpose: 'Optional HTTPS stylesheet fetch for typography plus bundled SVG icons.',
    dataProcessed: 'Standard HTTPS font stylesheet request when online (falls back to system fonts offline; zero ad cookies).',
    location: 'Google Fonts CDN / bundled assets',
    dpaStatus: 'SIL Open Font License 1.1 & ISC License',
  },
];
