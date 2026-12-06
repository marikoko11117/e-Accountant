import React, { createContext, useContext, useState, useCallback } from 'react';
import { Account } from '../types/account';
import { JournalDraftState, TransactionType } from '../types/journal';
import { AiScanExtraction, COARule } from '../types/book';
import { BookReceipt } from '../types/receipt';
import { ACCOUNTING_TEMPLATES, matchTemplateToAccounts } from '../config/accountingTemplates';
import { todayLocalISO } from '../utils/dates';
import { getPreferredCurrency } from '../utils/money';

export type DraftLine = JournalDraftState['lines'][number];

export interface TransactionDraftInput {
  bookId: string;
  entryNumber: string;
  entryDate: string;
  description: string;
  amount: number;
  transactionType: TransactionType;
  categoryAccountId: string;
  paymentAccountId?: string;
  payeeVendor?: string;
  receiptIds?: string[];
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  currency?: string;
  accounts: Account[];
}

interface JournalDraftContextValue {
  draft: JournalDraftState;
  aiExtraction: AiScanExtraction | null;
  totalDebit: number;
  totalCredit: number;
  difference: number;
  isBalanced: boolean;
  updateField: <K extends keyof JournalDraftState>(key: K, value: JournalDraftState[K]) => void;
  updateLine: (index: number, patch: Partial<DraftLine>, accounts?: Account[]) => void;
  addLine: (isCredit?: boolean) => void;
  removeLine: (index: number) => void;
  replaceDraft: (next: JournalDraftState) => void;
  autoBalanceDraft: () => void;
  applyTemplate: (templateId: string, accounts: Account[]) => void;
  applyAiExtraction: (extraction: AiScanExtraction, accounts: Account[], coaRules?: COARule[]) => void;
  applyCoaRuleMatch: (text: string, accounts: Account[], coaRules: COARule[]) => COARule | null;
  populateFromTransaction: (input: TransactionDraftInput) => void;
  attachReceiptToDraft: (receipt: BookReceipt) => void;
  clearAiExtraction: () => void;
  resetDraft: (bookId: string, nextEntryNumber: string, currency?: string) => void;
}

const JournalDraftContext = createContext<JournalDraftContextValue | undefined>(undefined);

function createEmptyDraft(
  bookId = '',
  entryNumber = 'JE-2026-0001',
  currency = getPreferredCurrency()
): JournalDraftState {
  const today = todayLocalISO();
  return {
    bookId,
    entryNature: 'operating',
    reversedEntryId: null,
    entryNumber,
    referenceNumber: '',
    entryDate: today,
    payeeVendor: '',
    description: '',
    notes: '',
    transactionType: 'money_out',
    categoryAccountId: '',
    receiptIds: [],
    amountHint: 0,
    lines: [
      { accountId: '', accountRef: 'J100', lineDescription: '', debit: 0, credit: 0 },
      { accountId: '', accountRef: 'J101', lineDescription: '', debit: 0, credit: 0 },
    ],
    attachmentUrl: null,
    attachmentName: null,
    isRecurring: false,
    recurringFrequency: 'monthly',
    autoReversalDate: null,
    currency,
  };
}

export const JournalDraftProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [draft, setDraft] = useState<JournalDraftState>(() => createEmptyDraft());
  const [aiExtraction, setAiExtraction] = useState<AiScanExtraction | null>(null);

  const totalDebit = draft.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCredit = draft.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const difference = Math.round(Math.abs(totalDebit - totalCredit) * 100) / 100;
  const isBalanced = difference < 0.01 && totalDebit > 0;

  const updateField = useCallback(
    <K extends keyof JournalDraftState>(key: K, value: JournalDraftState[K]) => {
      setDraft((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const updateLine = useCallback((index: number, patch: Partial<DraftLine>, accounts?: Account[]) => {
    setDraft((prev) => {
      const nextLines = prev.lines.map((line, idx) => {
        if (idx !== index) return line;
        const merged = { ...line, ...patch };
        if (patch.accountId && accounts) {
          const acc = accounts.find((a) => a.id === patch.accountId);
          if (acc) {
            merged.accountCode = acc.code;
            merged.accountName = acc.name;
            merged.accountType = acc.type;
            if (!patch.accountRef) {
              merged.accountRef = `J${acc.code.slice(-3)}`;
            }
          }
        }
        // Maintain single-sided invariant per row (debit OR credit)
        if (patch.debit !== undefined && Number(patch.debit) > 0) {
          merged.credit = 0;
        } else if (patch.credit !== undefined && Number(patch.credit) > 0) {
          merged.debit = 0;
        }
        return merged;
      });
      return { ...prev, lines: nextLines };
    });
  }, []);

  const addLine = useCallback((isCredit = false) => {
    setDraft((prev) => ({
      ...prev,
      lines: [
        ...prev.lines,
        {
          accountId: '',
          accountRef: isCredit ? 'J200' : 'J100',
          lineDescription: '',
          debit: 0,
          credit: 0,
        },
      ],
    }));
  }, []);

  const removeLine = useCallback((index: number) => {
    setDraft((prev) => {
      if (prev.lines.length <= 2) return prev;
      return {
        ...prev,
        lines: prev.lines.filter((_, i) => i !== index),
      };
    });
  }, []);

  const replaceDraft = useCallback((next: JournalDraftState) => {
    setDraft(next);
  }, []);

  const autoBalanceDraft = useCallback(() => {
    setDraft((prev) => {
      const dr = prev.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
      const cr = prev.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
      const gap = Math.round(Math.abs(dr - cr) * 100) / 100;
      if (gap < 0.01) return prev;

      const needCredit = dr > cr;
      const lines = [...prev.lines];
      // Look for an unfilled row or second+ row on target side
      let targetIdx = lines.findIndex(
        (l, idx) => idx > 0 && Number(l.debit || 0) === 0 && Number(l.credit || 0) === 0
      );
      if (targetIdx === -1) {
        targetIdx = lines.findIndex((l) => (needCredit ? Number(l.debit || 0) === 0 : Number(l.credit || 0) === 0));
      }

      if (targetIdx === -1) {
        lines.push({
          accountId: '',
          accountRef: needCredit ? 'J200' : 'J100',
          lineDescription: '',
          debit: needCredit ? 0 : gap,
          credit: needCredit ? gap : 0,
        });
      } else {
        const existing = lines[targetIdx];
        lines[targetIdx] = {
          ...existing,
          debit: needCredit ? 0 : Math.round(((Number(existing.debit) || 0) + gap) * 100) / 100,
          credit: needCredit ? Math.round(((Number(existing.credit) || 0) + gap) * 100) / 100 : 0,
        };
      }
      return { ...prev, lines };
    });
  }, []);

  const applyTemplate = useCallback((templateId: string, accounts: Account[]) => {
    const tpl = ACCOUNTING_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const matched = matchTemplateToAccounts(tpl, accounts);
    setDraft((prev) => ({
      ...prev,
      description: tpl.defaultNarration,
      lines: matched.map((m) => {
        const acc = accounts.find((a) => a.id === m.accountId);
        return {
          accountId: m.accountId,
          accountCode: acc?.code,
          accountName: acc?.name,
          accountType: acc?.type,
          accountRef: m.accountRef,
          lineDescription: m.lineDescription,
          debit: m.debit,
          credit: m.credit,
        };
      }),
    }));
  }, []);

  const applyCoaRuleMatch = useCallback(
    (text: string, accounts: Account[], coaRules: COARule[]): COARule | null => {
      const lower = text.toLowerCase();
      const matchedRule = coaRules.find((r) => r.keyword && lower.includes(r.keyword.toLowerCase()));
      if (!matchedRule) return null;

      const debitAcc =
        accounts.find((a) => a.id === matchedRule.debitAccountId) ||
        accounts.find((a) => a.code === matchedRule.debitAccountCode);
      const creditAcc =
        accounts.find((a) => a.id === matchedRule.creditAccountId) ||
        accounts.find((a) => a.code === matchedRule.creditAccountCode);

      if (!debitAcc || !creditAcc) return null;

      setDraft((prev) => {
        const amount = prev.lines.reduce((max, l) => Math.max(max, Number(l.debit) || 0, Number(l.credit) || 0), 0);
        return {
          ...prev,
          description: prev.description || matchedRule.defaultMemo || `Transaction matching ${matchedRule.keyword}`,
          lines: [
            {
              accountId: debitAcc.id,
              accountCode: debitAcc.code,
              accountName: debitAcc.name,
              accountType: debitAcc.type,
              accountRef: `J${debitAcc.code.slice(-3)}`,
              lineDescription: matchedRule.defaultMemo || '',
              debit: amount,
              credit: 0,
            },
            {
              accountId: creditAcc.id,
              accountCode: creditAcc.code,
              accountName: creditAcc.name,
              accountType: creditAcc.type,
              accountRef: `J${creditAcc.code.slice(-3)}`,
              lineDescription: matchedRule.defaultMemo || '',
              debit: 0,
              credit: amount,
            },
          ],
        };
      });
      return matchedRule;
    },
    []
  );

  const applyAiExtraction = useCallback(
    (extraction: AiScanExtraction, accounts: Account[], coaRules: COARule[] = []) => {
      setAiExtraction(extraction);

      // Check if a saved COA rule overrides vendor prediction
      const vendorLower = `${extraction.vendorName} ${extraction.description}`.toLowerCase();
      const ruleHit = coaRules.find((r) => vendorLower.includes(r.keyword.toLowerCase()));

      let mappedLines: DraftLine[] = [];

      if (ruleHit) {
        const drAcc =
          accounts.find((a) => a.id === ruleHit.debitAccountId) ||
          accounts.find((a) => a.code === ruleHit.debitAccountCode);
        const crAcc =
          accounts.find((a) => a.id === ruleHit.creditAccountId) ||
          accounts.find((a) => a.code === ruleHit.creditAccountCode);
        if (drAcc && crAcc) {
          mappedLines = [
            {
              accountId: drAcc.id,
              accountCode: drAcc.code,
              accountName: drAcc.name,
              accountType: drAcc.type,
              accountRef: `J${drAcc.code.slice(-3)}`,
              lineDescription: ruleHit.defaultMemo || extraction.description,
              debit: extraction.totalAmount,
              credit: 0,
            },
            {
              accountId: crAcc.id,
              accountCode: crAcc.code,
              accountName: crAcc.name,
              accountType: crAcc.type,
              accountRef: `J${crAcc.code.slice(-3)}`,
              lineDescription: `${extraction.vendorName} payment`,
              debit: 0,
              credit: extraction.totalAmount,
            },
          ];
        }
      }

      if (mappedLines.length === 0 && extraction.predictedLines?.length >= 2) {
        mappedLines = extraction.predictedLines.map((pl) => {
          const acc =
            accounts.find((a) => a.code === pl.accountCode) ||
            accounts.find((a) => a.name.toLowerCase() === (pl.accountName || '').toLowerCase());
          return {
            accountId: acc?.id || '',
            accountCode: acc?.code || pl.accountCode,
            accountName: acc?.name || pl.accountName || '',
            accountType: acc?.type,
            accountRef: acc ? `J${acc.code.slice(-3)}` : `J${pl.accountCode.slice(-3)}`,
            lineDescription: pl.lineDescription || extraction.description,
            debit: Number(pl.debit) || 0,
            credit: Number(pl.credit) || 0,
          };
        });
      }

      if (mappedLines.length < 2) {
        const fallbackExpense = accounts.find((a) => a.type === 'expense') || accounts[0];
        const fallbackCash = accounts.find((a) => a.code === '1010') || accounts[1] || accounts[0];
        mappedLines = [
          {
            accountId: fallbackExpense?.id || '',
            accountCode: fallbackExpense?.code,
            accountName: fallbackExpense?.name,
            accountType: fallbackExpense?.type,
            accountRef: fallbackExpense ? `J${fallbackExpense.code.slice(-3)}` : 'J500',
            lineDescription: extraction.description,
            debit: extraction.totalAmount || 0,
            credit: 0,
          },
          {
            accountId: fallbackCash?.id || '',
            accountCode: fallbackCash?.code,
            accountName: fallbackCash?.name,
            accountType: fallbackCash?.type,
            accountRef: fallbackCash ? `J${fallbackCash.code.slice(-3)}` : 'J010',
            lineDescription: `Paid to ${extraction.vendorName}`,
            debit: 0,
            credit: extraction.totalAmount || 0,
          },
        ];
      }

      setDraft((prev) => ({
        ...prev,
        entryDate: /^\d{4}-\d{2}-\d{2}$/.test(extraction.entryDate) ? extraction.entryDate : prev.entryDate,
        referenceNumber: extraction.referenceNumber || prev.referenceNumber || `RCPT-${Date.now().toString().slice(-4)}`,
        payeeVendor: extraction.vendorName || prev.payeeVendor,
        description: extraction.description || `Purchase from ${extraction.vendorName}`,
        currency: extraction.currency || prev.currency || getPreferredCurrency(),
        lines: mappedLines,
      }));
    },
    []
  );

  const populateFromTransaction = useCallback((input: TransactionDraftInput) => {
    const cleanAmount = Math.max(0, Math.round((Number(input.amount) || 0) * 100) / 100);
    const categoryAcc = input.accounts.find((a) => a.id === input.categoryAccountId);
    const fallbackCash =
      input.accounts.find((a) => a.id === input.paymentAccountId) ||
      input.accounts.find((a) => a.code === '1010') ||
      input.accounts.find((a) => a.type === 'asset' && a.id !== input.categoryAccountId) ||
      input.accounts[0];

    const drAccount = input.transactionType === 'money_in' ? fallbackCash : categoryAcc;
    const crAccount = input.transactionType === 'money_in' ? categoryAcc : fallbackCash;

    const lines: DraftLine[] = [
      {
        accountId: drAccount?.id || '',
        accountCode: drAccount?.code,
        accountName: drAccount?.name,
        accountType: drAccount?.type,
        accountRef: drAccount ? `J${drAccount.code.slice(-3)}` : 'J100',
        lineDescription: input.description,
        debit: cleanAmount,
        credit: 0,
      },
      {
        accountId: crAccount?.id || '',
        accountCode: crAccount?.code,
        accountName: crAccount?.name,
        accountType: crAccount?.type,
        accountRef: crAccount ? `J${crAccount.code.slice(-3)}` : 'J101',
        lineDescription: input.description,
        debit: 0,
        credit: cleanAmount,
      },
    ];

    setDraft((prev) => ({
      ...prev,
      bookId: input.bookId,
      entryNumber: prev.id ? prev.entryNumber : input.entryNumber,
      entryDate: input.entryDate || prev.entryDate,
      payeeVendor: input.payeeVendor ?? prev.payeeVendor,
      description: input.description,
      transactionType: input.transactionType,
      categoryAccountId: input.categoryAccountId,
      receiptIds: input.receiptIds || prev.receiptIds || [],
      amountHint: cleanAmount,
      attachmentUrl: input.attachmentUrl !== undefined ? input.attachmentUrl : prev.attachmentUrl,
      attachmentName: input.attachmentName !== undefined ? input.attachmentName : prev.attachmentName,
      currency: input.currency || prev.currency || getPreferredCurrency(),
      lines,
    }));
  }, []);

  const attachReceiptToDraft = useCallback((receipt: BookReceipt) => {
    setDraft((prev) => {
      const existingIds = prev.receiptIds || [];
      const nextIds = existingIds.includes(receipt.id) ? existingIds : [...existingIds, receipt.id];
      return {
        ...prev,
        receiptIds: nextIds,
        attachmentUrl: prev.attachmentUrl || receipt.previewDataUrl,
        attachmentName: prev.attachmentName || receipt.fileName,
        payeeVendor: prev.payeeVendor || receipt.merchant,
        description: prev.description || receipt.description || receipt.merchant,
        entryDate: receipt.receiptDate || prev.entryDate,
        amountHint: prev.amountHint || receipt.amount,
      };
    });
  }, []);

  const clearAiExtraction = useCallback(() => setAiExtraction(null), []);

  const resetDraft = useCallback((bookId: string, nextEntryNumber: string, currency = getPreferredCurrency()) => {
    setAiExtraction(null);
    setDraft(createEmptyDraft(bookId, nextEntryNumber, currency));
  }, []);

  return (
    <JournalDraftContext.Provider
      value={{
        draft,
        aiExtraction,
        totalDebit,
        totalCredit,
        difference,
        isBalanced,
        updateField,
        updateLine,
        addLine,
        removeLine,
        replaceDraft,
        autoBalanceDraft,
        applyTemplate,
        applyAiExtraction,
        applyCoaRuleMatch,
        populateFromTransaction,
        attachReceiptToDraft,
        clearAiExtraction,
        resetDraft,
      }}
    >
      {children}
    </JournalDraftContext.Provider>
  );
};

export function useJournalDraft() {
  const ctx = useContext(JournalDraftContext);
  if (!ctx) {
    throw new Error('useJournalDraft must be used within a JournalDraftProvider');
  }
  return ctx;
}
