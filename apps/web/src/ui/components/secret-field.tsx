import { forwardRef, type InputHTMLAttributes } from 'react';
import { Field } from './field';
import { Input } from './ui/input';

interface SecretFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'placeholder'> {
  label: string;
  /** The stored secret as the API shows it (`••••oken`); null when there is none yet. */
  masked: string | null | undefined;
  error?: string;
}

/**
 * Input for a write-only secret. The stored value is never shown: only its
 * mask, as a placeholder. Leaving it empty keeps the stored one.
 */
export const SecretField = forwardRef<HTMLInputElement, SecretFieldProps>(({ label, masked, error, ...props }, ref) => (
  <Field label={label} error={error} hint={masked ? 'Dejalo vacío para conservar el actual' : undefined}>
    <Input ref={ref} type="password" autoComplete="new-password" placeholder={masked ?? ''} {...props} />
  </Field>
));
SecretField.displayName = 'SecretField';
