import { Account } from '../types/account';
import { JournalEntry } from '../types/journal';
import { formatMoney, fromCents, toCents } from './money';
import {
  formatLocalDateISO,
  getCurrentMonthBounds,
  getCurrentYearBounds,
} from './dates';
import { getFiscalYearStartMonth } from './userPreferences';
import { TranslationKey } from '../locales/translations';

export type HealthPeriod = 'this-month' | 'last-3-months' | 'this-year' | 'all-time';
export type MetricStatus = 'good' | 'ok' | 'watch' | 'no-data';
export type OverallHealthStatus =
  | 'healthy'
  | 'needs-attention'
  | 'at-risk'
  | 'insufficient-data';

export interface HealthMetricResult {
  id: 'liquidity' | 'debtLoad' | 'profitMargin' | 'cashRunway';
  value: number | null;
  displayValue: string;
  gaugePercent: number;
  status: MetricStatus;
  plainMeaning: string;
  formula: string;
  suggestion: string | null;
}

export interface FinancialHealthReport {
  period: HealthPeriod;
  hasCashAccounts: boolean;
  hasReceivableAccounts: boolean;
  cashCents: number;
  receivableCents: number;
  shortTermLiabilityCents: number;
  totalAssetCents: number;
  totalLiabilityCents: number;
  periodIncomeCents: number;
  periodExpenseCents: number;
  periodNetIncomeCents: number;
  periodEntriesCount: number;
  metrics: {
    liquidity: HealthMetricResult;
    debtLoad: HealthMetricResult;
    profitMargin: HealthMetricResult;
    cashRunway: HealthMetricResult;
  };
  metricsWithData: number;
  overallStatus: OverallHealthStatus;
  checklist: string[];
}

export interface ComputeHealthOptions {
  currency?: string;
  referenceDate?: Date;
  fiscalYearStartMonth?: number;
  translate?: (key: TranslationKey) => string;
}

const DEFAULT_TRANSLATIONS: Partial<Record<TranslationKey, string>> = {
  'health.noShortTermDebts': 'No short-term debts',
  'health.negativeCashMsg':
    'Cash is negative ({amount}). Cover the overdraft before new spending.',
  'health.negativeCashAction':
    'Review cash deposits and pause non-essential payments until cash returns positive.',
  'health.monthsUnit': '{months} mo',
  'health.checklistTagCash': 'Tag at least one Cash / Bank account in Accounts.',
  'health.checklistRecordIncome':
    'Record at least one income entry to measure profit margin.',
  'health.checklistRecordExpense':
    'Record an expense entry to estimate monthly cash runway.',
  'health.checklistAddBalances':
    'Add asset or liability transactions to measure debt load.',
  'health.liquidityFormulaLabel': 'Formula: (Cash + Receivables) ÷ Short-term liabilities',
  'health.liquidityTagCashMeaning': 'Tag your cash or bank accounts to check short-term bill coverage.',
  'health.liquidityTagCashAction': 'Open Accounts and set your checking/cash account subtype to Cash / Bank.',
  'health.liquidityRecordBillsMeaning': 'Record cash or short-term bills to measure liquidity.',
  'health.liquidityGoodMeaning': 'You have {ratio}x enough cash and receivables to cover bills due soon.',
  'health.liquidityOkMeaning': 'Cash and receivables cover upcoming bills ({ratio}x), with a modest cushion.',
  'health.liquidityWatchMeaning': 'Cash and receivables ({ratio}x) are lower than your short-term bills.',
  'health.liquidityWatchAction': 'Follow up on overdue customer invoices or defer non-urgent vendor bills.',
  'health.debtFormulaLabel': 'Formula: Total liabilities ÷ Total assets',
  'health.debtNoDataMeaning': 'Record assets or liabilities to measure how much of the business is debt-funded.',
  'health.debtNegativeAssetsMeaning': 'You owe {liabilities} while total assets are {assets}.',
  'health.debtNoPositiveAssetsMeaning': 'Record positive asset balances to evaluate debt load.',
  'health.debtNegativeAssetsAction': 'Build cash reserves or pay down debt before taking on new obligations.',
  'health.debtGoodMeaning': 'Debt equals {pct}% of what you own, keeping leverage low.',
  'health.debtOkMeaning': 'Debt equals {pct}% of total assets — manageable, keep an eye on new borrowing.',
  'health.debtWatchMeaning': 'Debt equals {pct}% of total assets, which is above the 60% comfort threshold.',
  'health.debtWatchAction': 'Prioritize paying down high-interest loans or credit cards before adding debt.',
  'health.marginFormulaLabel': 'Formula: (Period income − Period expenses) ÷ Period income',
  'health.marginNoIncomeMeaning': 'No income recorded in this period yet.',
  'health.marginGoodMeaning': 'You kept {pct}% of income as profit after expenses.',
  'health.marginOkMeaning': 'Margin is {pct}% — profitable, though below the 15% target.',
  'health.marginWatchMeaning': 'Expenses exceeded income by {pct}% in this period.',
  'health.marginWatchAction': 'Review top expense categories in Reports or raise pricing on low-margin work.',
  'health.runwayFormulaLabel': 'Formula: Cash ÷ Average monthly expenses (up to 3 months)',
  'health.runwayFormulaMonths': '{cash} ÷ {avgExpense}/mo ({months}-month avg)',
  'health.runwayTagCashMeaning': 'Tag your cash accounts to estimate how long your cash will last.',
  'health.runwayTagCashAction': 'Open Accounts and set your cash/bank account subtype to Cash / Bank.',
  'health.runwayNoExpenseMeaning': 'Record recent expenses to estimate monthly cash runway.',
  'health.runwayGoodMeaning': 'At {avgExpense}/mo, cash covers about {months} months of expenses.',
  'health.runwayOkMeaning': 'Cash covers about {months} months of spending — aim for 6+ months.',
  'health.runwayWatchMeaning': 'Cash covers less than 3 months ({months} mo) at current spending.',
  'health.runwayWatchAction': 'Trim recurring overhead or collect unpaid receivables to extend your cash cushion.',
};

function defaultTranslate(key: TranslationKey): string {
  return DEFAULT_TRANSLATIONS[key] ?? key;
}

/**
 * Signed balance contribution in cents for an account within its category:
 * - For asset accounts: debit-normal adds, credit-normal (contra-asset) subtracts.
 * - For liability accounts: credit-normal adds, debit-normal subtracts.
 * Never calls Math.abs on balances so overdrawn cash / negative balances stay negative.
 */
export function signedAssetCents(acc: Account): number {
  const c = toCents(acc.currentBalance);
  return acc.normalBalance === 'debit' ? c : -c;
}

export function signedLiabilityCents(acc: Account): number {
  const c = toCents(acc.currentBalance);
  return acc.normalBalance === 'credit' ? c : -c;
}

/**
 * Compute inclusive YYYY-MM-DD date bounds for a dashboard / health period.
 */
export function getHealthPeriodBounds(
  period: HealthPeriod,
  referenceDate: Date = new Date(),
  fiscalStartMonth: number = getFiscalYearStartMonth()
): { start: string; end: string } | null {
  if (period === 'all-time') return null;
  if (period === 'this-month') return getCurrentMonthBounds(referenceDate);
  if (period === 'this-year') return getCurrentYearBounds(referenceDate, fiscalStartMonth);

  // 'last-3-months': 1st of month 2 months ago through end of current month
  const start = formatLocalDateISO(
    new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 2, 1)
  );
  const { end } = getCurrentMonthBounds(referenceDate);
  return { start, end };
}

/**
 * Filter posted, non-closing entries within a period and sum signed period income & expenses.
 */
export function computePeriodIncomeExpense(
  accounts: Account[],
  entries: JournalEntry[],
  period: HealthPeriod,
  referenceDate: Date = new Date(),
  fiscalStartMonth: number = getFiscalYearStartMonth()
): {
  periodEntries: JournalEntry[];
  incomeCents: number;
  expenseCents: number;
  netIncomeCents: number;
} {
  const bounds = getHealthPeriodBounds(period, referenceDate, fiscalStartMonth);
  const accountById = new Map<string, Account>(accounts.map((a) => [a.id, a]));

  const periodEntries = entries.filter((e) => {
    if (e.status !== 'posted') return false;
    if (e.entryNature === 'closing') return false;
    if (bounds) {
      if (e.entryDate < bounds.start || e.entryDate > bounds.end) return false;
    }
    return true;
  });

  let incomeCents = 0;
  let expenseCents = 0;

  for (const entry of periodEntries) {
    for (const line of entry.lines || []) {
      const acc = accountById.get(line.accountId);
      const accType = acc?.type ?? line.accountType;
      const debitCents = toCents(line.debit);
      const creditCents = toCents(line.credit);
      if (accType === 'income') {
        incomeCents += creditCents - debitCents;
      } else if (accType === 'expense') {
        expenseCents += debitCents - creditCents;
      }
    }
  }

  return {
    periodEntries,
    incomeCents,
    expenseCents,
    netIncomeCents: incomeCents - expenseCents,
  };
}

/**
 * Pure financial health calculator built strictly from account subtypes, signed balances,
 * and posted journal entries (never hardcoded placeholders or Math.abs on balances).
 *
 * Unit-test-style examples:
 *
 * 1) Healthy business:
 *    - Cash (subtype 'cash'): $12,000; Receivables (subtype 'receivable'): $3,000;
 *      Short-term liabilities (subtype 'payable'): $5,000; Total assets: $25,000; Total liabilities: $5,000;
 *      Period entries: $10,000 income, $6,000 expenses over 3 months ($2,000/mo avg).
 *    - Liquidity = (12000 + 3000) / 5000 = 3.0 -> 'good'
 *    - Debt load = 5000 / 25000 = 0.2 -> 'good'
 *    - Profit margin = (10000 - 6000) / 10000 = 40% -> 'good'
 *    - Cash runway = 12000 / 2000 = 6.0 months -> 'good'
 *    - overallStatus === 'healthy'
 *
 * 2) Negative cash:
 *    - Cash (subtype 'cash'): -$500; Receivables: $2,000; Payable: $1,000;
 *    - Negative cash forces liquidity.status === 'watch' and cashRunway.status === 'watch'
 *      with an explicit negative-cash warning, and overallStatus === 'at-risk' (if >= 3 metrics have data).
 *
 * 3) Insufficient data (< 3 metrics):
 *    - Cash: $5,000, Payable: $0, Total Assets: $5,000, Liabilities: $0, Income: $0, Expenses: $0
 *    - Liquidity -> 'good' ("No short-term debts"), Debt load -> 'good' (0%), Profit margin -> 'no-data', Cash runway -> 'no-data'
 *    - metricsWithData === 2 (< 3) -> overallStatus === 'insufficient-data' ("Not enough data yet") + checklist.
 *
 * 4) No cash subtype tagged:
 *    - All asset accounts have subtype 'other' (even if code starts with '1010')
 *    - hasCashAccounts === false; liquidity.status === 'no-data', cashRunway.status === 'no-data'.
 */
export function computeFinancialHealth(
  accounts: Account[],
  entries: JournalEntry[],
  period: HealthPeriod,
  options: ComputeHealthOptions = {}
): FinancialHealthReport {
  const currency = options.currency || 'USD';
  const refDate = options.referenceDate || new Date();
  const tr = options.translate || defaultTranslate;

  // Identify cash, receivables, and short-term liabilities strictly via account.subtype
  const cashAccounts = accounts.filter((a) => a.subtype === 'cash');
  const receivableAccounts = accounts.filter((a) => a.subtype === 'receivable');
  const shortTermLiabilityAccounts = accounts.filter((a) => a.subtype === 'payable');

  const hasCashAccounts = cashAccounts.length > 0;
  const hasReceivableAccounts = receivableAccounts.length > 0;

  const cashCents = cashAccounts.reduce((sum, a) => sum + signedAssetCents(a), 0);
  const receivableCents = receivableAccounts.reduce((sum, a) => sum + signedAssetCents(a), 0);
  const shortTermLiabilityCents = shortTermLiabilityAccounts.reduce(
    (sum, a) => sum + signedLiabilityCents(a),
    0
  );

  const totalAssetCents = accounts
    .filter((a) => a.type === 'asset')
    .reduce((sum, a) => sum + signedAssetCents(a), 0);

  const totalLiabilityCents = accounts
    .filter((a) => a.type === 'liability')
    .reduce((sum, a) => sum + signedLiabilityCents(a), 0);

  const {
    periodEntries,
    incomeCents: periodIncomeCents,
    expenseCents: periodExpenseCents,
    netIncomeCents: periodNetIncomeCents,
  } = computePeriodIncomeExpense(
    accounts,
    entries,
    period,
    refDate,
    options.fiscalYearStartMonth
  );

  const cashFormatted = formatMoney(fromCents(cashCents), currency);
  const receivableFormatted = formatMoney(fromCents(receivableCents), currency);
  const shortTermLiabFormatted = formatMoney(fromCents(shortTermLiabilityCents), currency);
  const assetsFormatted = formatMoney(fromCents(totalAssetCents), currency);
  const liabFormatted = formatMoney(fromCents(totalLiabilityCents), currency);
  const incomeFormatted = formatMoney(fromCents(periodIncomeCents), currency);
  const expenseFormatted = formatMoney(fromCents(periodExpenseCents), currency);

  // 1. Liquidity = (cash + receivables) / short-term liabilities
  let liquidity: HealthMetricResult;
  const liquidityFormula = `(${cashFormatted} + ${receivableFormatted}) ÷ ${shortTermLiabFormatted}`;

  if (!hasCashAccounts) {
    liquidity = {
      id: 'liquidity',
      value: null,
      displayValue: '—',
      gaugePercent: 0,
      status: 'no-data',
      plainMeaning: tr('health.liquidityTagCashMeaning'),
      formula: tr('health.liquidityFormulaLabel'),
      suggestion: tr('health.liquidityTagCashAction'),
    };
  } else if (cashCents < 0) {
    const ratio =
      shortTermLiabilityCents > 0
        ? (cashCents + receivableCents) / shortTermLiabilityCents
        : null;
    const rounded = ratio !== null ? Math.round(ratio * 100) / 100 : null;
    liquidity = {
      id: 'liquidity',
      value: rounded,
      displayValue: rounded !== null ? `${rounded.toFixed(2)}x` : cashFormatted,
      gaugePercent: 8,
      status: 'watch',
      plainMeaning: tr('health.negativeCashMsg').replace('{amount}', cashFormatted),
      formula: liquidityFormula,
      suggestion: tr('health.negativeCashAction'),
    };
  } else if (shortTermLiabilityCents <= 0) {
    if (cashCents > 0 || receivableCents > 0) {
      liquidity = {
        id: 'liquidity',
        value: null,
        displayValue: tr('health.noShortTermDebts'),
        gaugePercent: 100,
        status: 'good',
        plainMeaning: tr('health.noShortTermDebts'),
        formula: liquidityFormula,
        suggestion: null,
      };
    } else {
      liquidity = {
        id: 'liquidity',
        value: null,
        displayValue: '—',
        gaugePercent: 0,
        status: 'no-data',
        plainMeaning: tr('health.liquidityRecordBillsMeaning'),
        formula: liquidityFormula,
        suggestion: null,
      };
    }
  } else {
    const ratio = (cashCents + receivableCents) / shortTermLiabilityCents;
    const rounded = Math.round(ratio * 100) / 100;
    const status: MetricStatus = ratio >= 1.5 ? 'good' : ratio >= 1.0 ? 'ok' : 'watch';
    const gaugePercent = Math.max(0, Math.min(100, Math.round((ratio / 2.5) * 100)));
    liquidity = {
      id: 'liquidity',
      value: rounded,
      displayValue: `${rounded.toFixed(2)}x`,
      gaugePercent,
      status,
      plainMeaning:
        status === 'good'
          ? tr('health.liquidityGoodMeaning').replace('{ratio}', rounded.toFixed(2))
          : status === 'ok'
            ? tr('health.liquidityOkMeaning').replace('{ratio}', rounded.toFixed(2))
            : tr('health.liquidityWatchMeaning').replace('{ratio}', rounded.toFixed(2)),
      formula: liquidityFormula,
      suggestion: status === 'watch' ? tr('health.liquidityWatchAction') : null,
    };
  }

  // 2. Debt load = total liabilities / total assets
  let debtLoad: HealthMetricResult;
  const debtFormula = `${liabFormatted} ÷ ${assetsFormatted}`;

  if (totalAssetCents === 0 && totalLiabilityCents === 0) {
    debtLoad = {
      id: 'debtLoad',
      value: null,
      displayValue: '—',
      gaugePercent: 0,
      status: 'no-data',
      plainMeaning: tr('health.debtNoDataMeaning'),
      formula: tr('health.debtFormulaLabel'),
      suggestion: null,
    };
  } else if (totalAssetCents <= 0) {
    debtLoad = {
      id: 'debtLoad',
      value: null,
      displayValue: '—',
      gaugePercent: 100,
      status: totalLiabilityCents > 0 ? 'watch' : 'no-data',
      plainMeaning:
        totalLiabilityCents > 0
          ? tr('health.debtNegativeAssetsMeaning')
              .replace('{liabilities}', liabFormatted)
              .replace('{assets}', assetsFormatted)
          : tr('health.debtNoPositiveAssetsMeaning'),
      formula: debtFormula,
      suggestion: totalLiabilityCents > 0 ? tr('health.debtNegativeAssetsAction') : null,
    };
  } else {
    const ratio = totalLiabilityCents / totalAssetCents;
    const roundedRatio = Math.round(ratio * 1000) / 1000;
    const pct = (ratio * 100).toFixed(1);
    const status: MetricStatus = ratio <= 0.4 ? 'good' : ratio <= 0.6 ? 'ok' : 'watch';
    const gaugePercent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    debtLoad = {
      id: 'debtLoad',
      value: roundedRatio,
      displayValue: `${pct}%`,
      gaugePercent,
      status,
      plainMeaning:
        status === 'good'
          ? tr('health.debtGoodMeaning').replace('{pct}', pct)
          : status === 'ok'
            ? tr('health.debtOkMeaning').replace('{pct}', pct)
            : tr('health.debtWatchMeaning').replace('{pct}', pct),
      formula: debtFormula,
      suggestion: status === 'watch' ? tr('health.debtWatchAction') : null,
    };
  }

  // 3. Profit margin (period) = (income - expenses) / income
  let profitMargin: HealthMetricResult;
  const marginFormula = `(${incomeFormatted} − ${expenseFormatted}) ÷ ${incomeFormatted}`;

  if (periodIncomeCents <= 0) {
    profitMargin = {
      id: 'profitMargin',
      value: null,
      displayValue: '—',
      gaugePercent: 0,
      status: 'no-data',
      plainMeaning: tr('health.marginNoIncomeMeaning'),
      formula: tr('health.marginFormulaLabel'),
      suggestion: null,
    };
  } else {
    const marginPct = ((periodIncomeCents - periodExpenseCents) / periodIncomeCents) * 100;
    const roundedPct = Math.round(marginPct * 10) / 10;
    const status: MetricStatus = marginPct >= 15 ? 'good' : marginPct >= 0 ? 'ok' : 'watch';
    const gaugePercent = Math.max(0, Math.min(100, Math.round(marginPct)));
    profitMargin = {
      id: 'profitMargin',
      value: roundedPct,
      displayValue: `${roundedPct.toFixed(1)}%`,
      gaugePercent,
      status,
      plainMeaning:
        status === 'good'
          ? tr('health.marginGoodMeaning').replace('{pct}', roundedPct.toFixed(1))
          : status === 'ok'
            ? tr('health.marginOkMeaning').replace('{pct}', roundedPct.toFixed(1))
            : tr('health.marginWatchMeaning').replace('{pct}', Math.abs(roundedPct).toFixed(1)),
      formula: marginFormula,
      suggestion: status === 'watch' ? tr('health.marginWatchAction') : null,
    };
  }

  // 4. Cash runway (months) = cash / avg monthly expenses over last 3 months (or fewer if books are younger)
  let cashRunway: HealthMetricResult;
  const currentBounds = getCurrentMonthBounds(refDate);
  const threeMonthsAgoStart = formatLocalDateISO(
    new Date(refDate.getFullYear(), refDate.getMonth() - 2, 1)
  );
  const postedNonClosing = entries.filter(
    (e) => e.status === 'posted' && e.entryNature !== 'closing'
  );

  // Determine how many months old the books are (capped at 1..3)
  let earliestEntryDate: string | null = null;
  for (const entry of postedNonClosing) {
    if (entry.entryDate <= currentBounds.end) {
      if (!earliestEntryDate || entry.entryDate < earliestEntryDate) {
        earliestEntryDate = entry.entryDate;
      }
    }
  }

  let monthsWindow = 1;
  if (earliestEntryDate) {
    const startYear = parseInt(earliestEntryDate.slice(0, 4), 10);
    const startMonth = parseInt(earliestEntryDate.slice(5, 7), 10);
    const refYear = refDate.getFullYear();
    const refMonth = refDate.getMonth() + 1;
    if (Number.isFinite(startYear) && Number.isFinite(startMonth)) {
      const span = (refYear - startYear) * 12 + (refMonth - startMonth) + 1;
      monthsWindow = Math.max(1, Math.min(3, span));
    }
  }

  const accountById = new Map<string, Account>(accounts.map((a) => [a.id, a]));
  let recentExpenseCents = 0;
  for (const entry of postedNonClosing) {
    if (entry.entryDate < threeMonthsAgoStart || entry.entryDate > currentBounds.end) {
      continue;
    }
    for (const line of entry.lines || []) {
      const acc = accountById.get(line.accountId);
      const accType = acc?.type ?? line.accountType;
      if (accType === 'expense') {
        recentExpenseCents += toCents(line.debit) - toCents(line.credit);
      }
    }
  }

  const avgMonthlyExpenseCents = Math.round(recentExpenseCents / monthsWindow);
  const avgExpenseFormatted = formatMoney(fromCents(avgMonthlyExpenseCents), currency);
  const runwayFormula = tr('health.runwayFormulaMonths')
    .replace('{cash}', cashFormatted)
    .replace('{avgExpense}', avgExpenseFormatted)
    .replace('{months}', String(monthsWindow));

  if (!hasCashAccounts) {
    cashRunway = {
      id: 'cashRunway',
      value: null,
      displayValue: '—',
      gaugePercent: 0,
      status: 'no-data',
      plainMeaning: tr('health.runwayTagCashMeaning'),
      formula: tr('health.runwayFormulaLabel'),
      suggestion: tr('health.runwayTagCashAction'),
    };
  } else if (cashCents < 0) {
    cashRunway = {
      id: 'cashRunway',
      value: 0,
      displayValue: tr('health.monthsUnit').replace('{months}', '0.0'),
      gaugePercent: 0,
      status: 'watch',
      plainMeaning: tr('health.negativeCashMsg').replace('{amount}', cashFormatted),
      formula: runwayFormula,
      suggestion: tr('health.negativeCashAction'),
    };
  } else if (avgMonthlyExpenseCents <= 0) {
    cashRunway = {
      id: 'cashRunway',
      value: null,
      displayValue: '—',
      gaugePercent: 0,
      status: 'no-data',
      plainMeaning: tr('health.runwayNoExpenseMeaning'),
      formula: runwayFormula,
      suggestion: null,
    };
  } else {
    const months = cashCents / avgMonthlyExpenseCents;
    const roundedMonths = Math.round(months * 10) / 10;
    const status: MetricStatus = months >= 6 ? 'good' : months >= 3 ? 'ok' : 'watch';
    const gaugePercent = Math.max(0, Math.min(100, Math.round((months / 12) * 100)));
    cashRunway = {
      id: 'cashRunway',
      value: roundedMonths,
      displayValue: tr('health.monthsUnit').replace('{months}', roundedMonths.toFixed(1)),
      gaugePercent,
      status,
      plainMeaning:
        status === 'good'
          ? tr('health.runwayGoodMeaning')
              .replace('{avgExpense}', avgExpenseFormatted)
              .replace('{months}', roundedMonths.toFixed(1))
          : status === 'ok'
            ? tr('health.runwayOkMeaning').replace('{months}', roundedMonths.toFixed(1))
            : tr('health.runwayWatchMeaning').replace('{months}', roundedMonths.toFixed(1)),
      formula: runwayFormula,
      suggestion: status === 'watch' ? tr('health.runwayWatchAction') : null,
    };
  }

  const allMetrics = [liquidity, debtLoad, profitMargin, cashRunway];
  const metricsWithData = allMetrics.filter((m) => m.status !== 'no-data').length;

  const checklist: string[] = [];
  if (!hasCashAccounts) {
    checklist.push(tr('health.checklistTagCash'));
  }
  if (debtLoad.status === 'no-data') {
    checklist.push(tr('health.checklistAddBalances'));
  }
  if (profitMargin.status === 'no-data') {
    checklist.push(tr('health.checklistRecordIncome'));
  }
  if (cashRunway.status === 'no-data') {
    checklist.push(tr('health.checklistRecordExpense'));
  }

  let overallStatus: OverallHealthStatus;
  if (metricsWithData < 3) {
    overallStatus = 'insufficient-data';
  } else {
    const watchCount = allMetrics.filter((m) => m.status === 'watch').length;
    const okCount = allMetrics.filter((m) => m.status === 'ok').length;
    if ((hasCashAccounts && cashCents < 0) || watchCount >= 2) {
      overallStatus = 'at-risk';
    } else if (watchCount === 1 || okCount >= 1) {
      overallStatus = 'needs-attention';
    } else {
      overallStatus = 'healthy';
    }
  }

  return {
    period,
    hasCashAccounts,
    hasReceivableAccounts,
    cashCents,
    receivableCents,
    shortTermLiabilityCents,
    totalAssetCents,
    totalLiabilityCents,
    periodIncomeCents,
    periodExpenseCents,
    periodNetIncomeCents,
    periodEntriesCount: periodEntries.length,
    metrics: {
      liquidity,
      debtLoad,
      profitMargin,
      cashRunway,
    },
    metricsWithData,
    overallStatus,
    checklist,
  };
}
