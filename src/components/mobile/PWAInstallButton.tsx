import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Modal } from '../common/Modal';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  alwaysShowFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 neo-btn-primary font-bold whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-xs'
        }`}
        title="Install e-Accountant Android / Mobile App"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install' : 'Install Android App'}</span>
      </button>
    );
  }

  if (isIOS || isAndroid || alwaysShowFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center gap-1.5 neo-btn font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
          }`}
          title="Install e-Accountant on mobile"
        >
          <Smartphone className="w-3.5 h-3.5 text-brand-600 shrink-0" />
          <span>{compact ? 'App' : isIOS ? 'Install on iOS' : 'Android App Setup'}</span>
        </button>

        <Modal
          isOpen={showGuide}
          onClose={() => setShowGuide(false)}
          titleId="pwa-install-guide-title"
          panelClassName="w-full max-w-sm"
        >
          <div className="neo-card w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                  Mobile Install Guide
                </span>
                <h3 id="pwa-install-guide-title" className="text-base font-display font-bold text-slate-900 dark:text-white mt-0.5">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install on Android'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="neo-btn p-1.5 text-slate-500"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  Tap the <strong>Share</strong> icon in Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
              </ol>
            ) : (
              <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  Open this workspace in <strong>Chrome for Android</strong>.
                </li>
                <li>
                  Tap the top-right browser menu (<strong>⋮</strong>) and choose{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </li>
                <li>
                  Offline app shell and on-device storage work automatically once installed.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="neo-btn-primary w-full py-2 text-xs font-bold"
            >
              Done
            </button>
          </div>
        </Modal>
      </>
    );
  }

  return null;
};
