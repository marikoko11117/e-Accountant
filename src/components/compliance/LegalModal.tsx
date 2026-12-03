import React, { useState, useEffect } from 'react';
import {
  Shield,
  FileText,
  RefreshCw,
  Cookie,
  Building,
  CheckCircle2,
  X,
} from 'lucide-react';
import { BUSINESS_DETAILS, THIRD_PARTY_SDK_AUDIT } from '../../config/businessCompliance';
import { Modal } from '../common/Modal';

export type PolicyTab = 'privacy' | 'terms' | 'refund' | 'cookies' | 'business' | 'sdks';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: PolicyTab;
}

export const LegalModal: React.FC<LegalModalProps> = ({ isOpen, onClose, initialTab = 'privacy' }) => {
  const [activeTab, setActiveTab] = useState<PolicyTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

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
              Privacy, Cookies &amp; Compliance Center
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
            { id: 'cookies' as PolicyTab, label: 'Cookie Policy', icon: Cookie },
            { id: 'terms' as PolicyTab, label: 'Terms of Service', icon: FileText },
            { id: 'refund' as PolicyTab, label: 'Pricing & Refunds', icon: RefreshCw },
            { id: 'business' as PolicyTab, label: 'Entity Details', icon: Building },
            { id: 'sdks' as PolicyTab, label: 'SDK Audit', icon: CheckCircle2 },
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
          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Privacy Policy (RA 10173 &amp; GDPR Aligned)
                </h3>
                <span className="text-xs font-mono text-slate-400">Updated: {BUSINESS_DETAILS.lastUpdated}</span>
              </div>
              <p>
                <strong>{BUSINESS_DETAILS.tradingName}</strong> is designed as an offline-first, local-only double-entry bookkeeping app. Your profiles, Chart of Accounts, Journal Entries, receipts, and financial reports stay strictly on your device—with zero automatic cloud sync, zero advertising SDKs, and zero sale of personal data.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">1. Data Stored Locally on Your Device</h4>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Local Profile &amp; Passcode/PIN:</strong> Display name, local email/identifier, and a SHA-256 salted hash of your passcode or optional 4-digit quick-unlock PIN, stored exclusively on your device.
                </li>
                <li>
                  <strong>Bookkeeping Ledgers &amp; Receipts:</strong> Business entities, Chart of Accounts, Journal Entries, Adjusting Entries, and receipt photos/attachments you attach or photograph with the camera remain inside private on-device storage unless you explicitly export them (JSON/CSV/PDF).
                </li>
                <li>
                  <strong>Essential Preferences:</strong> Theme mode, accent color, language selection, and consent state stored locally on your device.
                </li>
              </ul>

              <h4 className="font-semibold text-slate-900 dark:text-white">2. Zero Cloud Sync, Zero Ad Trackers &amp; HTTPS Only</h4>
              <p>
                The mobile app does <strong>not</strong> run advertising SDKs, analytics trackers, or automatic cloud database uploads. Cleartext HTTP traffic is disabled at the Android OS level; external links or optional Google Fonts stylesheets use HTTPS only.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">3. Age Suitability</h4>
              <p>
                This bookkeeping tool is intended for small-business owners, practitioners, and accounting students aged 16+ (or 18+ for commercial entity administration) and is not directed to children under 13.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">4. Export, Access &amp; Permanent Deletion</h4>
              <p>
                You can export a full JSON backup or permanently wipe your local profile, PIN, and all bookkeeping data anytime in <strong>Settings → Permanent Erasure</strong>, or contact{' '}
                <a href={`mailto:${BUSINESS_DETAILS.dpoEmail}`} className="text-brand-600 dark:text-brand-400 underline font-semibold">
                  {BUSINESS_DETAILS.dpoEmail}
                </a>.
              </p>
            </div>
          )}

          {activeTab === 'cookies' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  On-Device Local Storage Policy
                </h3>
                <span className="text-xs font-mono text-slate-400">Strictly Functional Storage</span>
              </div>
              <p>
                e-Accountant uses on-device local storage strictly to preserve your local profiles, hashed PIN lock, offline bookkeeping ledgers, and workspace appearance—never for advertising or cross-app tracking.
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
                      <td className="p-3">Stores local profile metadata and SHA-256 salted passcode/PIN hashes</td>
                      <td className="p-3">Until Deleted</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono">e_accountant_* (Books &amp; Journal)</td>
                      <td className="p-3">Strictly Necessary</td>
                      <td className="p-3">Stores entities, Chart of Accounts, journal entries, and attached receipts on-device</td>
                      <td className="p-3">Until Deleted</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono">e_accountant_appearance_v2</td>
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
                <span className="text-xs font-mono text-slate-400">Version 1.0</span>
              </div>

              <h4 className="font-semibold text-slate-900 dark:text-white">1. Service Scope &amp; Professional Disclaimer</h4>
              <p>
                {BUSINESS_DETAILS.tradingName} provides double-entry bookkeeping software, physical journal layouts, and financial statement summaries. Outputs do <strong>not</strong> replace a licensed CPA statutory audit or professional accounting advice.
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">2. Double-Entry Mathematical Integrity</h4>
              <p>
                Every posted entry enforces balanced debits and credits, while closed periods sealed with a Digital Signature preserve historical records from accidental edits unless amended via formal Adjusting Journal Entries (AJE).
              </p>

              <h4 className="font-semibold text-slate-900 dark:text-white">3. Demo Sandbox Mode</h4>
              <p>
                <strong>Demo Tester</strong> workspaces isolate sample books locally for evaluation and showcase demonstrations without altering live production user accounts.
              </p>
            </div>
          )}

          {activeTab === 'refund' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Pricing &amp; Refund Transparency
                </h3>
                <span className="text-xs font-mono text-slate-400">Clear Billing Terms</span>
              </div>

              <div className="p-4 rounded-2xl neo-inset text-emerald-700 dark:text-emerald-300 text-xs">
                <strong>Starter Plan:</strong> Core single-entity bookkeeping, Trial Balance, and CSV/PDF export are free with no credit card required.
              </div>

              <h4 className="font-semibold text-slate-900 dark:text-white">Transparent Billing &amp; Cancellation</h4>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>All paid plan prices (Negosyo Pro / CPA Practice) are displayed transparently in PHP prior to checkout.</li>
                <li>14-day refund window on initial paid upgrades, with one-click self-service cancellation inside Settings.</li>
              </ul>
            </div>
          )}

          {activeTab === 'business' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  Entity &amp; Operator Details
                </h3>
                <span className="text-xs font-mono text-brand-600 dark:text-brand-400 font-semibold">
                  Operator Registry
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl neo-inset">
                  <span className="text-slate-400 block mb-1">Trading Name</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{BUSINESS_DETAILS.tradingName}</span>
                </div>
                <div className="p-3.5 rounded-xl neo-inset">
                  <span className="text-slate-400 block mb-1">Reference / Filing ID</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{BUSINESS_DETAILS.companyNumber}</span>
                </div>
                <div className="p-3.5 rounded-xl neo-inset sm:col-span-2">
                  <span className="text-slate-400 block mb-1">Operating Jurisdiction</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{BUSINESS_DETAILS.registeredAddress}</span>
                </div>
                <div className="p-3.5 rounded-xl neo-inset">
                  <span className="text-slate-400 block mb-1">General Support</span>
                  <span className="font-semibold text-brand-600 dark:text-brand-400">{BUSINESS_DETAILS.supportEmail}</span>
                </div>
                <div className="p-3.5 rounded-xl neo-inset">
                  <span className="text-slate-400 block mb-1">Data Protection Office</span>
                  <span className="font-semibold text-brand-600 dark:text-brand-400">{BUSINESS_DETAILS.dpoEmail}</span>
                </div>
              </div>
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
