import { Account } from '../types/account';
import { JournalEntry, JournalLine } from '../types/journal';
import { toCents, fromCents, formatMoney } from './money';

export interface TrialBalanceItem {
  account: Account;
  debit: number;
  credit: number;
}

export type TrialBalanceStage = 'all' | 'unadjusted' | 'adjusted' | 'post-closing';

export interface ClosingEntryPlan {
  canClose: boolean;
  reason?: string;
  targetEquityAccount?: Account;
  temporaryAccountCount: number;
  totalRevenueClosed: number;
  totalExpenseClosed: number;
  netIncomeTransferred: number;
  lines: Omit<JournalLine, 'id'>[];
  description: string;
}

export interface IncomeStatementData {
  revenues: Array<{ account: Account; amount: number }>;
  totalRevenue: number;
  costOfSales: Array<{ account: Account; amount: number }>;
  totalCostOfSales: number;
  grossProfit: number;
  expenses: Array<{ account: Account; amount: number }>;
  totalExpenses: number;
  netIncome: number;
}

export interface BalanceSheetData {
  assets: Array<{ account: Account; amount: number }>;
  totalAssets: number;
  liabilities: Array<{ account: Account; amount: number }>;
  totalLiabilities: number;
  equity: Array<{ account: Account; amount: number }>;
  retainedEarnings: number;
  currentPeriodNetIncome: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  isBalanced: boolean;
  difference: number;
}

/**
 * Permanent (Real) Accounts carry cumulative balances forward across periods.
 * Note: Contra-equity Owner's Draws (3020 / "draw") are optionally closed to capital/retained earnings at year-end.
 */
export function isPermanentAccount(account: Pick<Account, 'type' | 'code' | 'name'>): boolean {
  if (account.type === 'asset' || account.type === 'liability') return true;
  if (account.type === 'equity') {
    const isDraw =
      account.code === '3020' ||
      account.name.toLowerCase().includes('draw') ||
      account.name.toLowerCase().includes('distribution');
    return !isDraw;
  }
  return false;
}

/**
 * Temporary (Nominal) Accounts measure activity for a single period and reset to zero via closing entries.
 */
export function isTemporaryAccount(account: Pick<Account, 'type' | 'code' | 'name'>): boolean {
  return !isPermanentAccount(account);
}

/**
 * Filter journal entries by optional start and end date.
 */
export function filterEntriesByDate(
  entries: JournalEntry[],
  startDate?: string,
  endDate?: string
): JournalEntry[] {
  return entries.filter((e) => {
    if (e.status === 'voided') return false;
    if (startDate && e.entryDate < startDate) return false;
    if (endDate && e.entryDate > endDate) return false;
    return true;
  });
}

function roundMoney(val: number): number {
  return fromCents(toCents(val));
}

/**
 * Compute Trial Balance across all posted entries or for a specific accounting cycle stage.
 * Uses integer-cent arithmetic to prevent floating-point rounding drift.
 * - 'unadjusted': operating + reversing entries only
 * - 'adjusted': operating + reversing + adjusting entries
 * - 'post-closing': operating + reversing + adjusting + closing entries (temporary accounts zero out)
 */
export function computeTrialBalance(
  accounts: Account[],
  entries?: JournalEntry[],
  stage: TrialBalanceStage = 'all'
): { items: TrialBalanceItem[]; totalDebit: number; totalCredit: number; difference: number; isBalanced: boolean } {
  const balanceCentsMap = new Map<string, number>();

  const activeEntries = (entries || []).filter((e) => e.status === 'posted');

  if (entries && (stage !== 'all' || activeEntries.length > 0)) {
    for (const acc of accounts) {
      balanceCentsMap.set(acc.id, 0);
    }

    const stageAllowed = (nature: JournalEntry['entryNature']) => {
      const n = nature || 'operating';
      if (stage === 'all' || stage === 'post-closing') return true;
      if (stage === 'unadjusted') return n === 'operating' || n === 'reversing';
      if (stage === 'adjusted') return n === 'operating' || n === 'reversing' || n === 'adjusting';
      return true;
    };

    for (const entry of activeEntries) {
      if (!stageAllowed(entry.entryNature)) continue;
      for (const line of entry.lines || []) {
        const acc = accounts.find((a) => a.id === line.accountId);
        if (!acc) continue;
        const deltaCents =
          acc.normalBalance === 'debit'
            ? toCents(line.debit) - toCents(line.credit)
            : toCents(line.credit) - toCents(line.debit);
        balanceCentsMap.set(acc.id, (balanceCentsMap.get(acc.id) || 0) + deltaCents);
      }
    }
  } else {
    for (const acc of accounts) {
      balanceCentsMap.set(acc.id, toCents(acc.currentBalance));
    }
  }

  let totalDebitCents = 0;
  let totalCreditCents = 0;

  const items: TrialBalanceItem[] = accounts.map((acc) => {
    const rawCents = balanceCentsMap.get(acc.id) || 0;
    if (acc.normalBalance === 'debit') {
      const debitCents = rawCents >= 0 ? rawCents : 0;
      const creditCents = rawCents < 0 ? Math.abs(rawCents) : 0;
      totalDebitCents += debitCents;
      totalCreditCents += creditCents;
      return {
        account: acc,
        debit: fromCents(debitCents),
        credit: fromCents(creditCents),
      };
    } else {
      const debitCents = rawCents < 0 ? Math.abs(rawCents) : 0;
      const creditCents = rawCents >= 0 ? rawCents : 0;
      totalDebitCents += debitCents;
      totalCreditCents += creditCents;
      return {
        account: acc,
        debit: fromCents(debitCents),
        credit: fromCents(creditCents),
      };
    }
  });

  const differenceCents = Math.abs(totalDebitCents - totalCreditCents);
  const isBalanced = differenceCents === 0;

  return {
    items,
    totalDebit: fromCents(totalDebitCents),
    totalCredit: fromCents(totalCreditCents),
    difference: fromCents(differenceCents),
    isBalanced,
  };
}

/**
 * Build a balanced GAAP Closing Journal Entry that resets all temporary Income, Expense,
 * and Owner's Draws balances into Retained Earnings / Owner's Capital.
 */
export function buildClosingEntryPlan(
  accounts: Account[],
  entries: JournalEntry[],
  periodLabel = 'Current Period'
): ClosingEntryPlan {
  const targetEquity =
    accounts.find((a) => a.code === '3100' && a.status === 'active') ||
    accounts.find((a) => a.name.toLowerCase().includes('retained') && a.status === 'active') ||
    accounts.find((a) => a.type === 'equity' && a.normalBalance === 'credit' && a.status === 'active') ||
    accounts.find((a) => a.type === 'equity');

  if (!targetEquity) {
    return {
      canClose: false,
      reason: 'Create or seed an Equity account (such as 3100 Retained Earnings) before closing.',
      temporaryAccountCount: 0,
      totalRevenueClosed: 0,
      totalExpenseClosed: 0,
      netIncomeTransferred: 0,
      lines: [],
      description: `Period-End Closing Entry — ${periodLabel}`,
    };
  }

  // Evaluate balances including any existing unadjusted/adjusting/closing postings so re-running only closes unclosed temporary amounts
  const tb = computeTrialBalance(accounts, entries, 'post-closing');
  const closingLines: Omit<JournalLine, 'id'>[] = [];
  let order = 0;
  let totalRevenueClosedCents = 0;
  let totalExpenseClosedCents = 0;
  let netClosingCreditCents = 0; // positive = net profit credited to Retained Earnings

  for (const row of tb.items) {
    if (isPermanentAccount(row.account)) continue;
    const netAmountCents = toCents(row.credit) - toCents(row.debit);
    if (netAmountCents === 0) continue;

    if (row.account.type === 'income') {
      totalRevenueClosedCents += Math.max(0, netAmountCents);
    } else if (row.account.type === 'expense') {
      totalExpenseClosedCents += Math.max(0, -netAmountCents);
    }

    // Reverse current balance to bring temporary account to zero
    const closeDebitCents = netAmountCents > 0 ? netAmountCents : 0;
    const closeCreditCents = netAmountCents < 0 ? Math.abs(netAmountCents) : 0;

    closingLines.push({
      accountId: row.account.id,
      accountCode: row.account.code,
      accountName: row.account.name,
      accountType: row.account.type,
      accountRef: `CL-${row.account.code}`,
      lineDescription: `Close ${row.account.name} (${periodLabel})`,
      debit: fromCents(closeDebitCents),
      credit: fromCents(closeCreditCents),
      orderIndex: order++,
    });

    netClosingCreditCents += closeDebitCents - closeCreditCents;
  }

  if (closingLines.length === 0) {
    return {
      canClose: false,
      reason: `All temporary Revenue, Expense, and Draws accounts already have ${formatMoney(0)} balances.`,
      targetEquityAccount: targetEquity,
      temporaryAccountCount: 0,
      totalRevenueClosed: 0,
      totalExpenseClosed: 0,
      netIncomeTransferred: 0,
      lines: [],
      description: `Period-End Closing Entry — ${periodLabel}`,
    };
  }

  if (netClosingCreditCents !== 0) {
    closingLines.push({
      accountId: targetEquity.id,
      accountCode: targetEquity.code,
      accountName: targetEquity.name,
      accountType: targetEquity.type,
      accountRef: `CL-${targetEquity.code}`,
      lineDescription: `Transfer Net ${netClosingCreditCents >= 0 ? 'Income' : 'Loss'} to ${targetEquity.name}`,
      debit: netClosingCreditCents < 0 ? fromCents(Math.abs(netClosingCreditCents)) : 0,
      credit: netClosingCreditCents > 0 ? fromCents(netClosingCreditCents) : 0,
      orderIndex: order++,
    });
  }

  return {
    canClose: closingLines.length >= 2,
    reason: closingLines.length < 2 ? 'Temporary accounts net to zero with fewer than 2 lines.' : undefined,
    targetEquityAccount: targetEquity,
    temporaryAccountCount: closingLines.length - (netClosingCreditCents !== 0 ? 1 : 0),
    totalRevenueClosed: fromCents(totalRevenueClosedCents),
    totalExpenseClosed: fromCents(totalExpenseClosedCents),
    netIncomeTransferred: fromCents(totalRevenueClosedCents - totalExpenseClosedCents),
    lines: closingLines,
    description: `Period-End Closing Entry — ${periodLabel}`,
  };
}

/**
 * Create a reversed double-entry line payload from an adjusting/accrual journal entry.
 */
export function buildReversingEntryPayload(
  sourceEntry: JournalEntry,
  reversalDate: string
): {
  entryNature: 'reversing';
  reversedEntryId: string;
  entryDate: string;
  referenceNumber: string;
  description: string;
  notes: string;
  lines: Omit<JournalLine, 'id'>[];
  currency: string;
} {
  const reversedLines: Omit<JournalLine, 'id'>[] = (sourceEntry.lines || []).map((l, idx) => ({
    accountId: l.accountId,
    accountCode: l.accountCode,
    accountName: l.accountName,
    accountType: l.accountType,
    accountRef: l.accountRef || `RV-${l.accountCode}`,
    lineDescription: `Reversal of ${sourceEntry.entryNumber}${l.lineDescription ? ` · ${l.lineDescription}` : ''}`,
    debit: roundMoney(l.credit || 0),
    credit: roundMoney(l.debit || 0),
    orderIndex: idx,
  }));

  return {
    entryNature: 'reversing',
    reversedEntryId: sourceEntry.id,
    entryDate: reversalDate,
    referenceNumber: `REV-${sourceEntry.entryNumber}`,
    description: `Reversing Entry: ${sourceEntry.description}`,
    notes: `Auto-generated reversal of ${sourceEntry.entryNumber} (${sourceEntry.entryDate}).`,
    lines: reversedLines,
    currency: sourceEntry.currency || 'USD',
  };
}

export interface ComparativeRow {
  account: Account;
  prior: number;
  current: number;
  variance: number;
  pct: number | null;
}

/**
 * Signed balance in integer cents for a single account up to an optional inclusive YYYY-MM-DD date.
 */
function computeAccountCentsMap(
  accounts: Account[],
  entries: JournalEntry[],
  options: { startDate?: string; endDate?: string; excludeClosing?: boolean } = {}
): Map<string, number> {
  const accountById = new Map<string, Account>(accounts.map((a) => [a.id, a]));
  const map = new Map<string, number>();
  for (const acc of accounts) {
    map.set(acc.id, 0);
  }

  for (const entry of entries) {
    if (entry.status !== 'posted') continue;
    if (options.excludeClosing && entry.entryNature === 'closing') continue;
    if (options.startDate && entry.entryDate < options.startDate) continue;
    if (options.endDate && entry.entryDate > options.endDate) continue;

    for (const line of entry.lines || []) {
      const acc = accountById.get(line.accountId);
      if (!acc) continue;
      const dr = toCents(line.debit);
      const cr = toCents(line.credit);
      const delta = acc.normalBalance === 'debit' ? dr - cr : cr - dr;
      map.set(acc.id, (map.get(acc.id) ?? 0) + delta);
    }
  }

  return map;
}

/**
 * Compute Income Statement (Profit & Loss) strictly from posted, non-closing journal entries
 * within optional [startDate, endDate] YYYY-MM-DD bounds.
 */
export function computeIncomeStatementFromEntries(
  accounts: Account[],
  entries: JournalEntry[],
  startDate?: string,
  endDate?: string
): IncomeStatementData {
  const map = computeAccountCentsMap(accounts, entries, {
    startDate,
    endDate,
    excludeClosing: true,
  });

  const revenueAccounts = accounts.filter((a) => a.type === 'income');
  const expenseAccounts = accounts.filter((a) => a.type === 'expense');

  const revenues = revenueAccounts
    .map((a) => ({ account: a, cents: map.get(a.id) ?? 0 }))
    .filter((r) => r.cents !== 0)
    .map((r) => ({ account: r.account, amount: fromCents(r.cents) }));

  const isCogs = (a: Account) =>
    a.code.startsWith('50') ||
    a.name.toLowerCase().includes('cost of') ||
    a.name.toLowerCase().includes('cogs');

  const costOfSales = expenseAccounts
    .filter(isCogs)
    .map((a) => ({ account: a, cents: map.get(a.id) ?? 0 }))
    .filter((c) => c.cents !== 0)
    .map((c) => ({ account: c.account, amount: fromCents(c.cents) }));

  const operatingExpenses = expenseAccounts
    .filter((a) => !isCogs(a))
    .map((a) => ({ account: a, cents: map.get(a.id) ?? 0 }))
    .filter((e) => e.cents !== 0)
    .map((e) => ({ account: e.account, amount: fromCents(e.cents) }));

  const totalRevenueCents = revenues.reduce((sum, r) => sum + toCents(r.amount), 0);
  const totalCostOfSalesCents = costOfSales.reduce((sum, c) => sum + toCents(c.amount), 0);
  const grossProfitCents = totalRevenueCents - totalCostOfSalesCents;
  const totalExpensesCents = operatingExpenses.reduce((sum, e) => sum + toCents(e.amount), 0);
  const netIncomeCents = grossProfitCents - totalExpensesCents;

  return {
    revenues,
    totalRevenue: fromCents(totalRevenueCents),
    costOfSales,
    totalCostOfSales: fromCents(totalCostOfSalesCents),
    grossProfit: fromCents(grossProfitCents),
    expenses: operatingExpenses,
    totalExpenses: fromCents(totalExpensesCents),
    netIncome: fromCents(netIncomeCents),
  };
}

/**
 * Compute Balance Sheet (Assets = Liabilities + Equity) as of an inclusive YYYY-MM-DD date
 * strictly from all posted journal entries dated <= asOfDate.
 * Unclosed temporary income/expense totals up to asOfDate roll cleanly into Retained Earnings/Equity
 * so the accounting equation holds identically before and after closing entries.
 */
export function computeBalanceSheetAsOf(
  accounts: Account[],
  entries: JournalEntry[],
  asOfDate?: string
): BalanceSheetData {
  const map = computeAccountCentsMap(accounts, entries, {
    endDate: asOfDate,
    excludeClosing: false,
  });

  const signedContributionCents = (a: Account): number => {
    const raw = map.get(a.id) ?? 0;
    if (a.type === 'asset') return a.normalBalance === 'debit' ? raw : -raw;
    if (a.type === 'liability' || a.type === 'equity') {
      return a.normalBalance === 'credit' ? raw : -raw;
    }
    return raw;
  };

  const assets = accounts
    .filter((a) => a.type === 'asset')
    .map((a) => ({ account: a, cents: signedContributionCents(a) }))
    .filter((x) => x.cents !== 0)
    .map((x) => ({ account: x.account, amount: fromCents(x.cents) }));

  const liabilities = accounts
    .filter((a) => a.type === 'liability')
    .map((a) => ({ account: a, cents: signedContributionCents(a) }))
    .filter((x) => x.cents !== 0)
    .map((x) => ({ account: x.account, amount: fromCents(x.cents) }));

  const equity = accounts
    .filter((a) => a.type === 'equity')
    .map((a) => ({ account: a, cents: signedContributionCents(a) }))
    .filter((x) => x.cents !== 0)
    .map((x) => ({ account: x.account, amount: fromCents(x.cents) }));

  // Unclosed cumulative income minus expenses through asOfDate (including closing postings cancels closed items to 0)
  let unclosedIncomeCents = 0;
  let unclosedExpenseCents = 0;
  for (const a of accounts) {
    const raw = map.get(a.id) ?? 0;
    if (a.type === 'income') {
      unclosedIncomeCents += a.normalBalance === 'credit' ? raw : -raw;
    } else if (a.type === 'expense') {
      unclosedExpenseCents += a.normalBalance === 'debit' ? raw : -raw;
    }
  }

  const totalAssetsCents = assets.reduce((sum, a) => sum + toCents(a.amount), 0);
  const totalLiabilitiesCents = liabilities.reduce((sum, l) => sum + toCents(l.amount), 0);
  const baseEquityCents = equity.reduce((sum, e) => sum + toCents(e.amount), 0);
  const netIncomeToDateCents = unclosedIncomeCents - unclosedExpenseCents;

  const totalEquityCents = baseEquityCents + netIncomeToDateCents;
  const totalLiabilitiesAndEquityCents = totalLiabilitiesCents + totalEquityCents;
  const differenceCents = Math.abs(totalAssetsCents - totalLiabilitiesAndEquityCents);

  return {
    assets,
    totalAssets: fromCents(totalAssetsCents),
    liabilities,
    totalLiabilities: fromCents(totalLiabilitiesCents),
    equity,
    retainedEarnings: fromCents(baseEquityCents),
    currentPeriodNetIncome: fromCents(netIncomeToDateCents),
    totalEquity: fromCents(totalEquityCents),
    totalLiabilitiesAndEquity: fromCents(totalLiabilitiesAndEquityCents),
    isBalanced: differenceCents === 0,
    difference: fromCents(differenceCents),
  };
}

/**
 * Compute real period-over-period comparisons directly from posted journal entries.
 * - Temporary accounts (income, expense): compare activity within [priorStart, priorEnd] vs [currentStart, currentEnd].
 * - Permanent accounts (asset, liability, equity): compare cumulative balance <= priorEnd vs <= currentEnd.
 */
export function computeComparativePeriodsFromEntries(
  accounts: Account[],
  entries: JournalEntry[],
  currentStart: string,
  currentEnd: string,
  priorStart: string,
  priorEnd: string
): ComparativeRow[] {
  const priorActivityMap = computeAccountCentsMap(accounts, entries, {
    startDate: priorStart,
    endDate: priorEnd,
    excludeClosing: true,
  });
  const currentActivityMap = computeAccountCentsMap(accounts, entries, {
    startDate: currentStart,
    endDate: currentEnd,
    excludeClosing: true,
  });
  const priorBalanceMap = computeAccountCentsMap(accounts, entries, {
    endDate: priorEnd,
    excludeClosing: false,
  });
  const currentBalanceMap = computeAccountCentsMap(accounts, entries, {
    endDate: currentEnd,
    excludeClosing: false,
  });

  const rows: ComparativeRow[] = [];

  for (const acc of accounts) {
    const isFlowAccount = acc.type === 'income' || acc.type === 'expense';
    const priorCents = isFlowAccount
      ? priorActivityMap.get(acc.id) ?? 0
      : priorBalanceMap.get(acc.id) ?? 0;
    const currentCents = isFlowAccount
      ? currentActivityMap.get(acc.id) ?? 0
      : currentBalanceMap.get(acc.id) ?? 0;

    if (priorCents === 0 && currentCents === 0) continue;

    const varianceCents = currentCents - priorCents;
    const pct =
      priorCents !== 0 ? (varianceCents / Math.abs(priorCents)) * 100 : null;

    rows.push({
      account: acc,
      prior: fromCents(priorCents),
      current: fromCents(currentCents),
      variance: fromCents(varianceCents),
      pct,
    });
  }

  return rows;
}

/**
 * Compute Income Statement (Profit & Loss) from cached account balances (legacy / BookWorkspace helper).
 */
export function computeIncomeStatement(
  accounts: Account[]
): IncomeStatementData {
  const revenueAccounts = accounts.filter((a) => a.type === 'income');
  const expenseAccounts = accounts.filter((a) => a.type === 'expense');

  const costOfSales = expenseAccounts
    .filter((a) => a.code.startsWith('50') || a.name.toLowerCase().includes('cost of') || a.name.toLowerCase().includes('cogs'))
    .map((a) => ({ account: a, amount: fromCents(toCents(a.currentBalance)) }));

  const operatingExpenses = expenseAccounts
    .filter((a) => !costOfSales.some((c) => c.account.id === a.id))
    .map((a) => ({ account: a, amount: fromCents(toCents(a.currentBalance)) }));

  const revenues = revenueAccounts.map((a) => ({
    account: a,
    amount: fromCents(toCents(a.currentBalance)),
  }));

  const totalRevenueCents = revenues.reduce((sum, r) => sum + toCents(r.amount), 0);
  const totalCostOfSalesCents = costOfSales.reduce((sum, c) => sum + toCents(c.amount), 0);
  const grossProfitCents = totalRevenueCents - totalCostOfSalesCents;
  const totalExpensesCents = operatingExpenses.reduce((sum, e) => sum + toCents(e.amount), 0);
  const netIncomeCents = grossProfitCents - totalExpensesCents;

  return {
    revenues,
    totalRevenue: fromCents(totalRevenueCents),
    costOfSales,
    totalCostOfSales: fromCents(totalCostOfSalesCents),
    grossProfit: fromCents(grossProfitCents),
    expenses: operatingExpenses,
    totalExpenses: fromCents(totalExpensesCents),
    netIncome: fromCents(netIncomeCents),
  };
}

/**
 * Compute Balance Sheet (Assets = Liabilities + Equity) from cached balances (legacy / BookWorkspace helper).
 */
export function computeBalanceSheet(
  accounts: Account[],
  currentPeriodNetIncome: number
): BalanceSheetData {
  const assetAccounts = accounts.filter((a) => a.type === 'asset');
  const liabilityAccounts = accounts.filter((a) => a.type === 'liability');
  const equityAccounts = accounts.filter((a) => a.type === 'equity');

  const assets = assetAccounts.map((a) => ({ account: a, amount: roundMoney(a.currentBalance) }));
  const liabilities = liabilityAccounts.map((a) => ({ account: a, amount: roundMoney(a.currentBalance) }));
  const equity = equityAccounts.map((a) => ({ account: a, amount: roundMoney(a.currentBalance) }));

  const totalAssetsCents = assets.reduce((sum, a) => sum + toCents(a.amount), 0);
  const totalLiabilitiesCents = liabilities.reduce((sum, l) => sum + toCents(l.amount), 0);
  const baseEquityCents = equity.reduce((sum, e) => sum + toCents(e.amount), 0);
  const netIncomeCents = toCents(currentPeriodNetIncome);

  const totalEquityCents = baseEquityCents + netIncomeCents;
  const totalLiabilitiesAndEquityCents = totalLiabilitiesCents + totalEquityCents;

  const differenceCents = Math.abs(totalAssetsCents - totalLiabilitiesAndEquityCents);
  const isBalanced = differenceCents === 0;

  return {
    assets,
    totalAssets: fromCents(totalAssetsCents),
    liabilities,
    totalLiabilities: fromCents(totalLiabilitiesCents),
    equity,
    retainedEarnings: fromCents(baseEquityCents),
    currentPeriodNetIncome: fromCents(netIncomeCents),
    totalEquity: fromCents(totalEquityCents),
    totalLiabilitiesAndEquity: fromCents(totalLiabilitiesAndEquityCents),
    isBalanced,
    difference: fromCents(differenceCents),
  };
}
