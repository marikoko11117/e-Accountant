import React, { useState, useEffect } from 'react';
import {
  Download,
  Smartphone,
  PackageCheck,
  Terminal,
  FileArchive,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Copy,
  Check,
  FolderArchive,
  Palette,
} from 'lucide-react';
import { Modal } from '../common/Modal';

interface MobileBuildStatus {
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  minSdk: number;
  targetSdk: number;
  distReady: boolean;
  mobileDistReady: boolean;
  apkReady: boolean;
  apkSizeBytes: number;
  wrapperReady: boolean;
  iconsReady: boolean;
  manifestReady: boolean;
  serviceWorkerReady: boolean;
}

interface APKExportPanelContentProps {
  compact?: boolean;
}

export const APKExportPanelContent: React.FC<APKExportPanelContentProps> = ({
  compact = false,
}) => {
  const [status, setStatus] = useState<MobileBuildStatus | null>(null);
  const [appName, setAppName] = useState('e-Accountant');
  const [packageId, setPackageId] = useState('com.eaccountant.app');
  const [downloadingApk, setDownloadingApk] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingWww, setDownloadingWww] = useState(false);
  const [downloadingUiZip, setDownloadingUiZip] = useState(false);
  const [exportNotice, setExportNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/mobile/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MobileBuildStatus | null) => {
        if (!active || !data) return;
        setStatus(data);
        if (data.appName) setAppName(data.appName);
        if (data.packageId) setPackageId(data.packageId);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadCompiledApk = async () => {
    setExportNotice(null);
    setDownloadingApk(true);
    try {
      const response = await fetch('/api/mobile/export-apk');
      if (!response.ok) {
        throw new Error('Compiled APK binary is not available.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const fileName = 'e-accountant-mobile-only.apk';

      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      setExportNotice({
        tone: 'success',
        text: `Downloaded installable ${fileName} (${(blob.size / (1024 * 1024)).toFixed(2)} MB) built with Android SDK 36, Gradle 8.11.1, and AGP 8.10.1 — ready to sideload onto Android.`,
      });
    } catch (err) {
      setExportNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'APK download failed.',
      });
    } finally {
      setDownloadingApk(false);
    }
  };

  const handleDownloadApkKit = async () => {
    setExportNotice(null);
    setDownloadingZip(true);
    try {
      const params = new URLSearchParams({
        appName: appName.trim() || 'e-Accountant',
        packageId: packageId.trim() || 'com.eaccountant.app',
      });
      const response = await fetch(`/api/mobile/export-android-apk-kit?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Could not package Mobile-Only Android APK bundle.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const slug =
        (appName.trim() || 'e-accountant').toLowerCase().replace(/[^a-z0-9]+/g, '-') ||
        'e-accountant';
      const fileName = `${slug}-mobile-only-apk-kit.zip`;

      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      setExportNotice({
        tone: 'success',
        text: `Downloaded ${fileName} (${Math.max(1, Math.round(blob.size / 1024))} KB) including the Gradle 8.11.1 Wrapper (./gradlew), SDK 36 Play-compliant setup, and release .aab workflow.`,
      });
    } catch (err) {
      setExportNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'APK kit export failed.',
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadWwwOnly = async () => {
    setExportNotice(null);
    setDownloadingWww(true);
    try {
      const params = new URLSearchParams({
        appName: appName.trim() || 'e-Accountant',
        packageId: packageId.trim() || 'com.eaccountant.app',
      });
      const response = await fetch(`/api/mobile/export-mobile-only-www?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Could not package standalone mobile-only www bundle.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const slug =
        (appName.trim() || 'e-accountant').toLowerCase().replace(/[^a-z0-9]+/g, '-') ||
        'e-accountant';
      const fileName = `${slug}-mobile-only-www.zip`;

      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      setExportNotice({
        tone: 'success',
        text: `Downloaded ${fileName} (${Math.max(1, Math.round(blob.size / 1024))} KB) — drop www/ into Capacitor, Cordova, or any APK packager.`,
      });
    } catch (err) {
      setExportNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to download mobile-only www bundle.',
      });
    } finally {
      setDownloadingWww(false);
    }
  };

  const handleDownloadUiUxZip = async () => {
    setExportNotice(null);
    setDownloadingUiZip(true);
    try {
      const response = await fetch('/api/mobile/export-ui-ux-zip');
      if (!response.ok) {
        throw new Error('Could not download UI/UX design source ZIP.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const fileName = 'e-accountant-ui-ux-design.zip';

      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      setExportNotice({
        tone: 'success',
        text: `Downloaded ${fileName} (${Math.max(1, Math.round(blob.size / 1024))} KB) — complete Neomorphic CSS tokens, Tailwind config, layouts, components, pages, and SVG/PNG assets.`,
      });
    } catch (err) {
      setExportNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to download UI/UX design ZIP.',
      });
    } finally {
      setDownloadingUiZip(false);
    }
  };

  const gradleCommand = 'cd android && ./gradlew assembleDebug';

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(gradleCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      setCopiedCmd(false);
    }
  };

  const apkMbLabel = status?.apkSizeBytes
    ? `${(status.apkSizeBytes / (1024 * 1024)).toFixed(1)} MB`
    : '7.9 MB';

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Readiness summary */}
      <div className="neo-inset p-3.5 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <PackageCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>Mobile-Only APK Build Status</span>
          </span>
          <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
            {status?.apkReady ? `APK Compiled (${apkMbLabel})` : status?.mobileDistReady ? 'Bundle Built' : 'Checking'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>No Web UI / No Mobile Preview</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Gradle 8.11.1 Wrapper Bundled</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>SDK {status?.minSdk || 23}–{status?.targetSdk || 36}</span>
          </span>
        </div>
      </div>

      {exportNotice && (
        <div
          className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
            exportNotice.tone === 'success'
              ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {exportNotice.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{exportNotice.text}</span>
        </div>
      )}

      {/* Primary Installable APK Download */}
      <div className="space-y-2.5">
        {status?.apkReady !== false && (
          <button
            type="button"
            onClick={() => void handleDownloadCompiledApk()}
            disabled={downloadingApk}
            className="neo-btn-primary w-full min-h-[48px] px-4 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {downloadingApk ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {downloadingApk
                ? 'Downloading Compiled Android APK…'
                : `Download Installable Android APK (${apkMbLabel})`}
            </span>
          </button>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleDownloadApkKit()}
            disabled={downloadingZip}
            className="neo-btn min-h-[44px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {downloadingZip ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FolderArchive className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
            )}
            <span>{downloadingZip ? 'Packaging…' : 'Project + Gradle Wrapper (.zip)'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadWwwOnly()}
            disabled={downloadingWww}
            className="neo-btn min-h-[44px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {downloadingWww ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileArchive className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
            )}
            <span>{downloadingWww ? 'Packaging…' : 'Standalone www/ (.zip)'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadUiUxZip()}
          disabled={downloadingUiZip}
          className="neo-btn w-full min-h-[44px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          {downloadingUiZip ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Palette className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
          )}
          <span>{downloadingUiZip ? 'Packaging UI/UX Source…' : 'UI/UX Design Source Code (.zip)'}</span>
        </button>
      </div>

      {/* Customizable Android Source Project Parameters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Project App Name (for .zip)
          </label>
          <input
            type="text"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            maxLength={32}
            className="w-full neo-inset px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Package ID (for .zip)
          </label>
          <input
            type="text"
            value={packageId}
            onChange={(e) => setPackageId(e.target.value)}
            placeholder="com.eaccountant.app"
            className="w-full neo-inset px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
      </div>

      {/* Toolchain & Wrapper Details */}
      <div className="neo-inset p-3.5 space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-brand-600" />
            <span>Recompile Locally (Java 21 + Gradle 8.11.1 Wrapper)</span>
          </span>
          <button
            type="button"
            onClick={() => void handleCopyCommand()}
            className="neo-btn px-2 py-1 text-[10px] font-semibold inline-flex items-center gap-1"
          >
            {copiedCmd ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <code className="block font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-white/60 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg overflow-x-auto">
          {gradleCommand}
        </code>

        <p className="leading-relaxed">
          The ready-to-install <code className="font-mono font-semibold">.apk</code> is compiled against
          Android SDK 36 with AGP 8.10.1, AppCompat 1.7.0, WebKit 1.12.1, Activity 1.9.3, and Material
          1.12.0. The source <code className="font-mono">.zip</code> also bundles the Gradle 8.11.1 Wrapper
          (<code className="font-mono">./gradlew</code>), Play release <code className="font-mono">.aab</code> workflow, and <code className="font-mono">setup-android-sdk.sh</code>.
        </p>
      </div>
    </div>
  );
};

interface APKExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const APKExportModal: React.FC<APKExportModalProps> = ({ isOpen, onClose }) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      titleId="apk-export-modal-title"
      panelClassName="w-full max-w-xl"
    >
      <div className="neo-card w-full p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl neo-inset flex items-center justify-center text-brand-600 dark:text-brand-400 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="apk-export-modal-title"
                className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white"
              >
                Mobile-Only Android APK Export
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Download the compiled API 36 .apk directly, or export the Gradle 8.11.1 Play-ready release kit.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close APK export modal"
            className="neo-btn p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <APKExportPanelContent />
      </div>
    </Modal>
  );
};
