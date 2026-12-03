import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import { isLocalOnlyMode } from '../config/demoMode';
import {
  RecurringSchedule,
  RecurringFrequency,
  RecurringAutoReversalConfig,
  RecurringExecutionLog,
} from '../types/recurring';
import { createJournalEntry } from './journalService';
import { Account } from '../types/account';
import { todayLocalISO } from '../utils/dates';
import { getPreferredCurrency } from '../utils/money';

const RECURRING_STORAGE_KEY_PREFIX = 'e_accountant_recurring_';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function getDemoRecurringKey(userId: string): string {
  return `${RECURRING_STORAGE_KEY_PREFIX}${userId}`;
}

function loadDemoRecurring(userId: string): RecurringSchedule[] {
  try {
    const raw = localStorage.getItem(getDemoRecurringKey(userId));
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to load demo recurring schedules:', err);
  }
  return [];
}

function saveDemoRecurring(userId: string, schedules: RecurringSchedule[]): void {
  try {
    localStorage.setItem(getDemoRecurringKey(userId), JSON.stringify(schedules));
  } catch (err) {
    console.error('Failed to save demo recurring schedules:', err);
  }
}

/**
 * Calculate the next run date based on frequency.
 */
export function calculateNextRunDate(currentDateStr: string, frequency: RecurringFrequency): string {
  const [yearStr, monthStr, dayStr] = currentDateStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10) - 1; // 0-indexed
  const day = parseInt(dayStr, 10);

  const d = new Date(year, month, day);

  switch (frequency) {
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'biweekly':
      d.setDate(d.getDate() + 14);
      break;
    case 'monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'semiannually':
      d.setMonth(d.getMonth() + 6);
      break;
    case 'annually':
      d.setFullYear(d.getFullYear() + 1);
      break;
    default:
      d.setMonth(d.getMonth() + 1);
  }

  const nextY = d.getFullYear();
  const nextM = String(d.getMonth() + 1).padStart(2, '0');
  const nextD = String(d.getDate()).padStart(2, '0');
  return `${nextY}-${nextM}-${nextD}`;
}

/**
 * Calculate the accrual auto-reversal date based on the posting date and config.
 */
export function calculateAutoReversalDate(
  runDateStr: string,
  config: RecurringAutoReversalConfig
): string {
  if (config.specificDate) {
    return config.specificDate;
  }

  const [yearStr, monthStr, dayStr] = runDateStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10) - 1;
  const day = parseInt(dayStr, 10);

  if (config.timing === 'days_offset') {
    const d = new Date(year, month, day);
    d.setDate(d.getDate() + (config.daysOffset || 15));
    const nextY = d.getFullYear();
    const nextM = String(d.getMonth() + 1).padStart(2, '0');
    const nextD = String(d.getDate()).padStart(2, '0');
    return `${nextY}-${nextM}-${nextD}`;
  }

  // Default: 'first_day_next_month'
  const nextMonthDate = new Date(year, month + 1, 1);
  const nextY = nextMonthDate.getFullYear();
  const nextM = String(nextMonthDate.getMonth() + 1).padStart(2, '0');
  return `${nextY}-${nextM}-01`;
}

/**
 * Generate starter recurring schedules if none exist.
 */
export function generateDefaultRecurringSchedules(
  userId: string,
  accounts: Account[]
): RecurringSchedule[] {
  const cashAcc = accounts.find((a) => a.type === 'asset' && a.code.startsWith('10')) || accounts[0];
  const rentAcc = accounts.find((a) => a.type === 'expense' && a.code.startsWith('52')) || accounts[0];
  const revAcc = accounts.find((a) => a.type === 'income') || accounts[0];
  const arAcc = accounts.find((a) => a.type === 'asset' && a.code.startsWith('11')) || accounts[0];
  const depAcc = accounts.find((a) => a.type === 'expense' && a.code.startsWith('55')) || accounts[0];
  const accumDepAcc = accounts.find((a) => a.type === 'asset' && a.code.startsWith('18')) || accounts[0];

  const todayIso = todayLocalISO();

  return [
    {
      id: `sched-rent-${Date.now()}`,
      userId,
      title: 'Commercial Office Space Lease',
      category: 'rent',
      frequency: 'monthly',
      startDate: todayIso,
      nextRunDate: todayIso,
      endDate: null,
      isActive: true,
      description: 'Monthly office rental fee paid via wire transfer.',
      referencePrefix: 'RENT-LSE',
      totalAmount: 1850.0,
      lines: [
        {
          id: 'line-r1',
          accountId: rentAcc?.id || 'rent',
          accountCode: rentAcc?.code || '5200',
          accountName: rentAcc?.name || 'Rent Expense',
          accountType: rentAcc?.type || 'expense',
          accountRef: 'J520',
          lineDescription: 'Monthly office rent lease payment',
          debit: 1850.0,
          credit: 0,
        },
        {
          id: 'line-r2',
          accountId: cashAcc?.id || 'cash',
          accountCode: cashAcc?.code || '1000',
          accountName: cashAcc?.name || 'Operating Cash',
          accountType: cashAcc?.type || 'asset',
          accountRef: 'J001',
          lineDescription: 'Disbursement via wire transfer',
          debit: 0,
          credit: 1850.0,
        },
      ],
      autoReversal: {
        enabled: false,
        timing: 'first_day_next_month',
      },
      history: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: `sched-accrual-${Date.now() + 1}`,
      userId,
      title: 'Accrued Unbilled Retainer Revenue (Auto-Reversal)',
      category: 'accrual',
      frequency: 'monthly',
      startDate: todayIso,
      nextRunDate: todayIso,
      endDate: null,
      isActive: true,
      description: 'Monthly unbilled consulting accrual automatically reversing on day 1 of next month.',
      referencePrefix: 'ACCR-REV',
      totalAmount: 3200.0,
      lines: [
        {
          id: 'line-a1',
          accountId: arAcc?.id || 'ar',
          accountCode: arAcc?.code || '1100',
          accountName: arAcc?.name || 'Accounts Receivable',
          accountType: arAcc?.type || 'asset',
          accountRef: 'J110',
          lineDescription: 'Unbilled monthly consulting accrual',
          debit: 3200.0,
          credit: 0,
        },
        {
          id: 'line-a2',
          accountId: revAcc?.id || 'rev',
          accountCode: revAcc?.code || '4000',
          accountName: revAcc?.name || 'Consulting Revenue',
          accountType: revAcc?.type || 'income',
          accountRef: 'J400',
          lineDescription: 'Earned revenue accrual recognition',
          debit: 0,
          credit: 3200.0,
        },
      ],
      autoReversal: {
        enabled: true,
        timing: 'first_day_next_month',
        memoPrefix: 'AUTO-REVERSAL ACCRUAL: ',
      },
      history: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: `sched-deprec-${Date.now() + 2}`,
      userId,
      title: 'Office Hardware & POS Depreciation',
      category: 'depreciation',
      frequency: 'monthly',
      startDate: todayIso,
      nextRunDate: todayIso,
      endDate: null,
      isActive: true,
      description: 'Straight-line asset depreciation amortization.',
      referencePrefix: 'DEP-AMORT',
      totalAmount: 350.0,
      lines: [
        {
          id: 'line-d1',
          accountId: depAcc?.id || 'dep',
          accountCode: depAcc?.code || '5500',
          accountName: depAcc?.name || 'Depreciation Expense',
          accountType: depAcc?.type || 'expense',
          accountRef: 'J550',
          lineDescription: 'Monthly straight-line hardware depreciation',
          debit: 350.0,
          credit: 0,
        },
        {
          id: 'line-d2',
          accountId: accumDepAcc?.id || 'accum-dep',
          accountCode: accumDepAcc?.code || '1800',
          accountName: accumDepAcc?.name || 'Accumulated Depreciation',
          accountType: accumDepAcc?.type || 'asset',
          accountRef: 'J180',
          lineDescription: 'Asset contra-account accumulation',
          debit: 0,
          credit: 350.0,
        },
      ],
      autoReversal: {
        enabled: false,
        timing: 'first_day_next_month',
      },
      history: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
}

/**
 * Fetch all recurring schedules for user.
 */
export async function getRecurringSchedules(
  userId: string,
  _accounts: Account[],
  isDemo = false
): Promise<RecurringSchedule[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    return loadDemoRecurring(userId);
  }

  try {
    const colRef = collection(db, 'users', userId, 'recurringSchedules');
    const snap = await getDocs(colRef);
    if (snap.empty) {
      return [];
    }

    const list: RecurringSchedule[] = [];
    snap.forEach((d) => list.push(d.data() as RecurringSchedule));
    return list;
  } catch (err) {
    console.error('Error fetching recurring schedules from Firestore:', err);
    return loadDemoRecurring(userId);
  }
}

/**
 * Save / Create a recurring schedule.
 */
export async function saveRecurringSchedule(
  userId: string,
  schedule: RecurringSchedule,
  isDemo = false
): Promise<RecurringSchedule> {
  const updated: RecurringSchedule = {
    ...schedule,
    updatedAt: new Date().toISOString(),
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const list = loadDemoRecurring(userId);
    const existingIdx = list.findIndex((s) => s.id === updated.id);
    if (existingIdx !== -1) {
      list[existingIdx] = updated;
    } else {
      list.unshift(updated);
    }
    saveDemoRecurring(userId, list);
    return updated;
  }

  try {
    const docRef = doc(db, 'users', userId, 'recurringSchedules', updated.id);
    await setDoc(docRef, stripUndefined(updated));
    return updated;
  } catch (err) {
    console.error('Error saving recurring schedule in Firestore:', err);
    throw err;
  }
}

/**
 * Delete a recurring schedule.
 */
export async function deleteRecurringSchedule(
  userId: string,
  scheduleId: string,
  isDemo = false
): Promise<void> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const list = loadDemoRecurring(userId).filter((s) => s.id !== scheduleId);
    saveDemoRecurring(userId, list);
    return;
  }

  try {
    const docRef = doc(db, 'users', userId, 'recurringSchedules', scheduleId);
    await deleteDoc(docRef);
  } catch (err) {
    console.error('Error deleting recurring schedule in Firestore:', err);
    throw err;
  }
}

/**
 * Toggle Active / Paused state.
 */
export async function toggleRecurringScheduleActive(
  userId: string,
  scheduleId: string,
  isActive: boolean,
  isDemo = false
): Promise<void> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const list = loadDemoRecurring(userId);
    const item = list.find((s) => s.id === scheduleId);
    if (item) {
      item.isActive = isActive;
      item.updatedAt = new Date().toISOString();
      saveDemoRecurring(userId, list);
    }
    return;
  }

  try {
    const docRef = doc(db, 'users', userId, 'recurringSchedules', scheduleId);
    await updateDoc(docRef, { isActive, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Error toggling recurring schedule:', err);
    throw err;
  }
}

/**
 * Execute a recurring occurrence:
 * 1. Creates the journal entry in ledger.
 * 2. Advances the nextRunDate by frequency.
 * 3. If autoReversal is enabled, creates the reversing entry (swapping debits and credits)
 *    on the calculated reversal date.
 * 4. Logs to history.
 */
export async function executeRecurringSchedule(
  userId: string,
  schedule: RecurringSchedule,
  postingDate?: string,
  isDemo = false
): Promise<{
  originalEntryId: string;
  originalEntryNumber: string;
  reversalEntryId?: string | null;
  reversalEntryNumber?: string | null;
  updatedSchedule: RecurringSchedule;
}> {
  const runDate = postingDate || schedule.nextRunDate || todayLocalISO();
  const refNum = `${schedule.referencePrefix}-${runDate.replace(/-/g, '')}`;
  const activeCurrency = getPreferredCurrency();

  // 1. Post the original journal entry
  const supportedFrequency =
    schedule.frequency === 'semiannually' ? 'annually' : schedule.frequency;
  const entryNature =
    schedule.category === 'accrual' || schedule.category === 'depreciation'
      ? 'adjusting'
      : 'operating';

  const originalEntry = await createJournalEntry(
    userId,
    {
      entryNature,
      entryDate: runDate,
      referenceNumber: refNum,
      description: `${schedule.title} (${schedule.frequency} occurrence)`,
      notes: `Recurring schedule ID: ${schedule.id}. ${schedule.description}`,
      isRecurring: true,
      recurringFrequency: supportedFrequency,
      currency: activeCurrency,
      lines: schedule.lines.map((l, idx) => ({
        accountId: l.accountId,
        accountCode: l.accountCode,
        accountName: l.accountName,
        accountType: l.accountType,
        accountRef: l.accountRef,
        debit: l.debit,
        credit: l.credit,
        lineDescription: l.lineDescription,
        orderIndex: idx,
      })),
    },
    isDemo
  );

  let reversalEntryId: string | null = null;
  let reversalEntryNumber: string | null = null;
  let reversalDate: string | null = null;

  // 2. If Auto-Reversal is enabled, automatically generate and post the reversed entry!
  if (schedule.autoReversal && schedule.autoReversal.enabled) {
    reversalDate = calculateAutoReversalDate(runDate, schedule.autoReversal);
    const prefix = schedule.autoReversal.memoPrefix || 'AUTO-REVERSAL ACCRUAL: ';

    // Invert debits and credits
    const reversedLines = schedule.lines.map((l, idx) => ({
      accountId: l.accountId,
      accountCode: l.accountCode,
      accountName: l.accountName,
      accountType: l.accountType,
      accountRef: l.accountRef,
      debit: l.credit, // SWAP
      credit: l.debit, // SWAP
      lineDescription: `${prefix}${l.lineDescription}`,
      orderIndex: idx,
    }));

    const reversalEntry = await createJournalEntry(
      userId,
      {
        entryNature: 'reversing',
        reversedEntryId: originalEntry.id,
        entryDate: reversalDate,
        referenceNumber: `REV-${refNum}`,
        description: `${prefix}${schedule.title} (Reversing ${originalEntry.entryNumber})`,
        notes: `Automatically generated accrual reversal for ${originalEntry.entryNumber} dated ${runDate}.`,
        isRecurring: false,
        currency: activeCurrency,
        lines: reversedLines,
      },
      isDemo
    );

    reversalEntryId = reversalEntry.id;
    reversalEntryNumber = reversalEntry.entryNumber;
  }

  // 3. Advance nextRunDate
  const nextDate = calculateNextRunDate(runDate, schedule.frequency);

  // 4. Record history log
  const logItem: RecurringExecutionLog = {
    id: `log-${Date.now()}`,
    timestamp: new Date().toISOString(),
    runDate,
    postedEntryId: originalEntry.id,
    postedEntryNumber: originalEntry.entryNumber,
    reversalEntryId,
    reversalEntryNumber,
    reversalDate,
    status: reversalEntryId ? 'reversed' : 'posted',
    notes: `Posted on ${new Date().toLocaleDateString()}`,
  };

  const updatedSchedule: RecurringSchedule = {
    ...schedule,
    nextRunDate: nextDate,
    history: [logItem, ...(schedule.history || [])],
    updatedAt: new Date().toISOString(),
  };

  await saveRecurringSchedule(userId, updatedSchedule, isDemo);

  return {
    originalEntryId: originalEntry.id,
    originalEntryNumber: originalEntry.entryNumber,
    reversalEntryId,
    reversalEntryNumber,
    updatedSchedule,
  };
}
