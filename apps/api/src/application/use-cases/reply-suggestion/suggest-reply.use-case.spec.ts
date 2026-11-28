import type {
  AIEnginePort,
  ConversationDetail,
  ConversationTimelineItem,
  PortalConversationQueryPort,
  TenantAdminRepositoryPort,
} from '../../../domain';
import {
  AIEngineError,
  ChannelType,
  ConversationStatus,
  MessageDeliveryStatus,
  MessageDirection,
} from '../../../domain';
import { ConversationNotFoundError, NothingToSummarizeError } from '../../errors/application.error';
import { ReplySuggestionFailedError } from '../../errors/portal.errors';
import type { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { SUGGESTION_INSTRUCTIONS, SuggestReplyUseCase } from './suggest-reply.use-case';

const AT = new Date('2026-11-24T12:00:00Z');

function message(
  id: string,
  fromCustomer: boolean,
  text: string,
  sentBy: string | null = null,
): ConversationTimelineItem {
  return {
    kind: 'message',
    id,
    direction: fromCustomer ? MessageDirection.INBOUND : MessageDirection.OUTBOUND,
    content: { type: 'TEXT', text },
    deliveryStatus: MessageDeliveryStatus.SENT,
    sentBy: sentBy ? { name: sentBy } : null,
    at: AT,
  };
}

function detail(timeline: ConversationTimelineItem[]): ConversationDetail {
  return {
    summary: {
      id: 'conv_1',
      channel: ChannelType.WHATSAPP,
      contact: { externalId: '52199', displayName: 'Laura' },
      status: ConversationStatus.WAITING_HUMAN,
      lastMessageAt: AT,
      lastMessagePreview: null,
      hasLead: false,
      hasHandoff: true,
      assignee: null,
      tags: [],
      pipeline: null,
    },
    timeline,
    replyWindowEndsAt: null,
    aiSummary: null,
  };
}

describe('SuggestReplyUseCase', () => {
  let engine: jest.Mocked<AIEnginePort>;
  let resolver: { resolve: jest.Mock };
  let query: jest.Mocked<PortalConversationQueryPort>;
  let tenants: { findDetails: jest.Mock };
  let useCase: SuggestReplyUseCase;

  beforeEach(() => {
    engine = { decide: jest.fn().mockResolvedValue({ type: 'MESSAGE', content: '  ¡Claro! Te lo cambio hoy.  ' }) };
    resolver = { resolve: jest.fn().mockResolvedValue(engine) };
    query = {
      list: jest.fn(),
      counts: jest.fn(),
      contactProfile: jest.fn(),
      pipelineBoard: jest.fn(),
      detail: jest
        .fn()
        .mockResolvedValue(
          detail([
            message('m1', true, 'Quiero cambiar la talla'),
            message('m2', false, 'Te paso con el equipo', 'Ana'),
          ]),
        ),
    };
    tenants = { findDetails: jest.fn().mockResolvedValue({ aiSystemPrompt: 'Sos la tienda Casa Nébula.' }) };
    useCase = new SuggestReplyUseCase(
      resolver as unknown as AiEngineResolver,
      query,
      tenants as unknown as TenantAdminRepositoryPort,
    );
  });

  it('drafts with the company engine, its business prompt and no tools, without recording engine errors', async () => {
    await expect(useCase.execute('tenant_1', 'conv_1')).resolves.toBe('¡Claro! Te lo cambio hoy.');

    expect(resolver.resolve).toHaveBeenCalledWith('tenant_1', { recordErrors: false });
    const [input] = engine.decide.mock.calls[0];
    expect(input.availableTools).toEqual([]);
    expect(input.systemPrompt).toBe(`Sos la tienda Casa Nébula.\n\n${SUGGESTION_INSTRUCTIONS}`);
    const transcript = input.history[0].content.split('\n');
    expect(transcript).toEqual(
      expect.arrayContaining(['Cliente: Quiero cambiar la talla', 'Ana (equipo): Te paso con el equipo']),
    );
  });

  it('works without a business prompt', async () => {
    tenants.findDetails.mockResolvedValue({ aiSystemPrompt: '  ' });

    await useCase.execute('tenant_1', 'conv_1');

    expect(engine.decide.mock.calls[0][0].systemPrompt).toBe(SUGGESTION_INSTRUCTIONS);
  });

  it('needs a conversation of the company with a customer message', async () => {
    query.detail.mockResolvedValueOnce(null);
    await expect(useCase.execute('tenant_1', 'conv_x')).rejects.toThrow(ConversationNotFoundError);

    query.detail.mockResolvedValueOnce(detail([message('m2', false, 'Hola', 'Ana')]));
    await expect(useCase.execute('tenant_1', 'conv_1')).rejects.toThrow(NothingToSummarizeError);
    expect(engine.decide).not.toHaveBeenCalled();
  });

  it('says what to do when the engine fails or answers with nothing', async () => {
    engine.decide.mockRejectedValueOnce(new AIEngineError('429 from provider sk-secret', true));
    await expect(useCase.execute('tenant_1', 'conv_1')).rejects.toThrow(
      new ReplySuggestionFailedError('AI_ENGINE_UNAVAILABLE'),
    );

    engine.decide.mockResolvedValueOnce({ type: 'NO_ACTION', reason: 'nothing to say' });
    await expect(useCase.execute('tenant_1', 'conv_1')).rejects.toThrow(ReplySuggestionFailedError);
  });
});
