import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { LegalModal, PolicyTab } from './LegalModal';
import { BUSINESS_DETAILS } from '../../config/businessCompliance';
import { triggerCookieConsentBanner } from './CookieConsentBanner';

export const ComplianceFooter: React.FC = () => {
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PolicyTab>('privacy');

  const openTab = (tab: PolicyTab) => {
    setActiveTab(tab);
    setLegalModalOpen(true);
  };

  const operatorName = BUSINESS_DETAILS.tradingName || BUSINESS_DETAILS.legalName || 'e-Accountant';

  return (
    <>
      <footer
        role="contentinfo"
        aria-label="Compliance & Legal Information"
        className="mt-10 pt-6 pb-4 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center space-x-2 flex-wrap">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {operatorName}
            </span>
            {BUSINESS_DETAILS.registeredAddress && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[11px]">{BUSINESS_DETAILS.registeredAddress}</span>
              </>
            )}
          </div>

          <nav aria-label="Legal navigation links" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium">
            <button
              type="button"
              onClick={() => openTab('privacy')}
              className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus:outline-none focus:underline"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => openTab('cookies')}
              className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus:outline-none focus:underline"
            >
              Cookie Policy
            </button>
            <button
              type="button"
              onClick={() => triggerCookieConsentBanner()}
              className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus:outline-none focus:underline"
            >
              Manage Cookies
            </button>
            <button
              type="button"
              onClick={() => openTab('terms')}
              className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus:outline-none focus:underline"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => openTab('sdks')}
              className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus:outline-none focus:underline"
            >
              Security &amp; SDKs
            </button>
          </nav>
        </div>

        <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] text-slate-400">
          <span>
            HTTPS / TLS Encrypted · Owner-Scoped Ledger Isolation
          </span>
          {BUSINESS_DETAILS.governingLaw && (
            <span>{BUSINESS_DETAILS.governingLaw}</span>
          )}
        </div>
      </footer>

      <LegalModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        initialTab={activeTab}
      />
    </>
  );
};
