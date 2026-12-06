import React, { useRef, useState, useEffect } from 'react';
import {
  Smartphone,
  Monitor,
  Sun,
  Moon,
  Cookie,
  Shield,
  Wifi,
  WifiOff,
  BatteryFull,
  Signal,
  ArrowLeft,
  RotateCw,
  Camera,
  Lock,
  Unlock,
  Database,
  Download,
  Copy,
  Check,
  Layers,
  Cpu,
  Package,
  Menu,
} from 'lucide-react';
import { useMobilePreview } from '../../context/MobilePreviewContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { ANDROID_PACKAGE_ID } from '../../config/mobileMode';
import { LegalModal, PolicyTab } from '../compliance/LegalModal';
import { APKExportPanelContent, APKExportModal } from './APKExportModal';
import { getSavedMobilePin } from './MobilePinLockOverlay';

const QUICK_ROUTES = [
  { label: 'Bookshelf', path: '/shelf' },
  { label: 'Workspace', path: '/books/default' },
  { label: 'Journal', path: '/journal' },
  { label: 'Ledger', path: '/ledger' },
  { label: 'Reports', path: '/reports' },
  { label: 'Settings', path: '/settings' },
  { label: 'Sign In', path: '/login' },
];

function buildEmbeddedSrc(path?: string): string {
  const target = path && path.startsWith('/') ? path.replace(/([?&])embeddedMobile=1(&|$)/, (_m, a, b) => (b ? a : '')).replace(/\?$/, '') : '/shelf';
  return `/?embeddedMobile=1&to=${encodeURIComponent(target || '/shelf')}`;
}

type StudioPanelTab = 'ui' | 'systems' | 'apk';

export const MobileShowcaseFrame: React.FC<{ onExitToPath?: (path: string) => void }> = ({
  onExitToPath,
}) => {
  const {
    devicePreset,
    setDevicePreset,
    previewPath,
    exitMobilePreview,
  } = useMobilePreview();
  const { isDark, toggleTheme } = useTheme();
  const { persistenceMode } = useAuth();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [activeQuickRoute, setActiveQuickRoute] = useState<string>(previewPath || '/shelf');
  // Always load the app root inside the frame and pass the wanted route as `to`.
  // The root URL exists on every host (dev server, static hosting, Android asset loader),
  // whereas deep links like /books/xyz can 404 when the host has no SPA fallback.
  const [iframeSrc, setIframeSrc] = useState<string>(() => buildEmbeddedSrc(previewPath));
  const [isLandscape, setIsLandscape] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioPanelTab>('ui');
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<PolicyTab>('privacy');
  const [apkModalOpen, setApkModalOpen] = useState(false);

  // Mobile systems controls
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [swReady, setSwReady] = useState<boolean>(false);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [capturedPhotoName, setCapturedPhotoName] = useState<string>('');
  const [pinInput, setPinInput] = useState<string>(() => getSavedMobilePin() || '2580');
  const [pinActive, setPinActive] = useState<boolean>(() => Boolean(getSavedMobilePin()));
  const [copiedUrl, setCopiedUrl] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://ais-pre-vk4bv2w5f2bkgfdyokbtpo-437955809289.asia-northeast1.run.app';

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => setSwReady(Boolean(reg)))
        .catch(() => setSwReady(false));
    }
  }, []);

  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; route?: string } | null;
      if (data?.type === 'E_ACCOUNTANT_ROUTE_CHANGE' && data.route) {
        setActiveQuickRoute(data.route);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const postToMobileFrame = (payload: Record<string, unknown>) => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(payload, window.location.origin);
    }
  };

  const navigateIframe = (targetPath: string) => {
    setActiveQuickRoute(targetPath);
    const nextUrl = buildEmbeddedSrc(targetPath);
    if (iframeRef.current?.contentWindow) {
      postToMobileFrame({ type: 'E_ACCOUNTANT_NAVIGATE', path: targetPath });
    } else {
      setIframeSrc(nextUrl);
    }
  };

  const triggerCookieBannerInFrame = () => {
    postToMobileFrame({ type: 'E_ACCOUNTANT_OPEN_COOKIE_BANNER' });
  };

  const toggleOfflineSimulation = () => {
    const next = !simulateOffline;
    setSimulateOffline(next);
    postToMobileFrame({ type: 'E_ACCOUNTANT_SET_OFFLINE_SIM', enabled: next });
  };

  const handleLockPinInFrame = () => {
    const clean = /^\d{4}$/.test(pinInput) ? pinInput : '2580';
    setPinInput(clean);
    setPinActive(true);
    postToMobileFrame({ type: 'E_ACCOUNTANT_LOCK_MOBILE_PIN', pin: clean });
  };

  const handleDisablePinInFrame = () => {
    setPinActive(false);
    postToMobileFrame({ type: 'E_ACCOUNTANT_CLEAR_MOBILE_PIN' });
  };

  const handleCameraTestFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedPhotoUrl(reader.result);
        setCapturedPhotoName(file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleExit = () => {
    const cleanRoute = previewPath
      .replace(/([?&])embeddedMobile=1(&|$)/, (_, p1, p2) => (p2 ? p1 : ''))
      .replace(/\?$/, '');
    exitMobilePreview();
    if (onExitToPath && cleanRoute) {
      onExitToPath(cleanRoute);
    }
  };

  const baseW = devicePreset === 'android' ? 412 : 375;
  const baseH = devicePreset === 'android' ? 844 : 760;
  const frameWidth = isLandscape ? Math.min(720, baseH - 80) : baseW;
  const frameHeight = isLandscape ? baseW : baseH;

  return (
    <div className="min-h-screen bg-[#e2e7f2] dark:bg-[#0d111c] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Studio Top Control Bar */}
      <header className="sticky top-0 z-topbar bg-[var(--neo-surface)] border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl neo-inset flex items-center justify-center text-brand-600 dark:text-brand-400">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xs sm:text-sm font-display font-bold text-slate-900 dark:text-white leading-tight">
                e-Accountant · Mobile Preview &amp; Systems
              </h1>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {frameWidth} × {frameHeight} px · {isLandscape ? 'Landscape' : 'Portrait'} · Touch UI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Viewport Width & Rotate */}
            <div className="neo-inset p-1 inline-flex items-center gap-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setDevicePreset('android')}
                className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  devicePreset === 'android'
                    ? 'neo-btn-primary text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Android 412px
              </button>
              <button
                type="button"
                onClick={() => setDevicePreset('compact')}
                className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  devicePreset === 'compact'
                    ? 'neo-btn-primary text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Compact 375px
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsLandscape((v) => !v)}
              className="neo-btn p-2 text-slate-600 dark:text-slate-300"
              title="Rotate Portrait / Landscape"
              aria-label="Rotate viewport orientation"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="neo-btn p-2 text-slate-600 dark:text-slate-300"
              aria-label="Toggle Light/Dark Theme"
              title="Toggle Light / Dark Theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setApkModalOpen(true)}
              className="neo-btn-primary px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export APK</span>
            </button>

            <button
              type="button"
              onClick={handleExit}
              className="neo-btn px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <Monitor className="w-3.5 h-3.5" />
              <span>Web App</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Stage: Live Interactive Mobile Frame + Mobile Features & Systems Studio */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Center: Interactive Phone Frame */}
        <div className="lg:col-span-7 flex flex-col items-center gap-3 min-w-0">
          {/* Route Switcher Strip */}
          <div className="neo-inset p-1 flex items-center gap-1 overflow-x-auto max-w-full">
            {QUICK_ROUTES.map((item) => {
              const isCurrent = activeQuickRoute.startsWith(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigateIframe(item.path)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'neo-btn-primary text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Device Hardware Frame */}
          <div className="w-full flex justify-center overflow-x-auto py-1">
            <div
              style={{
                width: `${frameWidth + 20}px`,
                height: `min(${frameHeight}px, calc(100vh - 150px))`,
              }}
              className="rounded-[2.5rem] bg-slate-900 p-2.5 shadow-2xl border-[3px] border-slate-700/80 flex flex-col shrink-0 transition-all duration-200"
            >
              {/* Screen Bezel Interior */}
              <div className="flex-1 rounded-[2rem] overflow-hidden flex flex-col bg-[var(--neo-bg)] border border-slate-800/40">
                {/* Simulated Android Status Bar matching Porcelain / Midnight Indigo theme */}
                <div
                  className={`h-7 px-5 flex items-center justify-between text-[11px] font-mono font-semibold shrink-0 select-none ${
                    isDark
                      ? 'bg-[#170933] text-[#f7f5ff]'
                      : 'bg-[var(--neo-surface)] text-[#1b2235] border-b border-black/5'
                  }`}
                >
                  <span>9:41</span>
                  <div className="w-16 h-3.5 rounded-full bg-black/30" aria-hidden="true" />
                  <div className="flex items-center gap-1.5">
                    {simulateOffline ? (
                      <WifiOff className="w-3 h-3 text-amber-500" />
                    ) : (
                      <>
                        <Signal className="w-3 h-3" />
                        <Wifi className="w-3 h-3" />
                      </>
                    )}
                    <BatteryFull className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Real Embedded Responsive SPA */}
                <iframe
                  ref={iframeRef}
                  name="e-accountant-mobile-preview"
                  title="e-Accountant Mobile UI Preview"
                  src={iframeSrc}
                  className="w-full flex-1 border-0 bg-transparent"
                />

                {/* Bottom Android Gesture Pill */}
                <div className="h-4 flex items-center justify-center shrink-0 bg-[var(--neo-surface)]">
                  <div className="w-24 h-1 rounded-full bg-slate-400/60 dark:bg-[#4c387a]" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Mobile Features, Systems & APK Studio */}
        <aside className="lg:col-span-5 neo-card p-4 sm:p-5 space-y-4">
          <div
            role="tablist"
            aria-label="Mobile studio inspector tabs"
            className="neo-inset p-1 grid grid-cols-3 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'ui'}
              onClick={() => setStudioTab('ui')}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                studioTab === 'ui'
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Mobile UI</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'systems'}
              onClick={() => setStudioTab('systems')}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                studioTab === 'systems'
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Systems</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'apk'}
              onClick={() => setStudioTab('apk')}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                studioTab === 'apk'
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>APK Export</span>
            </button>
          </div>

          {/* TAB 1: MOBILE UI */}
          {studioTab === 'ui' && (
            <div className="space-y-4 text-xs">
              <div>
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Touch-First Single-Page Interface
                </h2>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Your web app adapts automatically at mobile breakpoints with thumb-zone bottom navigation, slide-over tools, and stackable entry panes.
                </p>
              </div>

              <div className="neo-inset p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Bottom Navigation Tabs</span>
                  <span className="font-mono text-slate-500">5 thumb-zone destinations</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Minimum Touch Targets</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">44 × 44 px+</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Dual-Pane Journal Split</span>
                  <span className="font-mono text-slate-500">Auto-tabbed / stackable</span>
                </div>
              </div>

              <div className="space-y-2">
                <span className="block font-semibold text-slate-700 dark:text-slate-200">
                  Interactive UI Triggers
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => navigateIframe('/books/default')}
                    className="neo-btn min-h-[42px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Layers className="w-3.5 h-3.5 text-brand-600" />
                    <span>Journal Book UI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateIframe('/shelf')}
                    className="neo-btn min-h-[42px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Menu className="w-3.5 h-3.5 text-brand-600" />
                    <span>Bookshelf Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerCookieBannerInFrame}
                    className="neo-btn min-h-[42px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Cookie className="w-3.5 h-3.5 text-amber-600" />
                    <span>Cookie Banner</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalTab('privacy');
                      setLegalOpen(true);
                    }}
                    className="neo-btn min-h-[42px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Shield className="w-3.5 h-3.5 text-brand-600" />
                    <span>Privacy Policy</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MOBILE SYSTEMS & DEVICE CAPABILITIES */}
          {studioTab === 'systems' && (
            <div className="space-y-3.5 text-xs">
              {/* System 1: Camera Receipt Capture */}
              <div className="neo-inset p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span>Receipt Camera Capture</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="neo-btn px-3 py-1.5 text-[11px] font-bold text-brand-600 dark:text-brand-400"
                  >
                    Capture / Pick Photo
                  </button>
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleCameraTestFile}
                    className="hidden"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Uses native mobile camera capture inside Receipt Upload &amp; Journal Entry.
                </p>
                {capturedPhotoUrl && (
                  <div className="flex items-center gap-2.5 pt-1">
                    <img
                      src={capturedPhotoUrl}
                      alt={capturedPhotoName || 'Captured receipt'}
                      className="w-11 h-11 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {capturedPhotoName}
                      </p>
                      <button
                        type="button"
                        onClick={() => navigateIframe('/books/default')}
                        className="text-[11px] text-brand-600 dark:text-brand-400 font-semibold hover:underline"
                      >
                        Open Book Receipt Tray →
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* System 2: Offline Cache & Persistence */}
              <div className="neo-inset p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Offline Cache &amp; Sync</span>
                  </span>
                  <button
                    type="button"
                    onClick={toggleOfflineSimulation}
                    className={`px-3 py-1.5 text-[11px] font-bold ${
                      simulateOffline ? 'neo-btn-primary text-white' : 'neo-btn text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {simulateOffline ? 'Exit Offline Preview' : 'Simulate Offline'}
                  </button>
                </div>
                <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                  <div className="flex justify-between">
                    <span className="font-sans">Service Worker (/sw.js)</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      {swReady ? 'Registered' : 'Shell Ready'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans">On-Device Vault</span>
                    <span>Local Storage Active</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans">Auth Session Store</span>
                    <span>{persistenceMode}</span>
                  </div>
                </div>
              </div>

              {/* System 3: On-Device 4-Digit Mobile PIN Lock */}
              <div className="neo-inset p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span>Mobile App Lock (4-Digit PIN)</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {pinActive ? 'Enabled' : 'Off'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    aria-label="4-digit mobile PIN"
                    className="w-24 neo-card px-3 py-1.5 text-center font-mono font-bold text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleLockPinInFrame}
                    className="neo-btn-primary flex-1 py-1.5 px-3 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Test Lock Screen</span>
                  </button>
                  {pinActive && (
                    <button
                      type="button"
                      onClick={handleDisablePinInFrame}
                      aria-label="Disable mobile PIN"
                      className="neo-btn p-2 text-slate-500"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* System 4: Share URL to Phone */}
              <div className="neo-inset p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Open on Your Phone ({ANDROID_PACKAGE_ID})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareUrl()}
                    className="neo-btn px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    {copiedUrl ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
                <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {shareUrl}
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: APK EXPORT */}
          {studioTab === 'apk' && <APKExportPanelContent compact />}
        </aside>
      </div>

      <LegalModal
        isOpen={legalOpen}
        onClose={() => setLegalOpen(false)}
        initialTab={legalTab}
      />

      <APKExportModal
        isOpen={apkModalOpen}
        onClose={() => setApkModalOpen(false)}
      />
    </div>
  );
};
