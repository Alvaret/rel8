import { ActionError, defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { generatePeriods, isValidDate, isValidPeriod, periodToDate } from '@/lib/income';
import type { IncomeEntry, IncomeRecurrence, IncomeSource } from '@/lib/supabase/types';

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
    throw new ActionError({
      code: 'BAD_REQUEST',
      message: 'El importe debe ser mayor que cero.',
    });
  }

  return cents;
}

function fail(message = 'No se pudo guardar el ingreso. Inténtalo de nuevo.'): never {
  throw new ActionError({ code: 'INTERNAL_SERVER_ERROR', message });
}

const incomeFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Escribe un nombre para el ingreso.')
    .max(80, 'El nombre no puede superar los 80 caracteres.'),
  amount: amountSchema,
  type: z.enum(['one_time', 'recurring']),
  recurrence: z.enum(['', 'monthly', 'selected_months']).nullish(),
  startPeriod: periodSchema,
  endPeriod: periodSchema,
  selectedMonths: selectedMonthsSchema,
  expectedDate: z.string().nullish(),
};

const incomeShape = z
  .object({
    ...incomeFields,
    sourceId: uuidSchema.optional(),
    effectiveFrom: z.string().nullish(),
  })
  .refine((value) => value.type !== 'recurring' || Boolean(value.recurrence), {
    message: 'Elige la periodicidad del ingreso.',
    path: ['recurrence'],
  })
  .refine(
    (value) => value.type !== 'one_time' || isValidDate(value.expectedDate ?? ''),
    { message: 'Introduce la fecha prevista del ingreso.', path: ['expectedDate'] },
  )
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
    { message: 'El mes del ingreso debe coincidir con la fecha prevista.', path: ['expectedDate'] },
  );

export const income = {
  create: defineAction({
    accept: 'form',
    input: incomeShape,
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({
          code: 'UNAUTHORIZED',
          message: 'Inicia sesión para guardar ingresos.',
        });
      }

      const recurrence: IncomeRecurrence | null =
        input.type === 'recurring' ? ((input.recurrence ?? '') as IncomeRecurrence) : null;
      const selectedMonths = recurrence === 'selected_months' ? [...new Set(input.selectedMonths)] : [];
      const periods =
        input.type === 'one_time'
          ? [input.expectedDate!.slice(0, 7)]
          : generatePeriods(input.startPeriod, input.endPeriod, recurrence!, selectedMonths);

      if (periods.length === 0) {
        throw new ActionError({
          code: 'BAD_REQUEST',
          message: 'Revisa el rango de meses: no hay ningún ingreso que generar.',
        });
      }

      const amountCents = parseAmount(input.amount);
      const { data: source, error } = await context.locals.supabase
        .from('income_sources')
        .insert({
          user_id: claims.sub,
          name: input.name,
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

      const { error: entriesError } = await context.locals.supabase.from('income_entries').insert(
        periods.map((period) => ({
          user_id: claims.sub,
          source_id: source.id as string,
          amount_cents: amountCents,
          uses_template_amount: true,
          expected_date: input.type === 'one_time' ? input.expectedDate! : periodToDate(period),
          period,
        })),
      );

      if (entriesError) {
        await context.locals.supabase.from('income_sources').delete().eq('id', source.id as string);
        fail('No se pudieron generar las fechas del ingreso. Inténtalo de nuevo.');
      }

      return { ok: true, sourceId: source.id as string };
    },
  }),

  updateSource: defineAction({
    accept: 'form',
    input: incomeShape,
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({
          code: 'UNAUTHORIZED',
          message: 'Inicia sesión para editar ingresos.',
        });
      }

      if (!input.sourceId) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Falta el ingreso que quieres editar.' });
      }

      if (input.effectiveFrom && !isValidPeriod(input.effectiveFrom)) {
        throw new ActionError({
          code: 'BAD_REQUEST',
          message: 'Indica desde qué mes aplicar el nuevo importe.',
        });
      }

      const { data: row, error: sourceError } = await context.locals.supabase
        .from('income_sources')
        .select('*')
        .eq('id', input.sourceId)
        .eq('user_id', claims.sub)
        .maybeSingle();

      if (sourceError) fail();
      if (!row) {
        throw new ActionError({
          code: 'FORBIDDEN',
          message: 'No encontramos ese ingreso.',
        });
      }

      const source = row as IncomeSource;
      const newAmount = parseAmount(input.amount);
      const amountChanged = newAmount !== source.amount_cents;

      if (amountChanged && !input.effectiveFrom) {
        throw new ActionError({
          code: 'BAD_REQUEST',
          message: 'Indica desde qué mes aplicar el nuevo importe.',
        });
      }

      const recurrence: IncomeRecurrence | null =
        source.type === 'recurring' ? ((input.recurrence ?? '') as IncomeRecurrence) : null;
      if (source.type === 'recurring' && !recurrence) {
        throw new ActionError({
          code: 'BAD_REQUEST',
          message: 'Elige la periodicidad del ingreso.',
        });
      }

      const selectedMonths = recurrence === 'selected_months' ? [...new Set(input.selectedMonths)] : [];
      const oneTimeDate =
        source.type === 'one_time' && isValidDate(input.expectedDate ?? '')
          ? input.expectedDate!
          : null;
      const periods = generatePeriods(input.startPeriod, input.endPeriod, recurrence ?? 'monthly', selectedMonths);

      if (periods.length === 0) {
        throw new ActionError({
          code: 'BAD_REQUEST',
          message: 'Revisa el rango de meses: no hay ningún ingreso que generar.',
        });
      }

      const { data: entryRows, error: entriesError } = await context.locals.supabase
        .from('income_entries')
        .select('*')
        .eq('source_id', source.id)
        .eq('user_id', claims.sub);

      if (entriesError) fail();

      const entries = (entryRows ?? []) as IncomeEntry[];
      const desiredPeriods = new Set(periods);
      const effectiveFrom = input.effectiveFrom ?? input.startPeriod;

      // Los hijos recibidos nunca se tocan, aunque queden fuera del nuevo rango.
      const obsolete = entries
        .filter((entry) => !entry.received_at && !desiredPeriods.has(entry.period))
        .map((entry) => entry.id);

      if (obsolete.length > 0) {
        const { error } = await context.locals.supabase
          .from('income_entries')
          .delete()
          .in('id', obsolete);
        if (error) fail('No se pudo actualizar el calendario del ingreso. Inténtalo de nuevo.');
      }

      for (const entry of entries) {
        if (entry.received_at || !desiredPeriods.has(entry.period)) continue;

        const applyNewAmount = amountChanged && entry.period >= effectiveFrom;
        const amountCents = applyNewAmount ? newAmount : entry.amount_cents;

        const { error } = await context.locals.supabase
          .from('income_entries')
          .update({
            amount_cents: amountCents,
            uses_template_amount: amountCents === newAmount,
            expected_date: oneTimeDate ?? periodToDate(entry.period),
          })
          .eq('id', entry.id)
          .eq('user_id', claims.sub);

        if (error) fail('No se pudo actualizar las fechas del ingreso. Inténtalo de nuevo.');
      }

      const existingPeriods = new Set(entries.map((entry) => entry.period));
      const missing = periods
        .filter((period) => !existingPeriods.has(period))
        .map((period) => {
          const amountCents =
            amountChanged && period < effectiveFrom ? source.amount_cents : newAmount;

          return {
            user_id: claims.sub,
            source_id: source.id,
            amount_cents: amountCents,
            uses_template_amount: amountCents === newAmount,
            expected_date: oneTimeDate ?? periodToDate(period),
            period,
          };
        });

      if (missing.length > 0) {
        const { error } = await context.locals.supabase.from('income_entries').insert(missing);
        if (error) fail('No se pudieron generar las nuevas fechas. Inténtalo de nuevo.');
      }

      const { error: updateError } = await context.locals.supabase
        .from('income_sources')
        .update({
          name: input.name,
          amount_cents: newAmount,
          recurrence,
          start_period: input.startPeriod,
          end_period: input.endPeriod,
          selected_months: selectedMonths,
        })
        .eq('id', source.id)
        .eq('user_id', claims.sub);

      if (updateError) fail();

      return { ok: true, sourceId: source.id };
    },
  }),

  toggleReceived: defineAction({
    accept: 'form',
    input: z.object({
      entryId: uuidSchema,
      received: z.enum(['true', 'false']),
    }),
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({
          code: 'UNAUTHORIZED',
          message: 'Inicia sesión para actualizar tus ingresos.',
        });
      }

      const receivedAt = input.received === 'true' ? new Date().toISOString() : null;
      const { data, error } = await context.locals.supabase
        .from('income_entries')
        .update({ received_at: receivedAt })
        .eq('id', input.entryId)
        .eq('user_id', claims.sub)
        .select('id')
        .maybeSingle();

      if (error) fail('No se pudo actualizar el estado del ingreso. Inténtalo de nuevo.');
      if (!data) {
        throw new ActionError({ code: 'FORBIDDEN', message: 'No encontramos esa fecha de ingreso.' });
      }

      return { ok: true, received: receivedAt !== null };
    },
  }),

  updateEntryAmount: defineAction({
    accept: 'form',
    input: z.object({
      entryId: uuidSchema,
      amount: z.string().nullish(),
      useTemplate: z.string().nullish(),
    }),
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) {
        throw new ActionError({
          code: 'UNAUTHORIZED',
          message: 'Inicia sesión para actualizar tus ingresos.',
        });
      }

      const { data: entryRow, error: entryError } = await context.locals.supabase
        .from('income_entries')
        .select('source_id')
        .eq('id', input.entryId)
        .eq('user_id', claims.sub)
        .maybeSingle();

      if (entryError) fail();
      if (!entryRow) {
        throw new ActionError({ code: 'FORBIDDEN', message: 'No encontramos esa fecha de ingreso.' });
      }

      let amountCents: number;
      let usesTemplateAmount: boolean;

      if (input.useTemplate === 'on') {
        const { data: sourceRow, error: sourceError } = await context.locals.supabase
          .from('income_sources')
          .select('amount_cents')
          .eq('id', entryRow.source_id as string)
          .eq('user_id', claims.sub)
          .maybeSingle();

        if (sourceError || !sourceRow) fail();
        amountCents = sourceRow.amount_cents as number;
        usesTemplateAmount = true;
      } else {
        amountCents = parseAmount(input.amount ?? '');
        usesTemplateAmount = false;
      }

      const { error } = await context.locals.supabase
        .from('income_entries')
        .update({ amount_cents: amountCents, uses_template_amount: usesTemplateAmount })
        .eq('id', input.entryId)
        .eq('user_id', claims.sub);

      if (error) fail('No se pudo actualizar el importe. Inténtalo de nuevo.');

      return { ok: true };
    },
  }),
};
