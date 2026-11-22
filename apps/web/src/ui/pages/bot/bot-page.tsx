import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/ui/components/page-header';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { useServices } from '@/ui/services-context';
import { useTenantId } from '@/ui/tenant';
import { AiEngineForm } from './ai-engine-form';
import { HandoffWebhookForm } from './handoff-webhook-form';
import { BotPlayground } from './bot-playground';
import { PromptEditor } from './prompt-editor';
import { ToolsTable } from './tools-table';

/** Platform admin only: what the company's bot knows, what it can do, and whom it notifies. */
export function BotPage() {
  const tenantId = useTenantId();
  const { tenants } = useServices();
  const query = useQuery({ queryKey: ['tenant', tenantId], queryFn: () => tenants.get(tenantId) });
  // The prompt being edited (per company), for "Probá tu bot".
  const [draft, setDraft] = useState<{ tenantId: string; text: string } | null>(null);
  // The page stays mounted across companies: coming back to one starts from its saved prompt again.
  useEffect(() => setDraft(null), [tenantId]);

  return (
    <>
      <PageHeader
        title="Configuración del bot"
        description={query.data ? `${query.data.name} · solo el administrador` : 'Solo el administrador'}
      />
      {query.isPending ? (
        <LoadingState label="Cargando configuración…" />
      ) : query.isError || !query.data.bot ? (
        <ErrorState message="No pudimos cargar la configuración del bot" onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-3">
          <div className="grid items-start gap-3 lg:grid-cols-[2fr_1fr]">
            {/* Keyed by company: switching company never keeps another one's text. */}
            <PromptEditor
              key={tenantId}
              tenantId={tenantId}
              prompt={query.data.bot.aiSystemPrompt}
              onDraftChange={(text) => setDraft({ tenantId, text })}
            />
            <div className="grid gap-3">
              <AiEngineForm key={`engine-${tenantId}`} tenantId={tenantId} />
              <HandoffWebhookForm key={`handoff-${tenantId}`} tenantId={tenantId} settings={query.data.bot} />
            </div>
          </div>
          <BotPlayground
            key={`playground-${tenantId}`}
            tenantId={tenantId}
            systemPrompt={draft?.tenantId === tenantId ? draft.text : query.data.bot.aiSystemPrompt}
          />
          <ToolsTable key={`tools-${tenantId}`} tenantId={tenantId} />
        </div>
      )}
    </>
  );
}
