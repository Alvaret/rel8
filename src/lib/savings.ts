import type { SavingsContribution } from '@/lib/supabase/types';
export { formatEur, formatExpectedDate, isValidDate } from '@/lib/finance';

export function savedAmountCents(initialAmountCents: number, contributions: SavingsContribution[]): number {
  return initialAmountCents + contributions.reduce((total, c) => total + c.amount_cents, 0);
}

export function progressPercent(savedCents: number, targetCents: number): number {
  if (targetCents <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((savedCents / targetCents) * 100)));
}

export function remainingCents(savedCents: number, targetCents: number): number {
  return Math.max(targetCents - savedCents, 0);
}

export function periodFromDate(date: string): string {
  return date.slice(0, 7);
}
