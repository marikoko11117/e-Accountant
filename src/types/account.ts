export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export type NormalBalance = 'debit' | 'credit';
export type AccountStatus = 'active' | 'archived';
export type AccountSubtype = 'cash' | 'receivable' | 'payable' | 'other';

export interface Account {
  id: string;
  bookId?: string;
  entityId?: string;
  code: string;
  name: string;
  type: AccountType;
  subtype?: AccountSubtype;
  normalBalance: NormalBalance;
  parentAccountId?: string | null;
  status: AccountStatus;
  currentBalance: number;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function inferAccountSubtype(
  code: string,
  name = '',
  type?: AccountType
): AccountSubtype {
  const cleanCode = (code || '').trim();
  const lowerName = (name || '').toLowerCase();

  if (
    type === 'asset' ||
    cleanCode.startsWith('1')
  ) {
    if (
      cleanCode.startsWith('10') ||
      lowerName.includes('cash') ||
      lowerName.includes('checking') ||
      lowerName.includes('savings') ||
      lowerName.includes('bank')
    ) {
      return 'cash';
    }
    if (
      cleanCode === '1200' ||
      lowerName.includes('receivable') ||
      lowerName.includes('a/r')
    ) {
      return 'receivable';
    }
  }

  if (
    type === 'liability' ||
    cleanCode.startsWith('2')
  ) {
    if (
      cleanCode === '2010' ||
      lowerName.includes('payable') ||
      lowerName.includes('a/p')
    ) {
      return 'payable';
    }
  }

  return 'other';
}

export const ACCOUNT_TYPE_CONFIG: Record<AccountType, { normalBalance: NormalBalance; labelKey: string }> = {
  asset: { normalBalance: 'debit', labelKey: 'accountType.asset' },
  liability: { normalBalance: 'credit', labelKey: 'accountType.liability' },
  equity: { normalBalance: 'credit', labelKey: 'accountType.equity' },
  income: { normalBalance: 'credit', labelKey: 'accountType.income' },
  expense: { normalBalance: 'debit', labelKey: 'accountType.expense' },
};
