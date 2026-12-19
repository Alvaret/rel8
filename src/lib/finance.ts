/** Utilidades compartidas de dinero/fechas para ingresos y gastos. */

export const MAX_PERIODS = 600;
const PERIOD_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function formatEur(cents: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency,
  }).format(cents / 100);
}

export function formatPeriod(period: string): string {
  const date = new Date(`${period}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return period;

  return new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatExpectedDate(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(value.getTime())) return date;

  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value);
}

export function periodToDate(period: string): string {
  return `${period}-01`;
}

export function isValidPeriod(period: string): boolean {
  return PERIOD_PATTERN.test(period);
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const value = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(value.getTime()) && value.toISOString().slice(0, 10) === date;
}

function periodIndex(period: string): number | null {
  const match = PERIOD_PATTERN.exec(period);
  if (!match) return null;
  return Number(match[1]) * 12 + Number(match[2]) - 1;
}

export type RecurrenceKind = 'monthly' | 'selected_months';

export function generatePeriods(
  startPeriod: string,
  endPeriod: string,
  recurrence: RecurrenceKind,
  selectedMonths: number[] = [],
): string[] {
  const start = periodIndex(startPeriod);
  const end = periodIndex(endPeriod);

  if (start === null || end === null || end < start || end - start + 1 > MAX_PERIODS) {
    return [];
  }

  const periods: string[] = [];

  for (let index = start; index <= end; index += 1) {
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;

    if (recurrence === 'selected_months' && !selectedMonths.includes(month)) {
      continue;
    }

    periods.push(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`);
  }

  return periods;
}
