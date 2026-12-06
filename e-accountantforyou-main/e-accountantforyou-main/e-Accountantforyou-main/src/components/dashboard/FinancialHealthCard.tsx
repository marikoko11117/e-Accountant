import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Info,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { TranslationKey } from '../../locales/translations';
import {
  FinancialHealthReport,
  HealthMetricResult,
  HealthPeriod,
  MetricStatus,
  OverallHealthStatus,
} from '../../utils/financialHealth';

interface FinancialHealthCardProps {
  report: FinancialHealthReport;
  period: HealthPeriod;
  onChangePeriod: (period: HealthPeriod) => void;
}

const PERIOD_OPTIONS: Array<{ id: HealthPeriod; labelKey: TranslationKey }> = [
  { id: 'this-month', labelKey: 'health.periodThisMonth' },
  { id: 'last-3-months', labelKey: 'health.periodLast3Months' },
  { id: 'this-year', labelKey: 'health.periodThisYear' },
  { id: 'all-time', labelKey: 'health.periodAllTime' },
];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

const METRIC_TITLE_KEYS: Record<HealthMetricResult['id'], TranslationKey> = {
  liquidity: 'health.liquidityName',
  debtLoad: 'health.debtLoadName',
  profitMargin: 'health.profitMarginName',
  cashRunway: 'health.cashRunwayName',
};

function getStatusBadgeConfig(status: MetricStatus) {
  switch (status) {
    case 'good':
      return {
        labelKey: 'health.statusGood' as TranslationKey,
        Icon: CheckCircle2,
        chipClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        barClass: 'bg-emerald-500',
      };
    case 'ok':
      return {
        labelKey: 'health.statusOk' as TranslationKey,
        Icon: Info,
        chipClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
        barClass: 'bg-amber-500',
      };
    case 'watch':
      return {
        labelKey: 'health.statusWatch' as TranslationKey,
        Icon: AlertTriangle,
        chipClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        barClass: 'bg-rose-500',
      };
    default:
      return {
        labelKey: 'health.statusNoData' as TranslationKey,
        Icon: HelpCircle,
        chipClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
        barClass: 'bg-slate-400',
      };
  }
}

function getOverallConfig(overall: OverallHealthStatus) {
  switch (overall) {
    case 'healthy':
      return {
        labelKey: 'health.healthy' as TranslationKey,
        Icon: CheckCircle2,
        cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
    case 'needs-attention':
      return {
        labelKey: 'health.needsAttention' as TranslationKey,
        Icon: AlertTriangle,
        cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
      };
    case 'at-risk':
      return {
        labelKey: 'health.atRisk' as TranslationKey,
        Icon: ShieldAlert,
        cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
      };
    default:
      return {
        labelKey: 'health.notEnoughData' as TranslationKey,
        Icon: HelpCircle,
        cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
      };
  }
}

export const FinancialHealthCard: React.FC<FinancialHealthCardProps> = ({
  report,
  period,
  onChangePeriod,
}) => {
  const { t } = useLanguage();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [expandedFormulas, setExpandedFormulas] = useState<Record<string, boolean>>({});
  const [mounted, setMounted] = useState(prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) {
      setMounted(true);
      return;
    }
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, [prefersReducedMotion]);

  const toggleFormula = (metricId: string) => {
    setExpandedFormulas((prev) => ({ ...prev, [metricId]: !prev[metricId] }));
  };

  const overall = getOverallConfig(report.overallStatus);
  const OverallIcon = overall.Icon;
  const metricList: HealthMetricResult[] = [
    report.metrics.liquidity,
    report.metrics.debtLoad,
    report.metrics.profitMargin,
    report.metrics.cashRunway,
  ];

  return (
    <section className="neo-card p-5 sm:p-6 space-y-5" aria-labelledby="financial-health-heading">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <h2
              id="financial-health-heading"
              className="text-base sm:text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {t('health.title')}
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${overall.cls}`}
            >
              <OverallIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{t(overall.labelKey)}</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('health.subtitle')}</p>
        </div>

        {/* Period Switcher */}
        <div
          className="neo-inset p-1 flex flex-wrap items-center gap-1 w-fit"
          role="group"
          aria-label={t('health.title')}
        >
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangePeriod(opt.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'neo-btn-primary'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t(opt.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Prompt if no accounts are tagged as cash */}
      {!report.hasCashAccounts && (
        <div className="neo-inset p-3.5 rounded-2xl border border-amber-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{t('health.tellUsCash')}</span>
          </div>
          <Link
            to="/accounts"
            className="neo-btn px-3.5 py-2 min-h-[40px] inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 dark:text-brand-400 shrink-0 w-fit"
          >
            <span>{t('health.tellUsCashAction')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Insufficient data notice + checklist */}
      {report.overallStatus === 'insufficient-data' && report.checklist.length > 0 && (
        <div className="neo-inset p-4 rounded-2xl space-y-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {t('health.notEnoughDataDesc')}
          </p>
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-5">
            {report.checklist.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 4 Metric Tiles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {metricList.map((metric) => {
          const badge = getStatusBadgeConfig(metric.status);
          const StatusIcon = badge.Icon;
          const isExpanded = Boolean(expandedFormulas[metric.id]);
          const gaugeWidth = mounted ? `${metric.gaugePercent}%` : '0%';

          return (
            <div
              key={metric.id}
              className="neo-inset p-4 rounded-2xl flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {t(METRIC_TITLE_KEYS[metric.id])}
                    </p>
                    <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {metric.displayValue}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold shrink-0 ${badge.chipClass}`}
                  >
                    <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t(badge.labelKey)}</span>
                  </span>
                </div>

                {/* Progress / Gauge Fill */}
                <div
                  className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full ${badge.barClass} ${
                      prefersReducedMotion ? '' : 'transition-all duration-500 ease-out'
                    }`}
                    style={{ width: gaugeWidth }}
                  />
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {metric.plainMeaning}
                </p>

                {metric.status === 'watch' && metric.suggestion && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-800 dark:text-rose-200">
                    <span className="font-bold">{t('health.whatToDo')}: </span>
                    <span>{metric.suggestion}</span>
                  </div>
                )}
              </div>

              {/* Expandable "How this is calculated" */}
              <div className="pt-1 border-t border-slate-200/60 dark:border-slate-800/70">
                <button
                  type="button"
                  onClick={() => toggleFormula(metric.id)}
                  aria-expanded={isExpanded}
                  className="w-full min-h-[36px] flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white py-1"
                >
                  <span>{t('health.howCalculated')}</span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>
                {isExpanded && (
                  <p className="mt-1 text-xs font-mono text-slate-600 dark:text-slate-300 bg-white/60 dark:bg-slate-900/60 px-2.5 py-2 rounded-lg break-words">
                    {metric.formula}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
