import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelRightClose, PanelRightOpen, Sparkles, Tag } from 'lucide-react';
import { can } from '@/domain/permissions';
import { TagChip } from '@/ui/components/tag-chip';
import { Button } from '@/ui/components/ui/button';
import { Dialog } from '@/ui/components/ui/dialog';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { ContactSection, LastLeadSection } from './contact-panel';
import { PanelSection } from './panel-section';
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

  return (
    // A line between sections; each one breathes the same above and below.
    <div className="divide-y text-sm [&>section:first-child]:pt-0 [&>section:last-child]:pb-0 [&>section]:py-4">
      <ContactSection tenantId={tenantId} conversationId={conversationId} />
      {data ? (
        <PanelSection
          title={t('conversations.tags.button')}
          action={
            canReply ? (
              <TagsMenu
                tenantId={tenantId}
                conversationId={conversationId}
                current={data.conversation.tags}
                canManage={can(user, 'tags.manage')}
                onChanged={() => void refresh()}
              />
            ) : null
          }
        >
          {data.conversation.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {data.conversation.tags.map((tag) => (
                <TagChip key={tag.id} name={tag.name} color={tag.color} />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">{t('conversations.tags.empty')}</p>
          )}
        </PanelSection>
      ) : null}
      {data && canReply ? (
        <SummaryCard
          summary={data.summary}
          busy={summarize.isPending}
          error={summarize.isError ? apiErrorMessage(summarize.error, t('conversations.detail.summaryFailed')) : null}
          onSummarize={() => summarize.mutate()}
        />
      ) : null}
      <LastLeadSection tenantId={tenantId} conversationId={conversationId} />
    </div>
  );
}

/** Folded panel: one thin button that still says whether there are tags or a summary to look at. */
function DetailsRail({
  tenantId,
  conversationId,
  onOpen,
  toggleRef,
}: DetailsProps & { onOpen: () => void; toggleRef: Ref<HTMLButtonElement> }) {
  const { t } = useTranslation();
  const detail = useConversationDetail(tenantId, conversationId);
  const tagCount = detail.data?.conversation.tags.length ?? 0;
  const hasSummary = Boolean(detail.data?.summary);
  return (
    <button
      ref={toggleRef}
      type="button"
      aria-label={t('conversations.details.show')}
      title={t('conversations.details.show')}
      className="flex h-full w-full select-none flex-col items-center gap-3 py-4 text-muted-foreground hover:bg-accent hover:text-foreground"
      onClick={onOpen}
    >
      <PanelRightOpen className="h-4 w-4" aria-hidden />
      {tagCount > 0 ? (
        <span
          className="flex flex-col items-center gap-0.5 text-xs tabular-nums"
          title={t('conversations.details.tagCount', { count: tagCount })}
        >
          <Tag className="h-3.5 w-3.5" aria-hidden />
          <span aria-hidden>{tagCount}</span>
          <span className="sr-only">{t('conversations.details.tagCount', { count: tagCount })}</span>
        </span>
      ) : null}
      {hasSummary ? (
        <span className="relative" title={t('conversations.details.hasSummary')}>
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          <span className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-info" aria-hidden />
          <span className="sr-only">{t('conversations.details.hasSummary')}</span>
        </span>
      ) : null}
    </button>
  );
}

interface DetailsPanelProps extends DetailsProps {
  open: boolean;
  onToggle: () => void;
}

/** Column next to the chat on wide screens (from 1280 px); folds into a thin rail. */
export function DetailsPanel({ tenantId, conversationId, open, onToggle }: DetailsPanelProps) {
  const { t } = useTranslation();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const toggledByUser = useRef(false);
  // The button clicked disappears: focus goes to the one that replaces it (never on first render).
  useEffect(() => {
    if (!toggledByUser.current) return;
    toggledByUser.current = false;
    toggleRef.current?.focus();
  }, [open]);
  const toggle = () => {
    toggledByUser.current = true;
    onToggle();
  };

  if (!open)
    return <DetailsRail tenantId={tenantId} conversationId={conversationId} onOpen={toggle} toggleRef={toggleRef} />;
  return (
    <aside aria-label={t('conversations.details.panel')} className="p-[18px] pt-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">{t('conversations.details.title')}</h2>
        <button
          ref={toggleRef}
          type="button"
          aria-label={t('conversations.details.hide')}
          title={t('conversations.details.hide')}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={toggle}
        >
          <PanelRightClose className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <DetailsBody tenantId={tenantId} conversationId={conversationId} />
    </aside>
  );
}

/** Below 1280 px the panel does not fit: the chat header opens the same details in a dialog. */
export function DetailsButton({ tenantId, conversationId }: DetailsProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="xl:hidden" onClick={() => setOpen(true)}>
        <PanelRightOpen className="h-3.5 w-3.5" aria-hidden />
        {t('conversations.details.title')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={t('conversations.details.title')} className="max-w-sm">
        {open ? <DetailsBody tenantId={tenantId} conversationId={conversationId} /> : null}
      </Dialog>
    </>
  );
}
