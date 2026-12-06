import React, { Suspense } from 'react';
import { Link } from 'react-router-dom';
import {
  Settings,
  User,
  Globe,
  Palette,
  HardDrive,
  Shield,
  RotateCcw,
  Sparkles,
  Sliders,
  Smartphone,
  Monitor,
  Cookie,
  Copy,
  Check,
  Download,
  Upload,
  Lock,
  Unlock,
  Type,
  AlertTriangle,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useMobilePreview } from '../context/MobilePreviewContext';
import { useOnboardingTour } from '../context/OnboardingTourContext';
import {
  downloadWorkspaceBackup,
  parseWorkspaceBackup,
  importWorkspaceBackup,
  ParsedBackupSummary,
  BackupRestoreMode,
} from '../services/backupService';
import {
  getSavedMobilePin,
  setSavedMobilePin,
  lockMobileSessionNow,
} from '../components/mobile/MobilePinLockOverlay';
import { DataDeletionSection } from '../components/compliance/DataDeletionSection';
import { EmailPreferencesSection } from '../components/compliance/EmailPreferencesSection';
import { LegalModal, PolicyTab } from '../components/compliance/LegalModal';
import { triggerCookieConsentBanner } from '../components/compliance/CookieConsentBanner';
import { BUSINESS_DETAILS } from '../config/businessCompliance';
import { AppearanceSettingsModal } from '../components/theme/AppearanceSettingsModal';
import { Modal } from '../components/common/Modal';
import { NeomorphicPinPad } from '../components/common/NeomorphicPinPad';
import {
  MAIN_THEME_PRESETS,
  ACCENT_PRESETS,
  TEXT_COLOR_PRESETS,
} from '../types/theme';
import {
  getContrastRatio,
  getEffectiveTextColor,
  getThemeSurfaceHex,
  normalizeHexColor,
} from '../utils/colorUtils';
import { IS_MOBILE_ONLY, ANDROID_PACKAGE_ID } from '../config/mobileMode';
import {
  COMMON_CURRENCIES,
  formatMoney,
  usePreferredCurrency,
} from '../utils/money';
import {
  formatDisplayDate,
  getCurrentYearBounds,
  todayLocalISO,
} from '../utils/dates';
import {
  DateFormatPreference,
  useFiscalYearStartMonth,
  usePreferredDateFormat,
} from '../utils/userPreferences';
import { exportAccountsToCSV, exportJournalToCSV } from '../utils/csvExport';
import { useBooksData } from '../hooks/useBooksData';
import type { BalanceRepairChange } from '../services/accountService';

const PWAInstallButtonLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('../components/mobile/PWAInstallButton').then((m) => ({
        default: m.PWAInstallButton,
      }))
    )
  : null;

const APKExportModalLazy = React.lazy(() =>
  import('../components/mobile/APKExportModal').then((m) => ({
    default: m.APKExportModal,
  }))
);

const DATE_FORMAT_OPTIONS: DateFormatPreference[] = ['YYYY-MM-DD', 'MM/DD/YYYY', 'DD/MM/YYYY'];

export const SettingsPage: React.FC = () => {
  const { user, isDemo, updateAccountPin } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const {
    appearance,
    prefersReducedMotion,
    setBackgroundEffectsEnabled,
    setThemePreset,
    setAccentColor,
    setAccentHue,
    setTextColor,
    isAppearanceModalOpen,
    setIsAppearanceModalOpen,
  } = useTheme();
  const { resetTour } = useOnboardingTour();
  const {
    isMobilePreview,
    isEmbeddedMobile,
    devicePreset,
    setDevicePreset,
    enterMobilePreview,
    exitMobilePreview,
  } = useMobilePreview();
  const [legalModalOpen, setLegalModalOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<PolicyTab>('privacy');
  const [copiedPkg, setCopiedPkg] = React.useState(false);
  const [apkModalOpen, setApkModalOpen] = React.useState(false);
  const [mobilePin, setMobilePin] = React.useState<string>(() => getSavedMobilePin() || '');
  const [pinSaved, setPinSaved] = React.useState<boolean>(() => Boolean(getSavedMobilePin()));
  const [resetPinOpen, setResetPinOpen] = React.useState(false);
  const [resetPinStep, setResetPinStep] = React.useState<'current' | 'new' | 'confirm'>('current');
  const [resetPinInput, setResetPinInput] = React.useState('');
  const [resetPinDraft, setResetPinDraft] = React.useState('');
  const [resetPinError, setResetPinError] = React.useState<string | null>(null);
  const [resetPinNotice, setResetPinNotice] = React.useState<string | null>(null);
  const [backupMessage, setBackupMessage] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isExportingJson, setIsExportingJson] = React.useState(false);
  const [pendingBackup, setPendingBackup] = React.useState<ParsedBackupSummary | null>(null);
  const [restoreMode, setRestoreMode] = React.useState<BackupRestoreMode>('merge');
  const [isRestoringBackup, setIsRestoringBackup] = React.useState(false);
  const [currency, setCurrency] = usePreferredCurrency();
  const [currencySavedNotice, setCurrencySavedNotice] = React.useState(false);
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = useFiscalYearStartMonth();
  const [dateFormat, setDateFormat] = usePreferredDateFormat();
  const [prefSavedNotice, setPrefSavedNotice] = React.useState<'fiscal' | 'date' | null>(null);
  const { accounts, entries, syncMode, syncStatus, refresh, repairAccountBalances } = useBooksData();
  const [repairingBalances, setRepairingBalances] = React.useState(false);
  const [repairResult, setRepairResult] = React.useState<{
    changes: BalanceRepairChange[];
    error?: string;
  } | null>(null);
  const restoreInputRef = React.useRef<HTMLInputElement | null>(null);

  const activeCustomTextColor = normalizeHexColor(appearance.textColor);
  const effectiveTextColor = getEffectiveTextColor(appearance);
  const surfaceHex = getThemeSurfaceHex(appearance);
  const textContrastRatio = getContrastRatio(effectiveTextColor, surfaceHex);
  const fiscalYearPreview = React.useMemo(
    () => getCurrentYearBounds(new Date(), fiscalYearStartMonth),
    [fiscalYearStartMonth]
  );

  const openResetPinModal = () => {
    const existing = getSavedMobilePin();
    setResetPinStep(existing ? 'current' : 'new');
    setResetPinInput('');
    setResetPinDraft('');
    setResetPinError(null);
    setResetPinNotice(null);
    setResetPinOpen(true);
  };

  const handleResetPinDigit = (digit: string) => {
    if (resetPinInput.length >= 4) return;
    const next = `${resetPinInput}${digit}`;
    setResetPinInput(next);
    setResetPinError(null);

    if (next.length < 4) return;

    const existing = getSavedMobilePin();
    if (resetPinStep === 'current') {
      if (existing && next !== existing) {
        setResetPinError('Incorrect current PIN — try again');
        setTimeout(() => setResetPinInput(''), 320);
        return;
      }
      setTimeout(() => {
        setResetPinStep('new');
        setResetPinInput('');
      }, 150);
    } else if (resetPinStep === 'new') {
      setResetPinDraft(next);
      setTimeout(() => {
        setResetPinStep('confirm');
        setResetPinInput('');
      }, 150);
    } else {
      if (next !== resetPinDraft) {
        setResetPinError('PINs did not match — enter your new PIN again');
        setTimeout(() => {
          setResetPinStep('new');
          setResetPinDraft('');
          setResetPinInput('');
        }, 380);
        return;
      }
      setSavedMobilePin(next);
      setMobilePin(next);
      setPinSaved(true);
      void updateAccountPin(next);
      setResetPinOpen(false);
      setResetPinNotice('4-digit security PIN updated on this device.');
    }
  };

  const inMobileMode = isMobilePreview || isEmbeddedMobile;

  const handleDownloadJsonBackup = async () => {
    if (!user || isExportingJson) return;
    setIsExportingJson(true);
    setBackupMessage(null);
    try {
      await downloadWorkspaceBackup(
        user.uid,
        user.displayName || user.email || 'Bookkeeper',
        isDemo
      );
      setBackupMessage({
        type: 'success',
        text: 'Full workspace backup downloaded (.json).',
      });
    } catch (err) {
      setBackupMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create backup file.',
      });
    } finally {
      setIsExportingJson(false);
    }
  };

  const handleRecalculateBalances = async () => {
    setRepairingBalances(true);
    setRepairResult(null);
    try {
      const changes = await repairAccountBalances();
      setRepairResult({ changes });
    } catch (err) {
      setRepairResult({
        changes: [],
        error: err instanceof Error ? err.message : t('common.error'),
      });
    } finally {
      setRepairingBalances(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    setBackupMessage(null);
    try {
      const text = await file.text();
      const parsed = parseWorkspaceBackup(text);
      setRestoreMode('merge');
      setPendingBackup(parsed);
    } catch (err) {
      setBackupMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to read backup file.',
      });
    }
  };

  const handleConfirmRestoreBackup = async () => {
    if (!user || !pendingBackup || isRestoringBackup) return;
    setIsRestoringBackup(true);
    setBackupMessage(null);
    try {
      const { importedCounts } = await importWorkspaceBackup(
        user.uid,
        pendingBackup,
        restoreMode,
        isDemo
      );
      await refresh();
      setPendingBackup(null);
      setBackupMessage({
        type: 'success',
        text: `Restored ${importedCounts.books} books, ${importedCounts.accounts} accounts, and ${importedCounts.entries} entries (${restoreMode}).`,
      });
    } catch (err) {
      setBackupMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to restore backup file.',
      });
    } finally {
      setIsRestoringBackup(false);
    }
  };

  const handleCopyPackageId = async () => {
    try {
      await navigator.clipboard.writeText(ANDROID_PACKAGE_ID);
      setCopiedPkg(true);
      setTimeout(() => setCopiedPkg(false), 2000);
    } catch {
      setCopiedPkg(false);
    }
  };

  const openLegalTab = (tab: PolicyTab) => {
    setActiveTab(tab);
    setLegalModalOpen(true);
  };

  const handleRestartTutorial = () => {
    resetTour();
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
          <Settings className="w-6 h-6 text-brand-600" />
          <span>{t('nav.settings')}</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t('settings.subtitle')}
        </p>
      </div>

      {/* User Profile Card */}
      <div className="p-6 rounded-3xl liquid-glass shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
            <User className="w-4 h-4 text-brand-500" />
            <span>{t('settings.profileTitle')}</span>
          </h2>
          <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 neo-inset px-2.5 py-1 rounded-lg w-fit">
            {isDemo ? t('settings.storageDemo') : t('auth.localVaultBadge')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {t('settings.accountHolder')}
            </p>
            <div className="p-3 rounded-xl liquid-glass-subtle text-xs font-medium text-slate-900 dark:text-white">
              {user?.displayName || 'User'}
            </div>
          </div>
          <div>
            <p className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {t('settings.accountEmail')}
            </p>
            <div className="p-3 rounded-xl liquid-glass-subtle text-xs font-medium text-slate-900 dark:text-white truncate">
              {user?.email || '—'}
            </div>
          </div>
        </div>

        {isDemo && (
          <div className="p-3.5 rounded-2xl neo-inset flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              Create an account so your books, chart of accounts, and preferences are saved across sessions.
            </span>
            <Link
              to="/register"
              className="neo-btn px-3.5 py-2 text-xs font-bold text-brand-600 dark:text-brand-400 whitespace-nowrap shrink-0 text-center"
            >
              {t('auth.signUp')}
            </Link>
          </div>
        )}
      </div>

      {/* Display Mode (Web Studio) & Android APK Export */}
      <div className="p-6 rounded-3xl neo-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              {!IS_MOBILE_ONLY && inMobileMode ? (
                <Monitor className="w-4 h-4 text-brand-500" />
              ) : (
                <Smartphone className="w-4 h-4 text-brand-500" />
              )}
              <span>
                {IS_MOBILE_ONLY
                  ? 'Android APK & App Package Export'
                  : 'Mobile UI Preview & Android APK Export'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
              {IS_MOBILE_ONLY
                ? 'Download the installable Android APK or export the standalone mobile build kit.'
                : inMobileMode
                  ? 'Mobile UI Preview is active with bottom tab navigation, touch cards, and mobile drawer.'
                  : 'Preview the mobile UI or export the standalone mobile-only Android APK bundle (without web chrome or Mobile Preview).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setApkModalOpen(true)}
              className={`${
                IS_MOBILE_ONLY ? 'neo-btn-primary' : 'neo-btn'
              } inline-flex items-center justify-center space-x-2 px-4 py-2.5 min-h-[44px] text-xs font-bold whitespace-nowrap`}
            >
              <Download className={`w-4 h-4 ${IS_MOBILE_ONLY ? '' : 'text-brand-600 dark:text-brand-400'}`} />
              <span>Export APK</span>
            </button>

            {!IS_MOBILE_ONLY && (
              <button
                type="button"
                onClick={() => {
                  if (inMobileMode) {
                    exitMobilePreview();
                  } else {
                    enterMobilePreview('/settings');
                  }
                }}
                className="neo-btn-primary inline-flex items-center justify-center space-x-2 px-5 py-2.5 min-h-[44px] text-xs font-bold whitespace-nowrap"
              >
                {inMobileMode ? (
                  <>
                    <Monitor className="w-4 h-4" />
                    <span>Switch to Desktop UI</span>
                  </>
                ) : (
                  <>
                    <Smartphone className="w-4 h-4" />
                    <span>Open Mobile Preview</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {!IS_MOBILE_ONLY && !inMobileMode && (
          <div className="p-3.5 rounded-2xl neo-inset flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Target Mobile Viewport Size
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDevicePreset('android')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  devicePreset === 'android'
                    ? 'neo-btn-primary'
                    : 'neo-btn text-slate-600 dark:text-slate-300'
                }`}
              >
                Android Phone (412px)
              </button>
              <button
                type="button"
                onClick={() => setDevicePreset('compact')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  devicePreset === 'compact'
                    ? 'neo-btn-primary'
                    : 'neo-btn text-slate-600 dark:text-slate-300'
                }`}
              >
                Compact Phone (375px)
              </button>
            </div>
          </div>
        )}

        {/* On-Device Mobile App Lock (4-Digit PIN) */}
        <div className="p-3.5 rounded-2xl neo-inset space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Mobile Screen Lock (4-Digit PIN)</span>
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {pinSaved
                  ? 'Active — prompt for your 4-digit passcode when opening books on mobile.'
                  : 'Optional on-device passcode screen for shared phones or tablets.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={mobilePin}
                onChange={(e) => setMobilePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="2580"
                aria-label="4-digit mobile PIN"
                className="w-20 neo-card px-2.5 py-1.5 text-center font-mono font-bold text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={mobilePin.length !== 4}
                onClick={() => {
                  setSavedMobilePin(mobilePin);
                  setPinSaved(true);
                  setResetPinNotice('4-digit security PIN updated on this device.');
                  void updateAccountPin(mobilePin);
                }}
                className="neo-btn px-3 py-1.5 font-semibold disabled:opacity-50"
              >
                {pinSaved ? 'Update PIN' : 'Enable PIN'}
              </button>
              <button
                type="button"
                onClick={openResetPinModal}
                className="neo-btn-primary px-3.5 py-1.5 font-bold"
              >
                {pinSaved ? 'Reset PIN' : 'Keypad Setup'}
              </button>
              {pinSaved && (
                <>
                  <button
                    type="button"
                    onClick={() => lockMobileSessionNow()}
                    className="neo-btn px-3 py-1.5 font-semibold text-brand-600 dark:text-brand-400"
                  >
                    Lock Now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSavedMobilePin(null);
                      setPinSaved(false);
                      setMobilePin('');
                      setResetPinNotice(null);
                      void updateAccountPin(null);
                    }}
                    aria-label="Remove mobile PIN"
                    className="neo-btn p-1.5 text-rose-600"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {resetPinNotice && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
              {resetPinNotice}
            </div>
          )}
        </div>
      </div>

      {/* Preferences Card */}
      <div className="p-6 rounded-3xl liquid-glass shadow-sm space-y-6">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
          <Palette className="w-4 h-4 text-brand-500" />
          <span>Localization & Theme</span>
        </h2>

        {/* Language Selection */}
        <div>
          <p className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center space-x-1.5">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span>{t('settings.language')}</span>
          </p>
          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <button
              onClick={() => setLanguage('en')}
              className={`p-3 rounded-xl border text-xs font-semibold text-center transition-all press-bounce ${
                language === 'en'
                  ? 'border-brand-500/60 bg-brand-500/15 text-brand-600 dark:text-brand-300 ring-2 ring-brand-500/20 shadow-sm'
                  : 'liquid-glass-subtle text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              English (US)
            </button>
            <button
              onClick={() => setLanguage('zh')}
              className={`p-3 rounded-xl border text-xs font-semibold text-center transition-all press-bounce ${
                language === 'zh'
                  ? 'border-brand-500/60 bg-brand-500/15 text-brand-600 dark:text-brand-300 ring-2 ring-brand-500/20 shadow-sm'
                  : 'liquid-glass-subtle text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              简体中文 (Simplified Chinese)
            </button>
          </div>
        </div>

        {/* Base Currency Selection */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <label
                htmlFor="settings-base-currency"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('settings.currency')}
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t('settings.currencyDesc')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                id="settings-base-currency"
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value);
                  setCurrencySavedNotice(true);
                  setTimeout(() => setCurrencySavedNotice(false), 2000);
                }}
                className="neo-inset px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 bg-transparent outline-none focus:ring-2 focus:ring-brand-500/30"
              >
                {COMMON_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code} className="bg-white dark:bg-slate-900">
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
              {currencySavedNotice && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {t('settings.currencyUpdated')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Fiscal Year Start Month */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <label
                htmlFor="settings-fiscal-month"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('settings.fiscalYearStart')}
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t('settings.fiscalYearStartDesc')} ({formatDisplayDate(fiscalYearPreview.start, dateFormat)} –{' '}
                {formatDisplayDate(fiscalYearPreview.end, dateFormat)})
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                id="settings-fiscal-month"
                value={fiscalYearStartMonth}
                onChange={(e) => {
                  setFiscalYearStartMonth(Number(e.target.value));
                  setPrefSavedNotice('fiscal');
                  setTimeout(() => setPrefSavedNotice(null), 2000);
                }}
                className="neo-inset px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 bg-transparent outline-none focus:ring-2 focus:ring-brand-500/30"
              >
                {Array.from({ length: 12 }, (_, idx) => {
                  const mNum = idx + 1;
                  const label = new Intl.DateTimeFormat(
                    language === 'zh' ? 'zh-CN' : 'en-US',
                    { month: 'long' }
                  ).format(new Date(2025, idx, 1));
                  return (
                    <option key={mNum} value={mNum} className="bg-white dark:bg-slate-900">
                      {label}
                    </option>
                  );
                })}
              </select>
              {prefSavedNotice === 'fiscal' && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {t('settings.preferenceSaved')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Date Format */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('settings.dateFormat')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t('settings.dateFormatDesc')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {DATE_FORMAT_OPTIONS.map((fmt) => {
                const active = dateFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setDateFormat(fmt);
                      setPrefSavedNotice('date');
                      setTimeout(() => setPrefSavedNotice(null), 2000);
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-mono font-semibold transition-all ${
                      active
                        ? 'neo-btn-primary'
                        : 'neo-btn text-slate-600 dark:text-slate-300'
                    }`}
                    title={formatDisplayDate(todayLocalISO(), fmt)}
                  >
                    {formatDisplayDate(todayLocalISO(), fmt)}
                  </button>
                );
              })}
              {prefSavedNotice === 'date' && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {t('settings.preferenceSaved')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Neomorphic Theme & Appearance Customizer (User Request) */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-brand-500" />
                <span>Neomorphic & Glassmorphic Appearance</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Customize the visual aesthetics, 3 preset background palettes, glassmorphism blur, and accent colors.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAppearanceModalOpen(true)}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl neo-btn-primary text-xs font-bold transition-all shadow-md self-start sm:self-auto"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Customize Appearance</span>
            </button>
          </div>

          {/* 3 Main Look Presets */}
          <div className="space-y-2">
            <p className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Main Look Presets (3 Styles)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {MAIN_THEME_PRESETS.map((preset) => {
                const isSelected = appearance.preset === preset.id;
                const titleColor =
                  preset.id === 'neomorph-dark'
                    ? '#f7f5ff'
                    : preset.id === 'neomorph-amber'
                    ? '#ffffff'
                    : '#1b2235';
                const descColor =
                  preset.id === 'neomorph-dark'
                    ? '#a99bc9'
                    : preset.id === 'neomorph-amber'
                    ? 'rgba(255,255,255,0.88)'
                    : '#68738f';

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setThemePreset(preset.id)}
                    data-preserve-text-color="true"
                    className={`p-3.5 rounded-2xl text-left transition-all relative overflow-hidden flex flex-col justify-between ${
                      isSelected
                        ? 'ring-2 ring-brand-500 shadow-md scale-[1.02]'
                        : 'hover:translate-y-[-2px] opacity-95 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: preset.surfaceHex,
                      boxShadow: 'var(--neo-shadow-extruded)',
                      border: 'var(--neo-border)',
                    }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center border border-black/10 shadow-sm"
                        style={{ backgroundColor: preset.solidPreview }}
                      >
                        <div
                          className="w-3 h-3 rounded-full shadow-sm"
                          style={{
                            background:
                              preset.id === 'neomorph-amber' ? '#ffffff' : preset.defaultAccent,
                          }}
                        />
                      </div>
                      {isSelected && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-brand-600 text-white shadow-sm">
                          Active
                        </span>
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-xs" style={{ color: titleColor }}>
                        {preset.name}
                      </h4>
                      <p className="text-xs mt-0.5 line-clamp-2" style={{ color: descColor }}>
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color Slider & Presets */}
          <div className="space-y-3 p-3.5 rounded-2xl neo-inset">
            <div className="flex justify-between items-center text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Accent Hue Slider &amp; Swatches
              </span>
              <div className="flex items-center space-x-2">
                <span
                  className="w-4 h-4 rounded-full shadow-sm"
                  style={{ background: appearance.accentColor }}
                />
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                  {appearance.accentHue || 32}° ({appearance.accentColor})
                </span>
              </div>
            </div>

            <input
              type="range"
              min="0"
              max="360"
              value={appearance.accentHue || 32}
              onChange={(e) => setAccentHue(Number(e.target.value))}
              className="w-full neo-slider h-3"
            />

            {/* Swatches */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {ACCENT_PRESETS.map((swatch) => {
                const isSelected = appearance.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.name}
                    type="button"
                    onClick={() => setAccentColor(swatch.hex)}
                    className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                      isSelected
                        ? 'ring-2 ring-brand-500 shadow-sm font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'neo-card text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: swatch.hex }} />
                    <span className="text-[11px]">{swatch.name}</span>
                  </button>
                );
              })}

              {/* Native Color Chooser */}
              <label
                htmlFor="settings-custom-picker"
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg neo-card text-[11px] font-semibold cursor-pointer ml-auto hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>Picker</span>
                <input
                  id="settings-custom-picker"
                  type="color"
                  value={appearance.accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="opacity-0 w-0 h-0 absolute pointer-events-none"
                />
              </label>
            </div>
          </div>

          {/* Text Colour Selector & Custom Picker */}
          <div className="space-y-3 p-3.5 rounded-2xl neo-inset">
            <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
              <div>
                <span className="font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-brand-500" />
                  <span>{t('settings.textColor')}</span>
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('settings.textColorDesc')}
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span
                  className="w-4 h-4 rounded-full border border-black/15 shadow-sm"
                  style={{ background: effectiveTextColor }}
                />
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                  {activeCustomTextColor ?? t('settings.textColorAuto')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTextColor(null)}
                className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                  !activeCustomTextColor
                    ? 'neo-btn-primary'
                    : 'neo-card text-slate-600 dark:text-slate-400'
                }`}
              >
                {!activeCustomTextColor && <Check className="w-3 h-3 stroke-[3]" />}
                <span>{t('settings.textColorAuto')}</span>
              </button>

              {TEXT_COLOR_PRESETS.map((swatch) => {
                const isSelected = activeCustomTextColor === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.name}
                    type="button"
                    onClick={() => setTextColor(swatch.hex)}
                    className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                      isSelected
                        ? 'ring-2 ring-brand-500 shadow-sm font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'neo-card text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/15"
                      style={{ background: swatch.hex }}
                    />
                    <span className="text-[11px]">{swatch.name}</span>
                  </button>
                );
              })}

              <label
                htmlFor="settings-custom-text-picker"
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg neo-card text-[11px] font-semibold cursor-pointer ml-auto hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>{t('settings.textColorCustom')}</span>
                <input
                  id="settings-custom-text-picker"
                  type="color"
                  value={effectiveTextColor}
                  onChange={(e) => setTextColor(e.target.value)}
                  className="opacity-0 w-0 h-0 absolute pointer-events-none"
                />
              </label>
            </div>

            {activeCustomTextColor && textContrastRatio < 4.5 && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {t('settings.textColorLowContrast').replace(
                    '{ratio}',
                    textContrastRatio.toFixed(1)
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Background Effects Toggle (honors OS prefers-reduced-motion) */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <label
                  htmlFor="settings-background-effects"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {t('settings.backgroundEffects')}
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('settings.backgroundEffectsDesc')}
                </p>
              </div>
              <button
                id="settings-background-effects"
                type="button"
                role="switch"
                aria-checked={appearance.backgroundEffectsEnabled !== false}
                onClick={() =>
                  setBackgroundEffectsEnabled(appearance.backgroundEffectsEnabled === false)
                }
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors p-1 ${
                  appearance.backgroundEffectsEnabled !== false
                    ? 'bg-brand-600'
                    : 'neo-inset bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    appearance.backgroundEffectsEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            {prefersReducedMotion && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 px-3 py-2 rounded-xl">
                {t('settings.reducedMotionActive')}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* On-Device Vault, Backup & Android Mobile Card */}
      <div className="p-6 rounded-3xl neo-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
            <HardDrive className="w-4 h-4 text-brand-500" />
            <span>
              {IS_MOBILE_ONLY
                ? 'On-Device Storage & JSON Backups'
                : 'On-Device Storage, Backups & Android'}
            </span>
          </h2>
          {!IS_MOBILE_ONLY && PWAInstallButtonLazy && (
            <Suspense fallback={null}>
              <PWAInstallButtonLazy alwaysShowFallback />
            </Suspense>
          )}
        </div>

        <div className="p-4 rounded-2xl neo-inset space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span
              className={
                syncStatus === 'demo' || syncStatus === 'offline'
                  ? 'text-amber-700 dark:text-amber-300'
                  : syncStatus === 'syncing'
                    ? 'text-sky-700 dark:text-sky-300'
                    : syncStatus === 'synced'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-700 dark:text-slate-300'
              }
            >
              {syncStatus === 'demo'
                ? t('sync.demoDeviceOnly')
                : syncStatus === 'offline'
                  ? t('sync.offline')
                  : syncStatus === 'syncing'
                    ? t('sync.syncing')
                    : syncStatus === 'synced'
                      ? t('sync.cloudSynced')
                      : t('sync.localDeviceOnly')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportAccountsToCSV(accounts, currency)}
                className="neo-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{t('settings.exportAccountsCsv')}</span>
              </button>
              <button
                type="button"
                onClick={() => exportJournalToCSV(entries, undefined, undefined, currency)}
                className="neo-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{t('settings.exportEntriesCsv')}</span>
              </button>
              <button
                type="button"
                disabled={isExportingJson}
                onClick={() => void handleDownloadJsonBackup()}
                className="neo-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 text-brand-600 dark:text-brand-400 disabled:opacity-50"
              >
                {isExportingJson ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{t('settings.exportJsonBackup')}</span>
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="neo-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t('settings.restoreJsonBackup')}</span>
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleSelectBackupFile}
                className="hidden"
              />
            </div>
          </div>

          {backupMessage && (
            <div
              className={`p-3 rounded-xl text-xs font-medium ${
                backupMessage.type === 'success'
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
              }`}
            >
              {backupMessage.text}
            </div>
          )}

          {/* Balance Integrity Check / Recalculate */}
          <div className="p-3.5 rounded-2xl neo-card space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {t('settings.repairBalances')}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('settings.repairBalancesDesc')}
                </p>
              </div>
              <button
                type="button"
                disabled={repairingBalances}
                onClick={handleRecalculateBalances}
                className="neo-btn px-3.5 py-2 text-xs font-bold text-brand-600 dark:text-brand-400 inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${repairingBalances ? 'animate-spin' : ''}`} />
                <span>
                  {repairingBalances
                    ? t('settings.recalculatingBalances')
                    : t('settings.recalculateBalances')}
                </span>
              </button>
            </div>

            {repairResult && (
              <div
                className={`p-3 rounded-xl text-xs ${
                  repairResult.error
                    ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {repairResult.error ? (
                  <p>{repairResult.error}</p>
                ) : repairResult.changes.length === 0 ? (
                  <p className="font-medium">{t('settings.balancesMatched')}</p>
                ) : (
                  <div className="space-y-1.5">
                    <p className="font-semibold">
                      {t('settings.balancesRepairedCount')} {repairResult.changes.length}
                    </p>
                    <ul className="space-y-1 font-mono text-[11px]">
                      {repairResult.changes.map((c) => (
                        <li key={c.accountId}>
                          {c.code} · {c.name}: {formatMoney(c.oldBalance, currency)} →{' '}
                          {formatMoney(c.newBalance, currency)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            <div className="neo-card p-3 space-y-1">
              <span className="font-sans text-[11px] text-slate-500 block">Android Package ID (Capacitor)</span>
              <div className="flex items-center justify-between gap-2">
                <strong className="text-slate-900 dark:text-white truncate">
                  {ANDROID_PACKAGE_ID}
                </strong>
                <button
                  type="button"
                  onClick={handleCopyPackageId}
                  className="neo-btn p-1.5 text-slate-500 shrink-0"
                  title="Copy Android package ID"
                >
                  {copiedPkg ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="neo-card p-3 space-y-1">
              <span className="font-sans text-[11px] text-slate-500 block">Local Vault Architecture</span>
              <strong className="text-slate-900 dark:text-white block truncate">
                Native Device Storage + Offline PWA
              </strong>
              <span className="font-sans text-xs text-emerald-600 dark:text-emerald-400">
                Books, accounts, receipts, and PINs remain private on this device
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <Smartphone className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Install directly onto Android as an offline-ready standalone app, or export the{' '}
              <code className="font-mono font-semibold">{ANDROID_PACKAGE_ID}</code> mobile-only Android APK build kit without cloud accounts.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Intro Replay */}
      <div className="p-6 rounded-3xl liquid-glass shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
          <RotateCcw className="w-4 h-4 text-brand-500" />
          <span>{t('settings.onboardingTitle')}</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('settings.onboardingDesc')}
        </p>
        <button
          type="button"
          onClick={handleRestartTutorial}
          className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl liquid-glass-subtle hover:bg-white/40 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all press-bounce"
        >
          {t('settings.replayIntro')}
        </button>
      </div>

      {/* Trust, Policies & Business Entity */}
      <div className="p-6 rounded-3xl neo-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
            <Shield className="w-4 h-4 text-brand-500" />
            <span>Trust, Policies & Business Registration</span>
          </h2>
        </div>

        {(BUSINESS_DETAILS.legalName || BUSINESS_DETAILS.registeredAddress) && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Operator:{' '}
            {BUSINESS_DETAILS.legalName && <strong>{BUSINESS_DETAILS.legalName}</strong>}
            {BUSINESS_DETAILS.legalName && BUSINESS_DETAILS.registeredAddress ? ' · ' : ''}
            {BUSINESS_DETAILS.registeredAddress}
          </p>
        )}

        <div className="flex flex-wrap gap-2 pt-1 text-xs font-medium">
          <button
            onClick={() => openLegalTab('privacy')}
            className="px-3 py-1.5 rounded-xl neo-btn"
          >
            Privacy Policy
          </button>
          <button
            onClick={() => openLegalTab('terms')}
            className="px-3 py-1.5 rounded-xl neo-btn"
          >
            Terms of Service
          </button>
          <button
            onClick={() => openLegalTab('refund')}
            className="px-3 py-1.5 rounded-xl neo-btn"
          >
            Refund Policy
          </button>
          {!IS_MOBILE_ONLY && (
            <>
              <button
                type="button"
                onClick={() => openLegalTab('cookies')}
                className="px-3 py-1.5 rounded-xl neo-btn"
              >
                Cookie Policy
              </button>
              <button
                type="button"
                onClick={() => triggerCookieConsentBanner()}
                className="px-3 py-1.5 rounded-xl neo-btn inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-semibold"
              >
                <Cookie className="w-3.5 h-3.5" />
                <span>Cookie Consent Banner</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => openLegalTab('sdks')}
            className="px-3 py-1.5 rounded-xl neo-btn"
          >
            Third-Party Services
          </button>
          <button
            type="button"
            onClick={() => openLegalTab('business')}
            className="px-3 py-1.5 rounded-xl neo-btn text-brand-600 dark:text-brand-400 font-semibold"
          >
            Entity Registration
          </button>
        </div>
      </div>

      {/* Email Preferences (Web only — omitted in offline mobile APK) */}
      {!IS_MOBILE_ONLY && <EmailPreferencesSection />}

      {/* Data Deletion & Permanent Erasure */}
      <DataDeletionSection />

      <LegalModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        initialTab={activeTab}
      />

      <AppearanceSettingsModal
        isOpen={isAppearanceModalOpen}
        onClose={() => setIsAppearanceModalOpen(false)}
      />

      <Modal
        isOpen={resetPinOpen}
        onClose={() => setResetPinOpen(false)}
        titleId="reset-pin-modal-title"
        backdropClassName="bg-black/50"
        panelClassName="w-full max-w-[360px]"
      >
        <div
          id="reset-pin-modal-title"
          className="neo-card rounded-[2.25rem] px-6 py-9 bg-[var(--neo-surface)]"
        >
          <NeomorphicPinPad
            title={pinSaved ? 'Reset PIN' : 'Set Mobile PIN'}
            subtitle={
              resetPinStep === 'current'
                ? 'Enter your current PIN'
                : resetPinStep === 'new'
                ? 'Enter your new 4-digit PIN'
                : 'Confirm your new PIN'
            }
            value={resetPinInput}
            error={resetPinError}
            onDigit={handleResetPinDigit}
            onBackspace={() => setResetPinInput((prev) => prev.slice(0, -1))}
            leftAction={{
              label: 'Cancel',
              onClick: () => setResetPinOpen(false),
            }}
          />
        </div>
      </Modal>

      {apkModalOpen && (
        <Suspense fallback={null}>
          <APKExportModalLazy
            isOpen={apkModalOpen}
            onClose={() => setApkModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Backup Preview & Confirmation Modal */}
      <Modal
        isOpen={Boolean(pendingBackup)}
        onClose={() => {
          if (!isRestoringBackup) setPendingBackup(null);
        }}
        titleId="backup-preview-modal-title"
        panelClassName="w-full max-w-lg"
        closeOnBackdrop={!isRestoringBackup}
        closeOnEscape={!isRestoringBackup}
      >
        {pendingBackup && (
          <div className="neo-card rounded-3xl p-6 bg-[var(--neo-surface)] space-y-4">
            <div className="space-y-1">
              <h3
                id="backup-preview-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {t('settings.backupPreviewTitle')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatDisplayDate(pendingBackup.payload.exportedAt, dateFormat)} ·{' '}
                {pendingBackup.payload.userLabel || pendingBackup.payload.sourceMode}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl neo-inset text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('settings.backupCountsLine')
                .replace('{entities}', String(pendingBackup.counts.entities))
                .replace('{books}', String(pendingBackup.counts.books))
                .replace('{accounts}', String(pendingBackup.counts.accounts))
                .replace('{entries}', String(pendingBackup.counts.entries))
                .replace('{receipts}', String(pendingBackup.counts.receipts))}
            </div>

            <div className="space-y-2">
              <label className="flex items-start gap-2.5 p-3 rounded-2xl neo-inset cursor-pointer text-xs">
                <input
                  type="radio"
                  name="backup-restore-mode"
                  checked={restoreMode === 'merge'}
                  onChange={() => setRestoreMode('merge')}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">
                    {t('settings.backupModeMerge')}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('settings.backupModeMergeDesc')}
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl neo-inset cursor-pointer text-xs border border-rose-500/20">
                <input
                  type="radio"
                  name="backup-restore-mode"
                  checked={restoreMode === 'replace'}
                  onChange={() => setRestoreMode('replace')}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-bold text-rose-700 dark:text-rose-300 block">
                    {t('settings.backupModeReplace')}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('settings.backupModeReplaceDesc')}
                  </span>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isRestoringBackup}
                onClick={() => setPendingBackup(null)}
                className="neo-btn px-4 py-2 text-xs font-semibold"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={isRestoringBackup}
                onClick={() => void handleConfirmRestoreBackup()}
                className="neo-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {isRestoringBackup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isRestoringBackup
                    ? t('settings.backupRestoring')
                    : t('settings.backupConfirmRestore')}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
