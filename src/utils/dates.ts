/**
 * Local-timezone date helpers.
 * Avoids `new Date().toISOString().slice(0, 10)`, which shifts dates around UTC midnight.
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Format a Date object into YYYY-MM-DD in the user's LOCAL timezone.
 */
export function formatLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

/**
 * Return today's date in YYYY-MM-DD in the user's LOCAL timezone.
 */
export function todayLocalISO(): string {
  return formatLocalDateISO(new Date());
}

/**
 * Return current year-month in YYYY-MM in the user's LOCAL timezone.
 */
export function currentMonthLocalISO(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/**
 * Extract the 4-digit integer year from an ISO YYYY-MM-DD string, falling back to local current year.
 */
export function extractEntryYear(isoDate?: string | null): number {
  if (isoDate && typeof isoDate === 'string') {
    const match = /^(\d{4})/.exec(isoDate.trim());
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed >= 1900 && parsed <= 9999) {
        return parsed;
      }
    }
  }
  return new Date().getFullYear();
}

/**
 * Return { start, end } YYYY-MM-DD bounds for a given local year and 0-based month index.
 */
export function getMonthPeriodBounds(year: number, monthIndex0: number): { start: string; end: string } {
  const start = formatLocalDateISO(new Date(year, monthIndex0, 1));
  const end = formatLocalDateISO(new Date(year, monthIndex0 + 1, 0));
  return { start, end };
}

/**
 * Return { start, end } YYYY-MM-DD bounds for the current local month.
 */
export function getCurrentMonthBounds(refDate: Date = new Date()): { start: string; end: string } {
  return getMonthPeriodBounds(refDate.getFullYear(), refDate.getMonth());
}

/**
 * Return { start, end } YYYY-MM-DD bounds for a given calendar year.
 */
export function getYearPeriodBounds(year: number): { start: string; end: string } {
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
}

/**
 * Return { start, end } YYYY-MM-DD bounds for the current local year.
 */
export function getCurrentYearBounds(refDate: Date = new Date()): { start: string; end: string } {
  return getYearPeriodBounds(refDate.getFullYear());
}

/**
 * Return the YYYY-MM-DD date N days relative to today (in local timezone).
 */
export function offsetDaysLocalISO(offsetDays: number, fromDate: Date = new Date()): string {
  const d = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate() + offsetDays);
  return formatLocalDateISO(d);
}
