import React, { useState, useEffect } from 'react';
import {
  Shield,
  FileText,
  RefreshCw,
  Cookie,
  Building,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { BUSINESS_DETAILS, THIRD_PARTY_SDK_AUDIT } from '../../config/businessCompliance';
import { Modal } from '../common/Modal';
import { useLanguage } from '../../context/LanguageContext';

export type PolicyTab = 'privacy' | 'terms' | 'refund' | 'cookies' | 'business' | 'sdks';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: PolicyTab;
}

export const LegalModal: React.FC<LegalModalProps> = ({ isOpen, onClose, initialTab = 'privacy' }) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<PolicyTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  const displayName = BUSINESS_DETAILS.tradingName || BUSINESS_DETAILS.legalName || 'e-Accountant';

  const entityFields = [
    BUSINESS_DETAILS.legalName
      ? { label: 'Legal Entity Name', value: BUSINESS_DETAILS.legalName, mono: false }
      : null,
    BUSINESS_DETAILS.tradingName
      ? { label: 'Trading Name', value: BUSINESS_DETAILS.tradingName, mono: false }
      : null,
    BUSINESS_DETAILS.companyNumber
      ? { label: 'Registration / Filing ID', value: BUSINESS_DETAILS.companyNumber, mono: true }
      : null,
    BUSINESS_DETAILS.registeredAddress
      ? { label: 'Operating Jurisdiction', value: BUSINESS_DETAILS.registeredAddress, mono: false, span2: true }
      : null,
    BUSINESS_DETAILS.supportEmail
      ? { label: 'General Support', value: BUSINESS_DETAILS.supportEmail, isEmail: true }
      : null,
    BUSINESS_DETAILS.dpoEmail
      ? { label: 'Privacy Contact', value: BUSINESS_DETAILS.dpoEmail, isEmail: true }
      : null,
    BUSINESS_DETAILS.governingLaw
      ? { label: 'Governing Law', value: BUSINESS_DETAILS.governingLaw, span2: true }
      : null,
  ].filter(Boolean) as Array<{
    label: string;
    value: string;
    mono?: boolean;
    span2?: boolean;
    isEmail?: boolean;
  }>;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      titleId="legal-modal-title"
      panelClassName="w-full max-w-4xl"
    >
      <div className="relative w-full max-h-[90vh] neo-card flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center space-x-2.5 min-w-0">
            <Shield className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <h2 id="legal-modal-title" className="text-sm sm:text-lg font-display font-bold text-slate-900 dark:text-white truncate">
              Privacy, Storage &amp; Terms
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal compliance dialog"
            className="neo-btn p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab navigation */}
        <div className="flex overflow-x-auto border-b border-slate-200/70 dark:border-slate-800 px-4 sm:px-6 pt-2 gap-1.5 text-xs font-semibold shrink-0">
          {[
            { id: 'privacy' as PolicyTab, label: 'Privacy Policy', icon: Shield },
            { id: 'cookies' as PolicyTab, label: 'Cookies & Storage', icon: Cookie },
            { id: 'terms' as PolicyTab, label: 'Terms of Service', icon: FileText },
            { id: 'refund' as PolicyTab, label: 'Plan Terms', icon: RefreshCw },
            { id: 'business' as PolicyTab, label: 'Operator Details', icon: Building },
            { id: 'sdks' as PolicyTab, label: 'Services & SDKs', icon: CheckCircle2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-1.5 pb-3 px-3 border-b-2 whitespace-nowrap transition-colors ${
                  isActive
                    ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-bold'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {/* Visible Draft - not legal advice notice */}
          <div className="p-3.5 rounded-2xl neo-inset border border-amber-400/50 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span className="font-medium">{t('compliance.draftNotice')}</span>
          </div>

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Privacy Policy
                </h3>
                {BUSINESS_DETAILS.lastUpdated && (
                  <span className="text-xs font-mono text-slate-400">
                    Updated: {BUSINESS_DETAILS.lastUpdated}
                  </span>
                )}
              </div>
              <p>
                <strong>{displayName}</strong> stores your double-entry bookkeeping records—including Chart of Accounts, Journal Entries, receipts, and user preferences—directly on your device (in browser storage on web and local storage in the standalone Android app), with zero cloud tracking databases, zero advertising SDKs, and zero sale of personal data.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">1. Data We Store</h4>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Local Profile &amp; Security:</strong> Account label, email, and SHA-256 hashed password or optional 4-digit PIN lock stored strictly inside your device&apos;s local vault.
                </li>
                <li>
                  <strong>Bookkeeping Ledgers &amp; Receipts:</strong> Business entities, Chart of Accounts, Journal Entries, and receipt attachments you upload or create, isolated strictly to your active local profile.
                </li>
                <li>
                  <strong>Workspace Preferences:</strong> Base currency, fiscal year start month, date format, language, and theme settings.
                </li>
              </ul>

              <h4 className="font-semibold text-slate-900 dark:text-white">2. Zero Ad Trackers &amp; On-Device Privacy</h4>
              <p>
                This application does <strong>not</strong> run advertising SDKs or cross-site tracking cookies. Your ledger remains on your device unless you export a backup or explicitly tap the optional receipt scanner.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">3. Age Suitability</h4>
              <p>
                This software is intended for users aged 16+ (or 18+ for commercial entity administration) and is not directed to children under 13.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">4. Export, Access &amp; Permanent Deletion</h4>
              <p>
                You can export a complete JSON backup or permanently delete your profile and all associated local records anytime in <strong>Settings → Data Rights &amp; Account Deletion</strong>
                {BUSINESS_DETAILS.dpoEmail ? (
                  <>
                    , or contact{' '}
                    <a href={`mailto:${BUSINESS_DETAILS.dpoEmail}`} className="text-brand-600 dark:text-brand-400 underline font-semibold">
                      {BUSINESS_DETAILS.dpoEmail}
                    </a>
                  </>
                ) : null}
                .
              </p>
            </div>
          )}

          {activeTab === 'cookies' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Cookies &amp; Local Storage Policy
                </h3>
                <span className="text-xs font-mono text-slate-400">Strictly Functional Storage</span>
              </div>
              <p>
                {displayName} uses on-device browser storage strictly to maintain your local profile session, double-entry ledger, workspace preferences, and Demo sandbox state—never for advertising.
              </p>

              <div className="neo-inset rounded-2xl overflow-x-auto text-xs">
                <table className="w-full min-w-[520px] text-left">
                  <thead className="border-b border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                    <tr>
                      <th className="p-3">Storage Key</th>
                      <th className="p-3">Category</th>
                      <th className="p-3">Purpose</th>
                      <th className="p-3">Retention</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                    <tr>
                      <td className="p-3 font-mono">e_accountant_local_accounts_v1</td>
                      <td className="p-3">Strictly Necessary</td>
                      <td className="p-3">Stores on-device profiles with SHA-256 hashed credentials and optional 4-digit PIN lock</td>
                      <td className="p-3">Until Deleted</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono">e_accountant_* (User Scoped)</td>
                      <td className="p-3">Functional</td>
                      <td className="p-3">Stores accounts, journal entries, receipts, currency, fiscal year, and date preferences</td>
                      <td className="p-3">Until Deleted</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono">e_accountant_appearance_v3</td>
                      <td className="p-3">Functional</td>
                      <td className="p-3">Persists Light/Dark mode and accent color palette</td>
                      <td className="p-3">Until Deleted</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono">e_accountant_lang</td>
                      <td className="p-3">Functional</td>
                      <td className="p-3">Stores EN or ZH workspace language choice</td>
                      <td className="p-3">Until Deleted</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Terms of Service
                </h3>
                {BUSINESS_DETAILS.lastUpdated && (
                  <span className="text-xs font-mono text-slate-400">Updated: {BUSINESS_DETAILS.lastUpdated}</span>
                )}
              </div>

              <h4 className="font-semibold text-slate-900 dark:text-white">1. Service Scope &amp; Disclaimer</h4>
              <p>
                {displayName} provides double-entry bookkeeping software, physical journal layouts, and financial statement summaries. Outputs do <strong>not</strong> replace a statutory audit or formal accounting, tax, or legal advice.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">2. Double-Entry Mathematical Integrity</h4>
              <p>
                Every posted entry enforces balanced debits and credits. Posted entry amounts cannot be modified directly—corrections create a linked replacement while voiding the original to preserve an auditable trail.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">3. Local Data &amp; Demo Isolation</h4>
              <p>
                Your books are stored locally on your device. Use regular JSON backups before clearing browser data or uninstalling. When enabled, Demo mode keeps evaluation data isolated in sandbox storage keys.
              </p>
            </div>
          )}

          {activeTab === 'refund' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Plan &amp; Billing Terms
                </h3>
                <span className="text-xs font-mono text-slate-400">Transparency Notice</span>
              </div>

              <div className="p-4 rounded-2xl neo-inset text-emerald-700 dark:text-emerald-300 text-xs">
                Core double-entry bookkeeping, Trial Balance, Income Statement, Balance Sheet, and CSV/JSON/PDF exports are available without any paid subscription configured in this build.
              </div>
            </div>
          )}

          {activeTab === 'business' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Operator Details
                </h3>
              </div>

              {entityFields.length === 0 ? (
                <div className="p-4 rounded-2xl neo-inset text-xs text-slate-500 dark:text-slate-400">
                  No operator metadata environment variables have been configured for this deployment.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {entityFields.map((field) => (
                    <div
                      key={field.label}
                      className={`p-3.5 rounded-xl neo-inset ${field.span2 ? 'sm:col-span-2' : ''}`}
                    >
                      <span className="text-slate-400 block mb-1">{field.label}</span>
                      {field.isEmail ? (
                        <a
                          href={`mailto:${field.value}`}
                          className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                        >
                          {field.value}
                        </a>
                      ) : (
                        <span
                          className={`font-semibold text-slate-800 dark:text-slate-200 ${
                            field.mono ? 'font-mono' : ''
                          }`}
                        >
                          {field.value}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'sdks' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Third-Party Services &amp; SDK Registry
                </h3>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                  Zero Ad Trackers
                </span>
              </div>

              <div className="space-y-3">
                {THIRD_PARTY_SDK_AUDIT.map((sdk, idx) => (
                  <div key={idx} className="p-4 rounded-2xl neo-inset space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{sdk.vendor}</span>
                      <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                        {sdk.dpaStatus}
                      </span>
                    </div>
                    <p className="text-slate-500 dark:text-slate-400">
                      <strong>Purpose:</strong> {sdk.purpose}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      <strong>Data Processed:</strong> {sdk.dataProcessed}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200/70 dark:border-slate-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="neo-btn-primary px-5 py-2.5 text-xs font-bold"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
};
