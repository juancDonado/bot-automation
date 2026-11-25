import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/application/errors';
import { i18n } from '@/ui/i18n/i18n';

/**
 * What to say when a request failed: the API's own message when it sent one, the server being
 * unreachable, or `fallback`.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.code === 'NETWORK') return i18n.t('common.networkError');
  return error.message || fallback;
}

/** "Couldn't save, try again", in the language on screen. */
export function genericSaveError(): string {
  return i18n.t('common.saveFailed');
}

interface ApplyOptions<T extends FieldValues> {
  /** Fields of the form the API may complain about; other field errors go to the general message. */
  fields?: readonly Path<T>[];
  /** What to say on a duplicate (409) instead of the message of the API. */
  conflict?: string;
}

/**
 * Shows a failed save on the form: field errors of a 400 go next to their
 * input; the return value is the message for the whole form (null when the
 * fields already say everything).
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  options: ApplyOptions<T> = {},
): string | null {
  if (!(error instanceof ApiError)) return genericSaveError();
  if (error.code === 'NETWORK') return i18n.t('common.networkError');
  if (error.status === 409) return options.conflict ?? error.message;
  if (error.status !== 400) return genericSaveError();

  const known = new Set<string>(options.fields ?? []);
  const unplaced: string[] = [];
  const entries = Object.entries(error.fieldErrors);
  for (const [field, message] of entries) {
    if (known.has(field)) setError(field as Path<T>, { message });
    else unplaced.push(`${field}: ${message}`);
  }
  if (entries.length === 0) return error.message;
  return unplaced.length > 0 ? unplaced.join(' · ') : null;
}
