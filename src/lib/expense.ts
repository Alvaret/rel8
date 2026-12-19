import type { ExpenseCategory, ExpenseEntry, ExpenseRecurrence } from '@/lib/supabase/types';
export { formatEur, formatExpectedDate, formatPeriod, generatePeriods, isValidDate, isValidPeriod, periodToDate } from '@/lib/finance';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  planned: 'Planificados',
  financing: 'Financiaciones',
};

export function normalizeSubcategoryName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizeSubcategoryKey(value: string): string {
  return normalizeSubcategoryName(value).toLocaleLowerCase('es-ES');
}

/** Próxima ocurrencia no pagada por fecha prevista. */
export function nextPendingExpenseEntry(entries: ExpenseEntry[]): ExpenseEntry | undefined {
  return entries
    .filter((entry) => !entry.paid_at)
    .sort((left, right) => left.expected_date.localeCompare(right.expected_date))[0];
}

/** Suma de ocurrencias no pagadas (lo que queda por pagar). */
export function pendingAmountCents(entries: ExpenseEntry[]): number {
  return entries
    .filter((entry) => !entry.paid_at)
    .reduce((total, entry) => total + entry.amount_cents, 0);
}

export function buildExpenseEntries(
  sourceId: string,
  userId: string,
  periods: string[],
  amountCents: number,
  oneTimeDate: string | null,
): {
  user_id: string;
  source_id: string;
  amount_cents: number;
  uses_template_amount: boolean;
  expected_date: string;
  period: string;
}[] {
  return periods.map((period) => ({
    user_id: userId,
    source_id: sourceId,
    amount_cents: amountCents,
    uses_template_amount: true,
    expected_date: oneTimeDate ?? `${period}-01`,
    period,
  }));
}

export function matchesRecurrence(recurrence: ExpenseRecurrence | null): recurrence is ExpenseRecurrence {
  return recurrence === 'monthly' || recurrence === 'selected_months';
}
