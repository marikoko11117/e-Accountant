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
import { Modal } from '../common/Modal';
import { useLanguage } from '../../context/LanguageContext';
import { LEGAL_TEXTS, LEGAL_TAB_TITLES, type LegalTabId } from '../../config/legalContent';

export type PolicyTab = LegalTabId;

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: PolicyTab;
}

function renderLegalBody(raw: string) {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // All-caps heading (e.g. PRIVACY POLICY) or numbered section titles
    if (
      /^[A-Z0-9][A-Z0-9 \-&'/.,]{2,}$/.test(trimmed) ||
      /^\d+\.\s+[A-Z]/.test(trimmed)
    ) {
      const isMainTitle = /^[A-Z0-9][A-Z0-9 \-&'/.,]{2,}$/.test(trimmed) && !/^\d+\./.test(trimmed);
      nodes.push(
        <h4
          key={key++}
          className={
            isMainTitle
              ? 'text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white pt-1'
              : 'font-semibold text-slate-900 dark:text-white pt-2'
          }
        >
          {trimmed}
        </h4>
      );
      i += 1;
      continue;
    }

    // Bullet / lettered list item
    if (/^([a-z]\)|-|\*|•)\s+/.test(trimmed) || /^\d+\)\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (!t) break;
        if (/^([a-z]\)|-|\*|•)\s+/.test(t) || /^\d+\)\s+/.test(t)) {
          items.push(t.replace(/^([a-z]\)|-|\*|•|\d+\))\s+/, ''));
          i += 1;
        } else if (items.length && !/^\d+\.\s+[A-Z]/.test(t) && !/^[A-Z0-9][A-Z0-9 \-&'/.,]{2,}$/.test(t)) {
          // continuation of previous bullet
          items[items.length - 1] += ' ' + t;
          i += 1;
        } else {
          break;
        }
      }
      nodes.push(
        <ul key={key++} className="list-disc pl-5 space-y-1.5">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Paragraph: gather consecutive non-empty, non-heading lines
    const para: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const t = lines[i].trim();
      if (!t) break;
      if (/^[A-Z0-9][A-Z0-9 \-&'/.,]{2,}$/.test(t) || /^\d+\.\s+[A-Z]/.test(t)) break;
      if (/^([a-z]\)|-|\*|•)\s+/.test(t) || /^\d+\)\s+/.test(t)) break;
      para.push(t);
      i += 1;
    }
    nodes.push(<p key={key++}>{para.join(' ')}</p>);
  }

  return nodes;
}

export const LegalModal: React.FC<LegalModalProps> = ({ isOpen, onClose, initialTab = 'privacy' }) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<PolicyTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const tabs: { id: PolicyTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'privacy', label: 'Privacy Policy', icon: Shield },
    { id: 'cookies', label: 'Cookies & Storage', icon: Cookie },
    { id: 'terms', label: 'Terms of Service', icon: FileText },
    { id: 'refund', label: 'Plan Terms', icon: RefreshCw },
    { id: 'business', label: 'Operator Details', icon: Building },
    { id: 'sdks', label: 'Services & SDKs', icon: CheckCircle2 },
  ];

  const bodyText = LEGAL_TEXTS[activeTab] || '';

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
            <h2
              id="legal-modal-title"
              className="text-sm sm:text-lg font-display font-bold text-slate-900 dark:text-white truncate"
            >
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
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 border-b-2 whitespace-nowrap transition-colors ${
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
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="p-3.5 rounded-2xl neo-inset border border-amber-400/50 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span className="font-medium">{t('compliance.draftNotice')}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200/70 dark:border-slate-800">
            <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
              {LEGAL_TAB_TITLES[activeTab]}
            </h3>
          </div>

          <div className="space-y-3">{renderLegalBody(bodyText)}</div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200/70 dark:border-slate-800 flex justify-end shrink-0">
          <button type="button" onClick={onClose} className="neo-btn-primary px-5 py-2.5 text-xs font-bold">
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
};
