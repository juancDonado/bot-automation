import { Bot, Hand } from 'lucide-react';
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
  const withHuman = conversation.status === ConversationStatus.WAITING_HUMAN;
  const mine = conversation.assignee?.id === myUserId;
  const closed =
    conversation.status === ConversationStatus.CLOSED || conversation.status === ConversationStatus.ARCHIVED;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {withHuman ? (
        <Badge tone={conversation.assignee ? 'neutral' : 'warn'}>
          {mine
            ? 'Atendida por vos'
            : conversation.assignee
              ? `Atendida por ${conversation.assignee.name}`
              : 'Sin asignar'}
        </Badge>
      ) : (
        <Badge tone="info">{closed ? 'Cerrada' : 'La atiende el bot'}</Badge>
      )}
      {!mine && !closed && !(withHuman && !conversation.assignee) ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={onTake}>
          <Hand className="h-3.5 w-3.5" aria-hidden />
          Tomar conversación
        </Button>
      ) : null}
      {withHuman ? (
        <Button size="sm" variant="secondary" disabled={busy} onClick={onRelease}>
          <Bot className="h-3.5 w-3.5" aria-hidden />
          Devolver al bot
        </Button>
      ) : null}
    </div>
  );
}
