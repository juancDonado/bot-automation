export interface AIToolExecutionResult {
  readonly toolCallId: string;
  readonly toolName: string;
  readonly succeeded: boolean;
  readonly output: Readonly<Record<string, unknown>>;
  readonly errorMessage?: string;
}
