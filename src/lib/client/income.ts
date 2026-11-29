import { actions } from 'astro:actions';
import { readableError, showFormMessage } from '@/lib/client/forms';

/** Sincroniza los campos condicionales del formulario de ingresos. */
export function setupIncomeFields(): void {
  const form = document.querySelector<HTMLFormElement>('[data-income-form]');
  if (!form) return;

  const oneTimeFields = form.querySelector<HTMLElement>('[data-one-time-fields]');
  const recurringFields = form.querySelector<HTMLElement>('[data-recurring-fields]');
  const selectedMonthsField = form.querySelector<HTMLElement>('[data-selected-months-field]');
  const expectedDate = form.querySelector<HTMLInputElement>('input[name="expectedDate"]');
  const monthChecks = Array.from(
    form.querySelectorAll<HTMLInputElement>('input[data-month-check]'),
  );
  const selectedMonthsInput = form.querySelector<HTMLInputElement>('[data-selected-months]');
  const pickers = Array.from(form.querySelectorAll<HTMLElement>('[data-period-picker]'));

  const syncPicker = (picker: HTMLElement): void => {
    const month = picker.querySelector<HTMLSelectElement>('[data-period-month]');
    const year = picker.querySelector<HTMLSelectElement>('[data-period-year]');
    const hidden = picker.querySelector<HTMLInputElement>('[data-period-value]');
    if (month && year && hidden) hidden.value = `${year.value}-${month.value}`;
  };

  const setPickerPeriod = (picker: HTMLElement, period: string): void => {
    const [year, month] = period.split('-');
    const monthSelect = picker.querySelector<HTMLSelectElement>('[data-period-month]');
    const yearSelect = picker.querySelector<HTMLSelectElement>('[data-period-year]');
    const hidden = picker.querySelector<HTMLInputElement>('[data-period-value]');

    if (monthSelect && month) monthSelect.value = month;
    if (yearSelect && year && Array.from(yearSelect.options).some((option) => option.value === year)) {
      yearSelect.value = year;
    }
    if (hidden) hidden.value = period;
  };

  const syncType = (): void => {
    const checkedType = form.querySelector<HTMLInputElement>('input[name="type"]:checked');
    const isOneTime = checkedType
      ? checkedType.value === 'one_time'
      : form.dataset.incomeType === 'one_time';

    oneTimeFields?.classList.toggle('hidden', !isOneTime);
    recurringFields?.classList.toggle('hidden', isOneTime);

    pickers.forEach((picker) => {
      picker.querySelectorAll<HTMLSelectElement>('select').forEach((select) => {
        select.disabled = isOneTime;
      });
    });

    if (isOneTime) syncExpectedDate();
  };

  const syncRecurrence = (): void => {
    const recurrence = form.querySelector<HTMLInputElement>('input[name="recurrence"]:checked')?.value;
    selectedMonthsField?.classList.toggle('hidden', recurrence !== 'selected_months');
  };

  const syncMonths = (): void => {
    if (!selectedMonthsInput) return;
    selectedMonthsInput.value = monthChecks
      .filter((check) => check.checked)
      .map((check) => check.value)
      .join(',');
  };

  const syncExpectedDate = (): void => {
    if (!expectedDate?.value) return;
    const period = expectedDate.value.slice(0, 7);
    pickers.forEach((picker) => setPickerPeriod(picker, period));
  };

  form.querySelectorAll<HTMLInputElement>('input[name="type"]').forEach((radio) => {
    radio.addEventListener('change', syncType);
  });

  form.querySelectorAll<HTMLInputElement>('input[name="recurrence"]').forEach((radio) => {
    radio.addEventListener('change', syncRecurrence);
  });

  pickers.forEach((picker) => {
    picker.querySelectorAll<HTMLSelectElement>('select').forEach((select) => {
      select.addEventListener('change', () => syncPicker(picker));
    });
  });

  expectedDate?.addEventListener('change', syncExpectedDate);
  monthChecks.forEach((check) => check.addEventListener('change', syncMonths));

  syncType();
  syncRecurrence();
  syncMonths();
}

/** Conecta los botones de recibido y el importe por hijo con sus Actions. */
export function setupEntryActions(messageSelector: string): void {
  const message = document.querySelector<HTMLElement>(messageSelector);

  document.querySelectorAll<HTMLFormElement>('[data-received-form]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { error } = await actions.income.toggleReceived(new FormData(form));

      if (error) {
        showFormMessage(message, readableError(error));
        return;
      }

      window.location.reload();
    });
  });

  document.querySelectorAll<HTMLFormElement>('[data-entry-amount-form]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { error } = await actions.income.updateEntryAmount(new FormData(form));

      if (error) {
        showFormMessage(message, readableError(error));
        return;
      }

      window.location.reload();
    });
  });
}
