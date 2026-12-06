import { Account, AccountType } from '../types/account';

export interface AccountingTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  defaultNarration: string;
  lines: Array<{
    accountType: AccountType;
    preferredCodePrefix?: string; // e.g. '100', '200', '500'
    fallbackName: string;
    isDebit: boolean;
    defaultRatio?: number; // for split percentages if applicable
    memo: string;
  }>;
}

export const ACCOUNTING_TEMPLATES: AccountingTemplate[] = [
  {
    id: 'owner-investment',
    name: "Owner Capital Investment",
    category: 'Equity / Financing',
    description: 'Owner contributes personal cash or capital into the business bank account.',
    defaultNarration: 'Owner capital contribution to business operating account',
    lines: [
      { accountType: 'asset', preferredCodePrefix: '10', fallbackName: 'Cash and Cash Equivalents', isDebit: true, memo: 'Funds deposited' },
      { accountType: 'equity', preferredCodePrefix: '30', fallbackName: "Owner's Capital", isDebit: false, memo: 'Capital contribution' },
    ],
  },
  {
    id: 'vendor-bill-payment',
    name: 'Vendor Invoice / Bill Payment',
    category: 'Payables / Cash Outflow',
    description: 'Paying a supplier or vendor invoice via bank or cash to clear accounts payable.',
    defaultNarration: 'Payment of vendor invoice / supplier bill',
    lines: [
      { accountType: 'liability', preferredCodePrefix: '20', fallbackName: 'Accounts Payable', isDebit: true, memo: 'Clear vendor payable' },
      { accountType: 'asset', preferredCodePrefix: '10', fallbackName: 'Bank Account', isDebit: false, memo: 'Disbursement from operating cash' },
    ],
  },
  {
    id: 'customer-cash-sale',
    name: 'Customer Cash Sale (Revenue)',
    category: 'Sales & Revenue',
    description: 'Direct cash or POS payment received from a customer for services rendered or goods sold.',
    defaultNarration: 'Cash sale to customer for professional services / merchandise',
    lines: [
      { accountType: 'asset', preferredCodePrefix: '10', fallbackName: 'Cash / Bank', isDebit: true, memo: 'Receipt of payment' },
      { accountType: 'income', preferredCodePrefix: '40', fallbackName: 'Sales Revenue', isDebit: false, memo: 'Earned revenue' },
    ],
  },
  {
    id: 'payroll-expense',
    name: 'Payroll & Wage Expense',
    category: 'Payroll & HR',
    description: 'Bi-weekly or monthly salary and wage disbursement to staff.',
    defaultNarration: 'Monthly payroll disbursement and accrued compensation',
    lines: [
      { accountType: 'expense', preferredCodePrefix: '50', fallbackName: 'Salaries and Wages Expense', isDebit: true, memo: 'Gross employee compensation' },
      { accountType: 'liability', preferredCodePrefix: '21', fallbackName: 'Accrued Payroll & Bonuses', isDebit: false, memo: 'Accrued payroll payable' },
      { accountType: 'asset', preferredCodePrefix: '10', fallbackName: 'Payroll Bank Account', isDebit: false, memo: 'Net payroll transfer' },
    ],
  },
  {
    id: 'office-rent',
    name: 'Monthly Office Rent Expense',
    category: 'Operating Expenses',
    description: 'Payment of monthly commercial lease or workspace rent.',
    defaultNarration: 'Monthly facility lease and office rent',
    lines: [
      { accountType: 'expense', preferredCodePrefix: '52', fallbackName: 'Rent Expense', isDebit: true, memo: 'Monthly lease cost' },
      { accountType: 'asset', preferredCodePrefix: '10', fallbackName: 'Bank Account', isDebit: false, memo: 'Electronic funds transfer' },
    ],
  },
  {
    id: 'asset-depreciation',
    name: 'Equipment / Asset Depreciation',
    category: 'Adjusting & Accruals',
    description: 'Monthly or annual straight-line depreciation allocation for physical equipment.',
    defaultNarration: 'Depreciation provision for operating equipment & computers',
    lines: [
      { accountType: 'expense', preferredCodePrefix: '54', fallbackName: 'Depreciation Expense', isDebit: true, memo: 'Periodic depreciation charge' },
      { accountType: 'asset', preferredCodePrefix: '15', fallbackName: 'Accumulated Depreciation', isDebit: false, memo: 'Contra-asset allocation' },
    ],
  },
  {
    id: 'prepaid-insurance-amortization',
    name: 'Prepaid Expense Amortization',
    category: 'Adjusting & Accruals',
    description: 'Recognizing monthly insurance coverage from prepaid balance into active expense.',
    defaultNarration: 'Amortization of monthly commercial insurance coverage',
    lines: [
      { accountType: 'expense', preferredCodePrefix: '53', fallbackName: 'Insurance Expense', isDebit: true, memo: 'Monthly coverage expense' },
      { accountType: 'asset', preferredCodePrefix: '12', fallbackName: 'Prepaid Expenses', isDebit: false, memo: 'Deplete prepaid asset' },
    ],
  },
];

/**
 * Match template line requirements against the user's available Chart of Accounts.
 */
export function matchTemplateToAccounts(
  template: AccountingTemplate,
  availableAccounts: Account[]
): Array<{
  accountId: string;
  debit: number;
  credit: number;
  lineDescription: string;
  accountRef: string;
}> {
  return template.lines.map((tLine) => {
    // 1. Try finding account with same type & preferred code prefix
    let matched = availableAccounts.find(
      (a) =>
        a.type === tLine.accountType &&
        tLine.preferredCodePrefix &&
        a.code.startsWith(tLine.preferredCodePrefix)
    );

    // 2. Fallback to same account type
    if (!matched) {
      matched = availableAccounts.find((a) => a.type === tLine.accountType);
    }

    // 3. Fallback to first available account
    if (!matched && availableAccounts.length > 0) {
      matched = availableAccounts[0];
    }

    const accountId = matched?.id || '';
    const accountRef = matched ? `J${matched.code.slice(-3)}` : '';

    return {
      accountId,
      debit: tLine.isDebit ? 0 : 0,
      credit: tLine.isDebit ? 0 : 0,
      lineDescription: tLine.memo,
      accountRef,
    };
  });
}
