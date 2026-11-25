import type { TFunction } from 'i18next';
import { z } from 'zod';

/** The company name, as the create and edit forms ask for it. */
export function companyNameSchema(t: TFunction) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t('companies.form.nameRequired'))
      .max(120, t('users.form.maxLength', { count: 120 })),
  });
}
