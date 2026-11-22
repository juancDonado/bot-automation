import { Injectable, Logger } from '@nestjs/common';
import {
  AIEngineError,
  ChannelType,
  type ConversationTurn,
  MessageDirection,
  type NormalizedMessage,
} from '../../../domain';
import { BotTestFailedError } from '../../errors/application.error';
import { ENGINE_MISCONFIGURED, ENGINE_UNAVAILABLE } from '../../errors/engine-messages';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { BotTurnService } from '../../services/bot-turn.service';
import { type SandboxAction, SandboxToolExecutor } from '../../services/sandbox-tool-executor';

export interface PlaygroundTurn {
  readonly from: 'customer' | 'bot';
  readonly text: string;
}

export interface TestBotInput {
  readonly tenantId: string;
  readonly systemPrompt: string;
  readonly history: readonly PlaygroundTurn[];
  readonly message: string;
}

export interface TestBotResult {
  readonly reply: string | null;
  readonly outcome: 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF';
  readonly actions: readonly SandboxAction[];
}

const HAND_OFF_TOOL = 'escalate_to_human';
/** The real bot sees its last 20 messages including the new one: same here. */
const PLAYGROUND_PRIOR_TURNS = 19;
const PLAYGROUND = 'playground';
const CONTACT = { externalId: PLAYGROUND, displayName: 'Cliente de prueba' };

/**
 * "Probá tu bot": one turn of the company's bot with the prompt being edited (saved or not), its
 * engine and its tools in sandbox mode. Stores nothing, sends nothing, counts nothing.
 */
@Injectable()
export class TestBotUseCase {
  private readonly logger = new Logger(TestBotUseCase.name);

  constructor(
    private readonly botTurn: BotTurnService,
    private readonly tools: AiToolHandlerRegistryService,
  ) {}

  async execute(input: TestBotInput): Promise<TestBotResult> {
    const toolset = await this.tools.toolsFor(input.tenantId);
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
        history: [
          ...input.history.slice(-PLAYGROUND_PRIOR_TURNS).map(toTurn),
          { role: 'USER', content: input.message },
        ],
        incomingMessage: incoming(input.tenantId, input.message),
        tools: toolset.definitions(),
        executeTool: (call) => sandbox.execute(call),
      });
    } catch (error) {
      if (error instanceof AIEngineError) {
        this.logger.warn(`Playground of tenant ${input.tenantId} failed: ${error.message}`);
        throw new BotTestFailedError(error.retryable ? ENGINE_UNAVAILABLE : ENGINE_MISCONFIGURED);
      }
      throw error;
    }

    const actions = sandbox.actions();
    const reply = turn.decision.type === 'MESSAGE' ? turn.decision.content : null;
    const handOff = turn.loopExceeded || actions.some((action) => action.tool === HAND_OFF_TOOL);
    return { reply, outcome: handOff ? 'WOULD_HAND_OFF' : reply === null ? 'NO_ACTION' : 'REPLIED', actions };
  }
}

function toTurn(turn: PlaygroundTurn): ConversationTurn {
  return { role: turn.from === 'customer' ? 'USER' : 'ASSISTANT', content: turn.text };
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
