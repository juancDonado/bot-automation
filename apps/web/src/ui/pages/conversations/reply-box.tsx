import { useMutation } from '@tanstack/react-query';
import { Send, Sparkles, Zap } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { replyWindow } from '@/domain/conversation';
import { matchQuickReplies, slashQuery, type QuickReply } from '@/domain/quick-reply';
import { Button } from '@/ui/components/ui/button';
import { Textarea } from '@/ui/components/ui/textarea';
import { cn } from '@/ui/lib/cn';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { QuickRepliesPanel } from './quick-replies-panel';
import { useQuickReplies } from './use-quick-replies';

const MAX_LENGTH = 4096;

interface ReplyBoxProps {
  tenantId: string;
  conversationId: string;
  replyWindowEndsAt: Date | null;
  sending: boolean;
  error: string | null;
  /** Why the box is locked (someone else attends it); the draft is kept. */
  blockedReason?: string | null;
  /** Resolves true when the message was accepted (the box is cleared then). */
  onSend: (text: string) => Promise<boolean>;
  /** Shown while the 24 h window is closed (WhatsApp: "Enviar plantilla"). */
  closedAction?: ReactNode;
}

/**
 * Where the agent writes to the customer: Enter sends, Shift+Enter adds a line. "/" or ⚡ bring
 * the company's quick replies; "Sugerir con IA" drafts the reply. Nothing is sent without Enviar.
 */
export function ReplyBox({
  tenantId,
  conversationId,
  replyWindowEndsAt,
  sending,
  error,
  blockedReason = null,
  onSend,
  closedAction = null,
}: ReplyBoxProps) {
  const { t } = useTranslation();
  const { conversations } = useServices();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const [browseSearch, setBrowseSearch] = useState('');
  const [active, setActive] = useState(0);
  const window = replyWindow(replyWindowEndsAt, new Date());
  const writable = window.open && blockedReason === null;
  const canSend = writable && !sending && text.trim().length > 0;

  const slash = writable && !browsing ? slashQuery(text) : null;
  const panelOpen = writable && (browsing || slash !== null);
  const replies = useQuickReplies(tenantId, panelOpen);
  const matches = matchQuickReplies(replies.data ?? [], slash ?? browseSearch);
  const activeIndex = Math.min(active, Math.max(matches.length - 1, 0));

  const suggest = useMutation({
    mutationFn: () => conversations.suggestReply(tenantId, conversationId),
    onSuccess: (draft) => {
      setText(draft);
      textareaRef.current?.focus();
    },
  });

  const closePanel = () => {
    setBrowsing(false);
    setBrowseSearch('');
    setActive(0);
  };

  const insert = (reply: QuickReply) => {
    // From "/": the shortcut is replaced; from ⚡: added after what was already written.
    setText((draft) => (slash !== null || !draft.trim() ? reply.body : `${draft.trimEnd()} ${reply.body}`));
    closePanel();
    textareaRef.current?.focus();
  };

  const send = async () => {
    if (!canSend) return;
    if (await onSend(text.trim())) setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slash !== null && matches.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActive((activeIndex + step + matches.length) % matches.length);
        return;
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        const chosen = matches[activeIndex];
        if (chosen) insert(chosen);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  const suggestError = suggest.isError ? apiErrorMessage(suggest.error, t('conversations.reply.suggestFailed')) : null;

  return (
    <div className="grid gap-2 border-t bg-card px-[18px] py-3">
      {error || suggestError ? (
        <p role="alert" className="text-sm text-destructive">
          {error ?? suggestError}
        </p>
      ) : null}
      {panelOpen ? (
        <QuickRepliesPanel
          tenantId={tenantId}
          matches={matches}
          loading={replies.isPending}
          failed={replies.isError}
          activeIndex={slash !== null ? activeIndex : -1}
          search={browsing ? { value: browseSearch, onChange: setBrowseSearch } : undefined}
          onPick={insert}
          onClose={() => {
            closePanel();
            if (slash !== null) setText('');
          }}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={browsing}
          disabled={!writable}
          onClick={() => (browsing ? closePanel() : setBrowsing(true))}
        >
          <Zap className="h-3.5 w-3.5" aria-hidden />
          {t('conversations.reply.quickReplies')}
        </Button>
        <Button size="sm" variant="ghost" disabled={!writable || suggest.isPending} onClick={() => suggest.mutate()}>
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          {suggest.isPending ? t('conversations.reply.suggesting') : t('conversations.reply.suggest')}
        </Button>
      </div>
      <div className="flex items-end gap-2">
        <Textarea
          ref={textareaRef}
          aria-label={t('conversations.reply.label')}
          placeholder={window.open ? t('conversations.reply.placeholder') : t('conversations.reply.closedPlaceholder')}
          className="min-h-11 flex-1 resize-none"
          rows={2}
          maxLength={MAX_LENGTH}
          disabled={!writable}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <Button disabled={!canSend} onClick={() => void send()}>
          <Send className="h-4 w-4" aria-hidden />
          {t('conversations.reply.send')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={cn('text-xs', window.open && window.urgent ? 'text-warning' : 'text-muted-foreground')}>
          {blockedReason ??
            (window.open
              ? t(
                  window.unit === 'hours'
                    ? 'conversations.reply.windowOpenHours'
                    : 'conversations.reply.windowOpenMinutes',
                  {
                    count: window.left,
                  },
                )
              : closedAction !== null
                ? t(
                    replyWindowEndsAt === null
                      ? 'conversations.reply.neverWroteTemplate'
                      : 'conversations.reply.windowClosedTemplate',
                  )
                : replyWindowEndsAt === null
                  ? t('conversations.reply.neverWrote')
                  : t('conversations.reply.windowClosed'))}
        </p>
        {!window.open && blockedReason === null ? closedAction : null}
      </div>
    </div>
  );
}
