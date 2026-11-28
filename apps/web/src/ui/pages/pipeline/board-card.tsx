import * as Menu from '@radix-ui/react-dropdown-menu';
import { Link } from '@tanstack/react-router';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { contactName, type ConversationSummary } from '@/domain/conversation';
import type { PipelineStage } from '@/domain/pipeline';
import { TagChip } from '@/ui/components/tag-chip';
import { cn } from '@/ui/lib/cn';
import { formatDealValue, formatRelative } from '@/ui/lib/format';
import { stageName } from '@/ui/lib/stage-name';
import { TAG_DOTS } from '@/ui/lib/tag-colors';
import { ChannelIcon } from '../channels/channel-icon';

const ITEM =
  'flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-accent';

interface BoardCardProps {
  tenantId: string;
  conversation: ConversationSummary;
  /** Every stage, to offer "Mover a…" (the current one is left out). */
  stages: readonly PipelineStage[];
  canMove: boolean;
  moving: boolean;
  onMove: (stageId: string) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}

/** One conversation of a column: who, how much, who attends it; opens the chat on click. */
export function BoardCard({
  tenantId,
  conversation,
  stages,
  canMove,
  moving,
  onMove,
  onDragStart,
  onDragEnd,
}: BoardCardProps) {
  const { t } = useTranslation();
  const name = contactName(conversation.contact);
  const pipeline = conversation.pipeline;
  const others = stages.filter((stage) => stage.id !== pipeline?.stageId);

  return (
    <li
      draggable={canMove}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', conversation.id);
        event.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        'group relative rounded-lg border bg-card p-3 shadow-card transition-opacity',
        canMove && 'cursor-grab active:cursor-grabbing',
        moving && 'opacity-50',
      )}
    >
      <Link
        to="/t/$tenantId/conversations/$conversationId"
        params={{ tenantId, conversationId: conversation.id }}
        draggable={false}
        className="block pr-6"
      >
        <span className="flex items-center gap-1.5">
          <ChannelIcon channel={conversation.channel} size="xs" />
          <span className="truncate text-sm font-semibold">{name}</span>
        </span>
        <span className="mt-1 block text-sm font-medium tabular-nums">
          {pipeline?.dealValue ? (
            formatDealValue(pipeline.dealValue)
          ) : (
            <span className="font-normal text-muted-foreground">{t('pipeline.noValue')}</span>
          )}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {conversation.assignee ? <span>{conversation.assignee.name}</span> : null}
          {pipeline?.stageChangedAt ? <span>{formatRelative(pipeline.stageChangedAt, new Date())}</span> : null}
          {pipeline?.lossReason ? (
            <span className="font-medium text-foreground">{t(`pipeline.loss.reasons.${pipeline.lossReason}`)}</span>
          ) : null}
        </span>
        {conversation.tags.length > 0 ? (
          <span className="mt-1.5 flex flex-wrap gap-1">
            {conversation.tags.slice(0, 2).map((tag) => (
              <TagChip key={tag.id} name={tag.name} color={tag.color} byBot={tag.byBot} />
            ))}
            {conversation.tags.length > 2 ? (
              <span className="text-xs text-muted-foreground">+{conversation.tags.length - 2}</span>
            ) : null}
          </span>
        ) : null}
      </Link>
      {canMove ? (
        <Menu.Root modal={false}>
          <Menu.Trigger
            aria-label={t('pipeline.moveLabel', { name })}
            title={t('pipeline.moveTo')}
            disabled={moving}
            className="absolute right-1.5 top-1.5 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={4}
              className="z-50 min-w-[200px] rounded-xl border bg-card p-1.5 text-foreground shadow-2xl"
            >
              <Menu.Label className="px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
                {t('pipeline.moveTo')}
              </Menu.Label>
              {others.map((stage) => (
                <Menu.Item key={stage.id} className={ITEM} onSelect={() => onMove(stage.id)}>
                  <span className={cn('h-2.5 w-2.5 rounded-full', TAG_DOTS[stage.color])} aria-hidden />
                  {stageName(stage, t)}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      ) : null}
    </li>
  );
}
