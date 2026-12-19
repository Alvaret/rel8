import type { SupabaseClient } from '@supabase/supabase-js';

export interface MonthSummary {
  period: string;
  incomeCents: number;
  expenseCents: number;
  savingsCents: number;
  incomeAccumCents: number;
  expenseAccumCents: number;
  savingsAccumCents: number;
}

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function normalizePeriod(value: string | null | undefined): string {
  if (value && PERIOD_RE.test(value)) return value;
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function shiftPeriod(period: string, deltaMonths: number): string {
  const [y, m] = period.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatPeriodLabel(period: string): string {
  const date = new Date(`${period}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return period;
  const label = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function sum(rows: Array<{ amount_cents?: number | null }> | null | undefined): number {
  return (rows ?? []).reduce((total, row) => total + (row.amount_cents ?? 0), 0);
}

export async function loadMonthSummary(
  supabase: SupabaseClient,
  userId: string,
  period: string,
): Promise<MonthSummary> {
  const [incomeMonth, expenseMonth, savingsMonth, incomeAccum, expenseAccum, savingsAccum] = await Promise.all([
    supabase.from('income_entries').select('amount_cents').eq('user_id', userId).eq('period', period),
    supabase.from('expense_entries').select('amount_cents').eq('user_id', userId).eq('period', period),
    supabase.from('savings_contributions').select('amount_cents').eq('user_id', userId).eq('period', period),
    supabase.from('income_entries').select('amount_cents').eq('user_id', userId).lte('period', period),
    supabase.from('expense_entries').select('amount_cents').eq('user_id', userId).lte('period', period),
    supabase.from('savings_contributions').select('amount_cents').eq('user_id', userId).lte('period', period),
  ]);

  return {
    period,
    incomeCents: sum(incomeMonth.data),
    expenseCents: sum(expenseMonth.data),
    savingsCents: sum(savingsMonth.data),
    incomeAccumCents: sum(incomeAccum.data),
    expenseAccumCents: sum(expenseAccum.data),
    savingsAccumCents: sum(savingsAccum.data),
  };
}
