import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import {
  BarChart3,
  PieChart as PieChartIcon,
  Layers,
  Scale,
  ArrowUpRight,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';
import { Account, AccountType } from '../../types/account';
import { JournalEntry } from '../../types/journal';
import { Link } from 'react-router-dom';
import { EmptyState } from '../common/EmptyState';
import {
  formatMoney,
  fromCents,
  toCents,
  usePreferredCurrency,
} from '../../utils/money';
import {
  HealthPeriod,
  getHealthPeriodBounds,
  signedAssetCents,
  signedLiabilityCents,
} from '../../utils/financialHealth';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useFiscalYearStartMonth } from '../../utils/userPreferences';

interface LiquidGlassChartsProps {
  accounts: Account[];
  entries: JournalEntry[];
  period: HealthPeriod;
  currency?: string;
}

type ChartViewMode = 'categories' | 'allocation' | 'top_accounts';

const CATEGORY_COLORS: Record<AccountType, { solid: string }> = {
  asset: { solid: '#38bdf8' },
  liability: { solid: '#fbbf24' },
  equity: { solid: '#818cf8' },
  income: { solid: '#34d399' },
  expense: { solid: '#f43f5e' },
};

function signedBalanceCents(acc: Account): number {
  const c = toCents(acc.currentBalance);
  return c;
}

export const LiquidGlassCharts: React.FC<LiquidGlassChartsProps> = ({
  accounts,
  entries,
  period,
  currency,
}) => {
  const { appearance } = useTheme();
  const { t } = useLanguage();
  const [preferredCurrency] = usePreferredCurrency();
  const activeCurrency = currency || preferredCurrency;
  const [viewMode, setViewMode] = useState<ChartViewMode>('categories');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<AccountType | 'all'>('all');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [fiscalYearStartMonth] = useFiscalYearStartMonth();
  const accentHex = appearance.accentColor || '#f7931e';

  const periodBounds = useMemo(
    () => getHealthPeriodBounds(period, undefined, fiscalYearStartMonth),
    [period, fiscalYearStartMonth]
  );

  // Filter posted, non-closing entries within selected period
  const periodEntries = useMemo(() => {
    return entries.filter((e) => {
      if (e.status !== 'posted' || e.entryNature === 'closing') return false;
      if (periodBounds) {
        if (e.entryDate < periodBounds.start || e.entryDate > periodBounds.end) return false;
      }
      return true;
    });
  }, [entries, periodBounds]);

  // Signed activity totals by account type for the selected period (from entries)
  const { categoryData, periodIncome, periodExpense, periodNet } = useMemo(() => {
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    const netByTypeCents: Record<AccountType, number> = {
      asset: 0,
      liability: 0,
      equity: 0,
      income: 0,
      expense: 0,
    };
    const countByType: Record<AccountType, number> = {
      asset: 0,
      liability: 0,
      equity: 0,
      income: 0,
      expense: 0,
    };

    for (const acc of accounts) {
      if (acc.status === 'active') {
        countByType[acc.type] += 1;
      }
    }

    for (const entry of periodEntries) {
      for (const line of entry.lines || []) {
        const acc = accountById.get(line.accountId);
        const type = acc?.type ?? line.accountType ?? 'expense';
        const dr = toCents(line.debit);
        const cr = toCents(line.credit);
        const normal = acc?.normalBalance ?? (type === 'asset' || type === 'expense' ? 'debit' : 'credit');
        netByTypeCents[type] += normal === 'debit' ? dr - cr : cr - dr;
      }
    }

    const typeLabels: Record<AccountType, string> = {
      asset: t('accountType.asset'),
      liability: t('accountType.liability'),
      equity: t('accountType.equity'),
      income: t('accountType.income'),
      expense: t('accountType.expense'),
    };

    const data = (['income', 'expense', 'asset', 'liability', 'equity'] as AccountType[]).map(
      (type) => ({
        type,
        name: typeLabels[type],
        balance: fromCents(netByTypeCents[type]),
        count: countByType[type],
        color: CATEGORY_COLORS[type].solid,
      })
    );

    const inc = fromCents(netByTypeCents.income);
    const exp = fromCents(netByTypeCents.expense);
    return {
      categoryData: data,
      periodIncome: inc,
      periodExpense: exp,
      periodNet: fromCents(netByTypeCents.income - netByTypeCents.expense),
    };
  }, [accounts, periodEntries, t]);

  // Signed balance totals for Balance Mix (from entries via synced balances; never Math.abs)
  const { totalAssets, netPosition, debtToAssetRatio, capitalStructureData } =
    useMemo(() => {
      const assetCents = accounts
        .filter((a) => a.type === 'asset')
        .reduce((sum, a) => sum + signedAssetCents(a), 0);
      const liabilityCents = accounts
        .filter((a) => a.type === 'liability')
        .reduce((sum, a) => sum + signedLiabilityCents(a), 0);
      const equityCents = accounts
        .filter((a) => a.type === 'equity')
        .reduce(
          (sum, a) =>
            sum + (a.normalBalance === 'credit' ? toCents(a.currentBalance) : -toCents(a.currentBalance)),
          0
        );

      const assets = fromCents(assetCents);
      const liabilities = fromCents(liabilityCents);
      const equity = fromCents(equityCents);

      const positiveParts = [
        {
          name: t('charts.totalAssets'),
          value: Math.max(0, assets),
          rawValue: assets,
          color: '#38bdf8',
          type: 'asset',
        },
        {
          name: t('charts.totalLiabilities'),
          value: Math.max(0, liabilities),
          rawValue: liabilities,
          color: '#fbbf24',
          type: 'liability',
        },
        {
          name: t('accountType.equity'),
          value: Math.max(0, equity),
          rawValue: equity,
          color: '#818cf8',
          type: 'equity',
        },
      ].filter((item) => item.value > 0);

      const total = positiveParts.reduce((s, p) => s + p.value, 0);

      return {
        totalAssets: assets,
        totalLiabilities: liabilities,
        netPosition: fromCents(assetCents - liabilityCents),
        debtToAssetRatio: assetCents > 0 ? (liabilityCents / assetCents) * 100 : null,
        capitalStructureData: positiveParts.map((item) => ({
          ...item,
          percent: total > 0 ? (item.value / total) * 100 : 0,
        })),
      };
    }, [accounts, t]);

  // Top Individual Accounts by signed period activity (or balance if showing permanent)
  const topAccountsData = useMemo(() => {
    let pool = accounts.filter((a) => a.status === 'active');
    if (selectedTypeFilter !== 'all') {
      pool = pool.filter((a) => a.type === selectedTypeFilter);
    }
    return pool
      .filter((a) => toCents(a.currentBalance) !== 0)
      .sort((a, b) => Math.abs(toCents(b.currentBalance)) - Math.abs(toCents(a.currentBalance)))
      .slice(0, 8)
      .map((a) => ({
        code: a.code,
        name: a.name.length > 20 ? a.name.slice(0, 18) + '…' : a.name,
        fullName: a.name,
        balance: fromCents(signedBalanceCents(a)),
        type: a.type,
        normalBalance: a.normalBalance,
        color: CATEGORY_COLORS[a.type].solid,
      }));
  }, [accounts, selectedTypeFilter]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const renderCustomTooltip = (props: any) => {
    const { active, payload, label } = props;
    if (!active || !payload || !payload.length) return null;
    const item = payload[0];
    const data = item.payload;
    const val = Number(data?.rawValue ?? item.value ?? 0);
    const displayName = data?.fullName || data?.name || String(label ?? '');

    return (
      <div className="neo-card p-3.5 text-xs space-y-1.5 min-w-[200px]">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: item.color || '#38bdf8' }}
            />
            <span className="font-bold text-slate-900 dark:text-white truncate max-w-[150px]">
              {displayName}
            </span>
          </div>
          {data?.code && (
            <span className="font-mono text-xs text-slate-500">#{data.code}</span>
          )}
        </div>

        <div className="flex items-baseline justify-between pt-0.5">
          <span className="text-slate-500 text-xs">{t('common.amount')}:</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white text-sm tabular-nums">
            {formatMoney(val, activeCurrency)}
          </span>
        </div>

        {data?.percent !== undefined && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>%</span>
            <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
              {data.percent.toFixed(1)}%
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="neo-card p-5 sm:p-6 space-y-5">
      {/* Top Header & Chart Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-600 flex items-center justify-center text-white shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold font-display text-slate-900 dark:text-white tracking-tight">
              {t('charts.title')}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
            {t('charts.subtitle')}
          </p>
        </div>

        {/* View Mode Switcher */}
        <div className="neo-inset p-1 flex flex-wrap items-center gap-1 w-fit">
          <button
            type="button"
            onClick={() => setViewMode('categories')}
            className={`inline-flex items-center space-x-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold transition-all ${
              viewMode === 'categories'
                ? 'neo-btn-primary'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t('charts.categories')}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('allocation')}
            className={`inline-flex items-center space-x-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold transition-all ${
              viewMode === 'allocation'
                ? 'neo-btn-primary'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <PieChartIcon className="w-3.5 h-3.5" />
            <span>{t('charts.allocation')}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('top_accounts')}
            className={`inline-flex items-center space-x-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold transition-all ${
              viewMode === 'top_accounts'
                ? 'neo-btn-primary'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{t('charts.topAccounts')}</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="neo-inset p-3.5">
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {t('charts.periodIncome')}
          </p>
          <p className="mt-1 text-base sm:text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
            {formatMoney(periodIncome, activeCurrency)}
          </p>
        </div>

        <div className="neo-inset p-3.5">
          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {t('charts.periodExpenses')}
          </p>
          <p className="mt-1 text-base sm:text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
            {formatMoney(periodExpense, activeCurrency)}
          </p>
        </div>

        <div className="neo-inset p-3.5">
          <p className="text-xs font-semibold text-brand-600 dark:text-brand-400 flex items-center justify-between">
            <span>{t('charts.netPosition')}</span>
            <Scale className="w-3.5 h-3.5 shrink-0" />
          </p>
          <p
            className={`mt-1 text-base sm:text-lg font-bold font-mono tabular-nums ${
              netPosition < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatMoney(netPosition, activeCurrency)}
          </p>
        </div>

        <div className="neo-inset p-3.5">
          <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center justify-between">
            <span>{t('charts.debtToAsset')}</span>
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          </p>
          <p className="mt-1 text-base sm:text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
            {debtToAssetRatio === null ? '—' : `${debtToAssetRatio.toFixed(1)}%`}
          </p>
        </div>
      </div>

      {/* Main Interactive Chart Canvas */}
      <div className="min-h-[280px] w-full pt-2">
        {viewMode === 'categories' ? (
          periodEntries.length === 0 ? (
            <EmptyState
              compact
              icon={TrendingUp}
              title={t('dashboard.noEntriesInPeriod')}
              description={t('charts.emptyFilterDesc')}
              actionLabel={t('dashboard.quickNewEntry')}
              actionTo="/journal?new=1"
            />
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>{t('charts.categories')}</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  {t('charts.periodNet')}: {formatMoney(periodNet, activeCurrency)}
                </span>
              </div>

              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                      axisLine={{ stroke: 'rgba(148,163,184,0.25)' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatMoney(v, activeCurrency, { compact: true })}
                    />
                    <Tooltip content={renderCustomTooltip} cursor={{ fill: 'rgba(247,147,30,0.09)' }} />
                    <Bar dataKey="balance" radius={[10, 10, 0, 0]} isAnimationActive={false}>
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )
        ) : viewMode === 'allocation' ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-7 h-72 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip content={renderCustomTooltip} />
                  <Pie
                    data={capitalStructureData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={105}
                    paddingAngle={4}
                    dataKey="value"
                    isAnimationActive={false}
                    onMouseEnter={(_, index) => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                  >
                    {capitalStructureData.map((entry, index) => (
                      <Cell
                        key={`pie-cell-${index}`}
                        fill={entry.color}
                        fillOpacity={activeIndex === index ? 1 : 0.85}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xs font-semibold text-slate-500">
                  {t('charts.totalAssets')}
                </span>
                <span className="text-base font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {formatMoney(totalAssets, activeCurrency, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 0,
                  })}
                </span>
              </div>
            </div>

            <div className="md:col-span-5 space-y-3">
              {capitalStructureData.map((item, i) => (
                <div
                  key={item.name}
                  onMouseEnter={() => setActiveIndex(i)}
                  onMouseLeave={() => setActiveIndex(null)}
                  className="p-3 neo-inset flex items-center justify-between"
                >
                  <div className="flex items-center space-x-2.5">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.percent.toFixed(1)}%</p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-xs text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(item.rawValue, activeCurrency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'asset', 'liability', 'equity', 'income', 'expense'] as (AccountType | 'all')[]).map(
                (fType) => (
                  <button
                    key={fType}
                    type="button"
                    onClick={() => setSelectedTypeFilter(fType)}
                    className={`min-h-[34px] px-3 py-1 text-xs font-semibold capitalize ${
                      selectedTypeFilter === fType
                        ? 'neo-btn-primary'
                        : 'neo-btn text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {fType === 'all' ? t('common.all') : t(`accountType.${fType}`)}
                  </button>
                )
              )}
            </div>

            {topAccountsData.length === 0 ? (
              <EmptyState
                compact
                icon={BarChart3}
                title={t('charts.emptyFilterTitle')}
                description={t('charts.emptyFilterDesc')}
                actionLabel={t('dashboard.quickNewEntry')}
                actionTo="/journal?new=1"
              />
            ) : (
              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={topAccountsData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                      axisLine={{ stroke: 'rgba(148,163,184,0.25)' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatMoney(v, activeCurrency, { compact: true })}
                    />
                    <Tooltip content={renderCustomTooltip} />
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke={accentHex}
                      strokeWidth={2.5}
                      fill={accentHex}
                      fillOpacity={0.18}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 text-xs">
        <div className="flex items-center space-x-4">
          <Link
            to="/ledger"
            className="inline-flex items-center space-x-1 font-semibold text-brand-600 dark:text-brand-400"
          >
            <span>{t('charts.inspectLedger')}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            to="/journal?new=1"
            className="inline-flex items-center space-x-1 font-semibold text-brand-600 dark:text-brand-400"
          >
            <span>{t('charts.recordEntry')}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
};
