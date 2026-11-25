import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/ui/components/page-header';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/components/ui/tabs';
import { useServices } from '@/ui/services-context';
import { useTenantId } from '@/ui/tenant';
import { AiEngineForm } from './ai-engine-form';
import { type BotTab, isBotTab } from './bot-tabs';
import { BotPlayground } from './bot-playground';
import { HandoffWebhookForm } from './handoff-webhook-form';
import { PromptEditor } from './prompt-editor';
import { ToolsList } from './tools-list';

/** Platform admin only: what the company's bot knows, what it can do, and whom it notifies. */
export function BotPage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const { tenants, tools } = useServices();
  const query = useQuery({ queryKey: ['tenant', tenantId], queryFn: () => tenants.get(tenantId) });
  const toolList = useQuery({ queryKey: ['tools', tenantId], queryFn: () => tools.list(tenantId) });
  const search: { tab?: unknown } = useSearch({ strict: false });
  const tab: BotTab = isBotTab(search.tab) ? search.tab : 'prompt';
  const navigate = useNavigate();
  // The prompt being edited (per company): "Prueba tu bot" uses it, and it survives switching tabs.
  const [draft, setDraft] = useState<{ tenantId: string; text: string } | null>(null);
  // The page stays mounted across companies: coming back to one starts from its saved prompt again.
  useEffect(() => setDraft(null), [tenantId]);

  const openTab = (value: string) => {
    const next = isBotTab(value) && value !== 'prompt' ? value : undefined;
    void navigate({ to: '/t/$tenantId/bot', params: { tenantId }, search: next ? { tab: next } : {}, replace: true });
  };

  return (
    // On desktop the whole screen fits the window: long content scrolls inside its card.
    <div className="flex flex-col lg:h-full">
      <PageHeader
        title={t('bot.title')}
        description={query.data ? t('bot.descriptionOf', { name: query.data.name }) : t('bot.description')}
      />
      {query.isPending ? (
        <LoadingState label={t('bot.loading')} />
      ) : query.isError || !query.data.bot ? (
        <ErrorState message={t('bot.failed')} onRetry={() => void query.refetch()} />
      ) : (
        <Tabs value={tab} onValueChange={openTab} className="flex min-h-0 flex-1 flex-col gap-4">
          <TabsList aria-label={t('bot.sections')} className="self-start">
            <TabsTrigger value="prompt">{t('bot.tabs.prompt')}</TabsTrigger>
            <TabsTrigger value="tools">
              {toolList.data ? t('bot.tabs.toolsCount', { count: toolList.data.length }) : t('bot.tabs.tools')}
            </TabsTrigger>
            <TabsTrigger value="engine">{t('bot.tabs.engine')}</TabsTrigger>
            <TabsTrigger value="handoff">{t('bot.tabs.handoff')}</TabsTrigger>
          </TabsList>
          <TabsContent value="prompt" className="min-h-0 flex-1">
            <div className="grid gap-4 lg:h-full lg:grid-cols-2">
              {/* Keyed by company: switching company never keeps another one's text. */}
              <PromptEditor
                key={tenantId}
                tenantId={tenantId}
                prompt={query.data.bot.aiSystemPrompt}
                draft={draft?.tenantId === tenantId ? draft.text : undefined}
                onDraftChange={(text) => setDraft({ tenantId, text })}
              />
              <BotPlayground
                key={`playground-${tenantId}`}
                tenantId={tenantId}
                systemPrompt={draft?.tenantId === tenantId ? draft.text : query.data.bot.aiSystemPrompt}
              />
            </div>
          </TabsContent>
          <TabsContent value="tools" className="min-h-0 flex-1">
            <ToolsList key={`tools-${tenantId}`} tenantId={tenantId} />
          </TabsContent>
          <TabsContent value="engine" className="min-h-0 flex-1 overflow-y-auto">
            <div className="max-w-2xl">
              <AiEngineForm key={`engine-${tenantId}`} tenantId={tenantId} />
            </div>
          </TabsContent>
          <TabsContent value="handoff" className="min-h-0 flex-1 overflow-y-auto">
            <div className="max-w-2xl">
              <HandoffWebhookForm key={`handoff-${tenantId}`} tenantId={tenantId} settings={query.data.bot} />
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
