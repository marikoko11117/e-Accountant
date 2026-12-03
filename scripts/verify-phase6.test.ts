import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal localStorage/window polyfill for Node unit tests
function installMockStorage() {
  const store = new Map<string, string>();
  const localStorageMock = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, val: string) {
      store.set(key, String(val));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    get length() {
      return store.size;
    },
  };
  (globalThis as Record<string, unknown>).localStorage = localStorageMock;
  (globalThis as Record<string, unknown>).window = {
    localStorage: localStorageMock,
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  if (typeof (globalThis as Record<string, unknown>).CustomEvent === 'undefined') {
    (globalThis as Record<string, unknown>).CustomEvent = class CustomEvent<T> {
      type: string;
      detail: T;
      constructor(type: string, init?: { detail?: T }) {
        this.type = type;
        this.detail = init?.detail as T;
      }
    };
  }
  return store;
}

installMockStorage();

import { translations } from '../src/locales/translations';
import { BUSINESS_DETAILS } from '../src/config/businessCompliance';
import {
  formatDisplayDate,
  getCurrentYearBounds,
  getFiscalYearBoundsForDate,
} from '../src/utils/dates';
import {
  deriveSecondaryTextColor,
  getContrastRatio,
  getEffectiveTextColor,
  normalizeHexColor,
} from '../src/utils/colorUtils';
import { DEFAULT_APPEARANCE_CONFIG, TEXT_COLOR_PRESETS } from '../src/types/theme';
import {
  CONTRA_ACCOUNT_CODES,
  SIMPLE_ACCOUNTS_TEMPLATE,
  getAccounts,
  seedSimpleAccounts,
} from '../src/services/accountService';
import { createJournalEntry, getJournalEntries } from '../src/services/journalService';
import {
  exportWorkspaceBackup,
  importWorkspaceBackup,
  parseWorkspaceBackup,
} from '../src/services/backupService';
import { clearAllUserLocalData } from '../src/config/demoMode';

test('translations en and zh have exact key parity', () => {
  const enKeys = Object.keys(translations.en).sort();
  const zhKeys = Object.keys(translations.zh).sort();

  const missingInZh = enKeys.filter((k) => !(k in translations.zh));
  const extraInZh = zhKeys.filter((k) => !(k in translations.en));

  assert.deepEqual(missingInZh, [], `Missing keys in zh: ${missingInZh.join(', ')}`);
  assert.deepEqual(extraInZh, [], `Extra keys in zh: ${extraInZh.join(', ')}`);
  assert.ok(enKeys.includes('settings.textColor'));
  assert.ok(enKeys.includes('settings.fiscalYearStart'));
  assert.ok(enKeys.includes('settings.dateFormat'));
});

test('businessCompliance exposes empty defaults without fake operator or officer names', () => {
  assert.equal('complianceOfficer' in BUSINESS_DETAILS, false);
  assert.equal(typeof BUSINESS_DETAILS.legalName, 'string');
  assert.equal(typeof BUSINESS_DETAILS.supportEmail, 'string');
});

test('formatDisplayDate and fiscal year bounds work for months 1, 4, and 7', () => {
  assert.equal(formatDisplayDate('2026-04-09', 'YYYY-MM-DD'), '2026-04-09');
  assert.equal(formatDisplayDate('2026-04-09', 'MM/DD/YYYY'), '04/09/2026');
  assert.equal(formatDisplayDate('2026-04-09', 'DD/MM/YYYY'), '09/04/2026');
  assert.equal(formatDisplayDate('2026-04-09T23:55:00Z', 'MM/DD/YYYY'), '04/09/2026');
  assert.equal(formatDisplayDate(null, 'YYYY-MM-DD'), '—');

  const refFeb = new Date(2026, 1, 15); // Feb 15, 2026
  assert.deepEqual(getCurrentYearBounds(refFeb, 1), {
    start: '2026-01-01',
    end: '2026-12-31',
  });
  assert.deepEqual(getFiscalYearBoundsForDate(refFeb, 4), {
    start: '2025-04-01',
    end: '2026-03-31',
    startYear: 2025,
  });
  assert.deepEqual(getFiscalYearBoundsForDate(new Date(2026, 6, 1), 7), {
    start: '2026-07-01',
    end: '2027-06-30',
    startYear: 2026,
  });
});

test('colorUtils normalizes hex, computes WCAG contrast, and derives secondary text colors', () => {
  assert.equal(normalizeHexColor('#ABC'), '#aabbcc');
  assert.equal(normalizeHexColor(' #1e3a8a '), '#1e3a8a');
  assert.equal(normalizeHexColor('not-a-hex'), null);
  assert.equal(normalizeHexColor(null), null);

  assert.equal(DEFAULT_APPEARANCE_CONFIG.textColor, null);
  assert.ok(TEXT_COLOR_PRESETS.length >= 6);
  for (const swatch of TEXT_COLOR_PRESETS) {
    assert.ok(normalizeHexColor(swatch.hex), `Invalid preset hex: ${swatch.hex}`);
  }

  const bwContrast = getContrastRatio('#000000', '#ffffff');
  assert.ok(bwContrast > 20.9 && bwContrast <= 21.05);
  assert.equal(Math.round(getContrastRatio('#1b2235', '#1b2235')), 1);

  const secondary = deriveSecondaryTextColor('#1e3a8a', '#f7f8fc');
  assert.match(secondary, /^#[0-9a-f]{6}$/);

  assert.equal(getEffectiveTextColor({ ...DEFAULT_APPEARANCE_CONFIG, textColor: null }), '#1b2235');
  assert.equal(
    getEffectiveTextColor({ ...DEFAULT_APPEARANCE_CONFIG, textColor: '#14532d' }),
    '#14532d'
  );
});

test('simple account template has 13 plain accounts with subtypes and contra codes defined', () => {
  assert.equal(SIMPLE_ACCOUNTS_TEMPLATE.length, 13);
  assert.ok(SIMPLE_ACCOUNTS_TEMPLATE.some((a) => a.subtype === 'cash'));
  assert.ok(SIMPLE_ACCOUNTS_TEMPLATE.some((a) => a.subtype === 'receivable'));
  assert.ok(SIMPLE_ACCOUNTS_TEMPLATE.some((a) => a.subtype === 'payable'));
  assert.ok(CONTRA_ACCOUNT_CODES.has('1210'));
  assert.ok(CONTRA_ACCOUNT_CODES.has('1510'));
});

test('demo backup export -> parse -> replace restore -> clearAllUserLocalData round-trips cleanly', async () => {
  localStorage.clear();
  const uid = 'demo-user-test';
  const seeded = await seedSimpleAccounts(uid, true);
  assert.equal(seeded.length, 13);

  const cashAcc = seeded.find((a) => a.subtype === 'cash')!;
  const expenseAcc = seeded.find((a) => a.type === 'expense')!;
  assert.ok(cashAcc && expenseAcc);

  await createJournalEntry(
    uid,
    {
      entryDate: '2026-05-10',
      description: 'Office supplies test',
      lines: [
        {
          accountId: expenseAcc.id,
          accountCode: expenseAcc.code,
          accountName: expenseAcc.name,
          accountType: expenseAcc.type,
          debit: 250,
          credit: 0,
        },
        {
          accountId: cashAcc.id,
          accountCode: cashAcc.code,
          accountName: cashAcc.name,
          accountType: cashAcc.type,
          debit: 0,
          credit: 250,
        },
      ],
    },
    true
  );

  const exported = await exportWorkspaceBackup(uid, 'Demo User', true);
  const parsed = parseWorkspaceBackup(JSON.stringify(exported));
  assert.equal(parsed.counts.accounts, 13);
  assert.equal(parsed.counts.entries, 1);

  assert.throws(() => parseWorkspaceBackup('not json'), /not valid JSON/);

  clearAllUserLocalData(uid);
  assert.equal((await getAccounts(uid, true)).length, 0);

  await importWorkspaceBackup(uid, parsed, 'replace', true);
  const restoredAccounts = await getAccounts(uid, true);
  const restoredEntries = await getJournalEntries(uid, true);
  assert.equal(restoredAccounts.length, 13);
  assert.equal(restoredEntries.length, 1);
  assert.equal(restoredAccounts.find((a) => a.id === expenseAcc.id)?.currentBalance, 250);
  assert.equal(restoredAccounts.find((a) => a.id === cashAcc.id)?.currentBalance, -250);

  clearAllUserLocalData(uid);
  assert.equal((await getAccounts(uid, true)).length, 0);
});
