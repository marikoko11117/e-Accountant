import { useEffect, useState } from 'react';

export interface FormatMoneyOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  /** When true, negative amounts render in accounting parentheses e.g. ($125.00) */
  accountingParens?: boolean;
  /** When true, prefixes '+' for positive numbers and '-' for negative numbers */
  signed?: boolean;
  /** When true, uses compact notation e.g. $12K */
  compact?: boolean;
  locale?: string;
}

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
}

export const COMMON_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
];

const CURRENCY_STORAGE_KEY = 'e_accountant_currency';
const CURRENCY_CHANGED_EVENT = 'e_accountant_currency_changed';

/**
 * Normalize a 3-letter ISO currency code, defaulting to 'USD'.
 */
export function normalizeCurrencyCode(currency?: string | null): string {
  const code = (currency || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : 'USD';
}

/**
 * Read the user's persisted base currency from localStorage (defaults to 'USD').
 */
export function getPreferredCurrency(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'USD';
  try {
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    return saved ? normalizeCurrencyCode(saved) : 'USD';
  } catch {
    return 'USD';
  }
}

/**
 * Persist the user's base currency setting and notify listeners.
 */
export function setPreferredCurrency(currency: string): string {
  const normalized = normalizeCurrencyCode(currency);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(CURRENCY_STORAGE_KEY, normalized);
      window.dispatchEvent(new CustomEvent(CURRENCY_CHANGED_EVENT, { detail: normalized }));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

/**
 * React hook returning the active base currency and setter, staying synchronized across views.
 */
export function usePreferredCurrency(): [string, (code: string) => void] {
  const [currency, setCurrency] = useState<string>(() => getPreferredCurrency());

  useEffect(() => {
    const handleChanged = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setCurrency(detail ? normalizeCurrencyCode(detail) : getPreferredCurrency());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === CURRENCY_STORAGE_KEY) {
        setCurrency(getPreferredCurrency());
      }
    };
    window.addEventListener(CURRENCY_CHANGED_EVENT, handleChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CURRENCY_CHANGED_EVENT, handleChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateCurrency = (code: string) => {
    const next = setPreferredCurrency(code);
    setCurrency(next);
  };

  return [currency, updateCurrency];
}

/**
 * Convert a decimal monetary amount to integer cents.
 * Avoids floating-point drift (e.g. 0.1 + 0.2 !== 0.3).
 */
export function toCents(amount: number | null | undefined): number {
  const n = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON * Math.sign(n)) * 100);
}

/**
 * Convert integer cents back to a 2-decimal number.
 */
export function fromCents(cents: number | null | undefined): number {
  const n = typeof cents === 'number' ? cents : Number(cents);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n) / 100;
}

/**
 * Sum multiple monetary amounts using integer-cent precision.
 */
export function sumMoney(...amounts: Array<number | null | undefined>): number {
  let totalCents = 0;
  for (const amt of amounts) {
    totalCents += toCents(amt);
  }
  return fromCents(totalCents);
}

/**
 * Parse a user-typed money string (e.g. "0.50", ".5", "1,200.5") to integer cents,
 * returning null when the string is empty or not a valid non-negative number.
 */
export function parseMoneyInputCents(raw: string): number | null {
  const cleaned = raw.replace(/[,\s]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d*\.?\d+$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return toCents(num);
}

/**
 * Parse a user-typed money string (e.g. "0.50", ".5", "1,200.5") to a 2-decimal number.
 * Returns null when empty or invalid.
 */
export function parseMoneyInput(raw: string): number | null {
  const cents = parseMoneyInputCents(raw);
  return cents === null ? null : fromCents(cents);
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(
  currency: string,
  minimumFractionDigits: number,
  maximumFractionDigits: number,
  locale = 'en-US',
  compact = false
): Intl.NumberFormat {
  const key = `${locale}|${currency}|${minimumFractionDigits}|${maximumFractionDigits}|${compact ? 'compact' : 'std'}`;
  const cached = formatterCache.get(key);
  if (cached) return cached;

  try {
    const fmt = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits,
      maximumFractionDigits,
      ...(compact ? { notation: 'compact' as const } : {}),
    });
    formatterCache.set(key, fmt);
    return fmt;
  } catch {
    const fallback = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits,
      maximumFractionDigits,
      ...(compact ? { notation: 'compact' as const } : {}),
    });
    formatterCache.set(key, fallback);
    return fallback;
  }
}

/**
 * Formats a numeric monetary amount using Intl.NumberFormat.
 * Defaults to the persisted Settings currency (or 'USD') if no currency code is provided.
 */
export function formatMoney(
  amount: number | null | undefined,
  currency?: string | null,
  options: FormatMoneyOptions = {}
): string {
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  const safeCurrency = currency ? normalizeCurrencyCode(currency) : getPreferredCurrency();
  const minimumFractionDigits = options.compact ? (options.minimumFractionDigits ?? 0) : (options.minimumFractionDigits ?? 2);
  const maximumFractionDigits = options.compact
    ? (options.maximumFractionDigits ?? 1)
    : (options.maximumFractionDigits ?? minimumFractionDigits);
  const formatter = getCurrencyFormatter(
    safeCurrency,
    minimumFractionDigits,
    maximumFractionDigits,
    options.locale,
    Boolean(options.compact)
  );

  if (options.accountingParens) {
    const formattedAbs = formatter.format(Math.abs(value));
    return value < 0 ? `(${formattedAbs})` : formattedAbs;
  }

  if (options.signed) {
    const formattedAbs = formatter.format(Math.abs(value));
    if (value > 0) return `+${formattedAbs}`;
    if (value < 0) return `-${formattedAbs}`;
    return formattedAbs;
  }

  return formatter.format(value);
}

/**
 * Formats an integer-cent value directly via formatMoney.
 */
export function formatCents(
  cents: number | null | undefined,
  currency?: string | null,
  options: FormatMoneyOptions = {}
): string {
  return formatMoney(fromCents(cents), currency, options);
}

/**
 * Formats an unsigned magnitude inside accounting parentheses, e.g. ($1,250.00).
 */
export function formatAccountingCredit(
  amount: number | null | undefined,
  currency?: string | null
): string {
  const abs = Math.abs(typeof amount === 'number' && Number.isFinite(amount) ? amount : 0);
  return `(${formatMoney(abs, currency)})`;
}

/**
 * Get the short currency symbol for table headers / input prefixes.
 */
export function getCurrencySymbol(currency?: string | null, locale = 'en-US'): string {
  const safeCurrency = currency ? normalizeCurrencyCode(currency) : getPreferredCurrency();
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: safeCurrency,
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value || safeCurrency;
  } catch {
    return '$';
  }
}
