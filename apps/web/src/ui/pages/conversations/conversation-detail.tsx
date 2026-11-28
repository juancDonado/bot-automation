import { useMutation } from '@tanstack/react-query';
import { Hand } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/application/errors';
import { Channel, CHANNEL_LABEL } from '@/domain/channel';
import { contactName, ConversationStatus, replyWindow, type TimelineItem } from '@/domain/conversation';
import { can } from '@/domain/permissions';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { AssignmentActions } from './assignment-actions';
import { DetailsButton } from './details-panel';
import { ReplyBox } from './reply-box';
import { TemplateButton } from './template-dialog';
import { TimelineEntry } from './timeline-item';
import { useConversationDetail, useRefreshConversation } from './use-conversation-detail';

interface ConversationDetailProps {
  tenantId: string;
  conversationId: string;
  /** Whether the details column is open next to the chat (wide screens). */
  detailsOpen: boolean;
  onShowDetails: () => void;
}

export function ConversationDetail({ tenantId, conversationId, detailsOpen, onShowDetails }: ConversationDetailProps) {
  const { t } = useTranslation();
  const { conversations } = useServices();
  const user = useSession();
  const query = useConversationDetail(tenantId, conversationId);
  const refresh = useRefreshConversation(tenantId, conversationId);

  const take = useMutation({ mutationFn: () => conversations.take(tenantId, conversationId), onSettled: refresh });
  const release = useMutation({
    mutationFn: () => conversations.release(tenantId, conversationId),
    onSettled: refresh,
  });
  const send = useMutation({
    mutationFn: (text: string) => conversations.reply(tenantId, conversationId, text),
    onSettled: refresh,
  });

  if (query.isPending) return <LoadingState label={t('conversations.detail.loading')} />;
  if (query.isError) {
    return query.error instanceof ApiError && query.error.status === 404 ? (
      <EmptyState message={t('conversations.detail.notFound')} />
    ) : (
      <ErrorState message={t('conversations.detail.failed')} onRetry={() => void query.refetch()} />
    );
  }
  const { conversation, timeline, replyWindowEndsAt } = query.data;
  const name = contactName(conversation.contact);
  const canReply = can(user, 'conversations.reply');
  const withHuman = conversation.status === ConversationStatus.WAITING_HUMAN;
  const heldByOther = withHuman && conversation.assignee !== null && conversation.assignee.id !== user.id;
  // WhatsApp only lets write again, once the 24 h window is over, with a template Meta approved.
  const templateButton =
    conversation.channel === Channel.WHATSAPP &&
    conversation.status !== ConversationStatus.ARCHIVED &&
    !replyWindow(replyWindowEndsAt, new Date()).open ? (
      <TemplateButton tenantId={tenantId} conversationId={conversationId} onSent={() => void refresh()} />
    ) : null;

  // The message being sent shows right away as "enviando" until the next refresh confirms it.
  const sending: TimelineItem | null =
    send.isPending && send.variables !== undefined
      ? {
          kind: 'message',
          id: 'sending',
          fromCustomer: false,
          text: send.variables,
          media: null,
          pending: true,
          author: user.name,
          at: new Date(),
        }
      : null;
  const shown = sending ? [...timeline, sending] : timeline;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-[18px] py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">{name}</h2>
          <p className="text-xs text-muted-foreground">
            {conversation.contact.externalId} · {CHANNEL_LABEL[conversation.channel]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canReply ? (
            <AssignmentActions
              conversation={conversation}
              myUserId={user.id}
              busy={take.isPending || release.isPending}
              onTake={() => take.mutate()}
              onRelease={() => release.mutate()}
            />
          ) : null}
          {/* Last: the conversation's actions first, then the way to its details. */}
          <DetailsButton
            tenantId={tenantId}
            conversationId={conversationId}
            panelOpen={detailsOpen}
            onShowPanel={onShowDetails}
          />
        </div>
      </header>
      {shown.length === 0 ? (
        <EmptyState message={t('conversations.detail.empty')} />
      ) : (
        <ol
          role="log"
          aria-label={t('conversations.detail.log', { name })}
          className="flex-1 space-y-2.5 overflow-y-auto p-[18px]"
        >
          {shown.map((item, index) => (
            <TimelineEntry key={item.kind === 'message' ? item.id : `${item.kind}-${index}`} item={item} />
          ))}
        </ol>
      )}
      {!canReply ? null : withHuman ? (
        // Stays mounted when someone else takes it: the draft is kept, only locked.
        <ReplyBox
          tenantId={tenantId}
          conversationId={conversationId}
          replyWindowEndsAt={replyWindowEndsAt}
          blockedReason={
            heldByOther
              ? t('conversations.detail.heldBy', {
                  name: conversation.assignee?.name ?? t('conversations.detail.someoneElse'),
                })
              : null
          }
          sending={send.isPending}
          closedAction={templateButton}
          error={send.isError ? apiErrorMessage(send.error, t('conversations.detail.sendFailed')) : null}
          onSend={(text) =>
            send.mutateAsync(text).then(
              () => true,
              () => false,
            )
          }
        />
      ) : conversation.status === ConversationStatus.CLOSED ? (
        templateButton === null ? null : (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted px-[18px] py-3 text-sm text-muted-foreground">
            <span>{t('conversations.detail.closedTemplate')}</span>
            {templateButton}
          </div>
        )
      ) : conversation.status === ConversationStatus.ARCHIVED ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted px-[18px] py-3 text-sm text-muted-foreground">
          <span>{t('conversations.detail.botAttending')}</span>
          <span className="flex flex-wrap gap-2">
            {templateButton}
            <Button size="sm" variant="outline" disabled={take.isPending} onClick={() => take.mutate()}>
              <Hand className="h-3.5 w-3.5" aria-hidden />
              {t('conversations.detail.takeAndReply')}
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}
