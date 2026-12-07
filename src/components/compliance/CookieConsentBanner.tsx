import React, { useState, useEffect } from 'react';
import { Cookie, X, Check } from 'lucide-react';
import { LegalModal, PolicyTab } from './LegalModal';
import { applyAnalyticsConsent } from '../../lib/firebase';

export const COOKIE_CONSENT_KEY = 'e_accountant_cookie_consent';
export const OPEN_COOKIE_BANNER_EVENT = 'e-accountant:open-cookie-banner';
export const COOKIE_CONSENT_UPDATED_EVENT = 'e-accountant:cookie-consent-updated';

export function triggerCookieConsentBanner(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_BANNER_EVENT));
  }
}

export function hasSavedCookieConsent(): boolean {
  try {
    return Boolean(localStorage.getItem(COOKIE_CONSENT_KEY));
  } catch {
    return false;
  }
}

export const CookieConsentBanner: React.FC = () => {
  const [showBanner, setShowBanner] = useState<boolean>(false);
  const [legalModalOpen, setLegalModalOpen] = useState<boolean>(false);
  const [initialTab, setInitialTab] = useState<PolicyTab>('cookies');
  const [functionalEnabled, setFunctionalEnabled] = useState<boolean>(true);
  const [analyticsEnabled, setAnalyticsEnabled] = useState<boolean>(false);

  useEffect(() => {
    try {
      const consent = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (!consent) {
        setShowBanner(true);
      } else if (consent.startsWith('{')) {
        const parsed = JSON.parse(consent) as { functional?: boolean; analytics?: boolean };
        if (typeof parsed.functional === 'boolean') {
          setFunctionalEnabled(parsed.functional);
        }
        setAnalyticsEnabled(parsed.analytics === true);
      }
    } catch {
      setShowBanner(true);
    }

    const handleOpen = () => {
      setShowBanner(true);
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } | null;
      if (data?.type === 'E_ACCOUNTANT_OPEN_COOKIE_BANNER') {
        setShowBanner(true);
      }
    };

    window.addEventListener(OPEN_COOKIE_BANNER_EVENT, handleOpen);
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener(OPEN_COOKIE_BANNER_EVENT, handleOpen);
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const saveConsent = (functional: boolean, analytics: boolean) => {
    const payload = {
      essential: true,
      functional,
      analytics,
      timestamp: new Date().toISOString(),
    };
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_UPDATED_EVENT, { detail: payload }));
    } catch {
      // ignore storage failure
    }
    applyAnalyticsConsent(analytics);
    setFunctionalEnabled(functional);
    setAnalyticsEnabled(analytics);
    setShowBanner(false);
  };

  const openPolicy = (tab: PolicyTab) => {
    setInitialTab(tab);
    setLegalModalOpen(true);
  };

  return (
    <>
      {showBanner && (
        <aside
          aria-label="Cookie and Privacy Consent Banner"
          className="fixed bottom-20 md:bottom-5 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-dropdown p-4 sm:p-5 neo-card text-slate-800 dark:text-slate-100 animate-in fade-in slide-in-from-bottom-4"
        >
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-start space-x-3">
              <div className="w-9 h-9 rounded-xl neo-inset flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <Cookie className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Cookies &amp; Privacy Preferences
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  We use essential storage for secure login, cloud and offline sync, and your theme &amp; language settings. Optional usage measurement is off unless you turn it on. No advertising trackers.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowBanner(false)}
              className="neo-btn p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              aria-label="Dismiss cookie notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="neo-inset p-2.5 mb-3 flex items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                Functional Preferences
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Remember dark mode, accent colors &amp; EN/ZH language
              </span>
            </div>
            <input
              type="checkbox"
              checked={functionalEnabled}
              onChange={(e) => setFunctionalEnabled(e.target.checked)}
              aria-label="Allow functional preference cookies"
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 shrink-0"
            />
          </div>

          <div className="neo-inset p-2.5 mb-3 flex items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                Usage Measurement (optional)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Anonymous Google Analytics for Firebase. Off by default.
              </span>
            </div>
            <input
              type="checkbox"
              checked={analyticsEnabled}
              onChange={(e) => setAnalyticsEnabled(e.target.checked)}
              aria-label="Allow optional usage measurement"
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 shrink-0"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-3.5">
            <button
              type="button"
              onClick={() => openPolicy('cookies')}
              className="text-brand-600 dark:text-brand-400 hover:underline font-semibold"
            >
              Cookie Policy
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openPolicy('privacy')}
              className="text-brand-600 dark:text-brand-400 hover:underline font-semibold"
            >
              Privacy Policy
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openPolicy('terms')}
              className="text-brand-600 dark:text-brand-400 hover:underline font-semibold"
            >
              Terms of Service
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => saveConsent(false, false)}
              className="neo-btn py-2.5 px-3 text-slate-700 dark:text-slate-200"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => saveConsent(functionalEnabled, analyticsEnabled)}
              className="neo-btn-primary py-2.5 px-3 inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Accept &amp; Save</span>
            </button>
          </div>
        </aside>
      )}

      <LegalModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        initialTab={initialTab}
      />
    </>
  );
};
