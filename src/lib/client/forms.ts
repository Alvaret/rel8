import { isActionError, isInputError } from 'astro:actions';

/** Convierte los errores de Astro Actions en un mensaje legible en español. */
export function readableError(error: unknown): string {
  if (isInputError(error)) {
    for (const messages of Object.values(error.fields ?? {})) {
      const message = messages?.[0];
      if (message) return message;
    }

    return 'Revisa los datos del formulario.';
  }

  if (isActionError(error)) {
    return error.message;
  }

  return 'No se pudo completar la operación. Inténtalo de nuevo.';
}

export function showFormMessage(
  element: HTMLElement | null,
  message: string,
  kind: 'error' | 'success' = 'error',
): void {
  if (!element) return;

  element.textContent = message;
  element.dataset.kind = kind;
  element.classList.remove('hidden');
}

export function hideFormMessage(element: HTMLElement | null): void {
  element?.classList.add('hidden');
}

export function setSubmitting(form: HTMLFormElement, loading: boolean): void {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!button) return;

  if (loading) {
    if (!button.dataset.label) {
      button.dataset.label = button.textContent?.trim() ?? '';
    }

    button.disabled = true;
    button.textContent = 'Un momento…';
    return;
  }

  button.disabled = false;

  if (button.dataset.label) {
    button.textContent = button.dataset.label;
  }
}
