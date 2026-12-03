import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ShieldCheck,
  Sparkles,
  FileSpreadsheet,
  Lock,
  ArrowRight,
  Stamp,
  Smartphone,
  Download,
} from 'lucide-react';
import { BadgeStamp } from '../components/common/BadgeStamp';
import { LegalModal, PolicyTab } from '../components/compliance/LegalModal';
import { APKExportModal } from '../components/mobile/APKExportModal';
import { useMobilePreview } from '../context/MobilePreviewContext';
import {
  COOKIE_CONSENT_UPDATED_EVENT,
  hasSavedCookieConsent,
  triggerCookieConsentBanner,
} from '../components/compliance/CookieConsentBanner';

export const LandingPage: React.FC = () => {
  const { enterMobilePreview } = useMobilePreview();
  const [heroMode, setHeroMode] = useState<'physical' | 'deep-dive'>('physical');
  const [cookieAccepted, setCookieAccepted] = useState<boolean>(() => hasSavedCookieConsent());
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<PolicyTab>('privacy');
  const [apkModalOpen, setApkModalOpen] = useState(false);

  React.useEffect(() => {
    const syncConsent = () => setCookieAccepted(hasSavedCookieConsent());
    window.addEventListener(COOKIE_CONSENT_UPDATED_EVENT, syncConsent);
    window.addEventListener('storage', syncConsent);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_UPDATED_EVENT, syncConsent);
      window.removeEventListener('storage', syncConsent);
    };
  }, []);

  const openLegal = (tab: PolicyTab) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[var(--neo-bg,#f4f6fa)] text-[var(--neo-text-primary,#1b2235)]">
      {/* Strict 3-Zone Top Bar */}
      <header className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4 sm:gap-8 border-b border-slate-200/70 dark:border-slate-800">
        <Link
          to="/shelf"
          className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          e-Accountant
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <a href="#workflow" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Accounting Cycle
          </a>
          <a href="#bookkeeping-integrity" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Book Integrity
          </a>
          <a href="#pricing" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Pricing
          </a>
          <Link to="/login" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Sign In
          </Link>
        </nav>

        <div className="flex items-center shrink-0">
          <Link
            to="/shelf"
            className="neo-btn-primary px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <span>Open Books</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-16 sm:space-y-20">
        {/* Hero Split: 3-Second Hook + Interactive Tactile Ledger Preview */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="font-mono text-xs font-semibold text-brand-600 dark:text-brand-400">
              Web-First Tactile Bookkeeping · Desktop &amp; Android Ready
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.12]">
              Bookkeeping that feels like turning real ledger pages—not fighting a database.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Follow the classic accounting cycle from Receipts and Transactions through Journal Entries, Ledger, Trial Balance, and Financial Reports—on desktop web or mobile Android.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/shelf"
                className="neo-btn-primary px-5 py-3 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                <span>Open Your First Book</span>
              </Link>
              <button
                type="button"
                onClick={() => enterMobilePreview('/shelf')}
                className="neo-btn px-4 py-3 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap text-brand-600 dark:text-brand-400"
              >
                <Smartphone className="w-4 h-4" />
                <span>Mobile Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setApkModalOpen(true)}
                className="neo-btn px-4 py-3 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Export APK</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 neo-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
              <div className="neo-inset p-1 inline-flex gap-1">
                <button
                  type="button"
                  onClick={() => setHeroMode('physical')}
                  className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    heroMode === 'physical'
                      ? 'neo-btn-primary text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Physical Notebook
                </button>
                <button
                  type="button"
                  onClick={() => setHeroMode('deep-dive')}
                  className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    heroMode === 'deep-dive'
                      ? 'neo-btn-primary text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Transactions
                </button>
              </div>
              <span className="font-mono text-[11px] text-slate-500">Revision 1 · Unadjusted</span>
            </div>

            {heroMode === 'physical' ? (
              <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-[#fffef9] dark:bg-[#111726] p-4 space-y-3 text-xs">
                <div className="flex justify-between font-serif font-bold text-slate-900 dark:text-white border-b border-slate-300 dark:border-slate-700 pb-2">
                  <span>Kape &amp; Co. OPC · General Journal</span>
                  <span className="font-mono">Page J-01</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[360px] font-mono tabular-nums text-left">
                    <thead>
                      <tr className="text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-1.5">Date</th>
                        <th className="py-1.5">Account Title</th>
                        <th className="py-1.5 text-right">Debit (₱)</th>
                        <th className="py-1.5 text-right">Credit (₱)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                      <tr>
                        <td className="py-2 font-serif">Nov 16</td>
                        <td className="py-2 font-serif font-semibold">Office Supplies</td>
                        <td className="py-2 text-right text-emerald-700 dark:text-emerald-400">1,120.00</td>
                        <td className="py-2 text-right">—</td>
                      </tr>
                      <tr>
                        <td className="py-2" />
                        <td className="py-2 font-serif pl-6">Cash on Hand</td>
                        <td className="py-2 text-right">—</td>
                        <td className="py-2 text-right text-blue-700 dark:text-blue-400">1,120.00</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="pt-1">
                  <BadgeStamp
                    compact
                    entryNature="adjusting"
                    status="Verified"
                    referenceCode="AJE-2026-004"
                  />
                </div>
              </div>
            ) : (
              <div className="neo-inset p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-brand-600" />
                    <span>Receipt Tray &amp; Transaction Linking</span>
                  </span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    Recorded
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Attached National Book Store receipt #0041928 — Debit Office Supplies ₱1,120.00 and Credit Cash on Hand ₱1,120.00.
                </p>
                <div className="flex items-center justify-between font-mono pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <span className="text-emerald-600 font-bold">DR ₱1,120.00</span>
                  <span className="text-blue-600 font-bold">CR ₱1,120.00</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4-Step Accounting Cycle */}
        <section id="workflow" className="space-y-6">
          <div className="max-w-2xl space-y-1">
            <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
              01. Built Around the Physical Accounting Cycle
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Every sub-book moves cleanly from daily journal recording to signed closing seals.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: BookOpen,
                title: '1. Bookshelf & Sub-Books',
                body: 'Separate entities and fiscal sub-books cleanly without sprawling ERP menus.',
              },
              {
                icon: Sparkles,
                title: '2. Receipt Tray & Journal Entry',
                body: 'Record plain-language transactions first, attach receipts, and balance debits and credits side by side.',
              },
              {
                icon: FileSpreadsheet,
                title: '3. Export Selected Records',
                body: 'Select specific entries, receipts, or reports and export clean PDF, CSV, PNG, or JPEG files.',
              },
              {
                icon: Stamp,
                title: '4. Close Book & Sign',
                body: 'Stamp periods closed with a digital signature ritual that locks historical entries.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="neo-card p-5 space-y-2.5">
                  <div className="w-9 h-9 rounded-xl neo-inset flex items-center justify-center text-brand-600 dark:text-brand-400">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.body}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bookkeeping Integrity & Pricing */}
        <section id="bookkeeping-integrity" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 neo-card p-6 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                02. Audit &amp; CPA Ready
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Keep balanced double-entry books, draft entries, receipt trails, Trial Balance checks, and read-only CPA Review links in one clean workspace.
              </p>
            </div>
            <div className="neo-inset p-3.5 text-xs space-y-1 font-mono text-slate-700 dark:text-slate-200">
              <div>TLS 1.3 Encryption · Owner-Scoped Rules</div>
              <div>Balanced Double-Entry Audit Trail</div>
            </div>
          </div>

          <div id="pricing" className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                name: 'Starter',
                price: '₱0 / mo',
                audience: 'Solo freelancers',
                limit: '1 Business Entity · Unlimited Journal Entries · CSV & PDF Export',
              },
              {
                name: 'Negosyo Pro',
                price: '₱499 / mo',
                audience: 'Growing small businesses',
                limit: '5 Entities · Receipt Tray & OCR · Export Studio · Close & Sign',
              },
              {
                name: 'CPA Practice',
                price: '₱1,499 / mo',
                audience: 'External bookkeepers',
                limit: 'Unlimited Client Books · CPA View Mode · AJE Stamp Audits',
              },
            ].map((tier) => (
              <div key={tier.name} className="neo-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{tier.audience}</p>
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-0.5">
                    {tier.name}
                  </h3>
                  <p className="text-xl font-mono font-bold text-brand-600 dark:text-brand-400 mt-2 tabular-nums">
                    {tier.price}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">
                    {tier.limit}
                  </p>
                </div>
                <Link
                  to="/shelf"
                  className="neo-btn py-2 px-3 text-center text-xs font-bold whitespace-nowrap"
                >
                  Open Books
                </Link>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Compliance Footer */}
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-8 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>SSL / HTTPS Secured</span>
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => openLegal('privacy')}
            className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline font-medium"
          >
            Privacy Policy (RA 10173)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => openLegal('cookies')}
            className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline font-medium"
          >
            Cookie Policy
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => openLegal('terms')}
            className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline font-medium"
          >
            Terms of Service
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => triggerCookieConsentBanner()}
            className="neo-btn px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1.5"
          >
            <Lock className="w-3 h-3 text-emerald-600" />
            <span>{cookieAccepted ? 'Manage Cookie Preferences' : 'Accept Session Cookies'}</span>
          </button>
        </div>
      </footer>

      <LegalModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        initialTab={legalTab}
      />

      <APKExportModal
        isOpen={apkModalOpen}
        onClose={() => setApkModalOpen(false)}
      />
    </div>
  );
};

export default LandingPage;
