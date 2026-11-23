import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  AIEngineError,
  type BotTestExchangeRecord,
  type BotTestExchangeRepositoryPort,
  ChannelType,
  type Clock,
  type ConversationTurn,
  MessageDirection,
  type NormalizedMessage,
  systemClock,
  type TenantRepositoryPort,
} from '../../../domain';
import { BotTestFailedError, TenantNotFoundError } from '../../errors/application.error';
import { BOT_TEST_EXCHANGE_REPOSITORY_PORT, CLOCK, TENANT_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { ENGINE_MISCONFIGURED, ENGINE_UNAVAILABLE } from '../../errors/engine-messages';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { BotTurnService } from '../../services/bot-turn.service';
import { SandboxToolExecutor } from '../../services/sandbox-tool-executor';

export interface TestBotInput {
  readonly tenantId: string;
  readonly userId: string;
  readonly systemPrompt: string;
  readonly message: string;
}

const HAND_OFF_TOOL = 'escalate_to_human';
/** The real bot sees its last 20 messages including the new one: same here. */
const PLAYGROUND_PRIOR_TURNS = 19;
/** Saved exchanges read for the history: enough for 19 turns even if none had a reply. */
const HISTORY_EXCHANGES = PLAYGROUND_PRIOR_TURNS;
/** The saved test chat keeps its latest exchanges only (each one stores the whole prompt). */
const KEPT_EXCHANGES = 100;
const PLAYGROUND = 'playground';
const CONTACT = { externalId: PLAYGROUND, displayName: 'Cliente de prueba' };

/**
 * "Probá tu bot": one turn of the company's bot with the prompt being edited (saved or not), its
 * engine and its tools in sandbox mode. Only the exchange is saved, in the admin's own test chat:
 * nothing reaches real conversations, customers or metrics.
 */
@Injectable()
export class TestBotUseCase {
  private readonly logger = new Logger(TestBotUseCase.name);

  constructor(
    private readonly botTurn: BotTurnService,
    private readonly tools: AiToolHandlerRegistryService,
    @Inject(BOT_TEST_EXCHANGE_REPOSITORY_PORT) private readonly exchanges: BotTestExchangeRepositoryPort,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async execute(input: TestBotInput): Promise<BotTestExchangeRecord> {
    if (!(await this.tenants.findById(input.tenantId))) throw new TenantNotFoundError(input.tenantId);
    const toolset = await this.tools.toolsFor(input.tenantId);
    const saved = await this.exchanges.list(input.tenantId, input.userId, HISTORY_EXCHANGES);
    const sandbox = new SandboxToolExecutor(toolset, {
      tenantId: input.tenantId,
      conversationId: PLAYGROUND,
      channel: ChannelType.WHATSAPP,
      contact: CONTACT,
      inboundExternalMessageId: PLAYGROUND,
    });

    let turn;
    try {
      turn = await this.botTurn.run({
        tenantId: input.tenantId,
        conversationId: PLAYGROUND,
        systemPrompt: input.systemPrompt,
        // The engines read the conversation from the history: the new message is its last USER turn.
        history: [...saved.flatMap(toTurns).slice(-PLAYGROUND_PRIOR_TURNS), { role: 'USER', content: input.message }],
        incomingMessage: incoming(input.tenantId, input.message),
        tools: toolset.definitions(),
        executeTool: (call) => sandbox.execute(call),
        recordEngineErrors: false,
      });
    } catch (error) {
      if (error instanceof AIEngineError) {
        this.logger.warn(`Playground of tenant ${input.tenantId} failed: ${error.message}`);
        throw new BotTestFailedError(error.retryable ? ENGINE_UNAVAILABLE : ENGINE_MISCONFIGURED);
      }
      throw error;
    }

    const actions = sandbox.actions();
    const reply = turn.decision.type === 'MESSAGE' && turn.decision.content.trim() ? turn.decision.content : null;
    const handOff = turn.loopExceeded || actions.some((action) => action.tool === HAND_OFF_TOOL);
    const exchange = await this.exchanges.append({
      tenantId: input.tenantId,
      userId: input.userId,
      systemPrompt: input.systemPrompt,
      message: input.message,
      reply,
      outcome: handOff ? 'WOULD_HAND_OFF' : reply === null ? 'NO_ACTION' : 'REPLIED',
      actions,
      at: this.clock(),
    });
    // Best effort: the exchange is saved and answered even if the old ones stay a bit longer.
    try {
      await this.exchanges.keepLatest(input.tenantId, input.userId, KEPT_EXCHANGES);
    } catch (error) {
      this.logger.warn(`Could not trim the test chat of tenant ${input.tenantId}: ${String(error)}`);
    }
    return exchange;
  }
}

function toTurns(exchange: BotTestExchangeRecord): ConversationTurn[] {
  const customer: ConversationTurn = { role: 'USER', content: exchange.message };
  return exchange.reply === null ? [customer] : [customer, { role: 'ASSISTANT', content: exchange.reply }];
}

function incoming(tenantId: string, text: string): NormalizedMessage {
  return {
    id: `${PLAYGROUND}-${Date.now()}`,
    tenantId,
    channel: ChannelType.WHATSAPP,
    externalConversationId: PLAYGROUND,
    externalMessageId: `${PLAYGROUND}-${Date.now()}`,
    sender: CONTACT,
    direction: MessageDirection.INBOUND,
    content: { type: 'TEXT', text },
    timestamp: new Date(),
  };
}
