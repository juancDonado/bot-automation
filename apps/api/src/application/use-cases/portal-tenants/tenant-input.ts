import { DomainError, MAX_AI_SYSTEM_PROMPT_LENGTH, MAX_TENANT_NAME_LENGTH } from '../../../domain';

/** A company name: trimmed, not empty, at most MAX_TENANT_NAME_LENGTH characters. */
export function validTenantName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new DomainError('INVALID_INPUT', 'The company name cannot be empty.');
  if (trimmed.length > MAX_TENANT_NAME_LENGTH) {
    throw new DomainError('INVALID_INPUT', `The company name cannot exceed ${MAX_TENANT_NAME_LENGTH} characters.`);
  }
  return trimmed;
}

export function assertValidPrompt(prompt: string): void {
  if (prompt.length > MAX_AI_SYSTEM_PROMPT_LENGTH) {
    throw new DomainError('INVALID_INPUT', `The bot prompt cannot exceed ${MAX_AI_SYSTEM_PROMPT_LENGTH} characters.`);
  }
}
