import { AccountType } from './account';

export type RecurringFrequency =
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'semiannually'
  | 'annually';

export type RecurringCategory =
  | 'rent'
  | 'depreciation'
  | 'payroll'
  | 'insurance'
  | 'subscription'
  | 'accrual'
  | 'other';

export type AutoReversalTiming = 'first_day_next_month' | 'days_offset' | 'specific_date';

export interface RecurringLineItem {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  accountRef?: string;
  lineDescription: string;
  debit: number;
  credit: number;
}

export interface RecurringAutoReversalConfig {
  enabled: boolean;
  timing: AutoReversalTiming;
  daysOffset?: number; // e.g. 15 days later
  specificDate?: string;
  memoPrefix?: string; // default: "AUTO-REVERSAL ACCRUAL: "
}

export interface RecurringExecutionLog {
  id: string;
  timestamp: string;
  runDate: string;
  postedEntryId: string;
  postedEntryNumber: string;
  reversalEntryId?: string | null;
  reversalEntryNumber?: string | null;
  reversalDate?: string | null;
  status: 'posted' | 'reversed' | 'failed';
  notes?: string;
}

export interface RecurringSchedule {
  id: string;
  userId: string;
  title: string;
  category: RecurringCategory;
  frequency: RecurringFrequency;
  startDate: string; // YYYY-MM-DD
  nextRunDate: string; // YYYY-MM-DD
  endDate?: string | null;
  isActive: boolean;
  description: string;
  referencePrefix: string; // e.g. "REC-RENT", "ACCR-EXP"
  lines: RecurringLineItem[];
  totalAmount: number;
  autoReversal: RecurringAutoReversalConfig;
  history: RecurringExecutionLog[];
  createdAt: string;
  updatedAt: string;
}
