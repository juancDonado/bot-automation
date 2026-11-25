import { Bot, Hand } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConversationStatus, type ConversationSummary } from '@/domain/conversation';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';

interface AssignmentActionsProps {
  conversation: ConversationSummary;
  myUserId: string;
  busy: boolean;
  onTake: () => void;
  onRelease: () => void;
}

/** Header of the chat: who attends it, and "Tomar" / "Devolver al bot". */
export function AssignmentActions({ conversation, myUserId, busy, onTake, onRelease }: AssignmentActionsProps) {
  const { t } = useTranslation();
  const withHuman = conversation.status === ConversationStatus.WAITING_HUMAN;
  const mine = conversation.assignee?.id === myUserId;
  const closed =
    conversation.status === ConversationStatus.CLOSED || conversation.status === ConversationStatus.ARCHIVED;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {withHuman ? (
        <Badge tone={conversation.assignee ? 'neutral' : 'warn'}>
          {mine
            ? t('conversations.assignment.mine')
            : conversation.assignee
              ? t('conversations.assignment.by', { name: conversation.assignee.name })
              : t('conversations.assignment.unassigned')}
        </Badge>
      ) : (
        <Badge tone="info">{closed ? t('conversations.assignment.closed') : t('conversations.assignment.bot')}</Badge>
      )}
      {!mine && !closed ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={onTake}>
          <Hand className="h-3.5 w-3.5" aria-hidden />
          {t('conversations.assignment.take')}
        </Button>
      ) : null}
      {withHuman ? (
        <Button size="sm" variant="secondary" disabled={busy} onClick={onRelease}>
          <Bot className="h-3.5 w-3.5" aria-hidden />
          {t('conversations.assignment.release')}
        </Button>
      ) : null}
    </div>
  );
}
