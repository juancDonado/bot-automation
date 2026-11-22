export interface PlaygroundTurn {
  readonly from: 'customer' | 'bot';
  readonly text: string;
}

export interface PlaygroundAction {
  readonly tool: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly simulated: boolean;
  readonly succeeded: boolean;
}

export interface PlaygroundReply {
  readonly reply: string | null;
  readonly outcome: 'REPLIED' | 'NO_ACTION' | 'WOULD_HAND_OFF';
  readonly actions: readonly PlaygroundAction[];
}

/** "Probá tu bot": one turn of the company's bot with a draft prompt (platform admin only). */
export interface BotPlaygroundPort {
  send(
    tenantId: string,
    input: { systemPrompt: string; history: readonly PlaygroundTurn[]; message: string },
  ): Promise<PlaygroundReply>;
}
