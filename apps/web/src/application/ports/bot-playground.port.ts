export interface PlaygroundAction {
  readonly tool: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly simulated: boolean;
  readonly succeeded: boolean;
}

/** One exchange of the admin's saved test chat: the test message and what the bot did. */
export interface PlaygroundExchange {
  readonly id: string;
  /** The (draft) prompt the bot answered with. */
  readonly systemPrompt: string;
  readonly message: string;
  readonly reply: string | null;
  readonly outcome: 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF';
  readonly actions: readonly PlaygroundAction[];
  readonly at: Date;
}

/** "Prueba tu bot": the admin's saved test chat with a company's bot (platform admin only). */
export interface BotPlaygroundPort {
  chat(tenantId: string): Promise<PlaygroundExchange[]>;
  /** One turn with the draft prompt; the server keeps the chat and answers with the saved exchange. */
  send(tenantId: string, input: { systemPrompt: string; message: string }): Promise<PlaygroundExchange>;
  /** "Reiniciar": forgets the saved chat. */
  clear(tenantId: string): Promise<void>;
}
