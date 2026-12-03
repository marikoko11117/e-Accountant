import { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import { IS_MOBILE_ONLY } from '../config/mobileMode';

export type DateFormatPreference = 'YYYY-MM-DD' | 'MM/DD/YYYY' | 'DD/MM/YYYY';

const LEGACY_CURRENCY_KEY = 'e_accountant_currency';
const CURRENCY_PREFIX = 'e_accountant_currency_';
const FISCAL_MONTH_PREFIX = 'e_accountant_fiscal_month_';
const DATE_FORMAT_PREFIX = 'e_accountant_date_format_';

export const CURRENCY_CHANGED_EVENT = 'e_accountant_currency_changed';
export const FISCAL_MONTH_CHANGED_EVENT = 'e_accountant_fiscal_month_changed';
export const DATE_FORMAT_CHANGED_EVENT = 'e_accountant_date_format_changed';

let activePreferenceUid: string | null = null;
let activePreferenceIsCloud = false;

export function normalizeCurrencyCode(currency?: string | null): string {
  const code = (currency || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : 'USD';
}

export function normalizeFiscalMonth(month: unknown): number {
  const parsed = typeof month === 'number' ? month : Number(month);
  if (!Number.isFinite(parsed)) return 1;
  const intMonth = Math.trunc(parsed);
  return intMonth >= 1 && intMonth <= 12 ? intMonth : 1;
}

export function normalizeDateFormat(fmt: unknown): DateFormatPreference {
  if (fmt === 'MM/DD/YYYY' || fmt === 'DD/MM/YYYY' || fmt === 'YYYY-MM-DD') {
    return fmt;
  }
  return 'YYYY-MM-DD';
}

function currencyStorageKey(uid: string | null = activePreferenceUid): string {
  return uid ? `${CURRENCY_PREFIX}${uid}` : LEGACY_CURRENCY_KEY;
}

function fiscalMonthStorageKey(uid: string | null = activePreferenceUid): string {
  return uid ? `${FISCAL_MONTH_PREFIX}${uid}` : `${FISCAL_MONTH_PREFIX}default`;
}

function dateFormatStorageKey(uid: string | null = activePreferenceUid): string {
  return uid ? `${DATE_FORMAT_PREFIX}${uid}` : `${DATE_FORMAT_PREFIX}default`;
}

export function setActivePreferenceContext(uid: string | null, isCloudSession = false): void {
  activePreferenceUid = uid;
  activePreferenceIsCloud = Boolean(uid && isCloudSession);

  if (typeof window !== 'undefined' && window.localStorage && uid) {
    // One-time migration if user-scoped currency doesn't exist yet and legacy key was customized
    const scopedKey = currencyStorageKey(uid);
    if (!window.localStorage.getItem(scopedKey)) {
      const legacy = window.localStorage.getItem(LEGACY_CURRENCY_KEY);
      if (legacy) {
        window.localStorage.setItem(scopedKey, normalizeCurrencyCode(legacy));
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CURRENCY_CHANGED_EVENT, { detail: getPreferredCurrency() }));
    window.dispatchEvent(
      new CustomEvent(FISCAL_MONTH_CHANGED_EVENT, { detail: getFiscalYearStartMonth() })
    );
    window.dispatchEvent(
      new CustomEvent(DATE_FORMAT_CHANGED_EVENT, { detail: getPreferredDateFormat() })
    );
  }
}

export function getPreferredCurrency(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'USD';
  try {
    const scoped = window.localStorage.getItem(currencyStorageKey());
    if (scoped) return normalizeCurrencyCode(scoped);
    if (!activePreferenceUid) {
      const legacy = window.localStorage.getItem(LEGACY_CURRENCY_KEY);
      return legacy ? normalizeCurrencyCode(legacy) : 'USD';
    }
    return 'USD';
  } catch {
    return 'USD';
  }
}

export function setPreferredCurrency(currency: string, syncCloud = true): string {
  const normalized = normalizeCurrencyCode(currency);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(currencyStorageKey(), normalized);
      window.dispatchEvent(new CustomEvent(CURRENCY_CHANGED_EVENT, { detail: normalized }));
    } catch {
      // ignore storage errors
    }
  }
  if (syncCloud && activePreferenceIsCloud && activePreferenceUid) {
    void saveUserPreferencesToFirestore(activePreferenceUid, { baseCurrency: normalized });
  }
  return normalized;
}

export function getFiscalYearStartMonth(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 1;
  try {
    const raw = window.localStorage.getItem(fiscalMonthStorageKey());
    return raw ? normalizeFiscalMonth(raw) : 1;
  } catch {
    return 1;
  }
}

export function setFiscalYearStartMonth(month: number, syncCloud = true): number {
  const normalized = normalizeFiscalMonth(month);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(fiscalMonthStorageKey(), String(normalized));
      window.dispatchEvent(new CustomEvent(FISCAL_MONTH_CHANGED_EVENT, { detail: normalized }));
    } catch {
      // ignore storage errors
    }
  }
  if (syncCloud && activePreferenceIsCloud && activePreferenceUid) {
    void saveUserPreferencesToFirestore(activePreferenceUid, { fiscalYearStartMonth: normalized });
  }
  return normalized;
}

export function getPreferredDateFormat(): DateFormatPreference {
  if (typeof window === 'undefined' || !window.localStorage) return 'YYYY-MM-DD';
  try {
    const raw = window.localStorage.getItem(dateFormatStorageKey());
    return normalizeDateFormat(raw);
  } catch {
    return 'YYYY-MM-DD';
  }
}

export function setPreferredDateFormat(format: DateFormatPreference, syncCloud = true): DateFormatPreference {
  const normalized = normalizeDateFormat(format);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(dateFormatStorageKey(), normalized);
      window.dispatchEvent(new CustomEvent(DATE_FORMAT_CHANGED_EVENT, { detail: normalized }));
    } catch {
      // ignore storage errors
    }
  }
  if (syncCloud && activePreferenceIsCloud && activePreferenceUid) {
    void saveUserPreferencesToFirestore(activePreferenceUid, { dateFormat: normalized });
  }
  return normalized;
}

export function useFiscalYearStartMonth(): [number, (month: number) => void] {
  const [month, setMonth] = useState<number>(() => getFiscalYearStartMonth());

  useEffect(() => {
    const handleChanged = (event: Event) => {
      const detail = (event as CustomEvent<number>).detail;
      setMonth(typeof detail === 'number' ? normalizeFiscalMonth(detail) : getFiscalYearStartMonth());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === fiscalMonthStorageKey()) {
        setMonth(getFiscalYearStartMonth());
      }
    };
    window.addEventListener(FISCAL_MONTH_CHANGED_EVENT, handleChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(FISCAL_MONTH_CHANGED_EVENT, handleChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const update = (nextMonth: number) => {
    const saved = setFiscalYearStartMonth(nextMonth);
    setMonth(saved);
  };

  return [month, update];
}

export function usePreferredDateFormat(): [
  DateFormatPreference,
  (fmt: DateFormatPreference) => void,
] {
  const [format, setFormat] = useState<DateFormatPreference>(() => getPreferredDateFormat());

  useEffect(() => {
    const handleChanged = (event: Event) => {
      const detail = (event as CustomEvent<DateFormatPreference>).detail;
      setFormat(detail ? normalizeDateFormat(detail) : getPreferredDateFormat());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === dateFormatStorageKey()) {
        setFormat(getPreferredDateFormat());
      }
    };
    window.addEventListener(DATE_FORMAT_CHANGED_EVENT, handleChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(DATE_FORMAT_CHANGED_EVENT, handleChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const update = (nextFormat: DateFormatPreference) => {
    const saved = setPreferredDateFormat(nextFormat);
    setFormat(saved);
  };

  return [format, update];
}

export async function saveUserPreferencesToFirestore(
  uid: string,
  patch: {
    email?: string | null;
    displayName?: string | null;
    baseCurrency?: string;
    fiscalYearStartMonth?: number;
    dateFormat?: DateFormatPreference;
    preferredLanguage?: string;
    theme?: string;
  }
): Promise<void> {
  if (IS_MOBILE_ONLY || !isFirebaseConfigured || !db || !uid) return;
  try {
    const userRef = doc(db, 'users', uid);
    const clean: Record<string, unknown> = {
      uid,
      updatedAt: serverTimestamp(),
    };
    if (patch.email !== undefined) clean.email = patch.email;
    if (patch.displayName !== undefined) clean.displayName = patch.displayName;
    if (patch.baseCurrency !== undefined) {
      clean.baseCurrency = normalizeCurrencyCode(patch.baseCurrency);
    }
    if (patch.fiscalYearStartMonth !== undefined) {
      clean.fiscalYearStartMonth = normalizeFiscalMonth(patch.fiscalYearStartMonth);
    }
    if (patch.dateFormat !== undefined) {
      clean.dateFormat = normalizeDateFormat(patch.dateFormat);
    }
    if (patch.preferredLanguage !== undefined) clean.preferredLanguage = patch.preferredLanguage;
    if (patch.theme !== undefined) clean.theme = patch.theme;

    await setDoc(userRef, clean, { merge: true });
  } catch (err) {
    console.warn('Unable to save user preferences to Firestore:', err);
  }
}

export async function syncUserPreferencesFromFirestore(uid: string): Promise<void> {
  if (IS_MOBILE_ONLY || !isFirebaseConfigured || !db || !uid) return;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const data = snap.data() as {
      baseCurrency?: string;
      fiscalYearStartMonth?: number;
      dateFormat?: DateFormatPreference;
    };
    if (data.baseCurrency) {
      setPreferredCurrency(data.baseCurrency, false);
    }
    if (typeof data.fiscalYearStartMonth === 'number') {
      setFiscalYearStartMonth(data.fiscalYearStartMonth, false);
    }
    if (data.dateFormat) {
      setPreferredDateFormat(data.dateFormat, false);
    }
  } catch (err) {
    console.warn('Unable to load user preferences from Firestore:', err);
  }
}
