import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_AI_SYSTEM_PROMPT_LENGTH, type TenantView } from '@/domain/tenant';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Label } from '@/ui/components/ui/label';
import { Textarea } from '@/ui/components/ui/textarea';
import { cn } from '@/ui/lib/cn';
import { genericSaveError } from '@/ui/lib/form-errors';
import { formatNumber } from '@/ui/lib/format';
import { useServices } from '@/ui/services-context';

/** The business knowledge and conduct rules of the company's bot, shared by every channel. */
export function PromptEditor({
  tenantId,
  prompt,
  draft,
  onDraftChange,
}: {
  tenantId: string;
  prompt: string;
  /** Text being edited before this editor was shown (e.g. coming back from another tab). */
  draft?: string;
  /** The text being edited, saved or not ("Prueba tu bot" uses it). */
  onDraftChange?: (text: string) => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const inputId = useId();
  const counterId = useId();
  const { tenants } = useServices();
  const queryClient = useQueryClient();
  const [text, setText] = useState(draft ?? prompt);
  const tooLong = text.length > MAX_AI_SYSTEM_PROMPT_LENGTH;

  const save = useMutation({
    mutationFn: () => tenants.update(tenantId, { aiSystemPrompt: text }),
    onSuccess: (company) => queryClient.setQueryData<TenantView>(['tenant', tenantId], company),
  });

  return (
    <Card role="region" aria-labelledby={titleId} className="flex min-h-0 flex-col gap-4 p-6">
      <div>
        <h2 id={titleId} className="text-base font-semibold">
          {t('bot.prompt.title')}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{t('bot.prompt.hint')}</p>
      </div>
      {save.isError ? <FormAlert>{genericSaveError()}</FormAlert> : null}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <Label htmlFor={inputId}>{t('bot.prompt.label')}</Label>
        <Textarea
          id={inputId}
          className="min-h-[220px] flex-1 resize-none leading-relaxed"
          value={text}
          aria-invalid={tooLong || undefined}
          aria-describedby={counterId}
          onChange={(event) => {
            save.reset();
            setText(event.target.value);
            onDraftChange?.(event.target.value);
          }}
        />
        <p
          id={counterId}
          className={cn('text-right text-xs tabular-nums', tooLong ? 'text-destructive' : 'text-muted-foreground')}
        >
          {formatNumber(text.length)} / {formatNumber(MAX_AI_SYSTEM_PROMPT_LENGTH)}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button disabled={tooLong || save.isPending || text === prompt} onClick={() => save.mutate()}>
          {save.isPending ? t('common.saving') : t('bot.prompt.save')}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {save.isSuccess ? t('channels.saved') : ''}
        </span>
      </div>
    </Card>
  );
}
