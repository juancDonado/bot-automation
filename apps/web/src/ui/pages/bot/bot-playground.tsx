import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Send } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useId, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlaygroundAction, PlaygroundExchange } from '@/application/ports/bot-playground.port';
import { Button } from '@/ui/components/ui/button';
import { ChatText } from '@/ui/components/chat-text';
import { Card } from '@/ui/components/ui/card';
import { Textarea } from '@/ui/components/ui/textarea';
import { cn } from '@/ui/lib/cn';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';

function actionText(action: PlaygroundAction, t: TFunction): string {
  if (!action.simulated) {
    return t(action.succeeded ? 'bot.playground.ran' : 'bot.playground.ranFailed', { tool: action.tool });
  }
  if (action.tool === 'escalate_to_human') return t('bot.playground.wouldHandOff');
  return t('bot.playground.wouldCall', { tool: action.tool });
}

function Bubble({ from, text }: { from: 'customer' | 'bot'; text: string }) {
  return (
    <li className={cn('flex', from === 'customer' ? 'justify-start' : 'justify-end')}>
      <div
        className={cn('max-w-[85%] rounded-xl px-3 py-2 text-sm', from === 'customer' ? 'border bg-card' : 'bg-bot')}
      >
        <ChatText text={text} />
      </div>
    </li>
  );
}

/** What the bot sent to the tool, short: `producto: remera · talle: M`. */
function argumentsText(args: PlaygroundAction['arguments']): string {
  return Object.entries(args)
    .map(([key, value]) => {
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      return `${key}: ${text.length > 40 ? `${text.slice(0, 40)}…` : text}`;
    })
    .join(' · ');
}

function Exchange({ exchange }: { exchange: PlaygroundExchange }) {
  const { t } = useTranslation();
  return (
    <>
      <Bubble from="customer" text={exchange.message} />
      {exchange.actions.map((action, index) => (
        <li key={index} className="text-center text-xs">
          <span className="block font-medium text-warning">{actionText(action, t)}</span>
          {Object.keys(action.arguments).length > 0 ? (
            <span className="block text-muted-foreground">{argumentsText(action.arguments)}</span>
          ) : null}
        </li>
      ))}
      {exchange.reply ? <Bubble from="bot" text={exchange.reply} /> : null}
    </>
  );
}

/**
 * "Prueba tu bot": chats with the company's bot using the prompt being edited. The chat is saved per
 * admin and company, so it survives reloads; nothing reaches customers.
 */
export function BotPlayground({ tenantId, systemPrompt }: { tenantId: string; systemPrompt: string }) {
  const { t } = useTranslation();
  const titleId = useId();
  const { botPlayground } = useServices();
  const queryClient = useQueryClient();
  const queryKey = ['bot-playground', tenantId];
  const chat = useQuery({ queryKey, queryFn: () => botPlayground.chat(tenantId) });
  const exchanges = chat.data ?? [];
  const [text, setText] = useState('');

  const send = useMutation({
    mutationFn: (message: string) => botPlayground.send(tenantId, { systemPrompt, message }),
    // A chat still loading was read before this exchange (or the reset): drop it so it cannot overwrite.
    onSuccess: async (exchange) => {
      clear.reset();
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PlaygroundExchange[]>(queryKey, (current = []) => [
        ...current.filter((saved) => saved.id !== exchange.id),
        exchange,
      ]);
    },
    // The text comes back to the box, unless something else was typed meanwhile.
    onError: (_error, message) => setText((current) => (current.trim() ? current : message)),
  });
  const clear = useMutation({
    mutationFn: () => botPlayground.clear(tenantId),
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PlaygroundExchange[]>(queryKey, []);
      send.reset();
    },
  });

  const promptAtStart = exchanges[0]?.systemPrompt ?? null;
  const busy = send.isPending || clear.isPending;

  const submit = () => {
    const message = text.trim();
    if (!message || busy) return;
    setText('');
    send.mutate(message);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <Card role="region" aria-labelledby={titleId} className="flex min-h-0 flex-col gap-3 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold">
            {t('bot.playground.title')}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('bot.playground.hint')}</p>
        </div>
        <Button size="sm" variant="outline" className="shrink-0" disabled={busy} onClick={() => clear.mutate()}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          {t('bot.playground.reset')}
        </Button>
      </div>
      {promptAtStart !== null && promptAtStart !== systemPrompt ? (
        <p className="text-xs text-warning">{t('bot.playground.promptChanged')}</p>
      ) : null}
      <ol
        aria-label={t('bot.playground.chat')}
        className="flex max-h-96 min-h-[200px] flex-1 flex-col gap-2 overflow-y-auto lg:max-h-none rounded-md bg-muted p-3"
      >
        {chat.isPending ? <li className="text-xs text-muted-foreground">{t('bot.playground.loading')}</li> : null}
        {exchanges.map((exchange) => (
          <Exchange key={exchange.id} exchange={exchange} />
        ))}
        {send.isPending ? (
          <>
            <Bubble from="customer" text={send.variables} />
            <li className="text-xs text-muted-foreground">{t('bot.playground.typing')}</li>
          </>
        ) : null}
      </ol>
      {chat.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('bot.playground.loadFailed')}
        </p>
      ) : null}
      {clear.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('bot.playground.resetFailed')}
        </p>
      ) : null}
      {send.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {apiErrorMessage(send.error, t('bot.playground.sendFailed'))}
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        <Textarea
          aria-label={t('bot.playground.message')}
          placeholder={t('bot.playground.placeholder')}
          className="min-h-11 flex-1 resize-none"
          rows={2}
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button aria-label={t('bot.playground.send')} disabled={busy || !text.trim()} onClick={submit}>
          <Send className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </Card>
  );
}
