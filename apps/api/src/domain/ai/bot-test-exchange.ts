/** How a "Probá tu bot" exchange ended. */
export type BotTestOutcome = 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF';

/** A tool the bot called during a test: really run when it has no side effects, otherwise pretended. */
export interface BotTestAction {
  readonly tool: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  /** True when the tool has side effects and was only pretended. */
  readonly simulated: boolean;
  readonly succeeded: boolean;
}

/** One exchange of a platform admin's saved "Probá tu bot" chat with a company's bot. */
export interface BotTestExchangeRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly userId: string;
  /** The (draft) prompt the bot answered with. */
  readonly systemPrompt: string;
  readonly message: string;
  readonly reply: string | null;
  readonly outcome: BotTestOutcome;
  readonly actions: readonly BotTestAction[];
  readonly at: Date;
}

export type NewBotTestExchange = Omit<BotTestExchangeRecord, 'id'>;
