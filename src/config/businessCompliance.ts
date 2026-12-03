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
    vendor: 'On-Device Local Vault (Browser & Mobile Storage)',
    purpose: 'Stores user-scoped profiles, Chart of Accounts, Journal Entries, Books, Receipts, PIN locks, and preferences directly on your device.',
    dataProcessed: 'Local profile label/email, hashed credentials/PIN, theme, language, currency, and bookkeeping ledgers.',
    location: 'End-user browser or mobile device storage',
    dpaStatus: '100% On-device · Cleared immediately on Account Deletion',
  },
  {
    vendor: 'Optional Receipt AI Scanner (Server-Side Proxy)',
    purpose: 'Extracts merchant, date, line items, and totals only when you explicitly scan/upload a receipt image for AI parsing.',
    dataProcessed: 'Single receipt image submitted on user tap; not retained by external ad networks.',
    location: 'HTTPS API proxy route (/api/scan-receipt)',
    dpaStatus: 'User-initiated only · No key exposed in client',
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
