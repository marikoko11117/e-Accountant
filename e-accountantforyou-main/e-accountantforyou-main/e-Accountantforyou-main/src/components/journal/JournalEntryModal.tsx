import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  Paperclip,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { JournalEntry, JournalLine, JournalDraftState, EntryNature } from '../../types/journal';
import { Account } from '../../types/account';
import JournalLineItemRow, { ManualLineState } from './JournalLineItemRow';
import BalanceIndicator from './BalanceIndicator';
import { AccountCombobox, recordRecentAccount } from './AccountCombobox';
import { ExportDropdown } from '../common/ExportDropdown';
import {
  ExportFormat,
  exportElementToImage,
  exportJournalToCSV,
  exportJournalToPDF,
} from '../../utils/exportUtils';
import {
  JOURNAL_TEMPLATES,
  JournalTemplateId,
  describeAccountChangeDirection,
  getJournalTemplate,
  normalizeJournalTemplateId,
  pickDefaultTemplateAccounts,
} from '../../config/journalTemplates';
import { generateEntryNumber } from '../../services/journalService';
import { ReceiptCameraCaptureModal } from './ReceiptCameraCaptureModal';
import { Modal } from '../common/Modal';
import {
  formatMoney,
  fromCents,
  getCurrencySymbol,
  parseMoneyInputCents,
  toCents,
  usePreferredCurrency,
} from '../../utils/money';
import { currentMonthLocalISO, extractEntryYear, todayLocalISO } from '../../utils/dates';
import { useLanguage } from '../../context/LanguageContext';

export type EditorMode = 'guided' | 'manual';

interface JournalEntryModalProps {
  entry?: JournalEntry | null;
  initialDraft?: JournalDraftState | null;
  initialMode?: EditorMode;
  initialTemplateId?: JournalTemplateId | null;
  accounts: Account[];
  defaultEntryNumber: string;
  onSave: (data: {
    entryNature?: EntryNature;
    reversedEntryId?: string | null;
    entryDate: string;
    referenceNumber?: string;
    description: string;
    notes: string;
    lines: Omit<JournalLine, 'id'>[];
    attachmentUrl?: string | null;
    attachmentName?: string | null;
    isRecurring?: boolean;
    recurringFrequency?: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';
    autoReversalDate?: string | null;
    currency?: string;
  }) => Promise<void>;
  onClose: () => void;
  onSwitchToPhysicalLedger?: (currentDraft: JournalDraftState) => void;
  existingEntries?: JournalEntry[];
  currency?: string;
}

interface LineFieldError {
  account?: string;
  amount?: string;
}

function toEditableManualLine(l: {
  accountId?: string;
  debit?: number;
  credit?: number;
  lineDescription?: string;
}): ManualLineState {
  const debitCents = toCents(l.debit);
  const creditCents = toCents(l.credit);
  const side: 'debit' | 'credit' = creditCents > 0 && debitCents === 0 ? 'credit' : 'debit';
  const cents = side === 'debit' ? debitCents : creditCents;
  return {
    accountId: l.accountId || '',
    side,
    amountStr: cents > 0 ? fromCents(cents).toFixed(2) : '',
    lineDescription: l.lineDescription ?? '',
  };
}

function blankManualLine(side: 'debit' | 'credit' = 'debit'): ManualLineState {
  return { accountId: '', side, amountStr: '', lineDescription: '' };
}

export const JournalEntryModal: React.FC<JournalEntryModalProps> = ({
  entry,
  initialDraft,
  initialMode,
  initialTemplateId,
  accounts,
  defaultEntryNumber,
  onSave,
  onClose,
  onSwitchToPhysicalLedger,
  existingEntries = [],
  currency,
}) => {
  const { t } = useLanguage();
  const [preferredCurrency] = usePreferredCurrency();
  const activeCurrency = currency || entry?.currency || initialDraft?.currency || preferredCurrency;
  const currencySymbol = getCurrencySymbol(activeCurrency);

  const isEditing = Boolean(entry);
  const isVoided = entry?.status === 'voided';
  const source = initialDraft || entry;

  // Determine initial mode: correcting an entry or passing prefilled lines opens Manual mode; new entries open Guided mode
  const resolvedInitialMode: EditorMode = useMemo(() => {
    if (initialMode) return initialMode;
    if (entry) return 'manual';
    if (initialTemplateId) return 'guided';
    if (initialDraft?.lines && initialDraft.lines.length >= 2) {
      const hasPrefilledAccounts = initialDraft.lines.some((l) => Boolean(l.accountId));
      const hasPrefilledAmounts = initialDraft.lines.some(
        (l) => toCents(l.debit) > 0 || toCents(l.credit) > 0
      );
      if (hasPrefilledAccounts || hasPrefilledAmounts || initialDraft.lines.length > 2) {
        return 'manual';
      }
    }
    return 'guided';
  }, [initialMode, entry, initialTemplateId, initialDraft]);

  const resolvedInitialTemplateId: JournalTemplateId = useMemo(() => {
    return (
      initialTemplateId ||
      normalizeJournalTemplateId(entry?.templateId) ||
      'money-out'
    );
  }, [initialTemplateId, entry?.templateId]);

  const [mode, setMode] = useState<EditorMode>(resolvedInitialMode);
  const [isMaximized, setIsMaximized] = useState(false);

  // Shared form fields
  const [entryDate, setEntryDate] = useState<string>(source?.entryDate ?? todayLocalISO());
  const [description, setDescription] = useState<string>(source?.description ?? '');
  const [notes, setNotes] = useState<string>(source?.notes ?? '');
  const [referenceNumber, setReferenceNumber] = useState<string>(source?.referenceNumber ?? '');
  const [entryNature, setEntryNature] = useState<EntryNature>(source?.entryNature ?? 'operating');

  // Attachment & Schedule state (for Manual / Camera capture)
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(source?.attachmentUrl ?? null);
  const [attachmentName, setAttachmentName] = useState<string | null>(source?.attachmentName ?? null);
  const [showAttachmentPreview, setShowAttachmentPreview] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [isRecurring, setIsRecurring] = useState<boolean>(source?.isRecurring ?? false);
  const [recurringFrequency, setRecurringFrequency] = useState<
    'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually'
  >(source?.recurringFrequency ?? 'monthly');
  const [hasAutoReversal, setHasAutoReversal] = useState<boolean>(Boolean(source?.autoReversalDate));
  const [autoReversalDate, setAutoReversalDate] = useState<string>(source?.autoReversalDate ?? '');
  const [showAdvancedSchedule, setShowAdvancedSchedule] = useState<boolean>(
    Boolean(source?.isRecurring || source?.autoReversalDate)
  );

  // Guided mode state
  const [templateId, setTemplateId] = useState<JournalTemplateId>(resolvedInitialTemplateId);
  const activeTemplate = useMemo(() => getJournalTemplate(templateId), [templateId]);

  const initialGuidedAccounts = useMemo(() => {
    const tpl = getJournalTemplate(resolvedInitialTemplateId);
    return pickDefaultTemplateAccounts(tpl, accounts);
  }, [resolvedInitialTemplateId, accounts]);

  const [guidedPrimaryAccountId, setGuidedPrimaryAccountId] = useState<string>(
    initialGuidedAccounts.primaryAccountId
  );
  const [guidedSecondaryAccountId, setGuidedSecondaryAccountId] = useState<string>(
    initialGuidedAccounts.secondaryAccountId
  );
  const [guidedAmountStr, setGuidedAmountStr] = useState<string>(() => {
    if (initialDraft?.amountHint && initialDraft.amountHint > 0) {
      return initialDraft.amountHint.toFixed(2);
    }
    return '';
  });

  // Manual mode state
  const [manualLines, setManualLines] = useState<ManualLineState[]>(() => {
    if (source?.lines && source.lines.length >= 2) {
      return source.lines.map(toEditableManualLine);
    }
    return [blankManualLine('debit'), blankManualLine('credit')];
  });

  // Validation & saving state
  const [errors, setErrors] = useState<string[]>([]);
  const [submitReason, setSubmitReason] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [guidedAmountError, setGuidedAmountError] = useState<string | null>(null);
  const [guidedPrimaryError, setGuidedPrimaryError] = useState<string | null>(null);
  const [guidedSecondaryError, setGuidedSecondaryError] = useState<string | null>(null);
  const [manualLineErrors, setManualLineErrors] = useState<Record<number, LineFieldError>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Refs for scroll-and-focus on first invalid field
  const modalContentRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const descriptionInputRef = useRef<HTMLInputElement | null>(null);
  const guidedAmountInputRef = useRef<HTMLInputElement | null>(null);
  const guidedPrimaryTriggerRef = useRef<HTMLButtonElement | null>(null);
  const guidedSecondaryTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lineAccountTriggerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lineAmountInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Include any referenced archived account IDs so AccountCombobox displays them labeled "(archived)"
  const referencedAccountIds = useMemo(() => {
    const ids = new Set<string>();
    (source?.lines || []).forEach((l) => {
      if (l.accountId) ids.add(l.accountId);
    });
    return Array.from(ids);
  }, [source?.lines]);

  // Baseline snapshot for accurate dirty detection (captures resolved initial values)
  const baselineRef = useRef({
    entryDate: source?.entryDate ?? todayLocalISO(),
    description: source?.description ?? '',
    notes: source?.notes ?? '',
    referenceNumber: source?.referenceNumber ?? '',
    entryNature: source?.entryNature ?? 'operating',
    guidedAmountStr:
      initialDraft?.amountHint && initialDraft.amountHint > 0
        ? initialDraft.amountHint.toFixed(2)
        : '',
    attachmentUrl: source?.attachmentUrl ?? null,
    isRecurring: source?.isRecurring ?? false,
    autoReversalDate: source?.autoReversalDate ?? '',
    manualSignature: JSON.stringify(
      (source?.lines && source.lines.length >= 2
        ? source.lines.map(toEditableManualLine)
        : [blankManualLine('debit'), blankManualLine('credit')]
      ).map((l) => ({
        a: l.accountId,
        s: l.side,
        amt: l.amountStr,
        d: l.lineDescription,
      }))
    ),
  });

  // Update default guided accounts when template changes or accounts finish loading if blank
  const handleSelectTemplate = (nextId: JournalTemplateId) => {
    setTemplateId(nextId);
    const tpl = getJournalTemplate(nextId);
    const defaults = pickDefaultTemplateAccounts(tpl, accounts);
    setGuidedPrimaryAccountId(defaults.primaryAccountId);
    setGuidedSecondaryAccountId(defaults.secondaryAccountId);
    setGuidedPrimaryError(null);
    setGuidedSecondaryError(null);
  };

  useEffect(() => {
    if (accounts.length === 0) return;
    if (!guidedPrimaryAccountId || !guidedSecondaryAccountId) {
      const defaults = pickDefaultTemplateAccounts(activeTemplate, accounts);
      if (!guidedPrimaryAccountId && defaults.primaryAccountId) {
        setGuidedPrimaryAccountId(defaults.primaryAccountId);
      }
      if (!guidedSecondaryAccountId && defaults.secondaryAccountId) {
        setGuidedSecondaryAccountId(defaults.secondaryAccountId);
      }
    }
  }, [accounts, activeTemplate, guidedPrimaryAccountId, guidedSecondaryAccountId]);

  // Integer-cent totals for Manual mode
  const manualTotals = useMemo(() => {
    let debitCents = 0;
    let creditCents = 0;
    for (const l of manualLines) {
      const cents = parseMoneyInputCents(l.amountStr) ?? 0;
      if (l.side === 'debit') debitCents += cents;
      else creditCents += cents;
    }
    const diffCents = Math.abs(debitCents - creditCents);
    return {
      debitCents,
      creditCents,
      diffCents,
      totalDebit: fromCents(debitCents),
      totalCredit: fromCents(creditCents),
      diff: fromCents(diffCents),
      isBalanced: diffCents === 0 && debitCents > 0,
      unfilledSide: debitCents > creditCents ? 'credit' : ('debit' as 'debit' | 'credit'),
    };
  }, [manualLines]);

  // Previous-period check (compare YYYY-MM against local current YYYY-MM)
  const isPreviousPeriod = Boolean(
    entryDate && /^\d{4}-\d{2}/.test(entryDate) && entryDate.slice(0, 7) < currentMonthLocalISO()
  );

  // Structural-change detection when correcting a posted entry
  const hasPostedStructuralChanges = Boolean(
    isEditing &&
      entry &&
      entry.status === 'posted' &&
      (entryDate !== entry.entryDate ||
        entryNature !== (entry.entryNature || 'operating') ||
        (referenceNumber.trim() || '') !== (entry.referenceNumber || '') ||
        manualLines.length !== (entry.lines || []).length ||
        manualLines.some((l, idx) => {
          const orig = entry.lines?.[idx];
          if (!orig) return true;
          const cents = parseMoneyInputCents(l.amountStr) ?? 0;
          const dCents = l.side === 'debit' ? cents : 0;
          const cCents = l.side === 'credit' ? cents : 0;
          return (
            l.accountId !== orig.accountId ||
            dCents !== toCents(orig.debit) ||
            cCents !== toCents(orig.credit) ||
            l.lineDescription.trim() !== (orig.lineDescription || '').trim()
          );
        }))
  );

  // Compute live read-only entry number preview for selected year
  const previewEntryNumber = useMemo(() => {
    if (isEditing && entry && !hasPostedStructuralChanges) {
      return entry.entryNumber;
    }
    if (existingEntries.length > 0) {
      return generateEntryNumber(existingEntries, extractEntryYear(entryDate));
    }
    const year = extractEntryYear(entryDate);
    return defaultEntryNumber.replace(/^JE-\d{4}-/, `JE-${year}-`);
  }, [isEditing, entry, hasPostedStructuralChanges, existingEntries, entryDate, defaultEntryNumber]);

  // Dirty check for confirm-discard prompt
  const isDirty = useMemo(() => {
    if (isVoided) return false;
    const base = baselineRef.current;
    if (entryDate !== base.entryDate) return true;
    if (description !== base.description) return true;
    if (notes !== base.notes) return true;
    if (referenceNumber !== base.referenceNumber) return true;
    if (entryNature !== base.entryNature) return true;
    if (attachmentUrl !== base.attachmentUrl) return true;
    if (isRecurring !== base.isRecurring) return true;
    if ((hasAutoReversal ? autoReversalDate : '') !== base.autoReversalDate) return true;
    if (mode === 'guided') {
      if (guidedAmountStr.trim() !== base.guidedAmountStr) return true;
    } else {
      const sig = JSON.stringify(
        manualLines.map((l) => ({
          a: l.accountId,
          s: l.side,
          amt: l.amountStr,
          d: l.lineDescription,
        }))
      );
      if (sig !== base.manualSignature) return true;
    }
    return false;
  }, [
    isVoided,
    entryDate,
    description,
    notes,
    referenceNumber,
    entryNature,
    attachmentUrl,
    isRecurring,
    hasAutoReversal,
    autoReversalDate,
    mode,
    guidedAmountStr,
    manualLines,
  ]);

  const requestClose = useCallback(() => {
    if (isSaving) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  }, [isSaving, isDirty, onClose]);

  const clearValidationErrors = () => {
    setErrors([]);
    setSubmitReason(null);
    setDateError(null);
    setDescriptionError(null);
    setGuidedAmountError(null);
    setGuidedPrimaryError(null);
    setGuidedSecondaryError(null);
    setManualLineErrors({});
  };

  // Switch between Guided & Manual while syncing values smoothly
  const handleModeChange = (nextMode: EditorMode) => {
    if (nextMode === mode) return;
    clearValidationErrors();

    if (nextMode === 'manual') {
      const primaryAcc = accounts.find((a) => a.id === guidedPrimaryAccountId);
      const secondaryAcc = accounts.find((a) => a.id === guidedSecondaryAccountId);
      const cents = parseMoneyInputCents(guidedAmountStr) ?? 0;
      const amtStr = cents > 0 ? fromCents(cents).toFixed(2) : '';

      if (primaryAcc || secondaryAcc) {
        const debitAccId =
          activeTemplate.primaryField.role === 'debit'
            ? guidedPrimaryAccountId
            : guidedSecondaryAccountId;
        const creditAccId =
          activeTemplate.primaryField.role === 'credit'
            ? guidedPrimaryAccountId
            : guidedSecondaryAccountId;
        setManualLines([
          {
            accountId: debitAccId,
            side: 'debit',
            amountStr: amtStr,
            lineDescription: description.trim(),
          },
          {
            accountId: creditAccId,
            side: 'credit',
            amountStr: amtStr,
            lineDescription: description.trim(),
          },
        ]);
      }
    }
    setMode(nextMode);
  };

  // Manual line handlers
  const handleManualLineChange = useCallback(
    (index: number, patch: Partial<ManualLineState>) => {
      setManualLines((prev) =>
        prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
      );
      setManualLineErrors((prev) => {
        if (!prev[index]) return prev;
        const next = { ...prev };
        next[index] = {
          account: patch.accountId !== undefined ? undefined : next[index].account,
          amount:
            patch.amountStr !== undefined || patch.side !== undefined
              ? undefined
              : next[index].amount,
        };
        return next;
      });
    },
    []
  );

  const handleAddLine = () => {
    setManualLines((prev) => [
      ...prev,
      blankManualLine(manualTotals.unfilledSide),
    ]);
  };

  const handleDeleteLine = (index: number) => {
    if (manualLines.length <= 2) return;
    setManualLines((prev) => prev.filter((_, i) => i !== index));
    clearValidationErrors();
  };

  const handleAutoBalance = () => {
    if (manualTotals.diffCents <= 0) return;
    const targetSide = manualTotals.unfilledSide;
    const diffFormatted = fromCents(manualTotals.diffCents).toFixed(2);
    setManualLines((prev) => {
      const updated = [...prev];
      const emptyIdx = updated.findIndex(
        (l) => (parseMoneyInputCents(l.amountStr) ?? 0) === 0
      );
      if (emptyIdx !== -1) {
        updated[emptyIdx] = {
          ...updated[emptyIdx],
          side: targetSide,
          amountStr: diffFormatted,
        };
      } else {
        updated.push({
          accountId: '',
          side: targetSide,
          amountStr: diffFormatted,
          lineDescription: '',
        });
      }
      return updated;
    });
    setSubmitReason(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrors(['Attachment file size must be less than 5 MB.']);
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setAttachmentUrl(base64);
      setAttachmentName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const buildCurrentLines = (): Omit<JournalLine, 'id'>[] => {
    if (mode === 'guided') {
      const primaryAcc = accounts.find((a) => a.id === guidedPrimaryAccountId);
      const secondaryAcc = accounts.find((a) => a.id === guidedSecondaryAccountId);
      const amountCents = parseMoneyInputCents(guidedAmountStr) ?? 0;
      if (primaryAcc && secondaryAcc) {
        return activeTemplate.build({
          primaryAccount: primaryAcc,
          secondaryAccount: secondaryAcc,
          amountCents,
          description: description.trim(),
        });
      }
      return [];
    }

    return manualLines.map((l, i) => {
      const acc = accounts.find((a) => a.id === l.accountId);
      const cents = parseMoneyInputCents(l.amountStr) ?? 0;
      const amt = fromCents(cents);
      return {
        accountId: l.accountId,
        accountCode: acc?.code ?? '',
        accountName: acc?.name ?? '',
        accountType: acc?.type ?? 'expense',
        accountRef: acc?.code ? `J${acc.code.slice(-3)}` : undefined,
        debit: l.side === 'debit' ? amt : 0,
        credit: l.side === 'credit' ? amt : 0,
        lineDescription: l.lineDescription.trim(),
        orderIndex: i,
      };
    });
  };

  const handleSwitchToPhysical = () => {
    if (!onSwitchToPhysicalLedger) return;
    const currentLines = buildCurrentLines();
    onSwitchToPhysicalLedger({
      id: entry?.id,
      entryNature,
      reversedEntryId: source?.reversedEntryId ?? null,
      entryNumber: previewEntryNumber,
      referenceNumber,
      entryDate,
      description,
      notes,
      lines: currentLines.map((l) => ({
        accountId: l.accountId,
        accountCode: l.accountCode,
        accountName: l.accountName,
        accountType: l.accountType,
        accountRef: l.accountRef,
        lineDescription: l.lineDescription || '',
        debit: l.debit,
        credit: l.credit,
      })),
      attachmentUrl,
      attachmentName,
      isRecurring,
      recurringFrequency,
      autoReversalDate: hasAutoReversal && autoReversalDate ? autoReversalDate : null,
      currency: activeCurrency,
    });
  };

  const focusFirstProblem = (target: HTMLElement | null) => {
    if (!target) return;
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      target.focus();
    }, 60);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVoided || isSaving) return;

    clearValidationErrors();

    const collectedErrors: string[] = [];
    let firstInvalidEl: HTMLElement | null = null;
    let firstReason: string | null = null;

    if (!entryDate) {
      const msg = t('journal.dateRequired');
      setDateError(msg);
      collectedErrors.push(msg);
      if (!firstInvalidEl) firstInvalidEl = dateInputRef.current;
      if (!firstReason) firstReason = msg;
    }

    if (mode === 'guided') {
      const amountCents = parseMoneyInputCents(guidedAmountStr);
      if (amountCents === null || amountCents <= 0) {
        const msg = t('journal.enterAmountReason');
        setGuidedAmountError(msg);
        collectedErrors.push(msg);
        if (!firstInvalidEl) firstInvalidEl = guidedAmountInputRef.current;
        if (!firstReason) firstReason = msg;
      }

      if (!guidedPrimaryAccountId) {
        const msg = t('journal.selectAccountReason');
        setGuidedPrimaryError(msg);
        collectedErrors.push(`${t(activeTemplate.primaryField.labelKey)}: ${msg}`);
        if (!firstInvalidEl) firstInvalidEl = guidedPrimaryTriggerRef.current;
        if (!firstReason) firstReason = msg;
      }

      if (!guidedSecondaryAccountId) {
        const msg = t('journal.selectAccountReason');
        setGuidedSecondaryError(msg);
        collectedErrors.push(`${t(activeTemplate.secondaryField.labelKey)}: ${msg}`);
        if (!firstInvalidEl) firstInvalidEl = guidedSecondaryTriggerRef.current;
        if (!firstReason) firstReason = msg;
      } else if (
        templateId === 'transfer' &&
        guidedPrimaryAccountId &&
        guidedPrimaryAccountId === guidedSecondaryAccountId
      ) {
        const msg = t('journal.sameAccountWarning');
        setGuidedSecondaryError(msg);
        collectedErrors.push(msg);
        if (!firstInvalidEl) firstInvalidEl = guidedSecondaryTriggerRef.current;
        if (!firstReason) firstReason = msg;
      }

      if (!description.trim()) {
        const msg = t('journal.descriptionRequired');
        setDescriptionError(msg);
        collectedErrors.push(msg);
        if (!firstInvalidEl) firstInvalidEl = descriptionInputRef.current;
        if (!firstReason) firstReason = msg;
      }
    } else {
      if (!description.trim()) {
        const msg = t('journal.descriptionRequired');
        setDescriptionError(msg);
        collectedErrors.push(msg);
        if (!firstInvalidEl) firstInvalidEl = descriptionInputRef.current;
        if (!firstReason) firstReason = msg;
      }

      if (manualLines.length < 2) {
        const msg = t('journal.minLinesRequired');
        collectedErrors.push(msg);
        if (!firstReason) firstReason = msg;
      }

      const nextLineErrors: Record<number, LineFieldError> = {};
      manualLines.forEach((l, i) => {
        const rowErr: LineFieldError = {};
        if (!l.accountId) {
          const msg = t('journal.selectAccountReason');
          rowErr.account = msg;
          collectedErrors.push(`#${i + 1}: ${msg}`);
          if (!firstInvalidEl) firstInvalidEl = lineAccountTriggerRefs.current[i] || null;
          if (!firstReason) firstReason = msg;
        }
        const cents = parseMoneyInputCents(l.amountStr);
        if (cents === null || cents <= 0) {
          const msg = t('journal.enterAmountReason');
          rowErr.amount = msg;
          collectedErrors.push(`#${i + 1}: ${msg}`);
          if (!firstInvalidEl) firstInvalidEl = lineAmountInputRefs.current[i] || null;
          if (!firstReason) firstReason = msg;
        }
        if (rowErr.account || rowErr.amount) {
          nextLineErrors[i] = rowErr;
        }
      });
      setManualLineErrors(nextLineErrors);

      if (manualTotals.debitCents === 0 && manualTotals.creditCents === 0) {
        const msg = `${t('journal.zeroAmountReason')} ${formatMoney(0, activeCurrency)}`;
        collectedErrors.push(msg);
        if (!firstInvalidEl) firstInvalidEl = lineAmountInputRefs.current[0] || null;
        if (!firstReason) firstReason = msg;
      } else if (manualTotals.diffCents !== 0) {
        const msg = `${t('journal.diffReason')} ${formatMoney(manualTotals.diff, activeCurrency)}`;
        collectedErrors.push(msg);
        if (!firstInvalidEl) {
          const missingIdx = manualLines.findIndex(
            (l) => (parseMoneyInputCents(l.amountStr) ?? 0) === 0
          );
          firstInvalidEl =
            lineAmountInputRefs.current[missingIdx >= 0 ? missingIdx : manualLines.length - 1] ||
            null;
        }
        firstReason = msg;
      }
    }

    if (collectedErrors.length > 0) {
      setErrors(collectedErrors);
      setSubmitReason(firstReason || collectedErrors[0]);
      focusFirstProblem(firstInvalidEl);
      return;
    }

    const mappedLines = buildCurrentLines();
    setIsSaving(true);
    try {
      mappedLines.forEach((l) => {
        if (l.accountId) recordRecentAccount(l.accountId);
      });

      await onSave({
        entryNature,
        reversedEntryId: source?.reversedEntryId ?? null,
        entryDate,
        referenceNumber: referenceNumber.trim() || undefined,
        description: description.trim(),
        notes: notes.trim(),
        lines: mappedLines,
        attachmentUrl,
        attachmentName,
        isRecurring,
        recurringFrequency: isRecurring ? recurringFrequency : undefined,
        autoReversalDate: hasAutoReversal && autoReversalDate ? autoReversalDate : undefined,
        currency: activeCurrency,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('common.error');
      setErrors([msg]);
      setSubmitReason(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExport = async (format: ExportFormat) => {
    const builtLines = buildCurrentLines();
    const totalDebitCents = builtLines.reduce((s, l) => s + toCents(l.debit), 0);
    const totalCreditCents = builtLines.reduce((s, l) => s + toCents(l.credit), 0);

    const currentEntryObj: JournalEntry = {
      id: entry?.id || 'new',
      entryNumber: previewEntryNumber,
      referenceNumber: referenceNumber || undefined,
      entryDate,
      description,
      notes,
      status: isVoided ? 'voided' : 'posted',
      totalDebit: fromCents(totalDebitCents),
      totalCredit: fromCents(totalCreditCents),
      lineCount: builtLines.length,
      lines: builtLines.map((l, i) => ({ ...l, id: `line-${i}` })),
      attachmentUrl,
      attachmentName,
      isRecurring,
      recurringFrequency,
      autoReversalDate: hasAutoReversal ? autoReversalDate : null,
      currency: activeCurrency,
    };

    const fileName = `Journal_${previewEntryNumber}`;
    const allEntriesToExport = [
      currentEntryObj,
      ...existingEntries.filter((e) => e.id !== currentEntryObj.id),
    ];

    if (format === 'csv') {
      exportJournalToCSV(allEntriesToExport, `${fileName}.csv`);
    } else if (format === 'pdf') {
      exportJournalToPDF(allEntriesToExport, fileName);
    } else if (format === 'png' || format === 'jpeg') {
      if (modalContentRef.current) {
        await exportElementToImage(modalContentRef.current, format, fileName);
      }
    }
  };

  // Live preview calculations for Guided mode
  const guidedPreview = useMemo(() => {
    const primaryAcc = accounts.find((a) => a.id === guidedPrimaryAccountId) || null;
    const secondaryAcc = accounts.find((a) => a.id === guidedSecondaryAccountId) || null;
    const cents = parseMoneyInputCents(guidedAmountStr) ?? 0;
    const amount = fromCents(cents);

    const primaryIsDebit = activeTemplate.primaryField.role === 'debit';
    const debitAccount = primaryIsDebit ? primaryAcc : secondaryAcc;
    const creditAccount = primaryIsDebit ? secondaryAcc : primaryAcc;

    const sentences: Array<{
      account: Account;
      direction: 'up' | 'down';
      formattedAmount: string;
    }> = [];

    if (cents > 0 && primaryAcc && secondaryAcc) {
      sentences.push({
        account: secondaryAcc,
        direction: describeAccountChangeDirection(
          secondaryAcc,
          activeTemplate.secondaryField.role === 'debit'
        ),
        formattedAmount: formatMoney(amount, activeCurrency),
      });
      sentences.push({
        account: primaryAcc,
        direction: describeAccountChangeDirection(
          primaryAcc,
          activeTemplate.primaryField.role === 'debit'
        ),
        formattedAmount: formatMoney(amount, activeCurrency),
      });
    }

    return {
      cents,
      amount,
      debitAccount,
      creditAccount,
      sentences,
    };
  }, [accounts, guidedPrimaryAccountId, guidedSecondaryAccountId, guidedAmountStr, activeTemplate, activeCurrency]);

  const handleGuidedAmountBlur = () => {
    const trimmed = guidedAmountStr.trim();
    if (!trimmed) return;
    const cents = parseMoneyInputCents(trimmed);
    if (cents !== null) {
      setGuidedAmountStr(fromCents(cents).toFixed(2));
    }
  };

  return (
    <>
      <Modal
        isOpen={true}
        onClose={requestClose}
        titleId="journal-entry-modal-title"
        backdropClassName="bg-black/80 backdrop-blur-md"
        overlayClassName="!p-2 sm:!p-4"
        panelClassName={isMaximized ? 'w-full' : 'w-full max-w-4xl'}
        closeOnBackdrop={!isSaving}
        closeOnEscape={!isSaving}
      >
        <div
          ref={modalContentRef}
          className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col transition-all duration-200 ${
            isMaximized
              ? 'h-[98vh] max-h-[98vh] rounded-2xl'
              : 'h-[92vh] max-h-[92vh] rounded-3xl'
          }`}
        >
          {/* Tier 1: Sticky Header */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-t-3xl">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="journal-entry-modal-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
                >
                  {isEditing ? `${t('journal.editEntry')}: ${entry?.entryNumber}` : t('journal.newEntry')}
                </h2>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {isEditing && !hasPostedStructuralChanges
                    ? entry?.entryNumber
                    : `${t('journal.willBeNumbered')} ${previewEntryNumber}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Guided / Manual Mode Segmented Toggle */}
              {!isVoided && (
                <div
                  role="group"
                  aria-label={t('journal.modeToggleAria')}
                  className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700"
                >
                  <button
                    type="button"
                    aria-pressed={mode === 'guided'}
                    onClick={() => handleModeChange('guided')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      mode === 'guided'
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t('journal.guidedMode')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === 'manual'}
                    onClick={() => handleModeChange('manual')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      mode === 'manual'
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t('journal.manualMode')}
                  </button>
                </div>
              )}

              {onSwitchToPhysicalLedger && mode === 'manual' && (
                <button
                  type="button"
                  onClick={handleSwitchToPhysical}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-colors border border-slate-300 dark:border-slate-700"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Physical Ledger</span>
                </button>
              )}

              <ExportDropdown onExport={handleExport} />

              <button
                type="button"
                onClick={() => setIsMaximized(!isMaximized)}
                aria-label={isMaximized ? 'Restore modal size' : 'Maximize modal'}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={requestClose}
                aria-label={t('common.close')}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Tier 2: Scrollable Form Body */}
          <form
            id="journal-entry-form"
            noValidate
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 scrollbar-thin"
          >
            {/* Errors Banner with role="alert" */}
            {errors.length > 0 && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-1.5"
              >
                <div className="flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{t('journal.fixErrorsHeading')}</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Editing posted entry notice */}
            {isEditing && entry?.status === 'posted' && (
              <div
                className={`p-3 rounded-2xl text-xs font-medium border ${
                  hasPostedStructuralChanges
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {hasPostedStructuralChanges
                  ? t('journal.correctEntryNotice')
                  : t('journal.postedMetaEditNotice')}
              </div>
            )}

            {/* Neutral previous period notice */}
            {isPreviousPeriod && (
              <div
                role="status"
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
              >
                <Info className="w-4 h-4 text-slate-500 shrink-0" />
                <span>{t('journal.previousPeriodNotice')}</span>
              </div>
            )}

            {/* Attachment pill if pre-attached via receipt camera */}
            {mode === 'guided' && attachmentUrl && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  <span className="font-semibold text-emerald-800 dark:text-emerald-200 truncate">
                    {attachmentName || t('journal.drawerAttachment')}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAttachmentPreview(true)}
                    className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold"
                  >
                    {t('journal.drawerViewAttachment')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentUrl(null);
                      setAttachmentName(null);
                    }}
                    aria-label="Remove attachment"
                    className="text-rose-600 hover:text-rose-800"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {mode === 'guided' ? (
              <div className="space-y-5">
                {/* 1. What happened? Template Picker */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    {t('journal.whatHappened')}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {JOURNAL_TEMPLATES.map((tpl) => {
                      const active = tpl.id === templateId;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectTemplate(tpl.id)}
                          aria-pressed={active}
                          className={`text-left p-3 rounded-2xl border transition-all min-h-[44px] ${
                            active
                              ? 'bg-brand-600/10 dark:bg-brand-500/20 border-brand-500 ring-1 ring-brand-500/40'
                              : 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-brand-400'
                          }`}
                        >
                          <p
                            className={`text-xs font-bold ${
                              active
                                ? 'text-brand-700 dark:text-brand-300'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {t(tpl.labelKey)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {t(tpl.descriptionKey)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Guided Fields: Date, Amount, 2 Accounts, Description */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                  <div>
                    <label
                      htmlFor="guided-entry-date"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.entryDate')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      ref={dateInputRef}
                      id="guided-entry-date"
                      type="date"
                      value={entryDate}
                      aria-invalid={Boolean(dateError) || undefined}
                      onChange={(e) => {
                        setEntryDate(e.target.value);
                        if (dateError) setDateError(null);
                      }}
                      className={`w-full min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                        dateError
                          ? 'border-rose-500 focus:ring-rose-500/30'
                          : 'border-slate-300 dark:border-slate-700 focus:ring-brand-500'
                      }`}
                    />
                    {dateError && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {dateError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="guided-entry-amount"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.amountLabel')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400 font-mono pointer-events-none">
                        {currencySymbol}
                      </span>
                      <input
                        ref={guidedAmountInputRef}
                        id="guided-entry-amount"
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={guidedAmountStr}
                        aria-invalid={Boolean(guidedAmountError) || undefined}
                        onChange={(e) => {
                          setGuidedAmountStr(e.target.value);
                          if (guidedAmountError) setGuidedAmountError(null);
                          if (submitReason) setSubmitReason(null);
                        }}
                        onBlur={handleGuidedAmountBlur}
                        className={`w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm font-mono font-bold text-right rounded-xl bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                          guidedAmountError
                            ? 'border-rose-500 focus:ring-rose-500/30'
                            : 'border-slate-300 dark:border-slate-700 focus:ring-brand-500'
                        }`}
                      />
                    </div>
                    {guidedAmountError && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {guidedAmountError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="guided-primary-account"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t(activeTemplate.primaryField.labelKey)}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <AccountCombobox
                      id="guided-primary-account"
                      value={guidedPrimaryAccountId}
                      accounts={accounts}
                      allowedTypes={activeTemplate.primaryField.accountTypes}
                      includeAccountIds={referencedAccountIds}
                      hasError={Boolean(guidedPrimaryError)}
                      triggerRef={guidedPrimaryTriggerRef}
                      onChange={(id) => {
                        setGuidedPrimaryAccountId(id);
                        if (guidedPrimaryError) setGuidedPrimaryError(null);
                      }}
                    />
                    {guidedPrimaryError && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {guidedPrimaryError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="guided-secondary-account"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t(activeTemplate.secondaryField.labelKey)}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <AccountCombobox
                      id="guided-secondary-account"
                      value={guidedSecondaryAccountId}
                      accounts={accounts}
                      allowedTypes={activeTemplate.secondaryField.accountTypes}
                      includeAccountIds={referencedAccountIds}
                      hasError={Boolean(guidedSecondaryError)}
                      triggerRef={guidedSecondaryTriggerRef}
                      onChange={(id) => {
                        setGuidedSecondaryAccountId(id);
                        if (guidedSecondaryError) setGuidedSecondaryError(null);
                      }}
                    />
                    {guidedSecondaryError && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {guidedSecondaryError}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="guided-description"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.descriptionLabel')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      ref={descriptionInputRef}
                      id="guided-description"
                      type="text"
                      placeholder={t(activeTemplate.defaultDescriptionKey)}
                      value={description}
                      aria-invalid={Boolean(descriptionError) || undefined}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        if (descriptionError) setDescriptionError(null);
                      }}
                      className={`w-full min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${
                        descriptionError
                          ? 'border-rose-500 focus:ring-rose-500/30'
                          : 'border-slate-300 dark:border-slate-700 focus:ring-brand-500'
                      }`}
                    />
                    {descriptionError && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {descriptionError}
                      </p>
                    )}
                  </div>
                </div>

                {/* 3. Always-visible Live Plain-Language Preview + Debit/Credit Table */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      {t('journal.livePreviewTitle')}
                    </span>
                    {guidedPreview.cents > 0 &&
                      guidedPreview.debitAccount &&
                      guidedPreview.creditAccount && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t('journal.balanced')}</span>
                        </span>
                      )}
                  </div>

                  {guidedPreview.sentences.length > 0 ? (
                    <ul className="space-y-1 text-sm font-medium text-slate-800 dark:text-slate-100">
                      {guidedPreview.sentences.map((item) => (
                        <li key={item.account.id} className="flex flex-wrap items-baseline gap-1.5">
                          <span className="font-bold">{item.account.name}</span>
                          <span
                            className={
                              item.direction === 'up'
                                ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'text-blue-700 dark:text-blue-300 font-semibold'
                            }
                          >
                            {item.direction === 'up'
                              ? t('journal.effectGoesUp')
                              : t('journal.effectGoesDown')}
                          </span>
                          <span className="font-mono font-bold tabular-nums">
                            {item.formattedAmount}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('journal.previewEmptyHint')}
                    </p>
                  )}

                  {/* Small Debit / Credit table */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-2 px-3">{t('common.account')}</th>
                          <th className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">
                            {t('journal.debitLabel')}
                          </th>
                          <th className="py-2 px-3 text-right text-blue-700 dark:text-blue-400">
                            {t('journal.creditLabel')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        <tr>
                          <td className="py-2 px-3 text-slate-800 dark:text-slate-200 font-medium">
                            {guidedPreview.debitAccount
                              ? `${guidedPreview.debitAccount.code} · ${guidedPreview.debitAccount.name}`
                              : t('journal.comboboxPlaceholder')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                            {formatMoney(guidedPreview.amount, activeCurrency)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-400">—</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 text-slate-800 dark:text-slate-200 font-medium">
                            {guidedPreview.creditAccount
                              ? `${guidedPreview.creditAccount.code} · ${guidedPreview.creditAccount.name}`
                              : t('journal.comboboxPlaceholder')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-400">—</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400">
                            {formatMoney(guidedPreview.amount, activeCurrency)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              /* MANUAL MODE */
              <div className="space-y-5">
                {/* Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                  <div>
                    <label
                      htmlFor="manual-entry-date"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.entryDate')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      ref={dateInputRef}
                      id="manual-entry-date"
                      type="date"
                      value={entryDate}
                      disabled={isVoided}
                      aria-invalid={Boolean(dateError) || undefined}
                      onChange={(e) => {
                        setEntryDate(e.target.value);
                        if (dateError) setDateError(null);
                      }}
                      className={`w-full min-h-[42px] px-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                        dateError
                          ? 'border-rose-500 focus:ring-rose-500/30'
                          : 'border-slate-300 dark:border-slate-700 focus:ring-brand-500'
                      }`}
                    />
                    {dateError && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {dateError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="manual-reference"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.referenceOptional')}
                    </label>
                    <input
                      id="manual-reference"
                      type="text"
                      placeholder="CHK-992, INV-104"
                      value={referenceNumber}
                      disabled={isVoided}
                      onChange={(e) => setReferenceNumber(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 text-xs font-mono font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="manual-entry-nature"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.entryNatureLabel')}
                    </label>
                    <select
                      id="manual-entry-nature"
                      value={entryNature}
                      disabled={isVoided}
                      onChange={(e) => setEntryNature(e.target.value as EntryNature)}
                      className="w-full min-h-[42px] px-3 py-2 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <option value="operating">{t('journal.natureOperating')}</option>
                      <option value="adjusting">{t('journal.natureAdjusting')}</option>
                      <option value="closing">{t('journal.natureClosing')}</option>
                      <option value="reversing">{t('journal.natureReversing')}</option>
                    </select>
                  </div>
                </div>

                {/* Description & Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="manual-description"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.descriptionLabel')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      ref={descriptionInputRef}
                      id="manual-description"
                      type="text"
                      placeholder={t('journal.descriptionPlaceholder')}
                      value={description}
                      disabled={isVoided}
                      aria-invalid={Boolean(descriptionError) || undefined}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        if (descriptionError) setDescriptionError(null);
                      }}
                      className={`w-full min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${
                        descriptionError
                          ? 'border-rose-500 focus:ring-rose-500/30'
                          : 'border-slate-300 dark:border-slate-700 focus:ring-brand-500'
                      }`}
                    />
                    {descriptionError && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {descriptionError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="manual-notes"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('journal.notesOptional')}
                    </label>
                    <input
                      id="manual-notes"
                      type="text"
                      placeholder={t('journal.memoPlaceholder')}
                      value={notes}
                      disabled={isVoided}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>

                {/* Attachments & Schedule */}
                {!isVoided && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleFileUpload}
                          accept="image/*,application/pdf"
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-brand-500 text-slate-700 dark:text-slate-300 text-xs font-bold"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                          <span>{attachmentUrl ? 'Change File' : 'Upload Receipt'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowCameraModal(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/70 border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 text-xs font-bold"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Snap Photo</span>
                        </button>

                        {attachmentUrl && (
                          <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-2.5 py-1 rounded-xl text-xs">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300 truncate max-w-[160px]">
                              {attachmentName || t('journal.drawerAttachment')}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowAttachmentPreview(true)}
                              aria-label={t('journal.drawerViewAttachment')}
                              className="text-emerald-700 dark:text-emerald-300"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAttachmentUrl(null);
                                setAttachmentName(null);
                              }}
                              aria-label="Remove attachment"
                              className="text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowAdvancedSchedule(!showAdvancedSchedule)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                          isRecurring || hasAutoReversal
                            ? 'bg-purple-100 dark:bg-purple-950 border-purple-400 text-purple-800 dark:text-purple-300'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                        <span>
                          {showAdvancedSchedule
                            ? 'Hide Schedule'
                            : 'Recurring & Auto-Reversal'}
                        </span>
                      </button>
                    </div>

                    {showAdvancedSchedule && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={isRecurring}
                              onChange={(e) => setIsRecurring(e.target.checked)}
                              className="rounded text-purple-600"
                            />
                            <span>Recurring Transaction</span>
                          </label>
                          {isRecurring && (
                            <select
                              value={recurringFrequency}
                              onChange={(e) =>
                                setRecurringFrequency(
                                  e.target.value as
                                    | 'weekly'
                                    | 'biweekly'
                                    | 'monthly'
                                    | 'quarterly'
                                    | 'annually'
                                )
                              }
                              className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                            >
                              <option value="weekly">Weekly</option>
                              <option value="biweekly">Bi-Weekly</option>
                              <option value="monthly">Monthly</option>
                              <option value="quarterly">Quarterly</option>
                              <option value="annually">Annually</option>
                            </select>
                          )}
                        </div>

                        <div className="space-y-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={hasAutoReversal}
                              onChange={(e) => setHasAutoReversal(e.target.checked)}
                              className="rounded text-brand-600"
                            />
                            <span>Auto-Reversal Date</span>
                          </label>
                          {hasAutoReversal && (
                            <input
                              type="date"
                              value={autoReversalDate}
                              onChange={(e) => setAutoReversalDate(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Lines Editor */}
                <div className="space-y-3 pb-10">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      {t('journal.lines')} ({manualLines.length})
                    </h3>
                    {!manualTotals.isBalanced && manualTotals.diffCents > 0 && !isVoided && (
                      <button
                        type="button"
                        onClick={handleAutoBalance}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-bold border border-amber-500/30 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {t('journal.autoBalance')} ({formatMoney(manualTotals.diff, activeCurrency)})
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    {manualLines.map((line, i) => (
                      <JournalLineItemRow
                        key={i}
                        index={i}
                        line={line}
                        accounts={accounts}
                        includeAccountIds={referencedAccountIds}
                        currency={activeCurrency}
                        disabled={isVoided}
                        canDelete={manualLines.length > 2 && !isVoided}
                        accountError={manualLineErrors[i]?.account || null}
                        amountError={manualLineErrors[i]?.amount || null}
                        accountTriggerRef={(el) => {
                          lineAccountTriggerRefs.current[i] = el;
                        }}
                        amountInputRef={(el) => {
                          lineAmountInputRefs.current[i] = el;
                        }}
                        onChange={handleManualLineChange}
                        onDelete={handleDeleteLine}
                      />
                    ))}
                  </div>

                  {!isVoided && (
                    <button
                      type="button"
                      onClick={handleAddLine}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 pt-1"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t('journal.addLine')}</span>
                    </button>
                  )}

                  {/* BalanceIndicator retained in Manual Mode */}
                  <div className="pt-2">
                    <BalanceIndicator
                      totalDebit={manualTotals.totalDebit}
                      totalCredit={manualTotals.totalCredit}
                      currency={activeCurrency}
                    />
                  </div>
                </div>
              </div>
            )}
          </form>

          {/* Tier 3: Fixed Bottom Footer */}
          <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-5 sm:px-6 py-4 rounded-b-3xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3">
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={isSaving}
                  className="px-5 py-2.5 min-h-[44px] rounded-2xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
                >
                  {t('common.cancel')}
                </button>
                {!isVoided && (
                  <button
                    type="submit"
                    form="journal-entry-form"
                    disabled={isSaving}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-2xl text-xs font-bold bg-brand-600 hover:bg-brand-500 disabled:opacity-60 text-white shadow-lg shadow-brand-500/25 border border-brand-400/40 transition-all bubble-btn"
                  >
                    {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSaving ? t('journal.postingEntry') : t('journal.postEntry')}</span>
                  </button>
                )}
              </div>
            </div>
            {submitReason && (
              <p
                role="alert"
                className="mt-2 text-right text-xs font-semibold text-rose-600 dark:text-rose-400"
              >
                {submitReason}
              </p>
            )}
          </div>
        </div>
      </Modal>

      {/* Confirm-Discard Prompt when dirty */}
      <Modal
        isOpen={showDiscardConfirm}
        onClose={() => setShowDiscardConfirm(false)}
        titleId="journal-discard-confirm-title"
        zIndexClass="z-popover"
        panelClassName="w-full max-w-sm"
      >
        <div className="neo-card rounded-3xl p-6 bg-[var(--neo-surface)] space-y-4">
          <div className="space-y-1.5">
            <h3
              id="journal-discard-confirm-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              {t('journal.discardConfirmTitle')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('journal.discardConfirmBody')}
            </p>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDiscardConfirm(false)}
              className="neo-btn px-4 py-2 text-xs font-semibold"
            >
              {t('journal.keepEditing')}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDiscardConfirm(false);
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
            >
              {t('journal.discardChanges')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Attachment High-Res Preview Modal */}
      <Modal
        isOpen={Boolean(showAttachmentPreview && attachmentUrl)}
        onClose={() => setShowAttachmentPreview(false)}
        titleId="journal-entry-attachment-preview-title"
        zIndexClass="z-popover"
        backdropClassName="bg-black/90"
        panelClassName="max-w-3xl w-full"
      >
        {attachmentUrl && (
          <div className="w-full bg-white dark:bg-slate-900 rounded-3xl p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3
                id="journal-entry-attachment-preview-title"
                className="text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                {attachmentName || t('journal.drawerAttachment')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAttachmentPreview(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto flex items-center justify-center bg-slate-50 dark:bg-slate-950 rounded-2xl p-4">
              {attachmentUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={attachmentUrl}
                  className="w-full h-[500px] rounded-xl"
                  title="PDF Attachment"
                />
              ) : (
                <img
                  src={attachmentUrl}
                  alt="Receipt preview"
                  className="max-w-full max-h-[500px] object-contain rounded-xl shadow-md"
                />
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Live Receipt Camera Modal */}
      <ReceiptCameraCaptureModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onCapture={(dataUrl, fileName) => {
          setAttachmentUrl(dataUrl);
          setAttachmentName(fileName);
        }}
      />
    </>
  );
};

export default JournalEntryModal;
