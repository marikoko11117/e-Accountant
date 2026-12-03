export const BUSINESS_DETAILS = {
  legalName: 'e-Accountant',
  tradingName: 'e-Accountant',
  companyNumber: 'Pending Developer Verification',
  registeredAddress: 'Philippines (Individual / Sole Practitioner Studio)',
  supportEmail: 'support@e-accountant.app',
  dpoEmail: 'privacy@e-accountant.app',
  complianceOfficer: 'Privacy & Bookkeeping Compliance Contact',
  governingLaw: 'Republic Act No. 10173 (Philippine Data Privacy Act of 2012) & Google Play User Data Policy',
  lastUpdated: 'November 30, 2026',
  status: 'Local-first offline Android & web double-entry bookkeeping app.',
};

export const THIRD_PARTY_SDK_AUDIT = [
  {
    vendor: 'On-Device Local Storage & WebViewAssetLoader',
    purpose: 'Stores local practitioner profiles, SHA-256 salted PIN/passcode hashes, Chart of Accounts, Journal Entries, Receipts, and preferences strictly on your device.',
    dataProcessed: 'Zero off-device transmission; data stays inside private app storage unless exported as JSON/CSV/PDF by the user.',
    location: 'End-user Android device storage (zero cloud sync).',
    dpaStatus: '100% local-only execution (allowBackup=false on Android).',
  },
  {
    vendor: 'Android System Camera & File Picker',
    purpose: 'Captures or attaches source receipts and backup JSON files strictly when tapped by the user.',
    dataProcessed: 'Receipt images attached directly inside local browser/WebView storage.',
    location: 'On-device app storage only.',
    dpaStatus: 'Runtime CAMERA permission prompted only on receipt capture.',
  },
  {
    vendor: 'Google Fonts & Lucide Icons',
    purpose: 'Optional HTTPS stylesheet fetch for Plus Jakarta Sans, Outfit, and JetBrains Mono fonts plus bundled SVG icons.',
    dataProcessed: 'Standard HTTPS font stylesheet request when online (falls back to system fonts when offline; zero ad cookies or tracking).',
    location: 'Google Fonts HTTPS CDN / bundled assets.',
    dpaStatus: 'SIL Open Font License 1.1 & ISC License.',
  },
];
