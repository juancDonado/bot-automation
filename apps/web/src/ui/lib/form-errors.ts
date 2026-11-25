import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError, type FieldIssue } from '@/application/errors';
import { i18n } from '@/ui/i18n/i18n';
import { es } from '@/ui/i18n/locales/es';

type ErrorCode = keyof typeof es.apiErrors.codes;
type FieldCode = keyof typeof es.apiErrors.field;
type StatusKey = keyof typeof es.apiErrors.status;

function isErrorCode(code: string | null): code is ErrorCode {
  return code !== null && Object.hasOwn(es.apiErrors.codes, code);
}

function isFieldCode(code: string): code is FieldCode {
  return Object.hasOwn(es.apiErrors.field, code);
}

function isStatusKey(status: string): status is StatusKey {
  return Object.hasOwn(es.apiErrors.status, status);
}

/** The text of a failed request from its code (with its values); null for a code the portal does not know. */
function describeCode(error: ApiError): string | null {
  if (error.code === 'NETWORK') return i18n.t('common.networkError');
  if (error.code === 'CONVERSATION_ASSIGNED_TO_OTHER' && error.params.assignee === undefined) {
    return i18n.t('apiErrors.codes.CONVERSATION_ASSIGNED_TO_SOMEONE');
  }
  return isErrorCode(error.code) ? i18n.t(`apiErrors.codes.${error.code}`, { ...error.params }) : null;
}

/** By status, for a code the portal does not know (a newer API); null when the status says nothing. */
function describeStatus(error: ApiError): string | null {
  const status = String(error.status);
  return isStatusKey(status) ? i18n.t(`apiErrors.status.${status}`) : null;
}

/** What to say about one invalid field of a 400 (`Debe tener al menos 12 caracteres`). */
function describeFieldIssue(issue: FieldIssue): string {
  return isFieldCode(issue.code)
    ? i18n.t(`apiErrors.field.${issue.code}`, { ...issue.params })
    : i18n.t('apiErrors.field.INVALID');
}

/**
 * What to say when a request failed: what the API reported (by its code), the server being
 * unreachable, or `fallback` (the screen's own words beat a generic text by status). Never the
 * API's own message.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  return describeCode(error) ?? fallback;
}

/** "Couldn't save, try again", in the language on screen. */
export function genericSaveError(): string {
  return i18n.t('common.saveFailed');
}

interface ApplyOptions<T extends FieldValues> {
  /** Fields of the form the API may complain about; other field errors go to the general message. */
  fields?: readonly Path<T>[];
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

  const entries = Object.entries(error.fieldErrors);
  if (error.status !== 400 || entries.length === 0) {
    return describeCode(error) ?? describeStatus(error) ?? genericSaveError();
  }

  const known = new Set<string>(options.fields ?? []);
  const unplaced: string[] = [];
  for (const [field, issue] of entries) {
    const message = describeFieldIssue(issue);
    if (known.has(field)) setError(field as Path<T>, { message });
    else unplaced.push(`${field}: ${message}`);
  }
  return unplaced.length > 0 ? unplaced.join(' · ') : null;
}
