export interface PeriodLock {
  id: string;
  periodName: string; // e.g. "2026-01", "2025-Q4"
  lockDate: string; // ISO date YYYY-MM-DD (all dates on or before this are locked)
  lockedAt: string;
  lockedBy: string;
  isLocked: boolean;
  notes?: string;
}

const PERIOD_LOCKS_STORAGE_KEY_PREFIX = 'e_accountant_period_locks_';

function getPeriodLocksKey(userId: string): string {
  return `${PERIOD_LOCKS_STORAGE_KEY_PREFIX}${userId}`;
}

export function getPeriodLocks(userId: string): PeriodLock[] {
  try {
    const raw = localStorage.getItem(getPeriodLocksKey(userId));
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to load period locks:', err);
  }
  return [];
}

export function savePeriodLocks(userId: string, locks: PeriodLock[]): void {
  try {
    localStorage.setItem(getPeriodLocksKey(userId), JSON.stringify(locks));
  } catch (err) {
    console.error('Failed to save period locks:', err);
  }
}

export function isDateInLockedPeriod(userId: string, date: string): { locked: boolean; reason?: string } {
  const locks = getPeriodLocks(userId);
  const activeLocks = locks.filter((l) => l.isLocked);

  for (const lock of activeLocks) {
    if (date <= lock.lockDate) {
      return {
        locked: true,
        reason: `Fiscal period up to ${lock.lockDate} is closed & locked under "${lock.periodName}". Unlock it in Reports > Closing to modify entries in this period.`,
      };
    }
  }

  return { locked: false };
}

export function toggleLockPeriod(
  userId: string,
  periodId: string,
  locked: boolean
): PeriodLock[] {
  const locks = getPeriodLocks(userId);
  const updated = locks.map((l) =>
    l.id === periodId ? { ...l, isLocked: locked, lockedAt: new Date().toISOString() } : l
  );
  savePeriodLocks(userId, updated);
  return updated;
}

export function createPeriodLock(
  userId: string,
  periodName: string,
  lockDate: string,
  notes?: string
): PeriodLock[] {
  const locks = getPeriodLocks(userId);
  const newLock: PeriodLock = {
    id: `lock-${Date.now()}`,
    periodName,
    lockDate,
    lockedAt: new Date().toISOString(),
    lockedBy: 'Administrator',
    isLocked: true,
    notes: notes || 'Standard fiscal closing lock.',
  };
  const updated = [newLock, ...locks];
  savePeriodLocks(userId, updated);
  return updated;
}
