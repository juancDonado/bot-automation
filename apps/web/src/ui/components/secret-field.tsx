import { forwardRef, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from './field';
import { Input } from './ui/input';

interface SecretFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'placeholder'> {
  label: string;
  /** The stored secret as the API shows it (`••••oken`); null when there is none yet. */
  masked: string | null | undefined;
  error?: string;
  /** Say "empty keeps it" inside the placeholder instead of a hint below (for compact forms). */
  hintInPlaceholder?: boolean;
}

/**
 * Input for a write-only secret. The stored value is never shown: only its
 * mask, as a placeholder. Leaving it empty keeps the stored one.
 */
export const SecretField = forwardRef<HTMLInputElement, SecretFieldProps>(
  ({ label, masked, error, hintInPlaceholder = false, ...props }, ref) => {
    const { t } = useTranslation();
    const keepHint = t('common.secretKeepHint');
    return (
      <Field
        label={label}
        error={error}
        hint={
          !masked ? undefined : hintInPlaceholder ? (
            // The placeholder says it on screen; screen readers get it here (they may skip placeholders).
            <span className="sr-only">{keepHint}</span>
          ) : (
            keepHint
          )
        }
      >
        <Input
          ref={ref}
          type="password"
          autoComplete="new-password"
          placeholder={masked ? (hintInPlaceholder ? t('common.secretKeepPlaceholder', { masked }) : masked) : ''}
          {...props}
        />
      </Field>
    );
  },
);
SecretField.displayName = 'SecretField';
