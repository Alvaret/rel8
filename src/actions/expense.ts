import { ActionError, defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import {
  buildExpenseEntries,
  generatePeriods,
  isValidDate,
  isValidPeriod,
  normalizeSubcategoryKey,
  normalizeSubcategoryName,
} from '@/lib/expense';
import type { ExpenseCategory, ExpenseRecurrence, ExpenseSource } from '@/lib/supabase/types';

const periodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Introduce un mes válido (por ejemplo, 2026-09).');

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,9}(?:[.,]\d{1,2})?$/, 'Introduce un importe válido (por ejemplo, 1250,50).');

const uuidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Identificador no válido.');

const selectedMonthsSchema = z
  .string()
  .nullish()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map(Number),
  )
  .refine((months) => months.every((month) => Number.isInteger(month) && month >= 1 && month <= 12), {
    message: 'Selecciona meses válidos.',
  })
  .refine((months) => new Set(months).size === months.length, {
    message: 'No repitas meses.',
  });

function parseAmount(value: string): number {
  if (!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(value)) {
    throw new ActionError({
      code: 'BAD_REQUEST',
      message: 'Introduce un importe válido (por ejemplo, 1250,50).',
    });
  }

  const cents = Math.round(Number(value.replace(',', '.')) * 100);
  if (cents <= 0) {
    throw new ActionError({ code: 'BAD_REQUEST', message: 'El importe debe ser mayor que cero.' });
  }
  return cents;
}

function fail(message = 'No se pudo guardar el gasto. Inténtalo de nuevo.'): never {
  throw new ActionError({ code: 'INTERNAL_SERVER_ERROR', message });
}

const expenseShape = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Escribe un nombre para el gasto.')
      .max(80, 'El nombre no puede superar los 80 caracteres.'),
    category: z.enum(['planned', 'financing']),
    subcategoryName: z
      .string()
      .trim()
      .min(1, 'Elige o escribe una subcategoría.')
      .max(60, 'La subcategoría no puede superar los 60 caracteres.'),
    amount: amountSchema,
    type: z.enum(['one_time', 'recurring']),
    recurrence: z.enum(['', 'monthly', 'selected_months']).nullish(),
    startPeriod: periodSchema,
    endPeriod: periodSchema,
    selectedMonths: selectedMonthsSchema,
    expectedDate: z.string().nullish(),
    sourceId: uuidSchema.optional(),
    effectiveFrom: z.string().nullish(),
  })
  .refine((value) => value.type !== 'recurring' || Boolean(value.recurrence), {
    message: 'Elige la periodicidad del gasto.',
    path: ['recurrence'],
  })
  .refine((value) => value.type !== 'one_time' || isValidDate(value.expectedDate ?? ''), {
    message: 'Introduce la fecha prevista del gasto.',
    path: ['expectedDate'],
  })
  .refine((value) => value.endPeriod >= value.startPeriod, {
    message: 'El mes de fin no puede ser anterior al de inicio.',
    path: ['endPeriod'],
  })
  .refine((value) => value.recurrence !== 'selected_months' || value.selectedMonths.length > 0, {
    message: 'Selecciona al menos un mes.',
    path: ['selectedMonths'],
  })
  .refine(
    (value) =>
      value.type !== 'one_time' ||
      (value.startPeriod === value.expectedDate?.slice(0, 7) &&
        value.endPeriod === value.expectedDate?.slice(0, 7)),
    { message: 'El mes del gasto debe coincidir con la fecha prevista.', path: ['expectedDate'] },
  );

async function resolveSubcategoryId(
  context: { locals: App.Locals },
  userId: string,
  rawName: string,
): Promise<string> {
  const name = normalizeSubcategoryName(rawName);
  const normalized = normalizeSubcategoryKey(name);
  if (!name) {
    throw new ActionError({ code: 'BAD_REQUEST', message: 'Elige o escribe una subcategoría.' });
  }

  const { data: existing, error: findError } = await context.locals.supabase
    .from('expense_subcategories')
    .select('id')
    .eq('user_id', userId)
    .eq('name_normalized', normalized)
    .maybeSingle();

  if (findError) fail();
  if (existing?.id) return existing.id as string;

  const { data: created, error: createError } = await context.locals.supabase
    .from('expense_subcategories')
    .insert({ user_id: userId, name, name_normalized: normalized })
    .select('id')
    .single();

  if (!createError && created?.id) return created.id as string;

  // Carrera: puede existir ya; reintentar lectura.
  const { data: retry } = await context.locals.supabase
    .from('expense_subcategories')
    .select('id')
    .eq('user_id', userId)
    .eq('name_normalized', normalized)
    .maybeSingle();

  if (retry?.id) return retry.id as string;
  fail('No se pudo guardar la subcategoría. Inténtalo de nuevo.');
}

export const expense = {
  create: defineAction({
    accept: 'form',
    input: expenseShape,
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para guardar gastos.' });
      }

      const recurrence: ExpenseRecurrence | null =
        input.type === 'recurring' ? ((input.recurrence ?? '') as ExpenseRecurrence) : null;
      const selectedMonths = recurrence === 'selected_months' ? [...new Set(input.selectedMonths)] : [];
      const periods =
        input.type === 'one_time'
          ? [input.expectedDate!.slice(0, 7)]
          : generatePeriods(input.startPeriod, input.endPeriod, recurrence!, selectedMonths);

      if (periods.length === 0) {
        throw new ActionError({
          code: 'BAD_REQUEST',
          message: 'Revisa el rango de meses: no hay ningún gasto que generar.',
        });
      }

      const amountCents = parseAmount(input.amount);
      const subcategoryId = await resolveSubcategoryId(context, claims.sub, input.subcategoryName);

      const { data: source, error } = await context.locals.supabase
        .from('expense_sources')
        .insert({
          user_id: claims.sub,
          name: input.name,
          category: input.category as ExpenseCategory,
          subcategory_id: subcategoryId,
          amount_cents: amountCents,
          currency: 'EUR',
          type: input.type,
          recurrence,
          start_period: input.startPeriod,
          end_period: input.endPeriod,
          selected_months: selectedMonths,
        })
        .select('id')
        .single();

      if (error || !source) fail();

      const { error: entriesError } = await context.locals.supabase.from('expense_entries').insert(
        buildExpenseEntries(
          source.id as string,
          claims.sub,
          periods,
          amountCents,
          input.type === 'one_time' ? input.expectedDate! : null,
        ),
      );

      if (entriesError) {
        await context.locals.supabase.from('expense_sources').delete().eq('id', source.id as string);
        fail('No se pudieron generar las fechas del gasto. Inténtalo de nuevo.');
      }

      return { ok: true, sourceId: source.id as string };
    },
  }),

  updateSource: defineAction({
    accept: 'form',
    input: expenseShape,
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para editar gastos.' });
      }
      if (!input.sourceId) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Falta el gasto que quieres editar.' });
      }
      if (input.effectiveFrom && !isValidPeriod(input.effectiveFrom)) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Indica desde qué mes aplicar el nuevo importe.' });
      }

      const { data: row, error: sourceError } = await context.locals.supabase
        .from('expense_sources')
        .select('*')
        .eq('id', input.sourceId)
        .eq('user_id', claims.sub)
        .maybeSingle();

      if (sourceError) fail();
      if (!row) {
        throw new ActionError({ code: 'FORBIDDEN', message: 'No encontramos ese gasto.' });
      }

      const source = row as ExpenseSource;
      const newAmount = parseAmount(input.amount);
      const amountChanged = newAmount !== source.amount_cents;
      if (amountChanged && !input.effectiveFrom) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Indica desde qué mes aplicar el nuevo importe.' });
      }

      const recurrence: ExpenseRecurrence | null =
        input.type === 'recurring' ? ((input.recurrence ?? '') as ExpenseRecurrence) : null;
      const selectedMonths = recurrence === 'selected_months' ? [...new Set(input.selectedMonths)] : [];
      const periods =
        input.type === 'one_time'
          ? [input.expectedDate!.slice(0, 7)]
          : generatePeriods(input.startPeriod, input.endPeriod, recurrence!, selectedMonths);

      if (periods.length === 0) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Revisa el rango de meses: no hay ningún gasto que generar.' });
      }

      const subcategoryId = await resolveSubcategoryId(context, claims.sub, input.subcategoryName);

      const { error: updateError } = await context.locals.supabase
        .from('expense_sources')
        .update({
          name: input.name,
          category: input.category as ExpenseCategory,
          subcategory_id: subcategoryId,
          amount_cents: newAmount,
          type: input.type,
          recurrence,
          start_period: input.startPeriod,
          end_period: input.endPeriod,
          selected_months: selectedMonths,
        })
        .eq('id', source.id)
        .eq('user_id', claims.sub);

      if (updateError) fail();

      const { data: existingRows, error: existingError } = await context.locals.supabase
        .from('expense_entries')
        .select('id, period, paid_at')
        .eq('source_id', source.id)
        .eq('user_id', claims.sub);

      if (existingError) fail();

      const existing = (existingRows ?? []) as Pick<import('@/lib/supabase/types').ExpenseEntry, 'id' | 'period' | 'paid_at'>[];
      const periodSet = new Set(periods);
      const toDeleteIds = existing
        .filter((entry) => !entry.paid_at && !periodSet.has(entry.period))
        .map((entry) => entry.id);

      if (toDeleteIds.length > 0) {
        const { error: deleteError } = await context.locals.supabase
          .from('expense_entries')
          .delete()
          .in('id', toDeleteIds)
          .eq('user_id', claims.sub)
          .is('paid_at', null);
        if (deleteError) fail();
      }

      const existingPeriods = new Set(existing.map((entry) => entry.period));
      const missing = periods.filter((period) => !existingPeriods.has(period));
      if (missing.length > 0) {
        const { error: insertError } = await context.locals.supabase.from('expense_entries').insert(
          buildExpenseEntries(source.id, claims.sub, missing, newAmount, input.type === 'one_time' ? input.expectedDate! : null),
        );
        if (insertError) fail();
      }

      if (amountChanged && input.effectiveFrom) {
        const { error: amountError } = await context.locals.supabase
          .from('expense_entries')
          .update({ amount_cents: newAmount, uses_template_amount: true })
          .eq('source_id', source.id)
          .eq('user_id', claims.sub)
          .eq('uses_template_amount', true)
          .is('paid_at', null)
          .gte('period', input.effectiveFrom);
        if (amountError) fail();
      }

      return { ok: true, sourceId: source.id };
    },
  }),

  deleteSource: defineAction({
    accept: 'form',
    input: z.object({ sourceId: uuidSchema }),
    handler: async ({ sourceId }, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para eliminar gastos.' });
      }

      const { count, error: paidError } = await context.locals.supabase
        .from('expense_entries')
        .select('id', { count: 'exact', head: true })
        .eq('source_id', sourceId)
        .eq('user_id', claims.sub)
        .not('paid_at', 'is', null);

      if (paidError) fail();
      if ((count ?? 0) > 0) {
        throw new ActionError({
          code: 'CONFLICT',
          message: 'No se puede borrar un gasto que ya tiene pagos registrados.',
        });
      }

      const { error } = await context.locals.supabase
        .from('expense_sources')
        .delete()
        .eq('id', sourceId)
        .eq('user_id', claims.sub);

      if (error) fail();
      return { ok: true };
    },
  }),

  togglePaid: defineAction({
    accept: 'form',
    input: z.object({ entryId: uuidSchema, paid: z.enum(['true', 'false']) }),
    handler: async ({ entryId, paid }, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para actualizar este gasto.' });
      }

      const { error } = await context.locals.supabase
        .from('expense_entries')
        .update({ paid_at: paid === 'true' ? new Date().toISOString() : null })
        .eq('id', entryId)
        .eq('user_id', claims.sub);

      if (error) fail();
      return { ok: true };
    },
  }),

  updateEntryAmount: defineAction({
    accept: 'form',
    input: z.object({ entryId: uuidSchema, amount: amountSchema }),
    handler: async ({ entryId, amount }, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para editar este gasto.' });
      }

      const amountCents = parseAmount(amount);
      const { error } = await context.locals.supabase
        .from('expense_entries')
        .update({ amount_cents: amountCents, uses_template_amount: false })
        .eq('id', entryId)
        .eq('user_id', claims.sub)
        .is('paid_at', null);

      if (error) {
        throw new ActionError({
          code: 'BAD_REQUEST',
          message: 'No se pudo actualizar el importe. Si ya está pagado, desmárcalo antes.',
        });
      }

      return { ok: true };
    },
  }),
};
