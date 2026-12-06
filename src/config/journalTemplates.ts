import { Account, AccountType } from '../types/account';
import { JournalLine } from '../types/journal';
import { STANDARD_ACCOUNTS_TEMPLATE, SIMPLE_ACCOUNTS_TEMPLATE } from '../services/accountService';
import { fromCents } from '../utils/money';
import { TranslationKey } from '../locales/translations';

export type JournalTemplateId =
  | 'money-in'
  | 'money-out'
  | 'owner-in'
  | 'owner-out'
  | 'transfer'
  | 'borrow-money'
  | 'pay-debt'
  | 'bought-on-credit';

export interface JournalTemplateFieldConfig {
  role: 'debit' | 'credit';
  labelKey: TranslationKey;
  accountTypes: AccountType[];
  preferredCodes: string[];
  preferDifferentFromOther?: boolean;
}

export interface JournalTemplateDefinition {
  id: JournalTemplateId;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  defaultDescriptionKey: TranslationKey;
  primaryField: JournalTemplateFieldConfig;
  secondaryField: JournalTemplateFieldConfig;
  build: (params: {
    primaryAccount: Account;
    secondaryAccount: Account;
    amountCents: number;
    description: string;
  }) => Omit<JournalLine, 'id'>[];
}

// Verify preferred codes against seeded starter templates
const SEEDED_CODES = new Set([
  ...STANDARD_ACCOUNTS_TEMPLATE.map((a) => a.code),
  ...SIMPLE_ACCOUNTS_TEMPLATE.map((a) => a.code),
]);

function verifiedCodes(codes: string[]): string[] {
  return codes.filter((c) => SEEDED_CODES.has(c));
}

function makeLine(
  account: Account,
  isDebit: boolean,
  amountCents: number,
  description: string,
  orderIndex: number
): Omit<JournalLine, 'id'> {
  const amount = fromCents(amountCents);
  return {
    accountId: account.id,
    accountCode: account.code,
    accountName: account.name,
    accountType: account.type,
    accountRef: account.code ? `J${account.code.slice(-3)}` : undefined,
    lineDescription: description,
    debit: isDebit ? amount : 0,
    credit: isDebit ? 0 : amount,
    orderIndex,
  };
}

function buildTwoLineEntry(
  primaryIsDebit: boolean,
  params: {
    primaryAccount: Account;
    secondaryAccount: Account;
    amountCents: number;
    description: string;
  }
): Omit<JournalLine, 'id'>[] {
  const debitAcc = primaryIsDebit ? params.primaryAccount : params.secondaryAccount;
  const creditAcc = primaryIsDebit ? params.secondaryAccount : params.primaryAccount;
  return [
    makeLine(debitAcc, true, params.amountCents, params.description, 0),
    makeLine(creditAcc, false, params.amountCents, params.description, 1),
  ];
}

export const JOURNAL_TEMPLATES: JournalTemplateDefinition[] = [
  {
    id: 'money-in',
    labelKey: 'journal.tpl.moneyIn.label',
    descriptionKey: 'journal.tpl.moneyIn.desc',
    defaultDescriptionKey: 'journal.tpl.moneyIn.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.moneyIn.primary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1010', '1050', '1020', '1200']),
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.moneyIn.secondary',
      accountTypes: ['income'],
      preferredCodes: verifiedCodes(['4010', '4020', '4900']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
  {
    id: 'money-out',
    labelKey: 'journal.tpl.moneyOut.label',
    descriptionKey: 'journal.tpl.moneyOut.desc',
    defaultDescriptionKey: 'journal.tpl.moneyOut.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.moneyOut.primary',
      accountTypes: ['expense'],
      preferredCodes: verifiedCodes(['5070', '5020', '5040', '5010', '5030', '5050', '5060']),
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.moneyOut.secondary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1010', '1020', '1050']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
  {
    id: 'owner-in',
    labelKey: 'journal.tpl.ownerIn.label',
    descriptionKey: 'journal.tpl.ownerIn.desc',
    defaultDescriptionKey: 'journal.tpl.ownerIn.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.ownerIn.primary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1010', '1050', '1020']),
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.ownerIn.secondary',
      accountTypes: ['equity'],
      preferredCodes: verifiedCodes(['3010', '3100']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
  {
    id: 'owner-out',
    labelKey: 'journal.tpl.ownerOut.label',
    descriptionKey: 'journal.tpl.ownerOut.desc',
    defaultDescriptionKey: 'journal.tpl.ownerOut.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.ownerOut.primary',
      accountTypes: ['equity'],
      preferredCodes: verifiedCodes(['3020', '3100', '3010']),
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.ownerOut.secondary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1010', '1020', '1050']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
  {
    id: 'transfer',
    labelKey: 'journal.tpl.transfer.label',
    descriptionKey: 'journal.tpl.transfer.desc',
    defaultDescriptionKey: 'journal.tpl.transfer.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.transfer.primary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1050', '1020', '1010']),
      preferDifferentFromOther: true,
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.transfer.secondary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1010', '1020', '1050']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
  {
    id: 'borrow-money',
    labelKey: 'journal.tpl.borrowMoney.label',
    descriptionKey: 'journal.tpl.borrowMoney.desc',
    defaultDescriptionKey: 'journal.tpl.borrowMoney.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.borrowMoney.primary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1010', '1050', '1020']),
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.borrowMoney.secondary',
      accountTypes: ['liability'],
      preferredCodes: verifiedCodes(['2500', '2020', '2010']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
  {
    id: 'pay-debt',
    labelKey: 'journal.tpl.payDebt.label',
    descriptionKey: 'journal.tpl.payDebt.desc',
    defaultDescriptionKey: 'journal.tpl.payDebt.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.payDebt.primary',
      accountTypes: ['liability'],
      preferredCodes: verifiedCodes(['2010', '2020', '2500', '2100']),
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.payDebt.secondary',
      accountTypes: ['asset'],
      preferredCodes: verifiedCodes(['1010', '1050', '1020']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
  {
    id: 'bought-on-credit',
    labelKey: 'journal.tpl.boughtOnCredit.label',
    descriptionKey: 'journal.tpl.boughtOnCredit.desc',
    defaultDescriptionKey: 'journal.tpl.boughtOnCredit.defaultMemo',
    primaryField: {
      role: 'debit',
      labelKey: 'journal.tpl.boughtOnCredit.primary',
      accountTypes: ['expense'],
      preferredCodes: verifiedCodes(['5070', '5020', '5040', '5010', '5030', '5050']),
    },
    secondaryField: {
      role: 'credit',
      labelKey: 'journal.tpl.boughtOnCredit.secondary',
      accountTypes: ['liability'],
      preferredCodes: verifiedCodes(['2020', '2010']),
    },
    build: (params) => buildTwoLineEntry(true, params),
  },
];

export function normalizeJournalTemplateId(raw?: string | null): JournalTemplateId | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase().replace(/_/g, '-');
  const direct = JOURNAL_TEMPLATES.find((tpl) => tpl.id === normalized);
  if (direct) return direct.id;
  if (normalized === 'expense') return 'money-out';
  if (normalized === 'income') return 'money-in';
  if (normalized === 'owner-contribution') return 'owner-in';
  return null;
}

export function getJournalTemplate(id: JournalTemplateId): JournalTemplateDefinition {
  return JOURNAL_TEMPLATES.find((tpl) => tpl.id === id) || JOURNAL_TEMPLATES[1];
}

function pickBestAccount(
  activeAccounts: Account[],
  field: JournalTemplateFieldConfig,
  excludeId?: string
): string {
  const pool = activeAccounts.filter(
    (a) => field.accountTypes.includes(a.type) && (!excludeId || a.id !== excludeId)
  );
  const candidates = pool.length > 0
    ? pool
    : activeAccounts.filter((a) => field.accountTypes.includes(a.type));

  for (const code of field.preferredCodes) {
    const found = candidates.find((a) => a.code === code);
    if (found) return found.id;
  }
  return candidates[0]?.id || '';
}

/**
 * Pick sensible default accounts for a template using verified seeded account codes.
 */
export function pickDefaultTemplateAccounts(
  template: JournalTemplateDefinition,
  accounts: Account[]
): { primaryAccountId: string; secondaryAccountId: string } {
  const active = accounts
    .filter((a) => a.status === 'active')
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

  if (template.primaryField.preferDifferentFromOther) {
    const secondaryAccountId = pickBestAccount(active, template.secondaryField);
    const primaryAccountId = pickBestAccount(active, template.primaryField, secondaryAccountId);
    return { primaryAccountId, secondaryAccountId };
  }

  const primaryAccountId = pickBestAccount(active, template.primaryField);
  const secondaryAccountId = pickBestAccount(
    active,
    template.secondaryField,
    template.secondaryField.preferDifferentFromOther ? primaryAccountId : undefined
  );
  return { primaryAccountId, secondaryAccountId };
}

/**
 * Determine whether debiting or crediting an account increases ('up') or decreases ('down') its balance.
 */
export function describeAccountChangeDirection(account: Account, isDebit: boolean): 'up' | 'down' {
  if (account.normalBalance === 'debit') {
    return isDebit ? 'up' : 'down';
  }
  return isDebit ? 'down' : 'up';
}
