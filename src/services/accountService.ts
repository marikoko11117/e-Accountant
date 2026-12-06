import { Account, inferAccountSubtype } from '../types/account';
import { DEFAULT_BOOK_ID } from './bookService';
import { emitSearchDataChanged } from '../hooks/useSearchIndex';
import { getJournalEntries } from './journalService';
import { toCents, fromCents } from '../utils/money';
import { fetchFirestoreCollection, saveFirestoreDocument, deleteFirestoreDocument } from './firestoreService';

const ACCOUNTS_STORAGE_KEY_PREFIX = 'e_accountant_accounts_';

export interface BalanceRepairChange {
  accountId: string;
  code: string;
  name: string;
  oldBalance: number;
  newBalance: number;
}

// Standard Full Chart of Accounts (includes contra-asset and detailed expense categories)
export const STANDARD_ACCOUNTS_TEMPLATE: Omit<Account, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'>[] = [
  // 1000 - Assets (Normal: Debit)
  { code: '1010', name: 'Operating Cash & Checking', type: 'asset', subtype: 'cash', normalBalance: 'debit', status: 'active', description: 'Primary business checking account for daily operations' },
  { code: '1020', name: 'Petty Cash Fund', type: 'asset', subtype: 'cash', normalBalance: 'debit', status: 'active', description: 'Physical cash held on-site for minor incidental expenses' },
  { code: '1050', name: 'Business Savings Account', type: 'asset', subtype: 'cash', normalBalance: 'debit', status: 'active', description: 'Interest-bearing reserve account' },
  { code: '1200', name: 'Accounts Receivable (A/R)', type: 'asset', subtype: 'receivable', normalBalance: 'debit', status: 'active', description: 'Amounts owed by clients for invoices billed but not yet collected' },
  { code: '1210', name: 'Allowance for Doubtful Accounts', type: 'asset', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Contra-asset account estimating uncollectible client balances' },
  { code: '1300', name: 'Inventory Asset', type: 'asset', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Goods, materials, and supplies held for resale' },
  { code: '1400', name: 'Prepaid Expenses', type: 'asset', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Prepaid rent, insurance, and vendor retainers' },
  { code: '1500', name: 'Office Furniture & Fixtures', type: 'asset', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Desks, chairs, and office equipment with multi-year life' },
  { code: '1510', name: 'Accumulated Depreciation - Equipment', type: 'asset', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Contra-asset cumulative depreciation on equipment' },

  // 2000 - Liabilities (Normal: Credit)
  { code: '2010', name: 'Accounts Payable (A/P)', type: 'liability', subtype: 'payable', normalBalance: 'credit', status: 'active', description: 'Bills owed to vendors, suppliers, and contractors' },
  { code: '2020', name: 'Business Credit Card', type: 'liability', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Outstanding balance on company credit card' },
  { code: '2100', name: 'Accrued Payroll & Bonuses', type: 'liability', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Earned employee wages awaiting upcoming payroll run' },
  { code: '2500', name: 'Bank Loan Payable (Long-Term)', type: 'liability', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Principal balance on commercial bank term loan' },

  // 3000 - Equity (Normal: Credit)
  { code: '3010', name: "Owner's Capital Contribution", type: 'equity', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Direct capital invested into the business by the owner' },
  { code: '3020', name: "Owner's Draws & Distributions", type: 'equity', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Contra-equity account tracking withdrawals taken by owner' },
  { code: '3100', name: 'Retained Earnings', type: 'equity', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Cumulative net earnings retained in the business over prior periods' },

  // 4000 - Income (Normal: Credit)
  { code: '4010', name: 'Professional Services & Consulting', type: 'income', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Fees earned for client advisory, bookkeeping, and consulting services' },
  { code: '4020', name: 'Client Retainer Revenue', type: 'income', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Recurring monthly client retainer billings' },
  { code: '4900', name: 'Interest & Other Income', type: 'income', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Bank interest and miscellaneous non-operating income' },

  // 5000 - Expenses (Normal: Debit)
  { code: '5010', name: 'Office Rent & Facilities', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Monthly lease payments for business office space' },
  { code: '5020', name: 'Salaries & Staff Compensation', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Gross compensation paid to permanent and part-time staff' },
  { code: '5030', name: 'Contractor & Professional Fees', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Payments to external accountants, legal counsel, and IT contractors' },
  { code: '5040', name: 'Software & Cloud Subscriptions', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'SaaS platforms, cloud hosting, and accounting software tools' },
  { code: '5050', name: 'Advertising & Marketing', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Client acquisition, website hosting, and promotion' },
  { code: '5060', name: 'Bank & Payment Processing Fees', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Merchant processing fees, wire charges, and service charges' },
  { code: '5070', name: 'Office Supplies & Postage', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Stationery, printing supplies, and delivery fees' },
];

// Simple 13-account starter chart with plain-language names and cash/receivable/payable tags
export const SIMPLE_ACCOUNTS_TEMPLATE: Omit<Account, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'>[] = [
  // Assets
  { code: '1010', name: 'Checking Account', type: 'asset', subtype: 'cash', normalBalance: 'debit', status: 'active', description: 'Main bank checking account for everyday money in and out' },
  { code: '1020', name: 'Cash on Hand', type: 'asset', subtype: 'cash', normalBalance: 'debit', status: 'active', description: 'Physical cash and petty cash drawer' },
  { code: '1200', name: 'Accounts Receivable', type: 'asset', subtype: 'receivable', normalBalance: 'debit', status: 'active', description: 'Money customers owe you for unpaid invoices' },
  { code: '1500', name: 'Equipment', type: 'asset', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Computers, tools, furniture, and business equipment' },

  // Liabilities
  { code: '2010', name: 'Accounts Payable', type: 'liability', subtype: 'payable', normalBalance: 'credit', status: 'active', description: 'Bills you owe to suppliers and vendors' },
  { code: '2020', name: 'Credit Card', type: 'liability', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Current balance owed on business credit cards' },
  { code: '2500', name: 'Business Loan', type: 'liability', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Remaining principal on business loans' },

  // Equity
  { code: '3010', name: 'Owner Equity', type: 'equity', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Money and assets the owner put into the business' },
  { code: '3020', name: 'Owner Draws', type: 'equity', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Money the owner took out of the business' },

  // Income
  { code: '4010', name: 'Sales & Income', type: 'income', subtype: 'other', normalBalance: 'credit', status: 'active', description: 'Revenue from selling products or services' },

  // Expenses
  { code: '5010', name: 'Rent & Utilities', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Workspace rent, electricity, water, and internet' },
  { code: '5020', name: 'Supplies & Materials', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Everyday supplies, packaging, and materials' },
  { code: '5030', name: 'Software & Fees', type: 'expense', subtype: 'other', normalBalance: 'debit', status: 'active', description: 'Software subscriptions, bank charges, and service fees' },
];

export const CONTRA_ACCOUNT_CODES = new Set<string>(['1210', '1510']);

function getAccountsStorageKey(userId: string): string {
  return `${ACCOUNTS_STORAGE_KEY_PREFIX}${userId}`;
}

function loadLocalAccounts(userId: string): Account[] {
  try {
    const raw = localStorage.getItem(getAccountsStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Account[];
      return parsed.map((acc) => ({
        ...acc,
        subtype: acc.subtype || inferAccountSubtype(acc.code, acc.name, acc.type),
      }));
    }
  } catch (err) {
    console.error('Failed to load accounts from localStorage:', err);
  }
  return [];
}

function saveLocalAccounts(userId: string, accounts: Account[]): void {
  try {
    localStorage.setItem(getAccountsStorageKey(userId), JSON.stringify(accounts));
  } catch (err) {
    console.error('Failed to save accounts to localStorage:', err);
  }
}

export async function getAccounts(userId: string, _isDemo = false, bookId?: string): Promise<Account[]> {
  let accounts: Account[] = [];
  const remote = await fetchFirestoreCollection<Account>(userId, 'accounts');
  if (remote && remote.length > 0) {
    accounts = remote.map((acc) => ({
      ...acc,
      subtype: acc.subtype || inferAccountSubtype(acc.code, acc.name, acc.type),
    }));
    saveLocalAccounts(userId, accounts);
  } else {
    accounts = loadLocalAccounts(userId);
    // First cloud session: push local accounts so other devices receive them
    if (remote !== null && accounts.length > 0) {
      for (const acc of accounts) {
        if (acc.id) void saveFirestoreDocument(userId, 'accounts', acc.id, acc);
      }
    }
  }
  const scoped = bookId
    ? accounts.filter((a) => (a.bookId || DEFAULT_BOOK_ID) === bookId)
    : accounts;
  return scoped.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

export async function createAccount(
  userId: string,
  accountData: Omit<Account, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'>,
  _isDemo = false
): Promise<Account> {
  const newId = `acc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const resolvedSubtype =
    accountData.subtype || inferAccountSubtype(accountData.code, accountData.name, accountData.type);

  const newAccount: Account = {
    ...accountData,
    subtype: resolvedSubtype,
    bookId: accountData.bookId || DEFAULT_BOOK_ID,
    id: newId,
    currentBalance: 0,
    parentAccountId: accountData.parentAccountId || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const current = await getAccounts(userId, _isDemo);
  const updated = [...current, newAccount].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  saveLocalAccounts(userId, updated);
  await saveFirestoreDocument(userId, 'accounts', newAccount.id, newAccount);
  emitSearchDataChanged();
  return newAccount;
}

export async function updateAccount(
  userId: string,
  accountId: string,
  updates: Partial<Omit<Account, 'id' | 'currentBalance' | 'createdAt'>>,
  _isDemo = false
): Promise<void> {
  const current = await getAccounts(userId, _isDemo);
  let targetAccount: Account | null = null;
  const updated = current
    .map((acc) => {
      if (acc.id === accountId) {
        const next = { ...acc, ...updates, updatedAt: new Date().toISOString() };
        next.subtype = next.subtype || inferAccountSubtype(next.code, next.name, next.type);
        targetAccount = next;
        return next;
      }
      return acc;
    })
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  saveLocalAccounts(userId, updated);
  if (targetAccount) {
    await saveFirestoreDocument(userId, 'accounts', accountId, targetAccount);
  }
  emitSearchDataChanged();
}

export async function archiveAccount(userId: string, accountId: string, isDemo = false): Promise<void> {
  return updateAccount(userId, accountId, { status: 'archived' }, isDemo);
}

export async function unarchiveAccount(userId: string, accountId: string, isDemo = false): Promise<void> {
  return updateAccount(userId, accountId, { status: 'active' }, isDemo);
}

export async function checkAccountTransactions(
  userId: string,
  accountId: string,
  _isDemo = false
): Promise<{ hasTransactions: boolean; transactionCount: number }> {
  try {
    const raw = localStorage.getItem(`e_accountant_journal_${userId}`);
    if (raw) {
      const entries = JSON.parse(raw);
      let count = 0;
      for (const entry of entries) {
        if (entry.lines && entry.lines.some((l: { accountId: string }) => l.accountId === accountId)) {
          count++;
        }
      }
      return { hasTransactions: count > 0, transactionCount: count };
    }
  } catch {
    // ignore malformed local cache
  }
  return { hasTransactions: false, transactionCount: 0 };
}

export async function deleteAccount(userId: string, accountId: string, isDemo = false): Promise<void> {
  const { hasTransactions, transactionCount } = await checkAccountTransactions(userId, accountId, isDemo);
  if (hasTransactions) {
    throw new Error(
      `Cannot delete account: It is linked to ${transactionCount} journal transaction(s). To preserve accounting records and balance sheet integrity, please archive this account instead.`
    );
  }

  const current = loadLocalAccounts(userId);
  const updated = current.filter((a) => a.id !== accountId);
  saveLocalAccounts(userId, updated);
  void deleteFirestoreDocument(userId, 'accounts', accountId);
  emitSearchDataChanged();
}

async function seedAccountsFromTemplate(
  template: Omit<Account, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'>[],
  userId: string,
  isDemo = false,
  bookId?: string,
  entityId?: string
): Promise<Account[]> {
  const existingAccounts = await getAccounts(userId, isDemo, bookId);
  const existingCodes = new Set(existingAccounts.map((a) => a.code));

  const accountsToAdd = template.filter((tmpl) => !existingCodes.has(tmpl.code));

  if (accountsToAdd.length === 0) {
    return existingAccounts;
  }

  const seeded: Account[] = [];
  for (const item of accountsToAdd) {
    const created = await createAccount(
      userId,
      {
        ...item,
        bookId: bookId || DEFAULT_BOOK_ID,
        entityId,
      },
      isDemo
    );
    seeded.push(created);
  }

  return [...existingAccounts, ...seeded].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

export async function seedSimpleAccounts(
  userId: string,
  isDemo = false,
  bookId?: string,
  entityId?: string
): Promise<Account[]> {
  return seedAccountsFromTemplate(SIMPLE_ACCOUNTS_TEMPLATE, userId, isDemo, bookId, entityId);
}

export async function seedStandardAccounts(
  userId: string,
  isDemo = false,
  bookId?: string,
  entityId?: string
): Promise<Account[]> {
  return seedAccountsFromTemplate(STANDARD_ACCOUNTS_TEMPLATE, userId, isDemo, bookId, entityId);
}

export async function repairBalances(
  userId: string,
  isDemo = false
): Promise<BalanceRepairChange[]> {
  const [accounts, entries] = await Promise.all([
    getAccounts(userId, isDemo),
    getJournalEntries(userId, isDemo),
  ]);

  const accountById = new Map<string, Account>(accounts.map((a) => [a.id, a]));
  const computedCentsByAccount = new Map<string, number>();

  for (const acc of accounts) {
    computedCentsByAccount.set(acc.id, 0);
  }

  for (const entry of entries) {
    if (entry.status !== 'posted') continue;
    for (const line of entry.lines || []) {
      const acc = accountById.get(line.accountId);
      if (!acc) continue;
      const debitCents = toCents(line.debit);
      const creditCents = toCents(line.credit);
      const deltaCents =
        acc.normalBalance === 'debit'
          ? debitCents - creditCents
          : creditCents - debitCents;
      computedCentsByAccount.set(
        acc.id,
        (computedCentsByAccount.get(acc.id) ?? 0) + deltaCents
      );
    }
  }

  const changes: BalanceRepairChange[] = [];
  for (const acc of accounts) {
    const existingCents = toCents(acc.currentBalance);
    const targetCents = computedCentsByAccount.get(acc.id) ?? 0;
    if (existingCents !== targetCents) {
      changes.push({
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        oldBalance: fromCents(existingCents),
        newBalance: fromCents(targetCents),
      });
    }
  }

  if (changes.length === 0) {
    return [];
  }

  const now = new Date().toISOString();
  const changeById = new Map(changes.map((c) => [c.accountId, c]));

  const current = loadLocalAccounts(userId);
  const updated = current.map((acc) => {
    const change = changeById.get(acc.id);
    if (!change) return acc;
    return {
      ...acc,
      currentBalance: change.newBalance,
      updatedAt: now,
    };
  });
  saveLocalAccounts(userId, updated);
  emitSearchDataChanged();
  return changes;
}
