import { useQuery } from '@tanstack/react-query';
import { Settings2, Tag } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { can } from '@/domain/permissions';
import type { BoardColumn, BoardFilter, PipelineStage } from '@/domain/pipeline';
import { FormAlert } from '@/ui/components/form-alert';
import { PageHeader } from '@/ui/components/page-header';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { cn } from '@/ui/lib/cn';
import { formatDealValue } from '@/ui/lib/format';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { stageName } from '@/ui/lib/stage-name';
import { TAG_DOTS } from '@/ui/lib/tag-colors';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { useTenantId } from '@/ui/tenant';
import { useTags } from '../conversations/use-tags';
import { BoardCard } from './board-card';
import { LossReasonDialog } from './loss-reason-dialog';
import { ManageStagesDialog } from './manage-stages-dialog';
import { pipelineBoardKey, useUpdateConversationPipeline } from './use-pipeline';

/** The board changes as the team works: read again every 30 s and on focus. */
const LIVE_BOARD = { refetchInterval: 30_000, refetchOnWindowFocus: true } as const;
const CLOSED_WINDOW_DAYS = 30;
const ALL = 'ALL';

/** The sales pipeline: one column per stage; cards move by dragging or with "Mover a…". */
export function PipelinePage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const user = useSession();
  const { pipeline } = useServices();
  const tags = useTags(tenantId).data ?? [];
  const [filter, setFilter] = useState<BoardFilter>({});
  const [managing, setManaging] = useState(false);
  const board = useQuery({
    queryKey: [...pipelineBoardKey(tenantId), filter],
    queryFn: () => pipeline.board(tenantId, filter),
    ...LIVE_BOARD,
  });
  const move = useUpdateConversationPipeline(tenantId);
  const canMove = can(user, 'conversations.reply');
  const stages = board.data?.columns.map((column) => column.stage) ?? [];

  // Moving a card to the lost stage asks why first: the move waits here.
  const [losing, setLosing] = useState<{ conversationId: string; stageId: string } | null>(null);
  const moveTo = (conversationId: string, stageId: string) => {
    if (stages.find((stage) => stage.id === stageId)?.kind === 'LOST') setLosing({ conversationId, stageId });
    else move.mutate({ conversationId, change: { stageId } });
  };

  return (
    <div className="flex flex-col lg:h-full">
      <PageHeader
        title={t('pipeline.title')}
        description={t('pipeline.description')}
        actions={
          <>
            <SelectMenu
              aria-label={t('pipeline.filters.assignee')}
              className="h-9 w-auto"
              value={filter.assigneeId ? 'mine' : ALL}
              options={[
                { value: ALL, label: t('pipeline.filters.everyone') },
                { value: 'mine', label: t('pipeline.filters.mine') },
              ]}
              onChange={(value) => setFilter({ ...filter, assigneeId: value === 'mine' ? user.id : undefined })}
            />
            {tags.length > 0 ? (
              <SelectMenu
                aria-label={t('pipeline.filters.tag')}
                className="h-9 w-auto"
                value={filter.tagId ?? ALL}
                options={[
                  { value: ALL, label: t('pipeline.filters.allTags'), icon: <Tag className="h-4 w-4" aria-hidden /> },
                  ...tags.map((tag) => ({
                    value: tag.id,
                    label: tag.name,
                    icon: <span className={`h-2.5 w-2.5 rounded-full ${TAG_DOTS[tag.color]}`} />,
                  })),
                ]}
                onChange={(tagId) => setFilter({ ...filter, tagId: tagId === ALL ? undefined : tagId })}
              />
            ) : null}
            {can(user, 'pipeline.manage') ? (
              <Button variant="outline" onClick={() => setManaging(true)}>
                <Settings2 className="h-3.5 w-3.5" aria-hidden />
                {t('pipeline.configure')}
              </Button>
            ) : null}
          </>
        }
      />
      {move.isError ? <FormAlert>{apiErrorMessage(move.error, t('pipeline.moveFailed'))}</FormAlert> : null}
      {board.isPending ? (
        <LoadingState label={t('pipeline.loading')} />
      ) : board.isError ? (
        <ErrorState message={t('pipeline.failed')} onRetry={() => void board.refetch()} />
      ) : (
        <div
          role="group"
          aria-label={t('pipeline.board')}
          className="grid auto-cols-[minmax(250px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2 lg:min-h-0 lg:flex-1"
        >
          {board.data.columns.map((column) => (
            <Column
              key={column.stage.id}
              tenantId={tenantId}
              column={column}
              stages={stages}
              canMove={canMove}
              movingId={move.isPending ? move.variables.conversationId : null}
              onMove={moveTo}
            />
          ))}
        </div>
      )}
      {managing ? <ManageStagesDialog tenantId={tenantId} onClose={() => setManaging(false)} /> : null}
      {losing ? (
        <LossReasonDialog
          busy={move.isPending}
          onCancel={() => setLosing(null)}
          onConfirm={(loss) =>
            move.mutate(
              {
                conversationId: losing.conversationId,
                change: { stageId: losing.stageId, lossReason: loss.reason, lossNote: loss.note },
              },
              { onSuccess: () => setLosing(null) },
            )
          }
        />
      ) : null}
    </div>
  );
}

interface ColumnProps {
  tenantId: string;
  column: BoardColumn;
  stages: readonly PipelineStage[];
  canMove: boolean;
  movingId: string | null;
  onMove: (conversationId: string, stageId: string) => void;
}

/** A stage: its name, how many and how much, and its cards; a drop target for cards of other stages. */
function Column({ tenantId, column, stages, canMove, movingId, onMove }: ColumnProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [dragOver, setDragOver] = useState(false);
  const [draggingFrom, setDraggingFrom] = useState(false);
  const { stage, count, totalValue, conversations } = column;
  const name = stageName(stage, t);

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className={cn(
        'flex min-h-[320px] flex-col overflow-hidden transition-colors lg:min-h-0',
        dragOver && 'ring-2 ring-info',
      )}
      onDragOver={(event) => {
        if (!canMove || draggingFrom) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        const conversationId = event.dataTransfer.getData('text/plain');
        if (conversationId) onMove(conversationId, stage.id);
      }}
    >
      <div className="border-b px-3.5 py-3">
        <h2 id={titleId} className="flex items-center gap-2 text-sm font-semibold">
          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TAG_DOTS[stage.color])} aria-hidden />
          <span className="truncate">{name}</span>
        </h2>
        <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
          <span>{t('pipeline.count', { count })}</span>
          <span aria-hidden>·</span>
          <span className="font-medium tabular-nums text-foreground">{formatDealValue(totalValue)}</span>
        </p>
        {stage.kind !== 'OPEN' ? (
          <p className="text-xs text-muted-foreground">{t('pipeline.lastDays', { days: CLOSED_WINDOW_DAYS })}</p>
        ) : null}
      </div>
      {conversations.length === 0 ? (
        <p className="px-3.5 py-6 text-center text-sm text-muted-foreground">{t('pipeline.emptyColumn')}</p>
      ) : (
        <ul aria-label={name} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/40 p-2.5">
          {conversations.map((conversation) => (
            <BoardCard
              key={conversation.id}
              tenantId={tenantId}
              conversation={conversation}
              stages={stages}
              canMove={canMove}
              moving={movingId === conversation.id}
              onMove={(stageId) => onMove(conversation.id, stageId)}
              onDragStart={() => setDraggingFrom(true)}
              onDragEnd={() => setDraggingFrom(false)}
            />
          ))}
        </ul>
      )}
      {count > conversations.length ? (
        <p className="border-t px-3.5 py-2 text-xs text-muted-foreground">
          {t('pipeline.showingNewest', { shown: conversations.length })}
        </p>
      ) : null}
    </Card>
  );
}
