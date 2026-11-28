import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { can } from '@/domain/permissions';
import { TagChip } from '@/ui/components/tag-chip';
import { Button } from '@/ui/components/ui/button';
import { Dialog } from '@/ui/components/ui/dialog';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { ContactHeader, LeadDetails } from './contact-panel';
import { PipelineRow } from './pipeline-section';
import { SummaryCard } from './summary-card';
import { TagsMenu } from './tags-menu';
import { conversationDetailKey, useConversationDetail, useRefreshConversation } from './use-conversation-detail';

interface DetailsProps {
  tenantId: string;
  conversationId: string;
}

/** Everything about the conversation that is not the chat itself: contact, tags, AI summary, lead. */
function DetailsBody({ tenantId, conversationId }: DetailsProps) {
  const { t } = useTranslation();
  const { conversations } = useServices();
  const user = useSession();
  const queryClient = useQueryClient();
  const detail = useConversationDetail(tenantId, conversationId);
  const refresh = useRefreshConversation(tenantId, conversationId);
  const summarize = useMutation({
    mutationFn: () => conversations.summarize(tenantId, conversationId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: conversationDetailKey(tenantId, conversationId) }),
  });
  const canReply = can(user, 'conversations.reply');
  const data = detail.data;

  const tags = data?.conversation.tags ?? [];

  return (
    // Three blocks: who and where the deal stands, the AI summary, and the lead's data (folded).
    <div className="divide-y text-sm [&>*:first-child]:pt-0 [&>*:last-child]:pb-0 [&>*]:py-4">
      <div className="space-y-3">
        <ContactHeader tenantId={tenantId} conversationId={conversationId} />
        {data ? (
          <PipelineRow
            tenantId={tenantId}
            conversationId={conversationId}
            pipeline={data.conversation.pipeline}
            canEdit={canReply}
          />
        ) : null}
        {data && (tags.length > 0 || canReply) ? (
          <div role="group" aria-label={t('conversations.tags.button')} className="flex flex-wrap items-center gap-1">
            {tags.map((tag) => (
              <TagChip key={tag.id} name={tag.name} color={tag.color} byBot={tag.byBot} />
            ))}
            {canReply ? (
              <TagsMenu
                tenantId={tenantId}
                conversationId={conversationId}
                current={tags}
                canManage={can(user, 'tags.manage')}
                onChanged={() => void refresh()}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {data && canReply ? (
        <SummaryCard
          summary={data.summary}
          busy={summarize.isPending}
          error={summarize.isError ? apiErrorMessage(summarize.error, t('conversations.detail.summaryFailed')) : null}
          onSummarize={() => summarize.mutate()}
        />
      ) : null}
      <LeadDetails tenantId={tenantId} conversationId={conversationId} />
    </div>
  );
}

/** Ids of the two toggles, so focus can follow the one that replaces the one clicked. */
export const SHOW_DETAILS_ID = 'details-show-toggle';
export const HIDE_DETAILS_ID = 'details-hide-toggle';

/** Column next to the chat on wide screens (from 1280 px). Folded, it leaves the chat the whole width. */
export function DetailsPanel({ tenantId, conversationId, onHide }: DetailsProps & { onHide: () => void }) {
  const { t } = useTranslation();
  return (
    <aside aria-label={t('conversations.details.panel')} className="p-[18px] pt-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">{t('conversations.details.title')}</h2>
        <button
          id={HIDE_DETAILS_ID}
          type="button"
          aria-label={t('conversations.details.hide')}
          title={t('conversations.details.hide')}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={onHide}
        >
          <PanelRightClose className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <DetailsBody tenantId={tenantId} conversationId={conversationId} />
    </aside>
  );
}

interface DetailsButtonProps extends DetailsProps {
  /** Whether the column is open on wide screens. */
  panelOpen: boolean;
  onShowPanel: () => void;
}

/**
 * "Detalles" in the chat header. Wide screens: it unfolds the column (only while folded). Below 1280 px
 * the column does not fit: it opens the same details in a dialog. A dot says there is something to see.
 */
export function DetailsButton({ tenantId, conversationId, panelOpen, onShowPanel }: DetailsButtonProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const detail = useConversationDetail(tenantId, conversationId);
  const tagCount = detail.data?.conversation.tags.length ?? 0;
  const hasSummary = Boolean(detail.data?.summary);
  const hints = [
    ...(tagCount > 0 ? [t('conversations.details.tagCount', { count: tagCount })] : []),
    ...(hasSummary ? [t('conversations.details.hasSummary')] : []),
  ];
  const content = (
    <>
      <PanelRightOpen className="h-3.5 w-3.5" aria-hidden />
      {t('conversations.details.title')}
      {hints.length > 0 ? (
        <>
          <span className="h-1.5 w-1.5 rounded-full bg-info" aria-hidden />
          <span className="sr-only">{hints.join(', ')}</span>
        </>
      ) : null}
    </>
  );
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="xl:hidden"
        title={hints.join(' · ') || undefined}
        onClick={() => setOpen(true)}
      >
        {content}
      </Button>
      {panelOpen ? null : (
        <Button
          id={SHOW_DETAILS_ID}
          size="sm"
          variant="outline"
          className="hidden xl:inline-flex"
          aria-label={t('conversations.details.show')}
          title={hints.join(' · ') || undefined}
          onClick={onShowPanel}
        >
          {content}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen} title={t('conversations.details.title')} className="max-w-sm">
        {open ? <DetailsBody tenantId={tenantId} conversationId={conversationId} /> : null}
      </Dialog>
    </>
  );
}
